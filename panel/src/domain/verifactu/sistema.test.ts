import { describe, expect, it } from 'vitest';
import { submitterFor, testSubmitter } from './envio';
import type { VerifactuProducer } from '../types';
import { DECLARACION_TITULO, declaracionResponsable, faltanText, producerGaps, SISTEMA, sistemaInformatico } from './sistema';
import type { RegistroAnulacion } from './types';

// An invented producer: a made-up company NIF with a valid check digit.
const producer: VerifactuProducer = { name: 'Programas Inventados S.L.', taxId: 'b-1234567-4', address: 'Calle Falsa, 1, 30001 Murcia', place: 'Murcia', signedOn: '2026-12-05' };

describe('SistemaInformatico', () => {
  it('fits the XSD lengths and the IdSistemaInformatico rule (Validaciones v1.2.2, 3.1.5)', () => {
    const s = sistemaInformatico([], '89890001K', producer);
    expect(s.IdSistemaInformatico).toMatch(/^[A-NO-Z0-9]{2}$/);
    expect(s.NombreSistemaInformatico.length).toBeLessThanOrEqual(30);
    expect(s.Version.length).toBeLessThanOrEqual(50);
    expect(s.NumeroInstalacion.length).toBeLessThanOrEqual(100);
    expect(s).toMatchObject({ NombreRazon: 'Programas Inventados S.L.', NIF: 'B12345674', TipoUsoPosibleSoloVerifactu: 'S', TipoUsoPosibleMultiOT: 'N' });
  });

  it('names no placeholder producer while none is typed', () => {
    expect(sistemaInformatico([], '89890001K', undefined)).toMatchObject({ NombreRazon: '', NIF: '' });
  });

  it('computes IndicadorMultiplesOT from the issuers the system holds', () => {
    const other = { tipo: 'anulacion', IDFactura: { IDEmisorFacturaAnulada: '12345678Z' } } as RegistroAnulacion;
    expect(sistemaInformatico([], '89890001K', producer).IndicadorMultiplesOT).toBe('N');
    expect(sistemaInformatico([other], '12345678Z', producer).IndicadorMultiplesOT).toBe('N');
    expect(sistemaInformatico([other], '89890001K', producer).IndicadorMultiplesOT).toBe('S');
  });
});

describe('declaracionResponsable', () => {
  it('opens with the title and lists a) to l) in order (Orden HAC/1177/2024 art. 15.1)', () => {
    const { titulo, apartados } = declaracionResponsable(producer);
    expect(titulo).toBe(DECLARACION_TITULO);
    expect(titulo).toBe('DECLARACIÓN RESPONSABLE DEL SISTEMA INFORMÁTICO DE FACTURACIÓN');
    expect(apartados.map(([descripcion]) => descripcion.slice(0, 2))).toEqual('abcdefghijkl'.split('').map((letter) => `${letter})`));
  });

  it('fills in the system and the producer typed in Ajustes, VeriFactu', () => {
    const declaracion = declaracionResponsable(producer);
    const values = new Map(declaracion.apartados.map(([d, v]) => [d.slice(0, 1), v]));
    expect([values.get('a'), values.get('b'), values.get('c')]).toEqual([SISTEMA.nombre, SISTEMA.id, SISTEMA.version]);
    expect([values.get('h'), values.get('i'), values.get('j')]).toEqual(['Programas Inventados S.L.', 'B12345674', 'Calle Falsa, 1, 30001 Murcia']);
    expect(values.get('k')).toContain(`en su versión ${SISTEMA.version}`);
    expect(values.get('l')).toBe('05/12/2026, Murcia, España');
    expect(declaracion.faltan).toEqual([]);
  });

  it('says what is missing, never a placeholder in brackets, until the producer is typed', () => {
    const empty = declaracionResponsable(undefined);
    expect(empty.apartados.some(([, valor]) => /[[\]]/.test(valor))).toBe(false);
    const values = new Map(empty.apartados.map(([d, v]) => [d.slice(0, 1), v]));
    expect(values.get('h')).toBe('Falta el nombre o la razón social (Ajustes, VeriFactu)');
    expect(values.get('i')).toBe('Falta el NIF (Ajustes, VeriFactu)');
    expect(values.get('j')).toBe('Falta la dirección (Ajustes, VeriFactu)');
    expect(values.get('l')).toBe('Faltan la fecha y el lugar de firma (Ajustes, VeriFactu)');
    expect(empty.faltan).toEqual(['el nombre', 'el NIF', 'la dirección', 'el lugar de firma', 'la fecha de firma']);
    // A NIF with a wrong check character is shown as typed and flagged.
    const wrong = declaracionResponsable({ ...producer, taxId: 'B12345675' });
    expect(new Map(wrong.apartados.map(([d, v]) => [d.slice(0, 1), v])).get('i')).toBe('B12345675 (NIF no válido)');
    expect(producerGaps({ ...producer, taxId: 'B12345675' })).toEqual(['un NIF válido']);
    expect(faltanText(['el NIF'])).toBe('falta el NIF');
    expect(faltanText(['el nombre', 'el NIF', 'la dirección'])).toBe('faltan el nombre, el NIF y la dirección');
  });
});

describe('submitters', () => {
  it('sends nothing in test mode and has no production submitter yet', async () => {
    expect(await testSubmitter.submit('<x/>')).toEqual({ state: 'NoEnviado', waitSeconds: 60 });
    expect(submitterFor('test')).toBe(testSubmitter);
    expect(() => submitterFor('production')).toThrow();
  });
});
