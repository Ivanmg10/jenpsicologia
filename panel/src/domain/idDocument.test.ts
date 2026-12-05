import { describe, expect, it } from 'vitest';
import { countries, countryName, foreignIdTypes, idProblem, idText, normalizeId } from './idDocument';
import type { ForeignId } from './types';

// Invented document numbers only.

const doc = (type: ForeignId['type'], country: string): ForeignId => ({ type, country });

describe('idProblem', () => {
  it('takes a DNI or NIE with its check letter when no other document is named', () => {
    expect(idProblem('11111111H', undefined)).toBeNull();
    expect(idProblem('x0000000t', undefined)).toBeNull();
    expect(idProblem('11111111J', undefined)).toBe('DNI o NIE no válido: revisa la letra');
    expect(idProblem('AB1234567', undefined)).toBe('DNI o NIE no válido: revisa la letra');
  });

  it('takes a passport, an identity document, a residence certificate or another document with its country', () => {
    expect(idProblem('AB1234567', doc('03', 'FR'))).toBeNull();
    expect(idProblem('T22000129', doc('04', 'DE'))).toBeNull();
    expect(idProblem('RC-2024-0042', doc('05', 'GB'))).toBeNull();
    expect(idProblem('X-778899', doc('06', 'MA'))).toBeNull();
  });

  it("takes a NIF-IVA with its member state's prefix and shape (Validaciones v1.2.2, note 1)", () => {
    expect(idProblem('FR12345678901', doc('02', 'FR'))).toBeNull();
    expect(idProblem('de 123.456.789', doc('02', 'DE'))).toBeNull();
    // Greece is EL, not GR; Northern Ireland XI.
    expect(idProblem('EL123456789', doc('02', 'GR'))).toBeNull();
    expect(idProblem('GR123456789', doc('02', 'GR'))).toBe('El NIF-IVA de Grecia empieza por EL');
    expect(idProblem('XI123456789', doc('02', 'GB'))).toBeNull();
    expect(idProblem('12345678901', doc('02', 'FR'))).toBe('El NIF-IVA de Francia empieza por FR');
    // Another state's prefix, the wrong length, or a country with no NIF-IVA.
    expect(idProblem('DE123456789', doc('02', 'FR'))).toBe('El NIF-IVA de Francia empieza por FR');
    expect(idProblem('DE12345678', doc('02', 'DE'))).toBe('Revisa el NIF-IVA: no tiene la forma de los de Alemania');
    expect(idProblem('RO0123', doc('02', 'RO'))).toBe('Revisa el NIF-IVA: no tiene la forma de los de Rumanía');
    expect(idProblem('US123456789', doc('02', 'US'))).toBe('Estados Unidos no da NIF-IVA europeo: elige otro documento');
  });

  it('asks for a country the AEAT lists, and from Spain takes only a passport (Validaciones 3.1.3.13)', () => {
    expect(idProblem('AB1234567', doc('03', ''))).toBe('Elige el país que lo expidió');
    expect(idProblem('AB1234567', doc('03', 'XX'))).toBe('Elige el país que lo expidió');
    expect(idProblem('AB1234567', doc('03', 'ES'))).toBeNull();
    for (const type of ['02', '04', '05', '06'] as const) expect(idProblem('ESX1234567', doc(type, 'ES')), type).toBe('De España, elige DNI o NIE, o pasaporte');
  });

  it('keeps a number within the 20 characters the record takes (TextMax20Type)', () => {
    expect(idProblem('A'.repeat(20), doc('06', 'IT'))).toBeNull();
    expect(idProblem('A'.repeat(21), doc('06', 'IT'))).toBe('Como mucho 20 caracteres');
  });
});

describe('idText', () => {
  it('prints a DNI or NIE alone, and any other document named, with its country', () => {
    expect(idText('11111111H', undefined)).toBe('11111111H');
    expect(idText('FR12345678901', doc('02', 'FR'))).toBe('NIF-IVA FR12345678901');
    expect(idText('AB1234567', doc('03', 'FR'))).toBe('Pasaporte AB1234567 (Francia)');
    expect(idText('T22000129', doc('04', 'DE'))).toBe('Documento de identidad T22000129 (Alemania)');
    expect(idText('RC-2024-0042', doc('05', 'GB'))).toBe('Certificado de residencia RC-2024-0042 (Reino Unido)');
    expect(idText('X-778899', doc('06', 'MA'))).toBe('Documento X-778899 (Marruecos)');
  });
});

describe('normalizeId', () => {
  it('upper-cases without spaces, and strips dots and hyphens only from a DNI, NIE or NIF-IVA', () => {
    expect(normalizeId(' 11.111.111-h ', undefined)).toBe('11111111H');
    expect(normalizeId('de 123.456.789', doc('02', 'DE'))).toBe('DE123456789');
    expect(normalizeId('rc-2024 0042', doc('05', 'GB'))).toBe('RC-20240042');
  });
});

describe('the lists', () => {
  it('offers every kind of lista L7 but 07, and countries by their Spanish name', () => {
    expect(foreignIdTypes.map((t) => t.type).sort()).toEqual(['02', '03', '04', '05', '06']);
    expect(countryName('ES')).toBe('España');
    expect(countries.length).toBeGreaterThan(240);
    expect(countries.find((c) => c.code === 'MA')?.name).toBe('Marruecos');
    const names = countries.map((c) => c.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'es')));
  });
});
