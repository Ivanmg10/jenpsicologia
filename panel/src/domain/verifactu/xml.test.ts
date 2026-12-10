import { describe, expect, it } from 'vitest';
import { buildMonthInvoices } from '../invoices';
import type { Patient, Settings } from '../types';
import { octoberSessions, samplePatients, sampleSettings } from '../../sample';
import { initialVerifactuState, registerAnnulment, registerInvoices } from './index';
import type { RegistroAlta, VerifactuRecord } from './types';
import { exportFiles, NS, RECORDS_PER_SUBMISSION, regFactuXml, soapRequest, submissions } from './xml';

// Element sequences copied from SuministroInformacion.xsd (AEAT, tikeV1.0, read 23/11/2026). A generated element must
// list its children as a subsequence of these, and include every child the XSD makes mandatory (marked *).
const XSD: Record<string, string[]> = {
  RegistroAlta: [
    'IDVersion*', 'IDFactura*', 'RefExterna', 'NombreRazonEmisor*', 'Subsanacion', 'RechazoPrevio', 'TipoFactura*', 'TipoRectificativa',
    'FacturasRectificadas', 'FacturasSustituidas', 'ImporteRectificacion', 'FechaOperacion', 'DescripcionOperacion*',
    'FacturaSimplificadaArt7273', 'FacturaSinIdentifDestinatarioArt61d', 'Macrodato', 'EmitidaPorTerceroODestinatario', 'Tercero',
    'Destinatarios', 'Cupon', 'Desglose*', 'CuotaTotal*', 'ImporteTotal*', 'Encadenamiento*', 'SistemaInformatico*',
    'FechaHoraHusoGenRegistro*', 'NumRegistroAcuerdoFacturacion', 'IdAcuerdoSistemaInformatico', 'TipoHuella*', 'Huella*', 'Signature',
  ],
  RegistroAnulacion: [
    'IDVersion*', 'IDFactura*', 'RefExterna', 'SinRegistroPrevio', 'RechazoPrevio', 'GeneradoPor', 'Generador', 'Encadenamiento*',
    'SistemaInformatico*', 'FechaHoraHusoGenRegistro*', 'TipoHuella*', 'Huella*', 'Signature',
  ],
  IDFactura: ['IDEmisorFactura*', 'NumSerieFactura*', 'FechaExpedicionFactura*'],
  IDFacturaRectificada: ['IDEmisorFactura*', 'NumSerieFactura*', 'FechaExpedicionFactura*'],
  ImporteRectificacion: ['BaseRectificada*', 'CuotaRectificada*', 'CuotaRecargoRectificado'],
  IDFacturaAnulada: ['IDEmisorFacturaAnulada*', 'NumSerieFacturaAnulada*', 'FechaExpedicionFacturaAnulada*'],
  RegistroAnterior: ['IDEmisorFactura*', 'NumSerieFactura*', 'FechaExpedicionFactura*', 'Huella*'],
  SistemaInformatico: [
    'NombreRazon*', 'NIF', 'IDOtro', 'NombreSistemaInformatico*', 'IdSistemaInformatico*', 'Version*', 'NumeroInstalacion*',
    'TipoUsoPosibleSoloVerifactu*', 'TipoUsoPosibleMultiOT*', 'IndicadorMultiplesOT*',
  ],
  DetalleDesglose: [
    'Impuesto', 'ClaveRegimen', 'CalificacionOperacion', 'OperacionExenta', 'TipoImpositivo', 'BaseImponibleOimporteNoSujeto*',
    'BaseImponibleACoste', 'CuotaRepercutida', 'TipoRecargoEquivalencia', 'CuotaRecargoEquivalencia',
  ],
  IDDestinatario: ['NombreRazon*', 'NIF', 'IDOtro'],
  ObligadoEmision: ['NombreRazon*', 'NIF*'],
};

interface El { name: string; attributes: string; text: string; children: El[] }

