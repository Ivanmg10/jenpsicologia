import { formatIban } from '../domain/iban';
import { choiceLabel, inSentence } from '../domain/labels';
import type { Choice, Invoice, Patient, PaymentMethod, Session } from '../domain/types';

export interface InvoicePayment {
  /** Every session on it is paid; null for an invoice without sessions (the clinic's). */
  paid: boolean | null;
  /** How its paid sessions were paid, in first-seen order. */
  methods: PaymentMethod[];
}

/** Whether an invoice's sessions are paid, read from the sessions as they are now. */
export function invoicePayment(invoice: Invoice, sessions: ReadonlyMap<string, Session>): InvoicePayment {
  const ids = invoice.lines.flatMap((line) => (line.sessionId ? [line.sessionId] : []));
  if (ids.length === 0) return { paid: null, methods: [] };
  const payments = ids.map((id) => sessions.get(id)?.payment ?? null);
  return { paid: payments.every((p) => p !== null), methods: [...new Set(payments.filter((p) => p !== null))] };
}

/** "Transferencia", "Transferencia y Bizum", with her labels (`methods` is her list, Settings.paymentMethods). */
export const methodsText = (ids: PaymentMethod[], methods: readonly Choice[]): string =>
  new Intl.ListFormat('es-ES', { type: 'conjunction' }).format(ids.map((id) => choiceLabel(methods, id)));

/** The built-in methods that read as common words inside a sentence ("tarjeta"); Bizum and her own names keep how she wrote them. */
const lowerInSentence = new Set(['cash', 'transfer', 'card']);

/** The invoice's payment sentence in the two parts her template prints in two styles. */
export interface PaymentLine {
  /** "Pagado mediante" once every session on it is paid, else "Pago mediante". */
  lead: string;
  /** "tarjeta", "transferencia y bizum", "transferencia · IBAN ES91 …": her labels as they read inside a sentence. */
  how: string;
}

/**
 * The invoice's payment line: how its sessions were paid, else the patient's usual method. Her IBAN (as it was when the
 * invoice was issued) follows a transfer, and stands alone as "Pago mediante transferencia" when nothing says how it
 * will be paid.
 */
export function paymentLine(
  invoice: Invoice,
  sessions: ReadonlyMap<string, Session>,
  patients: ReadonlyMap<string, Patient>,
  methods: readonly Choice[],
): PaymentLine | null {
  const { paid, methods: used } = invoicePayment(invoice, sessions);
  const usual = invoice.patientId ? patients.get(invoice.patientId)?.defaultPayment : null;
  const shown: PaymentMethod[] = used.length ? used : usual ? [usual] : [];
  const { iban } = invoice.issuer;
  const withIban = !!iban && (shown.length === 0 || shown.includes('transfer'));
  const ids = shown.length ? shown : withIban ? ['transfer'] : [];
  if (ids.length === 0) return null;
  const how = new Intl.ListFormat('es-ES', { type: 'conjunction' }).format(ids.map((id) => (lowerInSentence.has(id) ? inSentence(choiceLabel(methods, id)) : choiceLabel(methods, id))));
  return { lead: paid ? 'Pagado mediante' : 'Pago mediante', how: withIban ? `${how} · IBAN ${formatIban(iban)}` : how };
}