import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { dayText, defaultMinorTemplate, defaultReminderTemplate, dueReminders, fillTemplate, firstName, readReminders, recipient, reminderDrain, zonedInstant, type ReminderSettings } from './reminders';
import { ENV, memoryDb, OWNER, post, providers, reply, testDeps, type Call } from './testing';

// reminder-drain's rules: the filled message (as the panel fills it), which sessions are due, and the run against a
// recorded Resend (https://resend.com/docs/api-reference/emails/send-email). Invented patients only.

const on: ReminderSettings = { template: defaultReminderTemplate, templateMinor: defaultMinorTemplate, windowHours: 48, emailAuto: true };
// testDeps' clock: 2026-11-24 09:00 UTC, 10:00 in Murcia (a Tuesday).
const NOW = new Date('2026-11-24T09:00:00Z');

const lucia = { id: 'p1', name: 'Lucía Fernández Ortega', email: 'lucia@example.test' };
const session = (id: string, date: string, time: string, extra: Record<string, unknown> = {}) => ({
  id,
  patientId: 'p1',
  date,
  time,
  modality: 'online',
  priceCents: 6000,
  status: 'upcoming',
  payment: null,
  source: 'panel',
  ...extra,
});

describe('the reminder text', () => {
  it('fills her template as the panel does: first name, the day in words, HH:MM, the modality', () => {
    expect(fillTemplate(defaultReminderTemplate, 'Lucía Fernández Ortega', { date: '2025-12-01', time: '09:05', modality: 'online' })).toBe(
      'Hola Lucía, te recuerdo tu cita del lunes 1 de diciembre a las 09:05 (Online). Si no puedes venir, avísame cuanto antes. Un saludo, Jennifer',
    );
    expect(fillTemplate('{nombre}: {dia}, {hora}, {modalidad}. {modalidad}. {otro}', '  María José  Pérez ', { date: '2026-12-01', time: '17:30', modality: 'inPerson' })).toBe(
      'María: martes 1 de diciembre, 17:30, Presencial. Presencial. {otro}',
    );
    expect(firstName('Ana')).toBe('Ana');
    // A minor's, to the tutor.
    expect(fillTemplate(defaultMinorTemplate, 'Daniel Gómez Sanz', { date: '2025-12-01', time: '18:00', modality: 'inPerson' }, 'Luis Gómez')).toBe(
      'Hola Luis, te recuerdo la cita de Daniel del lunes 1 de diciembre a las 18:00 (Presencial). Si no puede venir, avísame cuanto antes. Un saludo, Jennifer',
    );
    // {tutor} only means something in the minors' template; in the other one it reads as nothing, as in the panel.
    expect(fillTemplate('Hola {tutor} y {nombre}', 'Ana Ruiz', { date: '2025-12-01', time: '18:00', modality: 'online' })).toBe('Hola  y Ana');
    expect(dayText('2026-03-04')).toBe('miércoles 4 de marzo');
    expect(dayText('2027-01-02')).toBe('sábado 2 de enero');
  });

  it('writes every day as Spanish does, without the comma (differential against Intl es-ES)', () => {
    const intl = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
    fc.assert(
      fc.property(fc.integer({ min: Date.UTC(2020, 0, 1), max: Date.UTC(2035, 11, 31) }), (ms) => {
        const date = new Date(ms).toISOString().slice(0, 10);
        return dayText(date) === intl.format(new Date(`${date}T12:00:00Z`)).replace(',', '');
      }),
    );
  });

  it('reads her settings: the defaults for anything unset, and no automatic email until she saves it on', () => {
    const defaults = { template: defaultReminderTemplate, templateMinor: defaultMinorTemplate, windowHours: 48, emailAuto: false };
    expect(readReminders(null)).toEqual(defaults);
    expect(readReminders({})).toEqual(defaults);
    expect(readReminders({ reminders: { template: '  ', templateMinor: '', windowHours: -1, emailAuto: 'yes' } })).toEqual(defaults);
    expect(readReminders({ reminders: { template: 'Hola {nombre}', templateMinor: 'Hola {tutor}', windowHours: 24, emailAuto: true } })).toEqual({
      template: 'Hola {nombre}',
      templateMinor: 'Hola {tutor}',
      windowHours: 24,
      emailAuto: true,
    });
  });
});

describe('when a session starts', () => {
  it('reads its date and time on the Murcia clock, summer and winter', () => {
    expect(zonedInstant('2026-12-01', '10:00').toISOString()).toBe('2026-12-01T09:00:00.000Z');
    expect(zonedInstant('2026-07-01', '10:00').toISOString()).toBe('2026-07-01T08:00:00.000Z');
    expect(zonedInstant('2026-03-29', '03:30').toISOString()).toBe('2026-03-29T01:30:00.000Z');
    // The hour the clock repeats in October: the later one.
    expect(zonedInstant('2026-10-25', '02:30').toISOString()).toBe('2026-10-25T01:30:00.000Z');
  });
});

