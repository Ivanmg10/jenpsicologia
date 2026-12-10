import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

// The "Cambios sin guardar" bar when she leaves Ajustes with a change: Esc keeps her editing, as in every other dialog.
// No DOM here: effects run as the component renders, and document is a bare event target.

const blocker = vi.hoisted(() => ({ state: 'blocked' as const, reset: vi.fn(), proceed: vi.fn(), location: {} }));
vi.mock('react', async (original) => ({ ...(await original<typeof import('react')>()), useEffect: (effect: () => void) => effect() }));
vi.mock('react-router', async (original) => ({ ...(await original<typeof import('react-router')>()), useBlocker: () => blocker, useBeforeUnload: () => {} }));
vi.mock('../../store', async (original) => ({ ...(await original<typeof import('../../store')>()), useData: () => ({}) }));

const { UnsavedGuard } = await import('./form');
const key = (name: string) => Object.assign(new Event('keydown'), { key: name });

afterEach(() => {
  vi.unstubAllGlobals();
  blocker.reset.mockClear();
});

describe('leaving Ajustes with changes not saved', () => {
  it('asks, and Esc means Seguir editando: she stays and nothing is discarded', () => {
    const page = new EventTarget();
    vi.stubGlobal('document', page);
    const html = renderToStaticMarkup(<UnsavedGuard />);
    expect(html).toContain('Cambios sin guardar');
    expect(html).toContain('Seguir editando');
    page.dispatchEvent(key('Enter'));
    expect(blocker.reset).not.toHaveBeenCalled();
    page.dispatchEvent(key('Escape'));
    expect(blocker.reset).toHaveBeenCalledOnce();
    expect(blocker.proceed).not.toHaveBeenCalled();
  });
});
