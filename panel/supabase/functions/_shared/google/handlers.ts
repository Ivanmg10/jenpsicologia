// The Google Calendar functions. Each supabase/functions/<name>/index.ts serves one of these.

import { type CalendarChoices, defaultCalendarChoices } from '../calendarEvent.ts';
import type { CalendarInfo, ConnectOutcome, InboxEvent } from '../contract.ts';
import { functionsUrl, googleUrls, panelUrl, secret } from '../config.ts';
import { drainQueue } from '../drain.ts';
import { HttpError } from '../errors.ts';
import { drainHandler, logFailure, panelHandler, readJson } from '../http.ts';
import { signState, verifyState } from '../state.ts';
import { isIsoDate, localParts } from '../time.ts';
import type { Deps, Handler, Job } from '../types.ts';
import { googleAccess, googleClient } from './access.ts';
import { GoogleCalendar } from './calendar.ts';
import { calendarInbox } from './inbox.ts';
import { consentUrl, EVENTS_SCOPE, exchangeCode, grantedScopes, revokeGrant } from './oauth.ts';
import { type CalendarContext, syncSessionEvent } from './sync.ts';

const redirectUri = (deps: Deps) => `${functionsUrl(deps.env)}/google-callback`;

async function calendarFor(deps: Deps, owner: string): Promise<GoogleCalendar> {
  return new GoogleCalendar(deps.fetch, googleUrls(deps.env).api, await googleAccess(deps, owner));
}

async function choicesOf(deps: Deps, owner: string): Promise<{ choices: CalendarChoices; sessionMinutes: number }> {
  const settings = (await deps.db.settings(owner)) ?? {};
  const choices = { ...defaultCalendarChoices, ...(settings.googleCalendar as Partial<CalendarChoices> | undefined) };
  const sessionMinutes = (settings.hours as { sessionMinutes?: number } | undefined)?.sessionMinutes;
  if (!Number.isInteger(sessionMinutes) || sessionMinutes! <= 0) throw new HttpError(409, 'settings');
  return { choices, sessionMinutes: sessionMinutes! };
}

/** google-connect: the consent URL, its state signed and bound to her. */
export const googleConnect: Handler = panelHandler('google-connect', async (_req, deps, user) => {
  const { state, nonce, expiresAt } = await signState(secret(deps.env, 'OAUTH_STATE_SECRET'), user, 'google', deps.now());
  await deps.db.saveState(user, 'google', nonce, expiresAt);
  return { url: consentUrl(googleUrls(deps.env), googleClient(deps.env), redirectUri(deps), state) };
});

/** google-callback: Google sends her browser here after consent. Stores the tokens and returns her to the panel. */
export const googleCallback: Handler = async (req, deps) => {
  const back = (outcome: ConnectOutcome) => Response.redirect(`${panelUrl(deps.env)}/ajustes/conexiones/calendario?google=${outcome}`, 303);
  try {
    const params = new URL(req.url).searchParams;
    const state = await verifyState(secret(deps.env, 'OAUTH_STATE_SECRET'), params.get('state') ?? '', 'google', deps.now());
    if (!state.ok) return back(state.reason === 'expired' ? 'caducado' : 'error');
    // Single use: a consent link that already came back (or a copy of it) connects nothing.
    if (!(await deps.db.consumeState(state.user, 'google', state.nonce, deps.now()))) return back('caducado');
    if (params.get('error')) return back(params.get('error') === 'access_denied' ? 'cancelado' : 'error');
    const code = params.get('code');
    if (!code) return back('error');
    const urls = googleUrls(deps.env);
    const tokens = await exchangeCode(deps.fetch, urls, googleClient(deps.env), code, redirectUri(deps));
    if (!grantedScopes(tokens.scope).includes(EVENTS_SCOPE) || !tokens.refresh_token) {
      await revokeGrant(deps.fetch, urls, tokens.refresh_token ?? tokens.access_token).catch((error) => logFailure('google-callback', error));
      return back('permisos');
    }
    const fixed = { token: async () => tokens.access_token, renew: async () => tokens.access_token };
    // Her primary calendar's id is her address: what the panel shows for the connection. Without the calendar list
    // scope there is no address to show, and the connection still works on her main calendar.
    const account = await new GoogleCalendar(deps.fetch, urls.api, fixed).calendar('primary').then((c) => c.id, () => null);
    await deps.db.saveToken({
      owner: state.user,
      provider: 'google',
      access_token: tokens.access_token,
      refresh_token: tokens.refresh_token,
      expires_at: new Date(deps.now().getTime() + tokens.expires_in * 1000).toISOString(),
      account,
      config: {},
      broken_at: null,
      connected_at: deps.now().toISOString(),
    });
    await deps.db.wake('google');
    return back('conectado');
  } catch (error) {
    logFailure('google-callback', error);
    return back('error');
  }
};

/** google-calendars: the calendars she owns, for the picker. */
export const googleCalendars: Handler = panelHandler('google-calendars', async (_req, deps, user): Promise<CalendarInfo[]> => {
  return (await calendarFor(deps, user)).calendars();
});

/** google-disconnect: revokes the grant at Google and forgets the connection. */
export const googleDisconnect: Handler = panelHandler('google-disconnect', async (_req, deps, user) => {
  const row = await deps.db.token(user, 'google');
  if (row) {
    // A grant Google already dropped, or a Google outage, must not keep her connected here.
    await revokeGrant(deps.fetch, googleUrls(deps.env), row.refresh_token ?? row.access_token).catch((error) => logFailure('google-disconnect', error));
  }
  await deps.db.forget(user, 'google');
  return { ok: true };
});

/** calendar-inbox: events in [from, to] no session owns, those she hid flagged. The panel sends its window in her dates. */
export const calendarInboxHandler: Handler = panelHandler('calendar-inbox', async (req, deps, user): Promise<InboxEvent[]> => {
  const { from, to } = await readJson<{ from?: unknown; to?: unknown }>(req);
  if (!isIsoDate(from) || !isIsoDate(to) || from > to) throw new HttpError(400, 'window');
  const { choices } = await choicesOf(deps, user);
  const linked = new Set((await deps.db.links(user, 'google', 'session')).map((l) => l.external_id));
  const hidden = new Set(await deps.db.hiddenEvents(user));
  return calendarInbox(await calendarFor(deps, user), choices.calendar || 'primary', from, to, linked, hidden);
});

/** calendar-drain: woken by pg_net and pg_cron; writes each queued session's event. */
export const calendarDrain: Handler = drainHandler('calendar-drain', async (deps) => {
  const contexts = new Map<string, Promise<CalendarContext>>();
  const contextFor = (owner: string) => {
    let context = contexts.get(owner);
    if (!context) {
      context = (async () => {
        const api = await calendarFor(deps, owner);
        const zones = new Map<string, Promise<string>>();
        return {
          owner,
          db: deps.db,
          api,
          ...(await choicesOf(deps, owner)),
          timeZone: (calendar: string) => {
            if (!zones.has(calendar)) zones.set(calendar, api.calendar(calendar).then((c) => c.timeZone));
            return zones.get(calendar)!;
          },
          now: (timeZone: string) => localParts(deps.now(), timeZone),
        };
      })();
      // A failed setup (a refused grant, an outage) is retried by the next job, not remembered.
      context.catch(() => contexts.delete(owner));
      contexts.set(owner, context);
    }
    return context;
  };
  return drainQueue('google', deps.db, async (job: Job) => syncSessionEvent(job, await contextFor(job.owner)), deps.now);
});
