import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { axisTicks } from './chart';

describe('axisTicks', () => {
  it('steps November of the design data by 500 € up to 2.500 €', () => {
    expect(axisTicks(210_500)).toEqual([0, 50_000, 100_000, 150_000, 200_000, 250_000]);
  });

  it('draws one step for an empty year', () => {
    expect(axisTicks(0)).toEqual([0, 10_000]);
  });

  it('always covers the peak with a round step and at most six intervals', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 100_000_000 }), (peak) => {
        const ticks = axisTicks(peak);
        const step = ticks[1];
        expect(ticks.at(-1)).toBeGreaterThanOrEqual(peak);
        expect(ticks.length - 1).toBeLessThanOrEqual(6);
        expect(ticks.every((t, i) => t === i * step)).toBe(true);
        expect(String(step / 10 ** Math.floor(Math.log10(step)))).toMatch(/^(1|2|2\.5|5)$/);
      }),
    );
  });
});
