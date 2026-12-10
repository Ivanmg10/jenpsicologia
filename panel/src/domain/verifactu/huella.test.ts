import { describe, expect, it } from 'vitest';
import { chainAfter, huella, huellaInput, sha256Hex } from './huella';
import { sistemaInformatico } from './sistema';
import type { RegistroAlta, RegistroAnulacion, Unhashed } from './types';

// The three worked examples of AEAT "Detalle de las especificaciones técnicas para generación de la huella o hash de
// los registros de facturación" v0.1.2 (27/08/2024), section 6: input fields, the exact string and the expected hash.

const sistema = sistemaInformatico([], '89890001K', undefined);
const alta = (numero: string, anterior: string | null, generado: string): Unhashed<RegistroAlta> => ({
  tipo: 'alta',
  IDVersion: '1.0',
  IDFactura: { IDEmisorFactura: '89890001K', NumSerieFactura: numero, FechaExpedicionFactura: '01-01-2024' },
  NombreRazonEmisor: 'Ejemplo AEAT',
  TipoFactura: 'F1',
  DescripcionOperacion: 'Ejemplo',
  Destinatarios: [{ NombreRazon: 'Cliente', NIF: '12345678Z' }],
  Desglose: [{ Impuesto: '01', ClaveRegimen: '01', OperacionExenta: 'E1', BaseImponibleOimporteNoSujeto: '111.10' }],
  CuotaTotal: '12.35',
  ImporteTotal: '123.45',
  Encadenamiento: anterior
    ? { RegistroAnterior: { IDEmisorFactura: '89890001K', NumSerieFactura: '12345678/G33', FechaExpedicionFactura: '01-01-2024', Huella: anterior } }
    : { PrimerRegistro: 'S' },
  SistemaInformatico: sistema,
  FechaHoraHusoGenRegistro: generado,
  TipoHuella: '01',
});

const caso1 = alta('12345678/G33', null, '2024-01-01T19:20:30+01:00');
const caso1Input =
  'IDEmisorFactura=89890001K&NumSerieFactura=12345678/G33&FechaExpedicionFactura=01-01-2024&TipoFactura=F1&CuotaTotal=12.35&ImporteTotal=123.45&Huella=&FechaHoraHusoGenRegistro=2024-01-01T19:20:30+01:00';
const caso1Hash = '3C464DAF61ACB827C65FDA19F352A4E3BDC2C640E9E9FC4CC058073F38F12F60';

const caso2 = alta('12345679/G34', caso1Hash, '2024-01-01T19:20:35+01:00');
const caso2Input =
  'IDEmisorFactura=89890001K&NumSerieFactura=12345679/G34&FechaExpedicionFactura=01-01-2024&TipoFactura=F1&CuotaTotal=12.35&ImporteTotal=123.45&Huella=3C464DAF61ACB827C65FDA19F352A4E3BDC2C640E9E9FC4CC058073F38F12F60&FechaHoraHusoGenRegistro=2024-01-01T19:20:35+01:00';
const caso2Hash = 'F7B94CFD8924EDFF273501B01EE5153E4CE8F259766F88CF6ACB8935802A2B97';

const caso3: Unhashed<RegistroAnulacion> = {
  tipo: 'anulacion',
  IDVersion: '1.0',
  IDFactura: { IDEmisorFacturaAnulada: '89890001K', NumSerieFacturaAnulada: '12345679/G34', FechaExpedicionFacturaAnulada: '01-01-2024' },
  Encadenamiento: { RegistroAnterior: { IDEmisorFactura: '89890001K', NumSerieFactura: '12345679/G34', FechaExpedicionFactura: '01-01-2024', Huella: caso2Hash } },
  SistemaInformatico: sistema,
  FechaHoraHusoGenRegistro: '2024-01-01T19:20:40+01:00',
  TipoHuella: '01',
};
const caso3Input =
  'IDEmisorFacturaAnulada=89890001K&NumSerieFacturaAnulada=12345679/G34&FechaExpedicionFacturaAnulada=01-01-2024&Huella=F7B94CFD8924EDFF273501B01EE5153E4CE8F259766F88CF6ACB8935802A2B97&FechaHoraHusoGenRegistro=2024-01-01T19:20:40+01:00';
const caso3Hash = '177547C0D57AC74748561D054A9CEC14B4C4EA23D1BEFD6F2E69E3A388F90C68';

describe('huella, AEAT worked examples', () => {
  it('caso 1: first record of the system, alta, with an empty previous Huella', async () => {
    expect(huellaInput(caso1)).toBe(caso1Input);
    expect(await sha256Hex(caso1Input)).toBe(caso1Hash);
    expect(await huella(caso1)).toBe(caso1Hash);
  });

  it('caso 2: alta chained to caso 1', async () => {
    expect(huellaInput(caso2)).toBe(caso2Input);
    expect(await huella(caso2)).toBe(caso2Hash);
  });

  it('caso 3: anulación chained to caso 2', async () => {
    expect(huellaInput(caso3)).toBe(caso3Input);
    expect(await huella(caso3)).toBe(caso3Hash);
  });
});

describe('huella input rules', () => {
  it('trims the spaces around each value, as the XML value " 12345678 / G33 " counts as "12345678 / G33"', () => {
    const spaced = { ...caso1, IDFactura: { ...caso1.IDFactura, NumSerieFactura: ' 12345678 / G33 ' } };
    expect(huellaInput(spaced)).toContain('&NumSerieFactura=12345678 / G33&');
  });

  it('leaves out every field the spec does not hash', async () => {
    const other = { ...caso1, NombreRazonEmisor: 'Otra', DescripcionOperacion: 'Otra', Destinatarios: [] };
    expect(await huella(other)).toBe(caso1Hash);
  });

  it('changes with every hashed field', async () => {
    const variants: Unhashed<RegistroAlta>[] = [
      { ...caso1, IDFactura: { ...caso1.IDFactura, IDEmisorFactura: '89890002E' } },
      { ...caso1, IDFactura: { ...caso1.IDFactura, NumSerieFactura: '12345678/G34' } },
      { ...caso1, IDFactura: { ...caso1.IDFactura, FechaExpedicionFactura: '02-01-2024' } },
      { ...caso1, TipoFactura: 'R4' },
      { ...caso1, CuotaTotal: '12.36' },
      { ...caso1, ImporteTotal: '123.46' },
      { ...caso1, Encadenamiento: chainAfter({ ...caso1, Huella: caso1Hash }) },
      { ...caso1, FechaHoraHusoGenRegistro: '2024-01-01T19:20:31+01:00' },
    ];
    const hashes = await Promise.all(variants.map(huella));
    expect(new Set([caso1Hash, ...hashes]).size).toBe(variants.length + 1);
  });

  it('outputs 64 upper-case hex characters', async () => {
    expect(await sha256Hex('')).toMatch(/^[0-9A-F]{64}$/);
  });
});
