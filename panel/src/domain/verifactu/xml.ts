import { invoiceIdOf } from './fields';
import type { Encadenamiento, IDFactura, RegistroAlta, RegistroAnulacion, SistemaInformatico, VerifactuRecord } from './types';

// The RegFactuSistemaFacturacion message that carries records to the AEAT. Namespaces and element order follow
// SuministroLR.xsd and SuministroInformacion.xsd (AEAT, tikeV1.0, read 23/11/2026); the message itself is described
// in "Sistemas Informáticos de Facturación: remisión voluntaria" v1.0.3 (28/07/2025), sections 4.3 and 6.2.2.

export const NS = {
  sfLR: 'https://www2.agenciatributaria.gob.es/static_files/common/internet/dep/aplicaciones/es/aeat/tike/cont/ws/SuministroLR.xsd',
  sf: 'https://www2.agenciatributaria.gob.es/static_files/common/internet/dep/aplicaciones/es/aeat/tike/cont/ws/SuministroInformacion.xsd',
  soapenv: 'http://schemas.xmlsoap.org/soap/envelope/',
} as const;

/** RegistroFactura maxOccurs in SuministroLR.xsd, which Orden HAC/1177/2024 art. 16.2 makes the limit per submission. */
export const RECORDS_PER_SUBMISSION = 1000;

/** One message: the taxpayer in the header (Cabecera/ObligadoEmision) and up to 1000 of its records. */
export interface Submission {
  obligado: { NombreRazon: string; NIF: string };
  records: VerifactuRecord[];
}

type XmlNode = [name: string, value: string | XmlNode[]];

