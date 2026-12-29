import { useEffect } from 'react';
import { Link, matchPath, Navigate, NavLink, Outlet, useLocation } from 'react-router';
import logo from '../../src/assets/eden-rotulo-transparente.png';
import { idleExpired, signOut, useAuth, useIdleLock } from './auth';
import { Icon, type IconName } from './Icon';
import { actions, clearNotice, reload, useData, usePending, useStatus, type StoreStatus } from './store';
import { ThemeToggle } from './ThemeToggle';
import { Button, useToast } from './ui';
import { useNewVersion } from './version';

const prueba = import.meta.env.VITE_PRUEBA === '1';

export const tabs: { path: string; label: string; phoneIcon?: IconName }[] = [
  { path: 'hoy', label: 'Hoy', phoneIcon: 'sun' },
  { path: 'sesiones', label: 'Sesiones', phoneIcon: 'calendar' },
  { path: 'pacientes', label: 'Pacientes', phoneIcon: 'people' },
  { path: 'facturas', label: 'Facturas' },
  { path: 'ingresos', label: 'Ingresos' },
  ...(prueba ? [{ path: 'blog', label: 'Blog' }] : []),
  { path: 'ajustes', label: 'Ajustes' },
  { path: 'ayuda', label: 'Ayuda' },
];

/** On a phone, tabs with a phone icon sit in the bottom bar and the rest go behind Más. */
export const moreTabs = tabs.filter((tab) => !tab.phoneIcon);

const phoneTabs: { path: string; label: string; icon: IconName; covers: string[] }[] = [
  ...tabs.flatMap(({ path, label, phoneIcon }) => (phoneIcon ? [{ path, label, icon: phoneIcon, covers: [path] }] : [])),
  { path: 'mas', label: 'Más', icon: 'dots', covers: ['mas', ...moreTabs.map((tab) => tab.path)] },
];

const gutter = 'px-[clamp(16px,4vw,48px)]';

/**
 * Where the round + (Nueva sesión) shows on a phone (and, on a wider screen, the header's + Sesión only once she has
 * finished Bienvenida: before that Nueva sesión sends her back to it): not on the new-session form, which it would cover and lead back to,
 * nor on screens that are a form of their own (Cerrar mes, Rectificar, Ajustes, Bienvenida), where it would sit over
 * their buttons. A plain function of the address, so the hooks Shell calls never change from one page to the next.
 */
export const showsNewSessionButton = (pathname: string, onboarded: boolean): boolean =>
  onboarded &&
  !(prueba && matchPath('/blog/*', pathname)) &&
  !['/sesiones/nueva', '/facturas/cerrar/:month', '/facturas/:id/rectificar', '/ajustes/*', '/bienvenida'].some((pattern) => matchPath(pattern, pathname));

/** Pages she can open before finishing Bienvenida: the wizard itself, the help, and the Ajustes and Pacientes it links to. */
export const beforeOnboarding = (pathname: string): boolean => /^\/(bienvenida|ayuda|ajustes|pacientes)(\/|$)/.test(pathname);

