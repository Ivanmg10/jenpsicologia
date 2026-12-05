/** Gridlines for a bar chart in cents: a round step (1, 2, 2.5 or 5 times a power of ten euros), about five of them. */
export function axisTicks(peakCents: number): number[] {
  const raw = Math.max(peakCents / 5, 10_000);
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((f) => f * power).find((s) => s >= raw) ?? 10 * power;
  const intervals = Math.max(1, Math.ceil(peakCents / step));
  return Array.from({ length: intervals + 1 }, (_, i) => i * step);
}