const escapes: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };
const escape = (text: string) => text.replace(/[&<>"']/g, (c) => escapes[c]);

function print([name, value]: XmlNode, depth = 0, attributes = ''): string {
  const indent = '  '.repeat(depth);
  if (typeof value === 'string') return `${indent}<${name}${attributes}>${escape(value)}</${name}>`;
  if (value.length === 0) return `${indent}<${name}${attributes}/>`;
  return `${indent}<${name}${attributes}>\n${value.map((child) => print(child, depth + 1)).join('\n')}\n${indent}</${name}>`;
}

const sf = (name: string, value: XmlNode[1]): XmlNode => [`sf:${name}`, value];

const idFactura = (id: IDFactura): XmlNode[] => [
  sf('IDEmisorFactura', id.IDEmisorFactura),
  sf('NumSerieFactura', id.NumSerieFactura),
  sf('FechaExpedicionFactura', id.FechaExpedicionFactura),
];

const encadenamiento = (e: Encadenamiento): XmlNode =>
  sf('Encadenamiento', [
    'RegistroAnterior' in e ? sf('RegistroAnterior', [...idFactura(e.RegistroAnterior), sf('Huella', e.RegistroAnterior.Huella)]) : sf('PrimerRegistro', e.PrimerRegistro),
  ]);

const sistema = (s: SistemaInformatico): XmlNode =>
  sf('SistemaInformatico', [
    sf('NombreRazon', s.NombreRazon),
    sf('NIF', s.NIF),
    sf('NombreSistemaInformatico', s.NombreSistemaInformatico),
    sf('IdSistemaInformatico', s.IdSistemaInformatico),
    sf('Version', s.Version),
    sf('NumeroInstalacion', s.NumeroInstalacion),
    sf('TipoUsoPosibleSoloVerifactu', s.TipoUsoPosibleSoloVerifactu),
    sf('TipoUsoPosibleMultiOT', s.TipoUsoPosibleMultiOT),
    sf('IndicadorMultiplesOT', s.IndicadorMultiplesOT),
  ]);

/** RegistroFacturacionAltaType, its elements in the XSD's sequence. */
const alta = (r: RegistroAlta): XmlNode =>
  sf('RegistroAlta', [
    sf('IDVersion', r.IDVersion),
    sf('IDFactura', idFactura(r.IDFactura)),
    sf('NombreRazonEmisor', r.NombreRazonEmisor),
    sf('TipoFactura', r.TipoFactura),
    ...(r.TipoRectificativa ? [sf('TipoRectificativa', r.TipoRectificativa)] : []),
    ...(r.FacturasRectificadas ? [sf('FacturasRectificadas', r.FacturasRectificadas.map((id) => sf('IDFacturaRectificada', idFactura(id))))] : []),
    ...(r.ImporteRectificacion
      ? [sf('ImporteRectificacion', [sf('BaseRectificada', r.ImporteRectificacion.BaseRectificada), sf('CuotaRectificada', r.ImporteRectificacion.CuotaRectificada)])]
      : []),
    ...(r.FechaOperacion ? [sf('FechaOperacion', r.FechaOperacion)] : []),
    sf('DescripcionOperacion', r.DescripcionOperacion),
    sf(
      'Destinatarios',
      r.Destinatarios.map((d) =>
        sf('IDDestinatario', [
          sf('NombreRazon', d.NombreRazon),
          'NIF' in d
            ? sf('NIF', d.NIF)
            : sf('IDOtro', [...(d.IDOtro.CodigoPais ? [sf('CodigoPais', d.IDOtro.CodigoPais)] : []), sf('IDType', d.IDOtro.IDType), sf('ID', d.IDOtro.ID)]),
        ]),
      ),
    ),
    sf(
      'Desglose',
      r.Desglose.map((d) =>
        sf('DetalleDesglose', [
          sf('Impuesto', d.Impuesto),
          sf('ClaveRegimen', d.ClaveRegimen),
          sf('OperacionExenta', d.OperacionExenta),
          sf('BaseImponibleOimporteNoSujeto', d.BaseImponibleOimporteNoSujeto),
        ]),
      ),
    ),
    sf('CuotaTotal', r.CuotaTotal),
    sf('ImporteTotal', r.ImporteTotal),
    encadenamiento(r.Encadenamiento),
    sistema(r.SistemaInformatico),
    sf('FechaHoraHusoGenRegistro', r.FechaHoraHusoGenRegistro),
    sf('TipoHuella', r.TipoHuella),
    sf('Huella', r.Huella),
  ]);

/** RegistroFacturacionAnulacionType, its elements in the XSD's sequence. */
const anulacion = (r: RegistroAnulacion): XmlNode =>
  sf('RegistroAnulacion', [
    sf('IDVersion', r.IDVersion),
    sf('IDFactura', [
      sf('IDEmisorFacturaAnulada', r.IDFactura.IDEmisorFacturaAnulada),
      sf('NumSerieFacturaAnulada', r.IDFactura.NumSerieFacturaAnulada),
      sf('FechaExpedicionFacturaAnulada', r.IDFactura.FechaExpedicionFacturaAnulada),
    ]),
    encadenamiento(r.Encadenamiento),
    sistema(r.SistemaInformatico),
    sf('FechaHoraHusoGenRegistro', r.FechaHoraHusoGenRegistro),
    sf('TipoHuella', r.TipoHuella),
    sf('Huella', r.Huella),
  ]);

function regFactu({ obligado, records }: Submission): XmlNode {
  // The header NIF must be each record's issuer (Validaciones 3.1.3.1 and 3.1.4.1).
  if (records.length === 0 || records.length > RECORDS_PER_SUBMISSION || records.some((r) => invoiceIdOf(r).IDEmisorFactura !== obligado.NIF)) {
    throw new RangeError(`A submission carries 1 to ${RECORDS_PER_SUBMISSION} records of one issuer`);
  }
  return [
    'sfLR:RegFactuSistemaFacturacion',
    [
      ['sfLR:Cabecera', [sf('ObligadoEmision', [sf('NombreRazon', obligado.NombreRazon), sf('NIF', obligado.NIF)])]],
      ...records.map((r): XmlNode => ['sfLR:RegistroFactura', [r.tipo === 'alta' ? alta(r) : anulacion(r)]]),
    ],
  ];
}

const declaration = '<?xml version="1.0" encoding="UTF-8"?>';

/** The message as a standalone XML document (the export, and what a validator checks against the XSD). */
export const regFactuXml = (submission: Submission): string =>
  `${declaration}\n${print(regFactu(submission), 0, ` xmlns:sfLR="${NS.sfLR}" xmlns:sf="${NS.sf}"`)}\n`;

/** The message inside the SOAP 1.1 envelope the web service takes (remisión voluntaria v1.0.3, section 4.3). */
export const soapRequest = (submission: Submission): string =>
  `${declaration}\n${print(['soapenv:Envelope', [['soapenv:Header', []], ['soapenv:Body', [regFactu(submission)]]]], 0, ` xmlns:soapenv="${NS.soapenv}" xmlns:sfLR="${NS.sfLR}" xmlns:sf="${NS.sf}"`)}\n`;

/**
 * Splits the chain into messages, in order: one issuer per message (the header names it, taking the name from that
 * issuer's latest registro de alta) and at most RECORDS_PER_SUBMISSION records each.
 */
export function submissions(records: VerifactuRecord[]): Submission[] {
  const names = new Map<string, string>();
  for (const r of records) if (r.tipo === 'alta') names.set(r.IDFactura.IDEmisorFactura, r.NombreRazonEmisor);
  const batches: Submission[] = [];
  for (const record of records) {
    const nif = invoiceIdOf(record).IDEmisorFactura;
    const last = batches.at(-1);
    if (last && last.obligado.NIF === nif && last.records.length < RECORDS_PER_SUBMISSION) last.records.push(record);
    else batches.push({ obligado: { NombreRazon: names.get(nif) ?? nif, NIF: nif }, records: [record] });
  }
  return batches;
}

/** The chain as files to download: one XML message per submission, named in order when there are several. */
export function exportFiles(records: VerifactuRecord[], date: string): { name: string; xml: string }[] {
  const batches = submissions(records);
  return batches.map((batch, i) => ({
    name: `verifactu-registros-${date}${batches.length > 1 ? `-${i + 1}` : ''}.xml`,
    xml: regFactuXml(batch),
  }));
}
