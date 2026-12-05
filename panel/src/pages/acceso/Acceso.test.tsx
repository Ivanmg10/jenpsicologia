import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

// Google sends her back here with the refusal on the URL; Acceso shows her one line for it.

vi.mock('../../auth', () => ({
  useAuth: () => ({ phase: 'signedOut' }),
  sendRecovery: vi.fn(),
  setNewPassword: vi.fn(),
  signIn: vi.fn(),
  signInWithGoogle: vi.fn(),
}));
vi.mock('../../ThemeToggle', () => ({ ThemeToggle: () => null }));

const { Acceso } = await import('./Acceso');
const render = (url: string) =>
  renderToStaticMarkup(
    <MemoryRouter initialEntries={[url]}>
      <Acceso />
    </MemoryRouter>,
  );

describe('Acceso after Entrar con Google', () => {
  it('says the Google account has no panel account (query)', () => {
    const html = render('/acceso?volver=%2Fhoy&error=access_denied&error_code=signup_disabled&error_description=Signups+not+allowed+for+this+instance');
    expect(html).toContain('<p role="alert" class="text-center text-sm font-semibold text-miss-fg">Esa cuenta de Google no tiene acceso al panel. Entra con el email de tu cuenta.</p>');
  });

  it('says she cancelled (fragment)', () => {
    expect(render('/acceso?volver=%2Fhoy#error=access_denied')).toContain('Has cancelado el acceso con Google.');
  });

  it('shows no line on a plain visit', () => {
    expect(render('/acceso?volver=%2Fhoy')).not.toContain('role="alert"');
  });
});