/** A strict little XML reader: throws on a closing tag that does not match. */
function parse(xml: string): El {
  const root: El = { name: '#root', attributes: '', text: '', children: [] };
  const stack = [root];
  const tag = /<(\/?)([\w:]+)([^>]*?)(\/?)>|([^<]+)/g;
  for (const [, closing, name, attributes, selfClosing, text] of xml.replace(/^<\?xml[^>]*\?>/, '').matchAll(tag)) {
    const top = stack[stack.length - 1];
    if (text !== undefined) top.text += text.trim();
    else if (closing) {
      if (top.name !== name) throw new Error(`</${name}> closes <${top.name}>`);
      stack.pop();
    } else {
      const el: El = { name, attributes, text: '', children: [] };
      top.children.push(el);
      if (!selfClosing) stack.push(el);
    }
  }
  if (stack.length !== 1) throw new Error(`<${stack[stack.length - 1].name}> is never closed`);
  return root.children[0];
}

const local = (el: El) => el.name.split(':')[1];
const all = (el: El, name: string): El[] => [...(local(el) === name ? [el] : []), ...el.children.flatMap((c) => all(c, name))];

/** Children follow the XSD sequence and include every mandatory one. */
function expectXsdOrder(el: El, sequence: string[]) {
  const names = el.children.map(local);
  const order = sequence.map((s) => s.replace('*', ''));
  const positions = names.map((n) => order.indexOf(n));
  expect(positions, `${local(el)}: ${names.join(', ')}`).not.toContain(-1);
  expect(positions).toEqual([...positions].sort((a, b) => a - b));
  for (const required of sequence.filter((s) => s.endsWith('*'))) expect(names).toContain(required.replace('*', ''));
}

const settings: Settings = { ...sampleSettings, fiscal: { ...sampleSettings.fiscal, name: 'Jennifer Márquez & García <test>', taxId: '89890001K' } };
const patients: Patient[] = samplePatients.map((p) => (p.dni || p.tutor ? p : { ...p, dni: '12345678Z' }));
const run = buildMonthInvoices(patients, octoberSessions, '2026-10', settings, '2026-10-31');
if (run.status === 'blocked') throw new Error('October is ready in the design data');
const now = new Date('2026-11-23T16:40:00Z');
const registered = await registerInvoices(initialVerifactuState, run.invoices.slice(0, 2), settings, now);
const annulled = await registerAnnulment(registered.state, run.invoices[0].number, now, undefined);
const corrected = run.invoices[1];
const corrective = {
  ...corrected,
  number: '2026-300',
  date: '2026-11-23',
  corrects: corrected.number,
  rectification: { type: 'R4' as const, reason: 'Corrección de datos de la factura', corrected: { number: corrected.number, date: corrected.date, baseCents: corrected.totalCents, taxCents: 0 } },
};
const { state } = await registerInvoices(annulled, [corrective], settings, now);

describe('regFactuXml', () => {
  const [submission] = submissions(state.records);
  const xml = regFactuXml(submission);
  const doc = parse(xml);

  it('declares UTF-8 and the two AEAT namespaces on RegFactuSistemaFacturacion', () => {
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<sfLR:RegFactuSistemaFacturacion ')).toBe(true);
    expect(doc.name).toBe('sfLR:RegFactuSistemaFacturacion');
    expect(doc.attributes).toContain(`xmlns:sfLR="${NS.sfLR}"`);
    expect(doc.attributes).toContain(`xmlns:sf="${NS.sf}"`);
  });

  it('puts the header first, then one RegistroFactura per record, in chain order', () => {
    expect(doc.children.map((c) => c.name)).toEqual(['sfLR:Cabecera', ...state.records.map(() => 'sfLR:RegistroFactura')]);
    expect(doc.children.slice(1).map((c) => c.children.map((r) => r.name))).toEqual([['sf:RegistroAlta'], ['sf:RegistroAlta'], ['sf:RegistroAnulacion'], ['sf:RegistroAlta']]);
    const ownHuellas = doc.children.slice(1).map((c) => c.children[0].children.find((e) => local(e) === 'Huella')?.text);
    expect(ownHuellas).toEqual(state.records.map((r) => r.Huella));
  });

  it('writes every element in the order the XSD defines, with the mandatory ones present', () => {
    const idOf = (registro: El) => registro.children.filter((c) => local(c) === 'IDFactura');
    for (const alta of all(doc, 'RegistroAlta')) idOf(alta).forEach((id) => expectXsdOrder(id, XSD.IDFactura));
    for (const anulacion of all(doc, 'RegistroAnulacion')) idOf(anulacion).forEach((id) => expectXsdOrder(id, XSD.IDFacturaAnulada));
    for (const name of Object.keys(XSD).filter((n) => n !== 'IDFactura' && n !== 'IDFacturaAnulada')) {
      const found = all(doc, name);
      expect(found.length, name).toBeGreaterThan(0);
      found.forEach((el) => expectXsdOrder(el, XSD[name]));
    }
  });

  it("writes a corrective's FechaOperacion, the last day of the month it bills, in its place", () => {
    expect(all(doc, 'FechaOperacion').map((el) => el.text)).toEqual(['31-10-2026']);
  });

  it('escapes text', () => {
    expect(xml).toContain('<sf:NombreRazon>Jennifer Márquez &amp; García &lt;test&gt;</sf:NombreRazon>');
    expect(all(doc, 'NombreRazonEmisor')[0].text).toBe('Jennifer Márquez &amp; García &lt;test&gt;');
  });

  it('wraps the same message in a SOAP 1.1 envelope for the web service', () => {
    const envelope = parse(soapRequest(submission));
    expect(envelope.name).toBe('soapenv:Envelope');
    expect(envelope.attributes).toContain('xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/"');
    expect(envelope.children.map((c) => c.name)).toEqual(['soapenv:Header', 'soapenv:Body']);
    expect(envelope.children[1].children[0]).toEqual({ ...doc, attributes: '' });
  });
});

