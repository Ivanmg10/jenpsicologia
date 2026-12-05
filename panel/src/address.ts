/** The address the panel lives at (VITE_PANEL_URL, e.g. "https://edenpsicologia.com/panel/"). A copy opened anywhere
 *  else (an old bookmark or home-screen app on the test link) belongs there: this gives the same page at that origin,
 *  or null to stay (unset, or already there). */
export const movedTo = (here: Pick<URL, 'origin' | 'pathname' | 'search' | 'hash'>, panelUrl: string | undefined): string | null => {
  if (!panelUrl) return null;
  const { origin } = new URL(panelUrl);
  return here.origin === origin ? null : `${origin}${here.pathname}${here.search}${here.hash}`;
};
