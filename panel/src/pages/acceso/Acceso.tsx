import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router';
import logo from '../../../../src/assets/eden-rotulo-transparente.png';
import vine from '../../../../src/assets/enredadera-guirnalda-transparente.png';
import { sendRecovery, setNewPassword, signIn, signInWithGoogle, useAuth } from '../../auth';
import { googleErrorMessage, readRedirectError, withoutRedirectError } from '../../auth/redirectError';
import { ThemeToggle } from '../../ThemeToggle';
import { Button, useToast } from '../../ui';
import { input, label, PasswordField } from './PasswordField';
import { returnPath } from './returnPath';

const textButton = 'min-h-11 self-center rounded-lg px-2.5 text-sm font-semibold text-accent-ink hover:bg-surface-2';

/**
 * /acceso: sign in, and where "Entrar con Google" comes back to. /acceso?clave=nueva: where the recovery email's link
 * lands, to choose a new password.
 */
export function Acceso() {
  const auth = useAuth();
  const [params] = useSearchParams();
  const { search, hash } = useLocation();
  const navigate = useNavigate();
  const volver = returnPath(params.get('volver'));
  const redirectError = readRedirectError(search, hash);
  // Kept from the first render: the URL loses the error just below, possibly before her session state is known.
  const [googleError] = useState(() => (redirectError ? googleErrorMessage(redirectError) : null));
  const hasRedirectError = redirectError !== null;
  useEffect(() => {
    if (hasRedirectError) navigate({ search: withoutRedirectError(search) }, { replace: true });
  }, [hasRedirectError, search, navigate]);
  if (auth.phase === 'starting') return <Page />;
  if (params.get('clave') === 'nueva') {
    return <Page>{auth.phase === 'signedIn' ? <NewPassword /> : <SignIn volver={volver} expired />}</Page>;
  }
  if (auth.phase === 'signedIn') return <Navigate to={volver} replace />;
  return (
    <Page>
      <SignIn volver={volver} idle={params.get('motivo') === 'inactividad'} googleError={googleError} />
    </Page>
  );
}

function Page({ children }: { children?: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <div className="flex justify-end px-[clamp(16px,4vw,48px)] py-4">
        <ThemeToggle />
      </div>
      <main className="flex flex-1 flex-col items-center justify-center gap-6 px-4 pb-14">
        <span className="inline-flex rounded-[14px] bg-logo-bg px-4 py-2">
          <img src={logo} alt="Edén Psicología" width={190} className="h-auto" />
        </span>
        {children && (
          <section className="flex w-full max-w-[400px] flex-col gap-4 rounded-card border border-line bg-surface px-7 pt-7 pb-5 shadow-card">{children}</section>
        )}
        <img src={vine} alt="" width={300} className="h-auto max-w-[80%]" />
      </main>
    </div>
  );
}

function SignIn({
  volver,
  idle = false,
  expired = false,
  googleError = null,
}: {
  volver: string;
  idle?: boolean;
  expired?: boolean;
  googleError?: string | null;
}) {
  const navigate = useNavigate();
  const [googleProblem, setGoogleProblem] = useState(googleError);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [forgot, setForgot] = useState(expired);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSending(true);
    setError(null);
    setGoogleProblem(null);
    const problem = await signIn(email, password);
    setSending(false);
    if (problem) setError(problem);
    else navigate(volver, { replace: true });
  }

  async function google() {
    setError(null);
    setGoogleProblem(null);
    const problem = await signInWithGoogle(volver);
    if (problem) setGoogleProblem(problem);
  }

  return (
    <>
      <h1 className="text-center font-serif text-[26px] leading-tight font-medium">Entrar</h1>
      {idle && <p className="text-center text-sm text-ink-2">Sesión cerrada por inactividad</p>}
      {expired && (
        <p role="alert" className="text-center text-sm font-semibold text-miss-fg">
          El enlace ha caducado. Pide otro.
        </p>
      )}
      {googleProblem && (
        <p role="alert" className="text-center text-sm font-semibold text-miss-fg">
          {googleProblem}
        </p>
      )}
      <Button onClick={() => void google()} className="h-12 font-semibold">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
          <path d="M20.5 12.2H12v3.4h4.9a5.2 5.2 0 1 1-1.4-5.8" />
        </svg>
        Entrar con Google
      </Button>
      <div aria-hidden="true" className="flex items-center gap-3 text-[13px] text-muted">
        <span className="flex-1 border-t border-line" />o<span className="flex-1 border-t border-line" />
      </div>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <label htmlFor="acceso-email" className={`flex flex-col gap-1.5 ${label}`}>
          Email
          <input
            id="acceso-email"
            type="email"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={`${input} font-normal`}
          />
        </label>
        <PasswordField id="acceso-clave" label="Contraseña" autoComplete="current-password" value={password} onChange={setPassword} />
        {error && (
          <p role="alert" className="text-sm font-semibold text-miss-fg">
            {error}
          </p>
        )}
        <Button type="submit" variant="primary" disabled={sending} className="h-12">
          {sending ? 'Entrando…' : 'Entrar'}
        </Button>
      </form>
      <button type="button" aria-expanded={forgot} onClick={() => setForgot(!forgot)} className={textButton}>
        ¿Olvidaste tu contraseña?
      </button>
      {forgot && <Recovery email={email} onEmail={setEmail} />}
    </>
  );
}

/** Sends the recovery email to the address in the sign-in form. */
function Recovery({ email, onEmail }: { email: string; onEmail: (email: string) => void }) {
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSending(true);
    setError(null);
    const problem = await sendRecovery(email);
    setSending(false);
    if (problem) setError(problem);
    else setSent(email.trim());
  }

  if (sent) {
    return (
      <p role="status" className="text-center text-sm text-ink-2">
        Enlace enviado a <strong className="text-ink">{sent}</strong>. Mira tu correo.
      </p>
    );
  }
  return (
    <form onSubmit={submit} className="flex flex-col gap-3 rounded-control bg-surface-2 p-4">
      <label htmlFor="acceso-recuperar" className={`flex flex-col gap-1.5 ${label}`}>
        Te enviaremos un enlace a
        <input
          id="acceso-recuperar"
          type="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          required
          value={email}
          onChange={(e) => onEmail(e.target.value)}
          className={`${input} font-normal`}
        />
      </label>
      {error && (
        <p role="alert" className="text-sm font-semibold text-miss-fg">
          {error}
        </p>
      )}
      <Button type="submit" disabled={sending}>
        {sending ? 'Enviando…' : 'Enviar enlace'}
      </Button>
    </form>
  );
}

/** After the recovery link: she is signed in and picks the new password. */
function NewPassword() {
  const navigate = useNavigate();
  const toast = useToast();
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    const problem = await setNewPassword(password);
    setSaving(false);
    if (problem) setError(problem);
    else {
      toast('Contraseña cambiada');
      navigate('/hoy', { replace: true });
    }
  }

  return (
    <>
      <h1 className="text-center font-serif text-[26px] leading-tight font-medium">Nueva contraseña</h1>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <PasswordField id="acceso-nueva" label="Contraseña nueva" autoComplete="new-password" value={password} onChange={setPassword} minLength={8} />
        {error && (
          <p role="alert" className="text-sm font-semibold text-miss-fg">
            {error}
          </p>
        )}
        <Button type="submit" variant="primary" disabled={saving} className="h-12">
          {saving ? 'Guardando…' : 'Guardar'}
        </Button>
      </form>
    </>
  );
}
