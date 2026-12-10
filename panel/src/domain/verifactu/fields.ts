import type { IsoDate } from '../types';
import type { IDFactura, VerifactuRecord } from './types';

// Value formats the XSD fixes (SuministroInformacion.xsd, tikeV1.0) and the clock the records are stamped with.

/** Cents as ImporteSgn12.2Type: an optional minus, the integer part, a point and two decimals. */
export function importe(cents: number): string {
  const abs = Math.abs(cents);
  return `${cents < 0 ? '-' : ''}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}

/** 'YYYY-MM-DD' as the XSD's "fecha", dd-mm-aaaa. */
export const fechaAeat = (date: IsoDate): string => date.split('-').reverse().join('-');

/** A NIF as NIFType wants it: upper case, without the spaces, dots or hyphens people type. */
export const normalNif = (value: string): string => value.replace(/[\s.-]/g, '').toUpperCase();

const madrid = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Madrid',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});
const pad = (n: number) => String(n).padStart(2, '0');

/**
 * `now` on her clock with its offset, 'YYYY-MM-DDThh:mm:ss+01:00': FechaHoraHusoGenRegistro is "fecha, hora y huso
 * horario ... que está usando el sistema informático" (DR v1.0, sheet 2), and she works in Murcia (Europe/Madrid).
 */
export function madridDateTime(now: Date): string {
  const part = Object.fromEntries(madrid.formatToParts(now).map((p) => [p.type, p.value]));
  const wall = Date.UTC(+part.year, +part.month - 1, +part.day, +part.hour, +part.minute, +part.second);
  const offset = Math.round((wall - Math.floor(now.getTime() / 1000) * 1000) / 60_000);
  const sign = offset < 0 ? '-' : '+';
  const abs = Math.abs(offset);
  return `${part.year}-${part.month}-${part.day}T${part.hour}:${part.minute}:${part.second}${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}

/** Today on her calendar, 'YYYY-MM-DD'. */
export const madridDate = (now: Date): IsoDate => madridDateTime(now).slice(0, 10);

/** The invoice a record is about, in the shape a RegistroAnterior or a FacturasRectificadas entry needs. */
export function invoiceIdOf(record: VerifactuRecord): IDFactura {
  if (record.tipo === 'alta') return record.IDFactura;
  const id = record.IDFactura;
  return { IDEmisorFactura: id.IDEmisorFacturaAnulada, NumSerieFactura: id.NumSerieFacturaAnulada, FechaExpedicionFactura: id.FechaExpedicionFacturaAnulada };
}