describe('submissions', () => {
  const template = state.records[0] as RegistroAlta;
  const numbered = (n: number, nif = '89890001K'): VerifactuRecord => ({ ...template, IDFactura: { ...template.IDFactura, IDEmisorFactura: nif, NumSerieFactura: `2026-${n}` } });

  it('splits at the 1000 records a message may carry, keeping the order', () => {
    const records = Array.from({ length: 2 * RECORDS_PER_SUBMISSION + 1 }, (_, i) => numbered(i));
    const batches = submissions(records);
    expect(batches.map((b) => b.records.length)).toEqual([1000, 1000, 1]);
    expect(batches.flatMap((b) => b.records)).toEqual(records);
    expect(batches[0].obligado).toEqual({ NombreRazon: settings.fiscal.name, NIF: '89890001K' });
  });

  it('starts a new message when the issuer changes', () => {
    expect(submissions([numbered(1), numbered(2, '12345678Z'), numbered(3)]).map((b) => b.obligado.NIF)).toEqual(['89890001K', '12345678Z', '89890001K']);
  });

  it('refuses a message the XSD would not take', () => {
    const obligado = { NombreRazon: 'X', NIF: '89890001K' };
    expect(() => regFactuXml({ obligado, records: [] })).toThrow(RangeError);
    expect(() => regFactuXml({ obligado, records: Array.from({ length: 1001 }, (_, i) => numbered(i)) })).toThrow(RangeError);
    expect(() => regFactuXml({ obligado, records: [numbered(1, '12345678Z')] })).toThrow(RangeError);
  });
});

describe('exportFiles', () => {
  it('exports the chain as one dated file, or numbered files when it needs several messages', () => {
    expect(exportFiles(state.records, '2026-11-23')).toEqual([{ name: 'verifactu-registros-2026-11-23.xml', xml: regFactuXml(submissions(state.records)[0]) }]);
    const many = Array.from({ length: RECORDS_PER_SUBMISSION + 1 }, () => state.records[0]);
    expect(exportFiles(many, '2026-11-23').map((f) => f.name)).toEqual(['verifactu-registros-2026-11-23-1.xml', 'verifactu-registros-2026-11-23-2.xml']);
  });
});

describe('a recipient with a foreign document', () => {
  it('writes IDOtro in the XSD order: CodigoPais, IDType, ID (IDOtroType)', async () => {
    const passport = { ...run.invoices[2], billTo: { ...run.invoices[2].billTo, taxId: 'AB1234567', foreignId: { type: '03' as const, country: 'FR' } } };
    const { state: withPassport } = await registerInvoices(initialVerifactuState, [passport], settings, now);
    const [idOtro] = all(parse(regFactuXml(submissions(withPassport.records)[0])), 'IDOtro');
    expectXsdOrder(idOtro, ['CodigoPais', 'IDType*', 'ID*']);
    expect(idOtro.children.map((c) => [local(c), c.text])).toEqual([
      ['CodigoPais', 'FR'],
      ['IDType', '03'],
      ['ID', 'AB1234567'],
    ]);
  });
});