describe('which reminders are due', () => {
  const patients = new Map<string, Record<string, unknown>>([['p1', lucia]]);
  const due = (sessions: Record<string, unknown>[], settings = on, list = patients) => dueReminders(sessions, list, settings, NOW).map((d) => d.sessionId);

  it('takes upcoming sessions starting within her window, and nothing past it or already gone', () => {
    // 30 h ahead: Wednesday 16:00. 60 h ahead: Thursday 22:00. An hour ago: today 09:00.
    expect(due([session('in', '2026-11-25', '16:00'), session('far', '2026-11-26', '22:00'), session('past', '2026-11-24', '09:00'), session('edge', '2026-11-26', '10:00')])).toEqual(['in', 'edge']);
    expect(due([session('far', '2026-11-26', '22:00')], { ...on, windowHours: 72 })).toEqual(['far']);
  });

  it('never a session already reminded (by email or WhatsApp), held, missed, an informe or one without a time', () => {
    expect(
      due([
        session('mailed', '2026-11-25', '16:00', { remindedAt: '2026-11-24T08:00:00.000Z', reminderChannel: 'email' }),
        session('whatsapp', '2026-11-25', '16:00', { remindedAt: '2026-11-24T08:00:00.000Z', reminderChannel: 'whatsapp' }),
        session('done', '2026-11-25', '16:00', { status: 'done' }),
        session('noShow', '2026-11-25', '16:00', { status: 'noShow' }),
        session('report', '2026-11-25', '', { kind: 'report' }),
        session('untimed', '2026-11-25', ''),
      ]),
    ).toEqual([]);
  });

  it('writes to the patient, a minor only through the tutor\'s address, and to nobody without one or once archived', () => {
    expect(recipient({ email: ' lucia@example.test ' })).toBe('lucia@example.test');
    expect(recipient({ email: 'daniel@example.test', tutor: { name: 'Luis', dni: null, email: 'luis@example.test' } })).toBe('luis@example.test');
    // Never the child's own address.
    expect(recipient({ email: 'daniel@example.test', tutor: { name: 'Luis', dni: null } })).toBeNull();
    expect(recipient({ email: 'no es un email' })).toBeNull();
    expect(recipient({})).toBeNull();
    const s = [session('in', '2026-11-25', '16:00')];
    expect(due(s, on, new Map([['p1', { ...lucia, email: undefined }]]))).toEqual([]);
    expect(due(s, on, new Map([['p1', { ...lucia, archived: true }]]))).toEqual([]);
    expect(due(s, on, new Map())).toEqual([]);
  });

  it('sends a minor\'s reminder to the tutor, with her minors\' template', () => {
    const daniel = { id: 'p1', name: 'Daniel Gómez Sanz', email: 'daniel@example.test', tutor: { name: 'Luis Gómez', dni: null, email: 'luis@example.test' } };
    const [reminder] = dueReminders([session('in', '2026-11-25', '16:00')], new Map([['p1', daniel]]), { ...on, templateMinor: 'Hola {tutor}: {nombre}, {dia} {hora}' }, NOW);
    expect(reminder).toMatchObject({ sessionId: 'in', date: '2026-11-25', time: '16:00', to: 'luis@example.test', text: 'Hola Luis: Daniel, miércoles 25 de noviembre 16:00' });
  });
});

