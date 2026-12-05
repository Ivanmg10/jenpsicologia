import { describe, expect, it } from 'vitest';
import { defaultSettings } from '../../../store/defaults';
import { isDirty } from '../form';
import { hoursToSave } from '../prepare';
import { rangesFor } from './Sesiones';

// Switching a weekday on in Sesiones y horario. Invented hours.

const saved = [
  { weekday: 1, start: '09:00', end: '13:00' },
  { weekday: 1, start: '16:00', end: '19:00' },
  { weekday: 2, start: '10:00', end: '14:00' },
];

describe('a weekday switched on', () => {
  it('gets back its own saved hours when she switches it off and on again, so nothing is left to save', () => {
    const off = saved.filter((d) => d.weekday !== 1);
    const again = [...off, ...rangesFor(1, off, saved).map((r) => ({ weekday: 1, ...r }))];
    expect(again.filter((d) => d.weekday === 1)).toEqual(saved.filter((d) => d.weekday === 1));
    const settings = { ...defaultSettings(), hours: { sessionMinutes: 55, days: saved } };
    const draft = { keys: ['prices', 'hours'] as const, value: { prices: settings.prices, hours: { ...settings.hours, days: again } } };
    expect(isDirty({ keys: [...draft.keys], value: draft.value, prepare: (v) => hoursToSave(v as typeof draft.value) }, settings)).toBe(false);
  });

  it('with none saved, takes the closest open day before it, else a morning', () => {
    expect(rangesFor(3, saved, saved)).toEqual([{ start: '10:00', end: '14:00' }]);
    expect(rangesFor(3, [], [])).toEqual([{ start: '10:00', end: '14:00' }]);
    expect(rangesFor(5, [{ weekday: 4, start: '16:00', end: '20:00' }], [])).toEqual([{ start: '16:00', end: '20:00' }]);
  });
});
