import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { amountDue, clinicBlocked, clinicProblems, herClinicLines, percentOf, readClinic, retentionOf, unitCents } from './clinic';
import type { Clinic, ClinicLine } from './types';

describe('percentOf', () => {
  it('takes her 15% retention on 1.800 € as 270 €', () => {
    expect(percentOf(180_000, 15)).toBe(27_000);
  });

  it('rounds to the cent, halves away from zero, as Postgres round() does in the invoices check', () => {
    expect(percentOf(3125, 15)).toBe(469); // 468.75
    expect(percentOf(5, 50)).toBe(3); // 2.5
    expect(percentOf(-5, 50)).toBe(-3);
    expect(percentOf(999, 7)).toBe(70); // 69.93
    expect(percentOf(6000, 62.5)).toBe(3750);
    expect(Object.is(percentOf(-1, 1), 0)).toBe(true);
  });

  it('equals exact decimal arithmetic for any amount and any rate with up to two decimals', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 1_000_000_000 }), fc.integer({ min: 0, max: 10_000 }), (cents, hundredths) => {
        // In ten-thousandths of a cent, then half up.
        const exact = (BigInt(cents) * BigInt(hundredths) + 5000n) / 10_000n;
        expect(percentOf(cents, hundredths / 100)).toBe(Number(exact));
      }),
    );
  });
});

describe('unitCents', () => {
  it('reads a fixed amount, and her percentage of a price', () => {
    expect(unitCents({ kind: 'fixed', cents: 3600 })).toBe(3600);
    expect(unitCents({ kind: 'percent', percent: 70, ofCents: 6000 })).toBe(4200);
    expect(unitCents({ kind: 'percent', percent: 62.5, ofCents: 5000 })).toBe(3125);
  });

  it('has none while a part is still empty', () => {
    expect(unitCents({ kind: 'fixed', cents: null })).toBeNull();
    expect(unitCents({ kind: 'percent', percent: null, ofCents: 6000 })).toBeNull();
    expect(unitCents({ kind: 'percent', percent: 70, ofCents: null })).toBeNull();
  });
});

describe('herClinicLines', () => {
  it('start as her template: basic at 36 €, specialised at 20 €, other services at 70% of 60 €, the report for her to price', () => {
    expect(herClinicLines().map((l) => [l.label, unitCents(l.price)])).toEqual([
      ['Servicios Sanitarios, Atención Psicológica Básica', 3600],
      ['Servicios Sanitarios, Atención Psicológica Especializada', 2000],
      ['Otros servicios', 4200],
      ['Informe psicológico', null],
    ]);
    expect(herClinicLines().find((l) => l.label === 'Otros servicios')?.price).toEqual({ kind: 'percent', percent: 70, ofCents: 6000 });
    expect(herClinicLines().every((l) => l.enabled)).toBe(true);
    expect(new Set(herClinicLines().map((l) => l.id)).size).toBe(4);
  });
});

describe('readClinic', () => {
  // As her settings row stores it today: one price per session, no lines, no retention.
  const old = { enabled: true, name: 'Clínica de ejemplo', taxId: 'B00000000', address: 'Avenida Inventada, 3', sessionPriceCents: 6000, numbering: null };

  it("gives a clinic saved before lines and retention existed her template's lines and 15%, keeping what she typed", () => {
    expect(readClinic(old)).toEqual({
      enabled: true,
      name: 'Clínica de ejemplo',
      taxId: 'B00000000',
      address: 'Avenida Inventada, 3',
      numbering: null,
      lines: herClinicLines(),
      retentionPercent: 15,
    });
  });

  it("leaves today's shape as it is, through JSON, and reads the same twice", () => {
    const lines: ClinicLine[] = [{ id: 'x', label: 'Sesión', enabled: false, price: { kind: 'fixed', cents: null } }];
    const now: Clinic = { ...readClinic(old)!, retentionPercent: 0, lines, postalCode: '30001', city: 'Murcia' };
    expect(readClinic(JSON.parse(JSON.stringify(now)))).toEqual(now);
    expect(readClinic(readClinic(old))).toEqual(readClinic(old));
    expect(readClinic(null)).toBeNull();
    expect(readClinic(undefined)).toBeNull();
  });
});

describe('clinicProblems', () => {
  const ok: Clinic = { enabled: true, name: 'Clínica de ejemplo', taxId: 'B00000000', address: 'Avenida Inventada, 3', lines: herClinicLines(), retentionPercent: 15, numbering: null };
  const none = { recipient: {}, lines: {}, list: null, retention: null };

  it('finds none in her template, the report without a price included', () => {
    expect(clinicProblems(ok)).toEqual(none);
    expect(clinicBlocked(clinicProblems(ok))).toBe(false);
  });

  it('asks for whom the invoice goes to, since it prints them', () => {
    const problems = clinicProblems({ ...ok, name: ' ', taxId: null, address: '' });
    expect(problems.recipient).toEqual({ name: 'Escribe el nombre', taxId: 'Escribe el NIF o DNI', address: 'Escribe la dirección: la factura la lleva' });
    expect(clinicBlocked(problems)).toBe(true);
  });

  it('checks each line: a concept, used once, a valid amount and a percentage from 0 to 100 with two decimals at most', () => {
    const lines: ClinicLine[] = [
      { id: 'a', label: '', enabled: true, price: { kind: 'fixed', cents: 100 } },
      { id: 'b', label: 'Otros servicios', enabled: true, price: { kind: 'percent', percent: 120, ofCents: 6000 } },
      { id: 'c', label: ' otros servicios', enabled: true, price: { kind: 'fixed', cents: 100 } },
      { id: 'd', label: 'Informe', enabled: true, price: { kind: 'fixed', cents: NaN } },
      { id: 'e', label: 'Taller', enabled: true, price: { kind: 'percent', percent: 50, ofCents: NaN } },
      { id: 'f', label: 'Grupo', enabled: true, price: { kind: 'percent', percent: 1.234, ofCents: 6000 } },
      { id: 'g', label: 'Supervisión', enabled: false, price: { kind: 'percent', percent: null, ofCents: null } },
    ];
    expect(clinicProblems({ ...ok, lines }).lines).toEqual({
      a: 'Escribe el concepto',
      b: 'Porcentaje de 0 a 100, con dos decimales como mucho',
      c: 'Ya hay una línea con este concepto',
      d: 'Escribe un importe',
      e: 'Escribe un importe',
      f: 'Porcentaje de 0 a 100, con dos decimales como mucho',
    });
  });

  it('needs one line at least, and a retention from 0 to 99,99 %', () => {
    expect(clinicProblems({ ...ok, lines: [] }).list).toBe('Añade al menos una línea');
    for (const bad of [-1, 100, 15.555, NaN]) expect(clinicProblems({ ...ok, retentionPercent: bad }).retention).toBe('Retención de 0 a 99,99 %');
    for (const good of [0, 7, 15, 19.5]) expect(clinicProblems({ ...ok, retentionPercent: good }).retention).toBeNull();
  });
});

describe('retentionOf and amountDue', () => {
  it('withholds nothing at 0 %', () => {
    expect(retentionOf(180_000, 0)).toBeUndefined();
  });

  it('takes the retention off what the clinic pays, and leaves an invoice without one whole', () => {
    expect(retentionOf(180_000, 15)).toEqual({ percent: 15, amountCents: 27_000 });
    expect(amountDue({ totalCents: 180_000, retention: retentionOf(180_000, 15) })).toBe(153_000);
    expect(amountDue({ totalCents: 6000 })).toBe(6000);
  });
});
