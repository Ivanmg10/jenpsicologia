import { renderToStaticMarkup } from 'react-dom/server';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { sampleSettings } from './sample';
import type { AppData } from './store';

// The header and the phone's round + for a signed-in account (invented), before and after Bienvenida.

const state = vi.hoisted(() => ({ onboarded: false }));
vi.mock('./auth', () => ({ useAuth: () => ({ phase: 'signedIn', user: { email: 'clara@example.com' }, recovering: false }), useIdleLock: () => {}, idleExpired: () => false, signOut: async () => {} }));
vi.mock('./version', () => ({ useNewVersion: () => false }));
vi.mock('./ThemeToggle', () => ({ ThemeToggle: () => null }));
vi.mock('./store', async (original) => ({
  ...(await original<typeof import('./store')>()),
  useStatus: () => ({ phase: 'ready', sync: 'saved', notice: null, unremovedFiles: [] }),
  usePending: () => 0,
  useData: <T,>(select: (d: AppData) => T) => select({ settings: { ...sampleSettings, onboarded: state.onboarded } } as unknown as AppData),
}));

const { Shell } = await import('./Shell');
const render = (path: string) =>
  renderToStaticMarkup(<RouterProvider router={createMemoryRouter([{ element: <Shell />, children: [{ path: '*', element: <p>página</p> }] }], { initialEntries: [path] })} />);

describe('Nueva sesión in the header and as the round +', () => {
  it('is not offered during Bienvenida, nor on the pages it sends her to', () => {
    state.onboarded = false;
    expect(render('/bienvenida')).not.toContain('href="/sesiones/nueva"');
    expect(render('/pacientes')).not.toContain('href="/sesiones/nueva"');
  });

  it('is offered once she has finished it', () => {
    state.onboarded = true;
    const html = render('/hoy');
    expect(html.match(/href="\/sesiones\/nueva"/g)).toHaveLength(2);
  });
});
