import { inMonth, isBillable, isReport } from './sessions';
import { choiceLabel, directOrigin, modalityLabel, originOf } from './labels';
import type { Choice, Month, PaymentMethod, Session } from './types';

export interface Tally {
  /** Sessions; informes are counted apart (`reports`), as they are no appointment. */
  count: number;
  reports: number;
  /** Sessions and informes. */
  cents: number;
}

export interface MonthTotals {
  /** Held, and informes (done from the start). */
  done: Tally;
  /** Still to come. */
  upcoming: Tally;
  /** Missed, billed or not. */
  noShows: Tally;
  /** Everything billable: held, still to come, and no-shows she bills. */
  expected: Tally;
  /** byMethod has an entry for every method that took money this month, whatever her list says now. */
  paid: Tally & { byMethod: Record<PaymentMethod, number> };
  /** Billable, no longer upcoming, and not paid yet. */
  pending: Tally;
}

export function monthTotals(sessions: Session[], month: Month): MonthTotals {
  const ofMonth = sessions.filter((session) => inMonth(session.date, month));
  const billable = ofMonth.filter(isBillable);
  // No prototype: method ids come from her own labels, and one like "constructor" must not read Object's.
  const byMethod: Record<PaymentMethod, number> = Object.create(null);
  for (const session of billable) if (session.payment) byMethod[session.payment] = (byMethod[session.payment] ?? 0) + session.priceCents;
  return {
    done: tally(ofMonth.filter((session) => session.status === 'done')),
    upcoming: tally(ofMonth.filter((session) => session.status === 'upcoming')),
    noShows: tally(ofMonth.filter((session) => session.status === 'noShow')),
    expected: tally(billable),
    paid: { ...tally(billable.filter((session) => session.payment !== null)), byMethod },
    pending: tally(billable.filter((session) => session.status !== 'upcoming' && session.payment === null)),
  };
}

/**
 * The rows of a by-method breakdown: her enabled methods in her order, every method that took money even if she has
 * switched it off since, and money under an id her list no longer has, at the end.
 */
export function methodRows(methods: readonly Choice[], byMethod: Record<PaymentMethod, number>): { id: PaymentMethod; label: string; cents: number }[] {
  const listed = methods.filter((m) => m.enabled || (byMethod[m.id] ?? 0) > 0).map((m) => m.id);
  const unknown = Object.keys(byMethod).filter((id) => byMethod[id] > 0 && !methods.some((m) => m.id === id));
  return [...listed, ...unknown].map((id) => ({ id, label: choiceLabel(methods, id), cents: byMethod[id] ?? 0 }));
}

export type KindRow = Tally & { id: string; label: string };

/** The kinds of billable entry, each billable session falling in exactly one (an informe or a charged no-show before its modality). */
const kinds = [
  { id: 'inPerson', label: modalityLabel.inPerson },
  { id: 'online', label: modalityLabel.online },
  { id: 'report', label: 'Informes' },
  { id: 'noShow', label: 'Ausencias cobradas' },
] as const;

const kindOf = (session: Session): (typeof kinds)[number]['id'] => (isReport(session) ? 'report' : session.status === 'noShow' ? 'noShow' : session.modality);

/**
 * What a month's billable entries were (`isBillable`, as `monthTotals`'s expected counts them for the Previsto or Total
 * tile; her invoices also leave out those billed before the panel, `toInvoice`): in-person
 * and online sessions, informes and the no-shows she charges, each once. `origins` too, in her order (one no longer in
 * her list at the end), when any of them was booked other than directly; null when all were.
 */
export function monthKinds(sessions: Session[], month: Month, origins: readonly Choice[]): { kinds: KindRow[]; origins: KindRow[] | null } {
  const billable = sessions.filter((session) => inMonth(session.date, month) && isBillable(session));
  const byOrigin = new Map<string, Session[]>();
  for (const session of billable) byOrigin.set(originOf(session), [...(byOrigin.get(originOf(session)) ?? []), session]);
  const ids = [...origins.map((o) => o.id).filter((id) => byOrigin.has(id)), ...[...byOrigin.keys()].filter((id) => !origins.some((o) => o.id === id))];
  return {
    kinds: kinds.map((kind) => ({ ...kind, ...tally(billable.filter((session) => kindOf(session) === kind.id)) })),
    origins: billable.every((session) => originOf(session) === directOrigin) ? null : ids.map((id) => ({ id, label: choiceLabel(origins, id), ...tally(byOrigin.get(id)!) })),
  };
}

/**
 * Whole percentages of `values` that make 100 (largest remainder: each share rounded down, the points left over going
 * to the largest remainders, the earlier first on a tie); all 0 when the values add up to nothing.
 */
export function percentShares(values: number[]): number[] {
  const total = values.reduce((sum, value) => sum + value, 0);
  if (total === 0) return values.map(() => 0);
  const exact = values.map((value) => (value * 100) / total);
  const shares = exact.map(Math.floor);
  const left = 100 - shares.reduce((sum, share) => sum + share, 0);
  const byRemainder = exact.map((value, i) => ({ i, rest: value - shares[i] })).sort((a, b) => b.rest - a.rest || a.i - b.i);
  for (const { i } of byRemainder.slice(0, left)) shares[i] += 1;
  return shares;
}

const tally = (sessions: Session[]): Tally => ({
  count: sessions.filter((session) => !isReport(session)).length,
  reports: sessions.filter(isReport).length,
  cents: sessions.reduce((total, session) => total + session.priceCents, 0),
});
