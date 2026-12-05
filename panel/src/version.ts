import { useSyncExternalStore } from 'react';

// The build this copy of the panel runs against the one deployed. A page left open across a deploy keeps its old code
// (sw.js fetches pages from the network, but an open page never reloads itself), so the panel offers to reload, and
// issuing invoices waits until it has: an old build would issue with old rules. The build writes its version into the
// code and into /panel/version.json (vite.config.ts), which is never stored (vercel.json: no-store).

/** This copy's build. */
export const panelVersion: string = __PANEL_VERSION__;

/** current: the deployed build is this one. new: another is deployed. unknown: version.json could not be read. */
export type VersionCheck = 'current' | 'new' | 'unknown';

export const newVersionText = 'Hay una versión nueva del panel: recárgalo para emitir.';

/** Reads the deployed build's version and compares it with this copy's. */
export async function checkVersion(fetcher: typeof fetch = fetch, url = `${import.meta.env.BASE_URL}version.json`): Promise<VersionCheck> {
  try {
    const response = await fetcher(url, { cache: 'no-store' });
    if (!response.ok) return 'unknown';
    const { version } = (await response.json()) as { version?: unknown };
    if (typeof version !== 'string' || !version) return 'unknown';
    return version === panelVersion ? 'current' : 'new';
  } catch {
    // No connection, or the page itself where the file should be: nothing says which build is deployed.
    return 'unknown';
  }
}

let newer = false;
const listeners = new Set<() => void>();

/** Remembers a newer deploy once seen: a page that has seen one stays out of date until it reloads. */
function record(check: VersionCheck): VersionCheck {
  if (check === 'new' && !newer) {
    newer = true;
    for (const listener of listeners) listener();
  }
  return check;
}

export const newVersionDeployed = (): boolean => newer;

export function onNewVersion(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** True once a build newer than this copy is deployed (Shell offers Recargar). */
export const useNewVersion = (): boolean => useSyncExternalStore(onNewVersion, newVersionDeployed);

/**
 * Checks now, whenever the panel gets focus or shows again (back to the app on a phone), and every `every` ms, which
 * bounds how long a panel left in front on a computer, which gets neither event, runs an old build. Returns the stop.
 */
export function watchVersion(
  page: { window: EventTarget; document: EventTarget & { visibilityState: DocumentVisibilityState } } = { window, document },
  check: () => Promise<VersionCheck> = checkVersion,
  every = 5 * 60_000,
): () => void {
  const run = () => void check().then(record);
  const shown = () => {
    if (page.document.visibilityState === 'visible') run();
  };
  page.window.addEventListener('focus', run);
  page.document.addEventListener('visibilitychange', shown);
  const timer = setInterval(run, every);
  run();
  return () => {
    page.window.removeEventListener('focus', run);
    page.document.removeEventListener('visibilitychange', shown);
    clearInterval(timer);
  };
}

/** The check issuing makes first; the dev server has no version.json, so there every build is the deployed one. */
export const versionBeforeIssuing = (): Promise<VersionCheck> => (import.meta.env.PROD ? checkVersion().then(record) : Promise.resolve('current'));
