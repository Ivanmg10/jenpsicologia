import { useId, useState } from 'react';
import type { ConnectorStatus, Provider } from '../../supabase/functions/_shared/contract';
import { Button, Chip, useToast } from '../ui';
import { callFunction } from './client';
import { problem, syncLine } from './messages';
import { refreshConnectors, startConnect } from './status';

// Pieces both connection screens share.

export function ConnectionState({ status, available }: { status: ConnectorStatus | null; available: boolean }) {
  if (!available) return <Chip>Sin servidor</Chip>;
  if (!status) return <Chip>Sin conectar</Chip>;
  if (status.broken) return <Chip tone="warn">Conecta otra vez</Chip>;
  return <Chip tone="ok">Conectado</Chip>;
}

export function SyncStatus({ status }: { status: ConnectorStatus }) {
  const line = syncLine(status);
  return (
    <p aria-live="polite" className={`text-sm ${line.tone === 'warn' ? 'font-semibold text-warn-fg' : 'text-ink-2'}`}>
      {line.text}
    </p>
  );
}

/** Sends her to the provider's consent page; she comes back to this screen. */
export function ConnectButton({ provider, again, disabled }: { provider: Provider; again: boolean; disabled: boolean }) {
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  return (
    <Button
      variant="primary"
      disabled={disabled || busy}
      onClick={() => {
        setBusy(true);
        startConnect(provider).catch((error) => {
          toast(problem(error));
          setBusy(false);
        });
      }}
    >
      {busy ? 'Abriendo…' : again ? 'Conectar otra vez' : 'Conectar'}
    </Button>
  );
}

/** Desconectar asks inline first: the provider forgets the panel, and what it already sent stays there. */
export function Disconnect({ provider, name }: { provider: Provider; name: string }) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const id = useId();
  if (!asking) {
    return (
      <Button variant="ghost" onClick={() => setAsking(true)}>
        Desconectar
      </Button>
    );
  }
  return (
    <div role="group" aria-labelledby={id} className="flex flex-wrap items-center gap-2 rounded-control bg-surface-2 px-3 py-2">
      <span id={id} className="text-ink">
        ¿Desconectar {name}? Lo ya enviado se queda allí.
      </span>
      <Button
        autoFocus
        disabled={busy}
        onClick={() => {
          setBusy(true);
          callFunction(`${provider}-disconnect`)
            .then(() => refreshConnectors())
            .then(() => toast(`${name} desconectado`))
            .catch((error) => toast(problem(error)))
            .finally(() => {
              setBusy(false);
              setAsking(false);
            });
        }}
      >
        Desconectar
      </Button>
      <Button variant="ghost" onClick={() => setAsking(false)}>
        Cancelar
      </Button>
    </div>
  );
}
