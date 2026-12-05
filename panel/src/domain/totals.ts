import { inMonth, isBillable, isReport } from './sessions';
import { choiceLabel } from './labels';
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

const tally = (sessions: Session[]): Tally => ({
  count: sessions.filter((session) => !isReport(session)).length,
  reports: sessions.filter(isReport).length,
  cents: sessions.reduce((total, session) => total + session.priceCents, 0),
});
