import { normalizeId } from '../idDocument';
import { lastDayOfMonth } from '../invoices';
import type { Invoice, InvoiceVerifactu, Settings, VerifactuProducer } from '../types';
import { fechaAeat, importe, madridDate, madridDateTime, normalNif } from './fields';
import { chainAfter, huella } from './huella';
import { verifactuQrUrl } from './qr';
import { faltanText, producerGaps, sistemaInformatico } from './sistema';
import type { Destinatario, IDFactura, ImporteRectificacion, RegistroAlta, RegistroAnulacion, Unhashed, VerifactuRecord, VerifactuState } from './types';

// Builds and chains the registro de facturación of each issued invoice. Field rules: "Diseño de registros" v1.0
// (DsRegistroVeriFactu.xlsx, 28/10/2024) and "Validaciones" v1.2.2 (08/04/2026), section 3.1.3.

/** Something in an invoice the AEAT would reject its record for, so it must not be issued. */
export type VerifactuProblem =
  | { kind: 'futureDate'; number: string; date: string }
  | { kind: 'numberCharacters'; number: string }
  | { kind: 'issuerNif'; nif: string }
  | { kind: 'producer'; gaps: string[] };

export function problemText(problem: VerifactuProblem): string {
  switch (problem.kind) {
    case 'futureDate':
      return `La factura ${problem.number} tiene fecha ${problem.date.split('-').reverse().join('/')}: Hacienda no admite fechas posteriores a hoy.`;
    case 'numberCharacters':
      return `El número ${problem.number} lleva caracteres que Hacienda no admite (acentos, ñ, comillas, <, > o =).`;
    case 'issuerNif':
      return `Tu NIF «${problem.nif}» no es válido para Hacienda: revisa Ajustes, Facturación.`;
    case 'producer':
      return `Para enviar a Hacienda ${faltanText(problem.gaps)} del productor del sistema: complétalo en Ajustes, VeriFactu.`;
  }
}

export class VerifactuError extends Error {
  constructor(readonly problems: VerifactuProblem[]) {
    super(problems.map(problemText).join(' '));
    this.name = 'VerifactuError';
  }
}

