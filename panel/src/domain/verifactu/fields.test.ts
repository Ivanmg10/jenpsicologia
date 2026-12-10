import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { fechaAeat, importe, madridDate, madridDateTime, normalNif } from './fields';

describe('importe', () => {
  it('writes cents as ImporteSgn12.2Type with two decimals', () => {
    expect(importe(0)).toBe('0.00');
    expect(importe(5)).toBe('0.05');
    expect(importe(12345)).toBe('123.45');
    expect(importe(-250)).toBe('-2.50');
    expect(importe(123_456_789_012_34)).toBe('123456789012.34');
  });

  it('round-trips any amount the XSD allows and matches its pattern', () => {
    fc.assert(
      fc.property(fc.integer({ min: -(10 ** 14) + 1, max: 10 ** 14 - 1 }), (cents) => {
        const text = importe(cents);
        expect(text).toMatch(/^(\+|-)?\d{1,12}(\.\d{0,2})?$/);
        expect(Math.round(Number(text) * 100)).toBe(cents);
      }),
    );
  });
});

describe('dates', () => {
  it('writes the XSD "fecha" as dd-mm-aaaa', () => {
    expect(fechaAeat('2026-11-30')).toBe('30-11-2026');
  });

  it('stamps records on the Europe/Madrid clock with its offset', () => {
    expect(madridDateTime(new Date('2026-11-23T16:40:00.999Z'))).toBe('2026-11-23T17:40:00+01:00');
    expect(madridDateTime(new Date('2026-07-01T10:00:00Z'))).toBe('2026-07-01T12:00:00+02:00');
  });

  it('follows the clock changes of 29 March and 25 October 2026', () => {
    expect(madridDateTime(new Date('2026-03-29T00:59:59Z'))).toBe('2026-03-29T01:59:59+01:00');
    expect(madridDateTime(new Date('2026-03-29T01:00:00Z'))).toBe('2026-03-29T03:00:00+02:00');
    expect(madridDateTime(new Date('2026-10-25T00:30:00Z'))).toBe('2026-10-25T02:30:00+02:00');
    expect(madridDateTime(new Date('2026-10-25T01:30:00Z'))).toBe('2026-10-25T02:30:00+01:00');
  });

  it('always names the same instant, to the second', () => {
    fc.assert(
      fc.property(fc.date({ min: new Date('2024-01-01T00:00:00Z'), max: new Date('2040-12-31T23:59:59Z'), noInvalidDate: true }), (now) => {
        const stamp = madridDateTime(now);
        expect(stamp).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+0[12]:00$/);
        expect(new Date(stamp).getTime()).toBe(Math.floor(now.getTime() / 1000) * 1000);
      }),
    );
  });

  it('knows her date when UTC is still on the day before', () => {
    expect(madridDate(new Date('2026-11-30T23:30:00Z'))).toBe('2026-12-01');
  });
});

describe('normalNif', () => {
  it('drops the separators people type and upper-cases', () => {
    expect(normalNif(' 12.345.678-z ')).toBe('12345678Z');
  });
});
