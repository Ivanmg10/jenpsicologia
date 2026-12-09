import { monthTotals } from '../../domain/totals';
import type { Month, Session } from '../../domain/types';

/** The year chart's bars: each month of `year`, what was paid and what is expected in all. */
export const yearSeries = (sessions: Session[], year: string): { month: Month; paid: number; expected: number }[] =>
  Array.from({ length: 12 }, (_, i) => {
    const month = `${year}-${String(i + 1).padStart(2, '0')}`;
    const t = monthTotals(sessions, month);
    return { month, paid: t.paid.cents, expected: t.expected.cents };
  });

/** The page's query once `month` is picked (a bar, the arrows or the month field): that month, and its year in the chart. */
export function withMonth(params: URLSearchParams, month: Month): URLSearchParams {
  const next = new URLSearchParams(params);
  next.set('mes', month);
  next.set('anio', month.slice(0, 4));
  return next;
}

/** Gridlines for a bar chart in cents: a round step (1, 2, 2.5 or 5 times a power of ten euros), about five of them. */
export function axisTicks(peakCents: number): number[] {
  const raw = Math.max(peakCents / 5, 10_000);
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((f) => f * power).find((s) => s >= raw) ?? 10 * power;
  const intervals = Math.max(1, Math.ceil(peakCents / step));
  return Array.from({ length: intervals + 1 }, (_, i) => i * step);
}
