import { describe, expect, it } from 'vitest';
import { submitterFor, testSubmitter } from './envio';
import { DECLARACION_TITULO, declaracionResponsable, PRODUCTOR, SISTEMA, sistemaInformatico } from './sistema';
import type { RegistroAnulacion } from './types';

describe('SistemaInformatico', () => {
  it('fits the XSD lengths and the IdSistemaInformatico rule (Validaciones v1.2.2, 3.1.5)', () => {
    const s = sistemaInformatico([], '89890001K');
    expect(s.IdSistemaInformatico).toMatch(/^[A-NO-Z0-9]{2}$/);
    expect(s.NombreSistemaInformatico.length).toBeLessThanOrEqual(30);
    expect(s.Version.length).toBeLessThanOrEqual(50);
    expect(s.NumeroInstalacion.length).toBeLessThanOrEqual(100);
    expect(s).toMatchObject({ NombreRazon: '[PRODUCTOR]', NIF: '[NIF PRODUCTOR]', TipoUsoPosibleSoloVerifactu: 'S', TipoUsoPosibleMultiOT: 'N' });
  });

  it('computes IndicadorMultiplesOT from the issuers the system holds', () => {
    const other = { tipo: 'anulacion', IDFactura: { IDEmisorFacturaAnulada: '12345678Z' } } as RegistroAnulacion;
    expect(sistemaInformatico([], '89890001K').IndicadorMultiplesOT).toBe('N');
    expect(sistemaInformatico([other], '12345678Z').IndicadorMultiplesOT).toBe('N');
    expect(sistemaInformatico([other], '89890001K').IndicadorMultiplesOT).toBe('S');
  });
});

describe('declaracionResponsable', () => {
  it('opens with the title and lists a) to l) in order (Orden HAC/1177/2024 art. 15.1)', () => {
    const { titulo, apartados } = declaracionResponsable();
    expect(titulo).toBe(DECLARACION_TITULO);
    expect(titulo).toBe('DECLARACIÓN RESPONSABLE DEL SISTEMA INFORMÁTICO DE FACTURACIÓN');
    expect(apartados.map(([descripcion]) => descripcion.slice(0, 2))).toEqual('abcdefghijkl'.split('').map((letter) => `${letter})`));
  });

  it('fills in the system and leaves the producer for James to complete', () => {
    const values = new Map(declaracionResponsable().apartados.map(([d, v]) => [d.slice(0, 1), v]));
    expect([values.get('a'), values.get('b'), values.get('c')]).toEqual([SISTEMA.nombre, SISTEMA.id, SISTEMA.version]);
    expect([values.get('h'), values.get('i'), values.get('j')]).toEqual([PRODUCTOR.nombre, PRODUCTOR.nif, PRODUCTOR.direccion]);
    expect(values.get('k')).toContain(`en su versión ${SISTEMA.version}`);
  });
});

describe('submitters', () => {
  it('sends nothing in test mode and has no production submitter yet', async () => {
    expect(await testSubmitter.submit('<x/>')).toEqual({ state: 'NoEnviado', waitSeconds: 60 });
    expect(submitterFor('test')).toBe(testSubmitter);
    expect(() => submitterFor('production')).toThrow();
  });
});
