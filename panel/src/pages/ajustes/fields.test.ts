import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { spanishDniIsValid } from '../../domain/dni';
import { addMinutes, centsToInput, dayProblem, exampleNif, parseEuros, priceProblem, sameValue, sortDays } from './fields';

describe('price fields', () => {
  it('reads what she types', () => {
    expect(parseEuros('45')).toBe(4500);
    expect(parseEuros('45,5')).toBe(4550);
    expect(parseEuros(' 45.50 € ')).toBe(4550);
    expect(parseEuros('')).toBeNaN();
    expect(parseEuros('4,555')).toBeNaN();
    expect(parseEuros('-3')).toBeNaN();
  });
  it('shows whole euros plainly and cents with a comma', () => {
    expect(centsToInput(6000)).toBe('60');
    expect(centsToInput(4550)).toBe('45,50');
    expect(centsToInput(NaN)).toBe('');
  });
  it('round-trips every amount', () => {
    fc.assert(fc.property(fc.nat(10_000_000), (cents) => parseEuros(centsToInput(cents)) === cents));
  });
});

describe('price limits', () => {
  it('takes 0 € and up to 9.999,99 €, and says why anything else is refused', () => {
    expect(priceProblem('0')).toBeNull();
    expect(priceProblem('9999,99')).toBeNull();
    expect(priceProblem('10000')).toBe('Como mucho 9.999,99 €');
    expect(priceProblem('600000')).toBe('Como mucho 9.999,99 €');
    expect(priceProblem('abc')).toBe('Escribe un importe');
  });
});

describe('sameValue', () => {
  it('compares settings structurally, ignoring key order and undefined keys', () => {
    expect(sameValue({ a: 1, b: { c: [1, 2] } }, { b: { c: [1, 2] }, a: 1 })).toBe(true);
    expect(sameValue({ a: 1, x: undefined }, { a: 1 })).toBe(true);
    expect(sameValue({ a: [1, 2] }, { a: [2, 1] })).toBe(false);
    expect(sameValue({ a: NaN }, { a: NaN })).toBe(true);
    expect(sameValue(null, {})).toBe(false);
  });
});

describe('weekly hours', () => {
  it('accepts separate ranges in any order', () => {
    expect(dayProblem([{ start: '16:00', end: '20:00' }, { start: '10:00', end: '13:00' }])).toBeNull();
    expect(dayProblem([])).toBeNull();
  });
  it('names what is wrong', () => {
    expect(dayProblem([{ start: '', end: '13:00' }])).toBe('Completa las horas');
    expect(dayProblem([{ start: '13:00', end: '10:00' }])).toBe('El final va después del inicio');
    expect(dayProblem([{ start: '10:00', end: '14:00' }, { start: '13:00', end: '15:00' }])).toBe('Hay tramos que se pisan');
  });
  it('sorts by weekday then start', () => {
    const days = sortDays([
      { weekday: 2, start: '16:00', end: '20:00' },
      { weekday: 1, start: '10:00', end: '13:00' },
      { weekday: 2, start: '10:00', end: '13:00' },
    ]);
    expect(days.map((d) => `${d.weekday} ${d.start}`)).toEqual(['1 10:00', '2 10:00', '2 16:00']);
  });
});

it('adds a session length to a start time', () => {
  expect(addMinutes('10:00', 55)).toBe('10:55');
  expect(addMinutes('16:30', 60)).toBe('17:30');
  expect(addMinutes('23:30', 45)).toBe('00:15');
});

it('the example NIF passes the letter check', () => {
  expect(spanishDniIsValid(exampleNif)).toBe(true);
});