describe('reminder-drain', () => {
  const withKey = { apikey: 'sb_secret_test' };
  const env = (extra: Record<string, string>) => (name: string) => ({ ...ENV, ...extra })[name];
  const configured = env({ RESEND_API_KEY: 're_test_key', REMINDER_FROM: 'Jennifer <citas@example.test>' });

  function practice(settings: Record<string, unknown> = { reminders: on, fiscal: { email: 'consulta@example.test' } }) {
    const mem = memoryDb();
    mem.settings.set(OWNER, settings);
    mem.put('patient', lucia);
    mem.put('session', session('s30', '2026-11-25', '16:00'));
    mem.put('session', session('s60', '2026-11-26', '22:00'));
    mem.put('session', session('sent', '2026-11-25', '17:00', { remindedAt: '2026-11-23T10:00:00.000Z', reminderChannel: 'email' }));
    return mem;
  }
  const resend = (status = 200) => providers([{ method: 'POST', path: /^\/emails$/, reply: (call: Call) => (status === 200 ? reply({ id: `email-${(call.body as { to: string }).to}` }) : reply({ name: status === 429 ? 'rate_limit_exceeded' : 'application_error', message: 'x' }, status)) }]);

  it('answers only the database (a secret key on apikey)', async () => {
    const res = await reminderDrain(post('reminder-drain', {}, { authorization: 'Bearer her-session' }), testDeps({ db: memoryDb().db, env: configured }));
    expect(res.status).toBe(401);
  });

  it('sends nothing without RESEND_API_KEY, and says not_configured', async () => {
    const mem = practice();
    const mail = resend();
    const res = await reminderDrain(post('reminder-drain', {}, withKey), testDeps({ db: mem.db, fetch: mail.fetch }));
    expect(await res.json()).toEqual({ status: 'not_configured', sent: 0, failed: 0 });
    expect(mail.calls).toEqual([]);
    expect(mem.get('session', 's30')?.remindedAt).toBeUndefined();
  });

  it('emails the session 30 hours ahead once, marks it, and never the one 60 hours ahead or one already reminded', async () => {
    const mem = practice();
    const mail = resend();
    const deps = testDeps({ db: mem.db, fetch: mail.fetch, env: configured });
    expect(await (await reminderDrain(post('reminder-drain', {}, withKey), deps)).json()).toEqual({ status: 'ok', sent: 1, failed: 0 });
    expect(mail.calls).toHaveLength(1);
    const [call] = mail.calls;
    expect(call.url.toString()).toBe('https://api.resend.com/emails');
    expect(call.headers.get('authorization')).toBe('Bearer re_test_key');
    expect(call.headers.get('idempotency-key')).toMatch(/^eden-reminder-[0-9a-f]{64}$/);
    expect(call.body).toEqual({
      from: 'Jennifer <citas@example.test>',
      to: 'lucia@example.test',
      subject: 'Recordatorio de tu cita',
      text: 'Hola Lucía, te recuerdo tu cita del miércoles 25 de noviembre a las 16:00 (Online). Si no puedes venir, avísame cuanto antes. Un saludo, Jennifer',
      reply_to: 'consulta@example.test',
    });
    expect(mem.get('session', 's30')).toMatchObject({ remindedAt: '2026-11-24T09:00:00.000Z', reminderChannel: 'email' });
    expect(mem.get('session', 's60')?.remindedAt).toBeUndefined();

    await reminderDrain(post('reminder-drain', {}, withKey), deps);
    expect(mail.calls).toHaveLength(1);
  });

  it('sends nothing while her automatic email is off', async () => {
    const mem = practice({ reminders: { ...on, emailAuto: false } });
    const mail = resend();
    expect(await (await reminderDrain(post('reminder-drain', {}, withKey), testDeps({ db: mem.db, fetch: mail.fetch, env: configured }))).json()).toEqual({ status: 'ok', sent: 0, failed: 0 });
    expect(mail.calls).toEqual([]);
  });

  it('leaves a failed send unmarked, and the next run sends it', async () => {
    const mem = practice();
    const down = resend(500);
    expect(await (await reminderDrain(post('reminder-drain', {}, withKey), testDeps({ db: mem.db, fetch: down.fetch, env: configured }))).json()).toEqual({ status: 'ok', sent: 0, failed: 1 });
    expect(mem.get('session', 's30')?.remindedAt).toBeUndefined();
    const up = resend();
    expect(await (await reminderDrain(post('reminder-drain', {}, withKey), testDeps({ db: mem.db, fetch: up.fetch, env: configured }))).json()).toEqual({ status: 'ok', sent: 1, failed: 0 });
    // The same message under the same key: Resend sends a retry of a lost answer only once.
    expect(up.calls[0].headers.get('idempotency-key')).toBe(down.calls[0].headers.get('idempotency-key'));
  });

  it('stops at a rate limit and leaves the rest for the next run', async () => {
    const mem = practice();
    mem.put('session', session('s31', '2026-11-25', '17:00'));
    const limited = resend(429);
    expect(await (await reminderDrain(post('reminder-drain', {}, withKey), testDeps({ db: mem.db, fetch: limited.fetch, env: configured }))).json()).toEqual({ status: 'rate_limited', sent: 0, failed: 1 });
    expect(limited.calls).toHaveLength(1);
  });

  it('sends from SMTP_SENDER_EMAIL when REMINDER_FROM is unset, and to the stub provider in local runs', async () => {
    const mem = practice({ reminders: on });
    const mail = resend();
    await reminderDrain(post('reminder-drain', {}, withKey), testDeps({ db: mem.db, fetch: mail.fetch, env: env({ RESEND_API_KEY: 're_test_key', SMTP_SENDER_EMAIL: 'panel@example.test', CONNECTORS_PROVIDER_URL: 'http://stub.test' }) }));
    expect(mail.calls[0].url.toString()).toBe('http://stub.test/resend/emails');
    expect(mail.calls[0].body).toMatchObject({ from: 'panel@example.test' });
    expect(mail.calls[0].body).not.toHaveProperty('reply_to');
  });
});