/** Every signed-in page: sends her to Acceso when signed out and to Bienvenida until she has set the panel up. */
export function Shell() {
  const auth = useAuth();
  const store = useStatus();
  const { pathname, search } = useLocation();
  const onboarded = useData((d) => d.settings.onboarded);
  // Her own lock applies once her settings are here; before that no data shows.
  const lockMinutes = useData((d) => d.settings.security?.autoLockMinutes ?? null);
  const lock = !prueba && auth.phase === 'signedIn' && store.phase === 'ready' ? lockMinutes : null;
  const editing = prueba && matchPath('/blog/:id', pathname) && pathname !== '/blog/nueva';
  useIdleLock(lock);
  useNotices();

  if (auth.phase === 'signedOut') return <Navigate to={`/acceso?volver=${encodeURIComponent(pathname + search)}`} replace />;
  if (auth.phase === 'starting' || store.phase !== 'ready' || idleExpired(lock)) return <Waiting offline={store.sync === 'offline'} />;
  if (!onboarded && !beforeOnboarding(pathname)) return <Navigate to="/bienvenida" replace />;
  return (
    <div className="flex min-h-dvh flex-col">
      <header className={`flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-line bg-surface py-2.5 ${gutter}`}>
        <div className="flex flex-col items-start gap-0.5">
          <Link to="/hoy" className="flex items-center">
            <span className="inline-flex rounded-control bg-logo-bg px-2 py-1">
              <img src={logo} alt="Edén Psicología" width={104} className="h-auto" />
            </span>
          </Link>
          {/* On a phone under the logo, so the header keeps one row. */}
          <SyncState className="pl-2 md:hidden" />
        </div>
        <nav aria-label="Secciones" className="hidden flex-wrap items-center gap-0.5 sm:flex">
          {tabs.map((tab) => (
            <NavLink
              key={tab.path}
              to={tab.path}
              className={({ isActive }) =>
                `flex min-h-11 items-center px-3.5 ${
                  isActive ? 'border-b-2 border-accent-ink font-semibold text-ink' : 'rounded-lg text-ink-2 hover:bg-surface-2 hover:text-ink'
                }`
              }
            >
              {tab.label}
            </NavLink>
          ))}
        </nav>
        <div className="flex items-center gap-3">
          <SyncState className="max-md:hidden" />
          <ThemeToggle />
          {onboarded && (
            <Link
              to="/sesiones/nueva"
              className="hidden h-11 items-center gap-2 rounded-control bg-accent px-[18px] font-semibold text-on-accent hover:bg-accent-hover sm:inline-flex"
            >
              <Icon name="plus" size={18} strokeWidth={2} />
              Sesión
            </Link>
          )}
          <AccountMenu />
        </div>
      </header>

      <OfflineStrip />
      <UnremovedFilesBar />
      <NewVersionBar />
      <main className={`mx-auto flex w-full max-w-[1280px] flex-1 flex-col gap-6 pt-7 pb-[calc(160px+env(safe-area-inset-bottom))] sm:pb-12 ${gutter}`}>
        <Outlet />
      </main>

      {showsNewSessionButton(pathname, onboarded) && (
        <Link
          to="/sesiones/nueva"
          aria-label="Nueva sesión"
          className="fixed right-5 bottom-[calc(88px+env(safe-area-inset-bottom))] grid size-15 place-items-center rounded-full bg-accent text-on-accent shadow-lg hover:bg-accent-hover sm:hidden"
        >
          <Icon name="plus" size={26} strokeWidth={2.2} />
        </Link>
      )}
      {!editing && <PhoneTabs />}
    </div>
  );
}

/** What the header says about her changes; offline, how many wait for the connection ("short": the phone's header). */
export function syncText(sync: StoreStatus['sync'], pending: number, short = false): string {
  if (sync === 'saved') return 'Guardado';
  if (sync === 'saving') return 'Guardando…';
  if (short) return 'Sin conexión';
  if (pending === 0) return 'Sin conexión: lo que cambies se guardará al volver';
  return `Sin conexión: ${pending === 1 ? '1 cambio se guardará' : `${pending} cambios se guardarán`} al volver`;
}

