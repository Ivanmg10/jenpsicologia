import { builtInPaymentMethods, paymentMethodsIn } from '../../supabase/functions/_shared/contract';
import type { Choice, Modality, Origin, PaymentMethod, Session, Settings } from './types';

// Spanish (Spain) names shown on screens and printed on invoices. Payment methods and origins are hers to rename,
// switch off, add and reorder (Ajustes > Cobros y origen); these are the ones she starts with.
export const modalityLabel: Record<Modality, string> = { online: 'Online', inPerson: 'Presencial' };

// The built-in payment methods, and how her list is read from settings, live in the connectors' contract: the Notion
// functions read and write the same list.
export { builtInPaymentMethods };

/** A session without an origin was booked directly. */
export const directOrigin: Origin = 'direct';

export const builtInOrigins: readonly Choice[] = [
  { id: directOrigin, label: 'Directa', enabled: true },
  { id: 'doctoralia', label: 'Doctoralia', enabled: true },
];

export const paymentMethodsOf: (settings: Pick<Settings, 'paymentMethods'>) => readonly Choice[] = paymentMethodsIn;
export const originsOf = (settings: Pick<Settings, 'origins'>): readonly Choice[] => settings.origins ?? builtInOrigins;
export const originOf = (session: Pick<Session, 'origin'>): Origin => session.origin ?? directOrigin;

/**
 * The enabled entries in her order, plus `keep` (the value a record already has) when it is switched off, so a form
 * never loses what was chosen before.
 */
export const enabledChoices = (list: readonly Choice[], keep?: string | null): Choice[] =>
  list.filter((choice) => choice.enabled || choice.id === keep);

/** Her label for an id; a built-in's own label, or the id itself, for one no longer in her list. */
export function choiceLabel(list: readonly Choice[], id: string): string {
  return list.find((c) => c.id === id)?.label ?? [...builtInPaymentMethods, ...builtInOrigins].find((c) => c.id === id)?.label ?? id;
}

export const paymentLabel = (settings: Pick<Settings, 'paymentMethods'>, method: PaymentMethod): string => choiceLabel(paymentMethodsOf(settings), method);
export const originLabel = (settings: Pick<Settings, 'origins'>, origin: Origin): string => choiceLabel(originsOf(settings), origin);

/** Built-ins carry meaning (a transfer prints her IBAN, Directa is the default origin), so they are renamed, never deleted. */
export const isBuiltIn = (id: string): boolean => [...builtInPaymentMethods, ...builtInOrigins].some((c) => c.id === id);

/** Methods that data names (a session's payment, a patient's usual one, the default): they can be switched off, not deleted. */
export function usedPaymentMethods(sessions: Pick<Session, 'payment'>[], patients: { defaultPayment: PaymentMethod | null }[], settings: Pick<Settings, 'defaultPayment'>): Set<PaymentMethod> {
  const used = [...sessions.map((s) => s.payment), ...patients.map((p) => p.defaultPayment), settings.defaultPayment];
  return new Set(used.filter((m): m is PaymentMethod => !!m));
}

export const usedOrigins = (sessions: Pick<Session, 'origin'>[]): Set<Origin> => new Set(sessions.map(originOf));

/** A new entry with an id made from its label, unique in the list. */
export function addChoice(list: readonly Choice[], label: string): Choice[] {
  const base =
    label
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'otro';
  const taken = new Set([...list.map((c) => c.id), ...builtInPaymentMethods.map((c) => c.id), ...builtInOrigins.map((c) => c.id)]);
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
  return [...list, { id, label: label.trim(), enabled: true }];
}

/** The list with the entry at `index` moved by `by` places (clamped to the ends). */
export function moveChoice(list: readonly Choice[], index: number, by: number): Choice[] {
  const to = Math.min(list.length - 1, Math.max(0, index + by));
  const next = [...list];
  const [moved] = next.splice(index, 1);
  next.splice(to, 0, moved);
  return next;
}

/** "Tarjeta" as "tarjeta" inside a sentence; a name with capitals inside (PayPal, TPV) stays as she wrote it. */
export const inSentence = (label: string): string => (/^\p{Lu}[^\p{Lu}]*$/u.test(label) ? label.charAt(0).toLowerCase() + label.slice(1) : label);
