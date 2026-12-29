import type { ConnectOutcome, ConnectorStatus, ReviewReason } from '../../supabase/functions/_shared/contract';
import { ConnectorError } from './client';

// What the connection screens say, in Spanish, short.

export const connectOutcome: Record<ConnectOutcome, string> = {
  conectado: 'Conectado',
  cancelado: 'Conexión cancelada',
  permisos: 'Falta un permiso: conecta otra vez y marca todas las casillas',
  caducado: 'Tardó demasiado: conecta otra vez',
  error: 'No se pudo conectar. Inténtalo otra vez',
};

const problems: Record<string, string> = {
  ...(import.meta.env.VITE_PRUEBA === '1' && { prueba: 'En esta prueba no se puede conectar' }),
  offline: 'Sin servidor',
  network: 'Sin conexión a internet',
  auth: 'Vuelve a entrar en el panel',
  reconnect: 'Conecta otra vez',
  not_connected: 'Sin conectar',
  config: 'Falta configurar la conexión en el servidor',
  settings: 'Revisa Ajustes > Sesiones y horario',
  mapping: 'Revisa las columnas',
  relation: 'La columna de paciente no apunta a la base de Pacientes',
  provider: 'El servicio no responde. Inténtalo en un rato',
};

/** One line for a failed call. */
export const problem = (error: unknown): string => (error instanceof ConnectorError && problems[error.code]) || 'Algo falló. Inténtalo otra vez';

export const reviewReason: Record<ReviewReason, string> = {
  noName: 'Sin nombre',
  noDate: 'Sin fecha',
  noPatient: 'Sin paciente',
  unknownPatient: 'Su paciente no está en Pacientes',
  unknownModality: 'El tipo no dice online ni presencial',
  unknownPayment: 'Forma de pago sin equivalente',
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function when(iso: string, now: Date): string {
  const at = new Date(iso);
  const time = at.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  return at.toDateString() === now.toDateString() ? `hoy, ${time}` : `${at.toLocaleDateString('es-ES', { day: 'numeric', month: 'numeric' })}, ${time}`;
}

/** How the connection's sync stands, in one line. */
export function syncLine(status: ConnectorStatus, now = new Date()): { text: string; tone: 'ok' | 'warn' | 'neutral' } {
  if (status.broken) return { text: 'Conecta otra vez para seguir enviando', tone: 'warn' };
  if (status.failing > 0) return { text: `${plural(status.failing, 'cambio sin enviar', 'cambios sin enviar')} · se reintenta solo`, tone: 'warn' };
  if (status.pending > 0) return { text: `Enviando ${plural(status.pending, 'cambio', 'cambios')}…`, tone: 'neutral' };
  if (status.last_sync_at) return { text: `Al día · ${when(status.last_sync_at, now)}`, tone: 'ok' };
  return { text: 'Al día', tone: 'ok' };
}

/** "Importados 12 pacientes y 214 sesiones · 0 duplicados · 2 para revisar". */
export const importLine = (r: { patients: number; sessions: number; duplicates: number; review: number }): string =>
  `Importados ${plural(r.patients, 'paciente', 'pacientes')} y ${plural(r.sessions, 'sesión', 'sesiones')} · ${plural(r.duplicates, 'duplicado', 'duplicados')} · ${r.review} para revisar`;
