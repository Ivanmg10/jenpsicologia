import { useEffect, useState } from 'react';
import { Icon } from '../../../Icon';
import { Button, Chip } from '../../../ui';
import { SectionCard } from '../form';

/** Chrome's install offer (not in the DOM typings): prompt() shows the dialog, userChoice says what she chose. */
interface InstallPrompt extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

declare global {
  interface Window {
    /** Kept by index.html when the offer arrives before the app has loaded. */
    edenInstall?: InstallPrompt;
  }
}

const standalone = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/** Ajustes > App en el móvil: one tap on Android, two steps on iPhone, nothing to do once installed. */
export function AppMovil() {
  const [offer, setOffer] = useState<InstallPrompt | null>(() => window.edenInstall ?? null);
  const [installed, setInstalled] = useState(standalone);

  useEffect(() => {
    const onOffer = (event: Event) => {
      event.preventDefault();
      setOffer(event as InstallPrompt);
    };
    const onInstalled = () => setInstalled(true);
    window.addEventListener('beforeinstallprompt', onOffer);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onOffer);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const install = async () => {
    if (!offer) return;
    await offer.prompt();
    const { outcome } = await offer.userChoice;
    // The offer works once; Chrome sends a new one if she said no.
    window.edenInstall = undefined;
    setOffer(null);
    if (outcome === 'accepted') setInstalled(true);
  };

  return (
    <SectionCard id="app" title="App en el móvil">
      {installed ? (
        <span className="flex items-center gap-2">
          <Chip tone="ok">
            <Icon name="check" size={14} />
            Ya instalada
          </Chip>
        </span>
      ) : offer ? (
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="primary" onClick={install}>
            <Icon name="download" />
            Instalar
          </Button>
          <span className="text-sm text-ink-2">Se abre como una app, con su icono.</span>
        </div>
      ) : isApple() ? (
        <AppleSteps />
      ) : (
        <div className="flex flex-col gap-4">
          <p className="text-ink-2">Abre el panel en tu móvil:</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1 rounded-control bg-surface-2 p-4">
              <span className="font-semibold text-ink">Android (Chrome)</span>
              <span className="text-sm text-ink-2">Menú ⋮, Instalar aplicación</span>
            </div>
            <div className="flex flex-col gap-1 rounded-control bg-surface-2 p-4">
              <span className="font-semibold text-ink">iPhone (Safari)</span>
              <span className="text-sm text-ink-2">Compartir, Añadir a pantalla de inicio</span>
            </div>
          </div>
        </div>
      )}
    </SectionCard>
  );
}

function AppleSteps() {
  const step = 'flex items-center gap-3 rounded-control bg-surface-2 p-4 text-ink';
  const number = 'grid size-8 shrink-0 place-items-center rounded-full bg-accent text-sm font-semibold text-on-accent';
  return (
    <ol className="flex flex-col gap-3">
      <li className={step}>
        <span className={number}>1</span>
        <span className="flex items-center gap-2">
          Toca Compartir
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 3v12M8 7l4-4 4 4M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1" />
          </svg>
        </span>
      </li>
      <li className={step}>
        <span className={number}>2</span>
        <span>Añadir a pantalla de inicio</span>
      </li>
    </ol>
  );
}