// Validaciones 3.1.3.1: printable ASCII (32 to 126) without " ' < > =, and TextoIDFacturaType's 1 to 60 characters.
const validNumber = (value: string) => /^[ !#-&(-;?-~]{1,60}$/.test(value);

/**
 * What would get these invoices' records rejected (Validaciones 3.1.3.1): a date after today, characters the number may
 * not carry, and, for records that are or will be sent, an issuer NIF that is not 9 characters (NIFType). Test mode
 * accepts the sample data's placeholder NIF. Sending (production) also needs the producer every record names
 * (SistemaInformatico: its name and NIF, Validaciones 3.1.5) and its declaración responsable complete.
 */
export function verifactuProblems(invoices: Invoice[], mode: VerifactuState['mode'], now: Date, producer: VerifactuProducer | undefined): VerifactuProblem[] {
  const today = madridDate(now);
  const problems: VerifactuProblem[] = [];
  for (const { number, date } of invoices) {
    if (date > today) problems.push({ kind: 'futureDate', number, date });
    if (!validNumber(number)) problems.push({ kind: 'numberCharacters', number });
  }
  if (mode !== 'test') {
    for (const nif of new Set(invoices.map((invoice) => invoice.issuer.taxId))) {
      if (normalNif(nif).length !== 9) problems.push({ kind: 'issuerNif', nif });
    }
  }
  const gaps = producerGaps(producer);
  if (mode === 'production' && gaps.length) problems.push({ kind: 'producer', gaps });
  return problems;
}

/**
 * The person billed. A document other than a Spanish NIF goes in IDOtro with its country and kind (domain/idDocument.ts
 * checks them as Validaciones 3.1.3.13 does); a Spanish one in NIF, and one typed with no kind that is not 9 characters
 * (an invoice from before foreign documents) as "otro documento probatorio" without a country.
 */
const destinatario = (billTo: Invoice['billTo']): Destinatario => {
  const { foreignId } = billTo;
  if (foreignId) return { NombreRazon: billTo.name, IDOtro: { CodigoPais: foreignId.country, IDType: foreignId.type, ID: normalizeId(billTo.taxId, foreignId) } };
  const id = normalNif(billTo.taxId);
  return /^[0-9A-Z]{9}$/.test(id) ? { NombreRazon: billTo.name, NIF: id } : { NombreRazon: billTo.name, IDOtro: { IDType: '06', ID: billTo.taxId.trim() } };
};

/**
 * FechaOperacion, "Fecha en la que se ha realizado la operación siempre que sea diferente a la fecha de expedición"
 * (Diseño de registros v1.0, sheet RegistroAlta): absent when it is the issue date. Each invoice bills a calendar month,
 * whose operation date is that month's last day: "Se consignará el último día del mes natural en que se hayan efectuado
 * las operaciones que documenta la factura recapitulativa" (AEAT, Preguntas frecuentes, Registro, cuestiones comunes:
 * https://sede.agenciatributaria.gob.es/Sede/impuestos-tasas/iva/iva-libros-registro-iva-traves-aeat/preguntas-frecuentes/2-registro-cuestiones-comunes.html).
 * A rectificativa keeps its original's month. A month closed early, before its last day (closeOpensOn: every session
 * in it already held), takes its last session's day instead: the operation date may not be after the issue date nor
 * after today with ClaveRegimen 01 (Validaciones v1.2.2, sections 3.1.3.1 and 7).
 */
function fechaOperacion(invoice: Invoice): Pick<RegistroAlta, 'FechaOperacion'> {
  const lastDay = lastDayOfMonth(invoice.month);
  const lastSession = invoice.lines.reduce((latest, line) => (line.date && line.date > latest ? line.date : latest), '');
  const done = invoice.date >= lastDay ? lastDay : lastSession || invoice.date;
  return done === invoice.date ? {} : { FechaOperacion: fechaAeat(done) };
}

/** DescripcionOperacion (Alfanumérico 500): what the invoice is for, from its own lines. */
const descripcion = (invoice: Invoice) => [...new Set(invoice.lines.map((line) => line.description))].join('; ').slice(0, 500);

/** The latest registro de alta of an invoice number in the chain (one taxpayer per system: TipoUsoPosibleMultiOT N). */
const altaOf = (records: VerifactuRecord[], number: string): RegistroAlta | undefined =>
  records.filter((r): r is RegistroAlta => r.tipo === 'alta' && r.IDFactura.NumSerieFactura === number).at(-1);

/**
 * A corrective invoice replaces the one it corrects (TipoRectificativa S, lista L3) with the R type of its cause (lista
 * L2). FacturasRectificadas names the corrected invoice as its own record did, or from the rectification when it was
 * issued before this system recorded; ImporteRectificacion, mandatory with S (Validaciones 3.1.3.3), is what it declared.
 */
function rectificacion(invoice: Invoice, records: VerifactuRecord[], emisor: string): Pick<RegistroAlta, 'TipoFactura' | 'TipoRectificativa' | 'FacturasRectificadas' | 'ImporteRectificacion'> {
  const rectification = invoice.rectification;
  if (!rectification) {
    if (invoice.corrects) throw new Error(`La factura ${invoice.number} rectifica la ${invoice.corrects} sin su causa ni sus importes: no se puede registrar.`);
    return { TipoFactura: 'F1' };
  }
  const { corrected } = rectification;
  const id: IDFactura = altaOf(records, corrected.number)?.IDFactura ?? {
    IDEmisorFactura: emisor,
    NumSerieFactura: corrected.number,
    FechaExpedicionFactura: fechaAeat(corrected.date),
  };
  const replaced: ImporteRectificacion = { BaseRectificada: importe(corrected.baseCents), CuotaRectificada: importe(corrected.taxCents) };
  return { TipoFactura: rectification.type, TipoRectificativa: 'S', FacturasRectificadas: [id], ImporteRectificacion: replaced };
}

function altaFor(invoice: Invoice, records: VerifactuRecord[], generatedAt: string, producer: VerifactuProducer | undefined): Unhashed<RegistroAlta> {
  const emisor = normalNif(invoice.issuer.taxId);
  const id: IDFactura = { IDEmisorFactura: emisor, NumSerieFactura: invoice.number, FechaExpedicionFactura: fechaAeat(invoice.date) };
  // The invoice's total before any IRPF retention: "la retención a cuenta del IRPF o IS que vaya en factura, no se incluirá
  // en el registro de facturación" (AEAT, "Aclaraciones a dudas de los desarrolladores" v1.3, section 20, "Concepto
  // 'Importe total'", https://sede.agenciatributaria.gob.es/static_files/AEAT_Desarrolladores/EEDD/IVA/VERI-FACTU/FAQs-Desarrolladores.pdf),
  // and Validaciones 3.1.3 no. 17 wants it equal to the desglose's base plus tax. So a clinic invoice of 1.800 € with 270 €
  // withheld records 1800.00 here and as its exempt base.
  const total = importe(invoice.totalCents);
  return {
    tipo: 'alta',
    IDVersion: '1.0',
    IDFactura: id,
    NombreRazonEmisor: invoice.issuer.name,
    ...rectificacion(invoice, records, emisor),
    ...fechaOperacion(invoice),
    DescripcionOperacion: descripcion(invoice),
    // F1 and R4 need at least one recipient (Validaciones 3.1.3.13).
    Destinatarios: [destinatario(invoice.billTo)],
    // Exempt: no TipoImpositivo or CuotaRepercutida may be given (Validaciones 3.1.3.15.5), so the tax is 0.00.
    Desglose: [{ Impuesto: '01', ClaveRegimen: '01', OperacionExenta: 'E1', BaseImponibleOimporteNoSujeto: total }],
    CuotaTotal: importe(0),
    ImporteTotal: total,
    Encadenamiento: chainAfter(records.at(-1)),
    SistemaInformatico: sistemaInformatico(records, emisor, producer),
    FechaHoraHusoGenRegistro: generatedAt,
    TipoHuella: '01',
  };
}

/**
 * Registers newly issued invoices in order: builds each one's registro de alta, chained to the record before it, and
 * returns the invoices with their fingerprint and QR URL plus the advanced chain. Deterministic for a given `now`.
 * Throws VerifactuError, registering nothing, when a record would be rejected. Of the settings only the system's
 * producer is read: each invoice carries the issuer details it was issued with.
 */
export async function registerInvoices(
  state: VerifactuState,
  invoices: Invoice[],
  settings: Pick<Settings, 'verifactuProducer'>,
  now: Date,
): Promise<{ invoices: Invoice[]; state: VerifactuState }> {
  const producer = settings.verifactuProducer;
  const problems = verifactuProblems(invoices, state.mode, now, producer);
  if (problems.length) throw new VerifactuError(problems);
  const generatedAt = madridDateTime(now);
  const records = [...state.records];
  const registered: Invoice[] = [];
  for (const invoice of invoices) {
    const draft = altaFor(invoice, records, generatedAt, producer);
    const record: RegistroAlta = { ...draft, Huella: await huella(draft) };
    records.push(record);
    registered.push({ ...invoice, verifactu: stamp(record, state.mode, generatedAt) });
  }
  return { invoices: registered, state: { ...state, records, lastHash: records.at(-1)?.Huella ?? state.lastHash } };
}

/** What the invoice keeps of its record: the QR URL only once records are sent, so no other mode can print one. */
function stamp(record: RegistroAlta, mode: VerifactuState['mode'], generatedAt: string): InvoiceVerifactu {
  const base = { hash: record.Huella, generatedAt };
  if (mode === 'production') return { ...base, status: 'pending', qrUrl: verifactuQrUrl(record.IDFactura, record.ImporteTotal, 'production') };
  return { ...base, status: mode === 'test' ? 'test' : 'recorded' };
}

/** Appends the registro de anulación of an invoice registered earlier, chained like any other record. */
export async function registerAnnulment(state: VerifactuState, number: string, now: Date, producer: VerifactuProducer | undefined): Promise<VerifactuState> {
  const alta = altaOf(state.records, number);
  if (!alta) throw new Error(`La factura ${number} no tiene registro que anular.`);
  const id = alta.IDFactura;
  const draft: Unhashed<RegistroAnulacion> = {
    tipo: 'anulacion',
    IDVersion: '1.0',
    IDFactura: { IDEmisorFacturaAnulada: id.IDEmisorFactura, NumSerieFacturaAnulada: id.NumSerieFactura, FechaExpedicionFacturaAnulada: id.FechaExpedicionFactura },
    Encadenamiento: chainAfter(state.records.at(-1)),
    SistemaInformatico: sistemaInformatico(state.records, id.IDEmisorFactura, producer),
    FechaHoraHusoGenRegistro: madridDateTime(now),
    TipoHuella: '01',
  };
  const record: RegistroAnulacion = { ...draft, Huella: await huella(draft) };
  return { ...state, records: [...state.records, record], lastHash: record.Huella };
}
