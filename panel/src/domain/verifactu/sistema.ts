import type { SiNo, SistemaInformatico, VerifactuRecord } from './types';
import { invoiceIdOf } from './fields';

// This billing system as the AEAT identifies it (SistemaInformaticoType; DR v1.0 sheet 5; Orden HAC/1177/2024 anexo
// 2.6) and the producer's declaración responsable (Orden HAC/1177/2024 art. 15).

/** The producer (art. 15.1.h to j). James fills these in before the declaración is signed. */
export const PRODUCTOR = { nombre: '[PRODUCTOR]', nif: '[NIF PRODUCTOR]', direccion: '[DIRECCIÓN PRODUCTOR]' } as const;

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
 * The block every record carries. IndicadorMultiplesOT must come from the taxpayers the system holds, never from a
 * setting (DR v1.0 sheet 5), so it is computed from the issuers in the chain plus the record's own.
 */
export function sistemaInformatico(records: VerifactuRecord[], emisor: string): SistemaInformatico {
  const issuers = new Set([emisor, ...records.map((record) => invoiceIdOf(record).IDEmisorFactura)]);
  const multiples: SiNo = issuers.size > 1 ? 'S' : 'N';
  return {
    NombreRazon: PRODUCTOR.nombre,
    NIF: PRODUCTOR.nif,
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

/** Art. 15.1 a) to l), in that order, each value after the text that describes it. */
export function declaracionResponsable(): { titulo: string; apartados: [descripcion: string, valor: string][] } {
  const yesNo = (value: SiNo) => (value === 'S' ? 'Sí' : 'No');
  return {
    titulo: DECLARACION_TITULO,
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
      ['h) Nombre y apellidos o razón social de la persona o entidad productora', PRODUCTOR.nombre],
      ['i) NIF de la persona o entidad productora', PRODUCTOR.nif],
      ['j) Dirección postal completa de contacto', PRODUCTOR.direccion],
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
      ['l) Fecha y lugar de suscripción', '[DÍA/MES/AÑO], [LOCALIDAD], España'],
    ],
  };
}
