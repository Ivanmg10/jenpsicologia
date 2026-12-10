import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { modalityLabel, originLabel, originOf, paymentLabel } from '../../domain/labels';
import type { Patient, PatientStatus, SessionSource, SessionStatus } from '../../domain/types';
import { verifyChain } from '../../domain/verifactu';
import type { AppData } from '../../store';
import type { StoredDocument } from '../../store/files';

// "Descargar todo" and "Importar copia": a ZIP with all her data as JSON (what an import reads), two CSVs she can open
// in a spreadsheet and the documents of every patient's file under documentos/<patient>/. Built from and read into the
// live data in the browser; an import reads the JSON only, so documents are never uploaded again.

const statusLabel: Record<SessionStatus, string> = { done: 'Hecha', upcoming: 'Próxima', noShow: 'No acude' };
const csvStatus: Record<PatientStatus, string> = { active: 'Activo', followUp: 'Seguimiento', ended: 'Fin tratamiento' };
const sourceLabel: Record<SessionSource, string> = { panel: 'Panel', googleCalendar: 'Google Calendar', notion: 'Notion' };

type Cell = string | number | null | undefined;

/** A CSV as Spanish spreadsheets open it: semicolons, decimal commas, and a BOM so accents survive. */
export function toCsv(rows: Cell[][]): string {
  const cell = (value: Cell) => {
    const text = value == null ? '' : String(value);
    return /[";\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  return `\uFEFF${rows.map((row) => row.map(cell).join(';')).join('\r\n')}\r\n`;
}

const amount = (cents: number) => (cents / 100).toFixed(2).replace('.', ',');

export function patientsCsv({ patients, settings }: AppData): string {
  return toCsv([
    ['Número', 'Nombre', 'Estado', 'DNI', 'Modalidad', 'Precio', 'Forma de pago', 'Desde', 'Teléfono', 'Email', 'Dirección', 'Tutor', 'DNI tutor'],
    ...patients.map((p) => [
      p.number,
      p.name,
      csvStatus[p.status],
      p.dni,
      modalityLabel[p.modality],
      amount(p.priceCents),
      p.defaultPayment && paymentLabel(settings, p.defaultPayment),
      p.since,
      p.phone,
      p.email,
      p.address,
      p.tutor?.name,
      p.tutor?.dni,
    ]),
  ]);
}

export function sessionsCsv({ sessions, patients, settings }: AppData): string {
  const names = new Map(patients.map((p) => [p.id, p.name]));
  return toCsv([
    ['Fecha', 'Hora', 'Paciente', 'Tipo', 'Modalidad', 'Precio', 'Estado', 'Cobro', 'Origen', 'Registrada en', 'Nota'],
    ...[...sessions]
      .sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time))
      .map((s) => [
        s.date,
        s.time,
        names.get(s.patientId) ?? s.patientId,
        s.kind === 'report' ? 'Informe' : 'Sesión',
        modalityLabel[s.modality],
        amount(s.priceCents),
        statusLabel[s.status],
        s.payment && paymentLabel(settings, s.payment),
        originLabel(settings, originOf(s)),
        sourceLabel[s.source],
        s.note,
      ]),
  ]);
}

/** A name a ZIP folder or file may take on any system: no slashes or characters Windows refuses. */
const pathPart = (text: string): string => text.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-').trim() || 'sin nombre';

/** "nombre (2).pdf" for the second of two equal names in one folder. */
function unique(taken: Set<string>, name: string): string {
  const dot = name.lastIndexOf('.');
  const [stem, extension] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ''];
  let candidate = name;
  for (let n = 2; taken.has(candidate.toLowerCase()); n++) candidate = `${stem} (${n})${extension}`;
  taken.add(candidate.toLowerCase());
  return candidate;
}

/**
 * Where each document goes in the ZIP: documentos/<patient name>/<its name>. Two patients with one name get their number
 * after it; a folder whose patient is gone (deleted while offline, before the documents went) keeps its id.
 */
export function documentPaths(patients: Patient[], documents: Pick<StoredDocument, 'patientId' | 'name'>[]): string[] {
  const names = new Map(patients.map((p) => [p.id, p]));
  const shared = new Set(patients.filter((p, _, all) => all.some((q) => q.id !== p.id && q.name.trim() === p.name.trim())).map((p) => p.id));
  const folder = (id: string) => {
    const patient = names.get(id);
    if (!patient) return pathPart(`Sin ficha ${id}`);
    return pathPart(shared.has(id) ? `${patient.name} (${patient.number})` : patient.name);
  };
  const taken = new Map<string, Set<string>>();
  return documents.map((d) => {
    const dir = folder(d.patientId);
    if (!taken.has(dir)) taken.set(dir, new Set());
    return `documentos/${dir}/${unique(taken.get(dir)!, pathPart(d.name))}`;
  });
}

export function backupZip(data: AppData, today: string, documents: StoredDocument[] = []): { name: string; bytes: Uint8Array } {
  const base = `eden-copia-${today}`;
  const paths = documentPaths(data.patients, documents);
  const bytes = zipSync({
    [`${base}.json`]: strToU8(JSON.stringify(data, null, 2)),
    'pacientes.csv': strToU8(patientsCsv(data)),
    'sesiones.csv': strToU8(sessionsCsv(data)),
    // PDFs and photos are compressed already: stored as they are.
    ...Object.fromEntries(documents.map((d, i) => [paths[i], [d.bytes, { level: 0 }] as const])),
  });
  return { name: `${base}.zip`, bytes };
}

const notBackup = 'No es una copia del panel';
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** The data in a downloaded copy (the ZIP, or the JSON inside it); throws with a message she can read. */
export function readBackup(bytes: Uint8Array): AppData {
  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b;
  let text = strFromU8(bytes);
  if (isZip) {
    // The copy's JSON sits at the top of the ZIP; documents are left compressed, unread.
    const files = unzipSync(bytes, { filter: (entry) => !entry.name.includes('/') && entry.name.endsWith('.json') });
    const json = Object.keys(files)[0];
    if (!json) throw new Error(notBackup);
    text = strFromU8(files[json]);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error(notBackup);
  }
  const ok =
    isRecord(parsed) &&
    parsed.version === 1 &&
    Array.isArray(parsed.patients) &&
    Array.isArray(parsed.sessions) &&
    Array.isArray(parsed.invoices) &&
    isRecord(parsed.settings) &&
    isRecord(parsed.settings.fiscal) &&
    isRecord(parsed.settings.numbering) &&
    isRecord(parsed.verifactu) &&
    isRecord(parsed.ui);
  if (!ok) throw new Error(notBackup);
  return parsed as unknown as AppData;
}

/**
 * Why a copy cannot be imported, or null. Issued invoices are kept for good, so a copy brings them in only with their
 * whole VeriFactu chain: every invoice with its registro de alta, every fingerprint and link intact. (The test version's
 * copies fail here: their sample history was never registered.)
 */
export async function backupProblem(copy: AppData): Promise<string | null> {
  const registered = new Set(copy.verifactu.records.flatMap((record) => (record.tipo === 'alta' ? [record.IDFactura.NumSerieFactura] : [])));
  if (copy.invoices.some((invoice) => !registered.has(invoice.number))) return 'La copia tiene facturas sin registro VeriFactu: no se puede importar.';
  if (!(await verifyChain(copy.verifactu)).ok) return 'El registro VeriFactu de la copia está dañado: no se puede importar.';
  return null;
}
