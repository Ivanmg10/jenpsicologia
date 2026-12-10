import { useSyncExternalStore } from 'react';
import type { Theme } from './domain/types';
import { actions, getData } from './store';

// Same key and fallback as the inline script in index.html, which applies the saved choice before first paint.
const storageKey = 'eden.tema';

export function currentTheme(): Theme {
  const theme = document.documentElement.dataset.theme;
  return theme === 'dia' || theme === 'noche' ? theme : 'auto';
}

export function chooseTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(storageKey, theme);
  } catch {
    // Storage blocked (private browsing, a policy): the choice holds until the page closes.
  }
  syncThemeColor();
  // settings.theme mirrors the choice so a backup carries it; the saved key above is what applies it before paint.
  if (getData().settings.theme !== theme) actions.saveSettings({ theme });
  for (const listener of themeListeners) listener();
}

const themeListeners = new Set<() => void>();

/** The chosen theme; every control that shows it (header toggle, Ajustes > Apariencia) re-renders when one changes it. */
export function useTheme(): Theme {
  return useSyncExternalStore((listener) => {
    themeListeners.add(listener);
    return () => themeListeners.delete(listener);
  }, currentTheme);
}

/** Keeps the browser bar the colour of the header, also when Automático follows a device switch. */
export function watchThemeColor(): void {
  syncThemeColor();
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', syncThemeColor);
}

function syncThemeColor(): void {
  const surface = getComputedStyle(document.documentElement).getPropertyValue('--surface').trim();
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', surface);
}
