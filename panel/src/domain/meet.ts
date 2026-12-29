// A patient's video call link: with Google Workspace she gives each one a Meet of their own and uses it every time.

/**
 * What she pasted as a link to open, or null when it is none. A Meet address is found inside its invitation text or
 * without its https://; any other service's must be a whole https address.
 */
export function meetUrl(text: string | undefined): string | null {
  const typed = text?.trim() ?? '';
  const meet = /(?:^|[\s/<(])(meet\.google\.com\/[a-z0-9_-]+(?:\/[a-z0-9_-]+)?)/i.exec(typed);
  if (meet) return `https://${meet[1]}`;
  if (!/^https:\/\/\S+$/i.test(typed)) return null;
  try {
    const url = new URL(typed);
    return url.hostname.includes('.') && !url.username ? url.href : null;
  } catch {
    return null;
  }
}