/** Whether her changes have reached the server: a dot and a word on a phone (the strip below says the rest offline). */
function SyncState({ className }: { className: string }) {
  const { sync } = useStatus();
  const pending = usePending();
  return (
    <span role="status" className={`flex items-center gap-1.5 text-xs md:text-[13px] ${sync === 'offline' ? 'font-semibold text-warn-fg' : 'text-muted'} ${className}`}>
      <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${sync === 'saved' ? 'bg-ok-fg' : 'bg-warn-dot'}`} />
      <span className="md:hidden">{syncText(sync, pending, true)}</span>
      <span className="max-md:hidden">{syncText(sync, pending)}</span>
    </span>
  );
}

function OfflineStrip() {
  const { sync } = useStatus();
  const pending = usePending();
  if (sync !== 'offline') return null;
  return (
    <p role="status" className={`bg-warn-bg py-2 text-center text-[13px] font-semibold text-warn-fg md:hidden ${gutter}`}>
      {syncText(sync, pending)}
    </p>
  );
}

/** Documents of deleted patients that storage refused to remove (store: unremovedFiles), until a retry removes them. */
export function UnremovedFilesBar() {
  const { unremovedFiles } = useStatus();
  if (unremovedFiles.length === 0) return null;
  const whose = unremovedFiles.length === 1 ? 'un paciente borrado' : `${unremovedFiles.length} pacientes borrados`;
  return (
    <p role="status" className={`flex flex-wrap items-center justify-center gap-x-1.5 bg-warn-bg text-center text-[13px] font-semibold text-warn-fg ${gutter}`}>
      No se han podido eliminar los documentos de {whose} ·
      <button type="button" onClick={() => actions.retryFileRemovals()} className="min-h-11 px-1 font-semibold text-warn-fg underline underline-offset-2">
        Reintentar
      </button>
    </p>
  );
}

/** A build newer than the one this open page runs is deployed (version.ts): reloading gets it. */
function NewVersionBar() {
  const newer = useNewVersion();
  if (!newer) return null;
  return (
    <p role="status" className={`flex flex-wrap items-center justify-center gap-x-1.5 bg-warn-bg text-center text-[13px] font-semibold text-warn-fg ${gutter}`}>
      Hay una versión nueva ·
      <button type="button" onClick={() => window.location.reload()} className="min-h-11 px-1 font-semibold text-warn-fg underline underline-offset-2">
        Recargar
      </button>
    </p>
  );
}

/** Shows once what the store could not save (another device changed the same thing first). */
function useNotices() {
  const { notice } = useStatus();
  const toast = useToast();
  useEffect(() => {
    if (!notice) return;
    toast(notice);
    clearNotice();
  }, [notice, toast]);
}

/** Before her data is here: the logo, and a way to try again while the server is out of reach. */
function Waiting({ offline }: { offline: boolean }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-5 px-4">
      <span className="inline-flex rounded-[14px] bg-logo-bg px-4 py-2">
        <img src={logo} alt="Edén Psicología" width={160} className="h-auto" />
      </span>
      {offline ? (
        <>
          <p role="status" className="font-semibold text-ink-2">
            Sin conexión
          </p>
          <Button onClick={() => void reload()}>Reintentar</Button>
        </>
      ) : (
        <p role="status" className="text-sm text-muted">
          Cargando…
        </p>
      )}
    </main>
  );
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join('');

/** The avatar opens a small menu with who is signed in and Salir (a native popover: outside click and Escape close it). */
function AccountMenu() {
  const name = useData((d) => d.settings.profile?.name || d.settings.fiscal.name);
  const auth = useAuth();
  const email = auth.phase === 'signedIn' ? (auth.user.email ?? '') : '';
  const shown = name || email;
  return (
    <>
      <button
        type="button"
        popoverTarget="menu-cuenta"
        aria-label="Cuenta"
        title={shown}
        className="grid size-11 place-items-center rounded-full hover:bg-surface-2"
      >
        <span className="grid size-9 place-items-center rounded-full bg-accent text-[13px] font-semibold text-on-accent">{initials(name) || email.slice(0, 1).toUpperCase()}</span>
      </button>
      <div
        id="menu-cuenta"
        popover="auto"
        className="fixed inset-auto top-16 right-[clamp(16px,4vw,48px)] m-0 min-w-48 rounded-control border border-line bg-surface p-1 text-ink shadow-lg"
      >
        {shown && <p className="truncate px-3 pt-2 pb-1 text-sm text-muted">{shown}</p>}
        <button type="button" onClick={() => void signOut()} className="flex min-h-11 w-full items-center rounded-lg px-3 text-left hover:bg-surface-2">
          Salir
        </button>
      </div>
    </>
  );
}

function PhoneTabs() {
  const { pathname } = useLocation();
  const section = pathname.split('/')[1];
  return (
    <nav
      aria-label="Secciones"
      className="fixed inset-x-0 bottom-0 flex border-t border-line bg-surface px-2 pt-1.5 pb-[calc(10px+env(safe-area-inset-bottom))] sm:hidden"
    >
      {phoneTabs.map((tab) => {
        const current = tab.covers.includes(section);
        return (
          <Link
            key={tab.path}
            to={`/${tab.path}`}
            aria-current={current ? 'page' : undefined}
            className={`flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl text-xs ${
              current ? 'font-bold text-accent-ink' : 'font-semibold text-ink-2 hover:bg-surface-2 hover:text-ink'
            }`}
          >
            <Icon name={tab.icon} size={24} strokeWidth={1.9} />
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
