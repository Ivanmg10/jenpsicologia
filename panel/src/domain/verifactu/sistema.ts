import { spanishNifIsValid } from '../dni';
import type { VerifactuProducer } from '../types';
import { fechaAeat, invoiceIdOf, normalNif } from './fields';
import type { SiNo, SistemaInformatico, VerifactuRecord } from './types';

// This billing system as the AEAT identifies it (SistemaInformaticoType; DR v1.0 sheet 5; Orden HAC/1177/2024 anexo
// 2.6) and the producer's declaración responsable (Orden HAC/1177/2024 art. 15).

const spanishList = new Intl.ListFormat('es', { type: 'conjunction' });

/** "faltan el nombre, el NIF y la dirección", or "falta el NIF" for one. */
export const faltanText = (gaps: string[]): string => `${gaps.length > 1 ? 'faltan' : 'falta'} ${spanishList.format(gaps)}`;

/** What the producer's details (Ajustes > VeriFactu) still lack or get wrong, in her words; empty once complete. */
export function producerGaps(producer: VerifactuProducer | undefined): string[] {
  const gaps: string[] = [];
  if (!producer?.name.trim()) gaps.push('el nombre');
  if (!producer?.taxId.trim()) gaps.push('el NIF');
  else if (!spanishNifIsValid(producer.taxId)) gaps.push('un NIF válido');
  if (!producer?.address.trim()) gaps.push('la dirección');
  if (!producer?.place.trim()) gaps.push('el lugar de firma');
  if (!producer?.signedOn) gaps.push('la fecha de firma');
  return gaps;
}

export const SISTEMA = {
  /** Up to 30 characters. */
  nombre: 'Panel Edén',
  /** Two characters, each an upper-case letter other than Ñ or a digit (Validaciones v1.2.2, 3.1.5). */
  id: 'PE',
  version: '0.2.0',
  /** This installation. A new one (the server that will send to the AEAT) takes a new number and starts its own chain. */
  instalacion: '1',
  /** Built only to work as VERI*FACTU: it neither signs records nor keeps the event log a non-VERI*FACTU system needs. */
  soloVerifactu: 'S',
  /** Built for one taxpayer: her. */
  multiOT: 'N',
} as const;

/**
 * The block every record carries, naming the producer as Ajustes > VeriFactu holds it (empty until typed: the block is
 * outside the huella, and sending refuses an incomplete producer, registro.ts). IndicadorMultiplesOT must come from the
 * taxpayers the system holds, never from a setting (DR v1.0 sheet 5), so it is computed from the issuers in the chain
 * plus the record's own.
 */
export function sistemaInformatico(records: VerifactuRecord[], emisor: string, producer: VerifactuProducer | undefined): SistemaInformatico {
  const issuers = new Set([emisor, ...records.map((record) => invoiceIdOf(record).IDEmisorFactura)]);
  const multiples: SiNo = issuers.size > 1 ? 'S' : 'N';
  return {
    NombreRazon: producer?.name.trim() ?? '',
    NIF: normalNif(producer?.taxId ?? ''),
    NombreSistemaInformatico: SISTEMA.nombre,
    IdSistemaInformatico: SISTEMA.id,
    Version: SISTEMA.version,
    NumeroInstalacion: SISTEMA.instalacion,
    TipoUsoPosibleSoloVerifactu: SISTEMA.soloVerifactu,
    TipoUsoPosibleMultiOT: SISTEMA.multiOT,
    IndicadorMultiplesOT: multiples,
  };
}

export const DECLARACION_TITULO = 'DECLARACIÓN RESPONSABLE DEL SISTEMA INFORMÁTICO DE FACTURACIÓN';

/** A producer's detail as the declaración prints it, or what is missing in its place. */
const orMissing = (value: string | undefined, missing: string) => value?.trim() || `Falta ${missing} (Ajustes, VeriFactu)`;

/**
 * Art. 15.1 a) to l), in that order, each value after the text that describes it; `faltan` lists the producer's details
 * still missing, each of which reads "Falta …" in its place until typed.
 */
export function declaracionResponsable(producer: VerifactuProducer | undefined): { titulo: string; faltan: string[]; apartados: [descripcion: string, valor: string][] } {
  const yesNo = (value: SiNo) => (value === 'S' ? 'Sí' : 'No');
  const nif = producer?.taxId.trim() ? (spanishNifIsValid(producer.taxId) ? normalNif(producer.taxId) : `${producer.taxId.trim()} (NIF no válido)`) : '';
  const place = producer?.place.trim() ?? '';
  const signedOn = producer?.signedOn ? fechaAeat(producer.signedOn).replace(/-/g, '/') : '';
  const unsigned = [!signedOn && 'la fecha', !place && 'el lugar'].filter(Boolean);
  return {
    titulo: DECLARACION_TITULO,
    faltan: producerGaps(producer),
    apartados: [
      ['a) Nombre del sistema informático', SISTEMA.nombre],
      ['b) Código identificador del sistema informático', SISTEMA.id],
      ['c) Identificador completo de la versión', SISTEMA.version],
      [
        'd) Componentes, hardware y software, y funcionalidades',
        'Aplicación web que se usa desde el navegador del ordenador o del móvil; no incluye hardware propio. ' +
          'Registra pacientes y sesiones, emite cada mes las facturas con numeración correlativa, genera y encadena el ' +
          'registro de facturación de cada factura con su huella SHA-256, imprime el código QR tributario y prepara ' +
          'los registros en XML para su remisión a la AEAT.',
      ],
      ['e) Solo puede funcionar exclusivamente como «VERI*FACTU»', yesNo(SISTEMA.soloVerifactu)],
      ['f) Permite llevar la facturación de varios obligados tributarios', yesNo(SISTEMA.multiOT)],
      ['g) Tipos de firma de los registros si no se usa como «VERI*FACTU»', 'No aplica: solo funciona como «VERI*FACTU».'],
      ['h) Nombre y apellidos o razón social de la persona o entidad productora', orMissing(producer?.name, 'el nombre o la razón social')],
      ['i) NIF de la persona o entidad productora', orMissing(nif, 'el NIF')],
      ['j) Dirección postal completa de contacto', orMissing(producer?.address, 'la dirección')],
      [
        'k) Cumplimiento',
        `La persona o entidad productora hace constar que el sistema informático ${SISTEMA.nombre}, en su versión ` +
          `${SISTEMA.version}, cumple con lo dispuesto en el artículo 29.2.j) de la Ley 58/2003, de 17 de diciembre, ` +
          'General Tributaria, en el Reglamento que establece los requisitos que deben adoptar los sistemas y programas ' +
          'informáticos o electrónicos que soporten los procesos de facturación de empresarios y profesionales, y la ' +
          'estandarización de formatos de los registros de facturación, aprobado por el Real Decreto 1007/2023, de 5 de ' +
          'diciembre, en la Orden HAC/1177/2024, de 17 de octubre, y en la sede electrónica de la Agencia Estatal de ' +
          'Administración Tributaria para todo aquello que complete las especificaciones de dicha orden.',
      ],
      [
        'l) Fecha y lugar de suscripción',
        unsigned.length ? `Falta${unsigned.length > 1 ? 'n' : ''} ${unsigned.join(' y ')} de firma (Ajustes, VeriFactu)` : `${signedOn}, ${place}, España`,
      ],
    ],
  };
}
