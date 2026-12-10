import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router';
import { startAuth } from './auth';
import { router } from './router';
import { Toaster } from './ui';
import './styles.css';
import { watchThemeColor } from './theme';
import { watchVersion } from './version';
import { movedTo } from './address';

const moved = movedTo(location, import.meta.env.VITE_PANEL_URL as string | undefined);
if (moved) location.replace(moved);
else start();

function start() {
  // The test version kept a sample practice in the browser under this key; the live panel reads her account instead.
  try {
    localStorage.removeItem('eden.datos');
  } catch {
    // Storage blocked: nothing was kept either.
  }
  watchThemeColor();
  startAuth();
  // The phone app's shell, in the built panel only (the dev server serves the source).
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    window.addEventListener('load', () => void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL }));
  }
  // A newer deploy than this open page: Shell offers Recargar (the dev server has no version.json).
  if (import.meta.env.PROD) watchVersion();

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <Toaster>
        <RouterProvider router={router} />
      </Toaster>
    </StrictMode>,
  );
}
