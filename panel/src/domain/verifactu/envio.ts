import type { VerifactuState } from './types';

// Sending records to the AEAT. Not wired: it needs her qualified electronic certificate, which a browser app must not
// hold, so it runs on a server. This file fixes the seam: the panel builds the message (xml.ts) and hands it to a
// submitter; the test submitter sends nothing.
//
// What the server side needs (AEAT "Sistemas Informáticos de Facturación: remisión voluntaria" v1.0.3, 28/07/2025;
// SistemaFacturacion.wsdl, tikeV1.0; Orden HAC/1177/2024 arts. 4, 5 and 16):
// - Endpoint, SOAP 1.1 document style over HTTPS, UTF-8 (section 4.3), service sfVerifactu, operation
//   RegFactuSistemaFacturacion:
//     test (Portal de Pruebas Externas): https://prewww1.aeat.es/wlpl/TIKE-CONT/ws/SistemaFacturacion/VerifactuSOAP
//     production:                        https://www1.agenciatributaria.gob.es/wlpl/TIKE-CONT/ws/SistemaFacturacion/VerifactuSOAP
//   (prewww10 / www10 are the same service for seal certificates, "certificado de sello".)
// - Authentication: mutual TLS with a qualified electronic certificate (art. 5), hers or that of a representative
//   acting for her under RD 1065/2007 arts. 79 to 81 (colaboración social). Kept server-side, never in the browser.
// - Flow control (art. 16.2): wait t seconds after each submission, t starting at 60 and replaced by the
//   TiempoEsperaEnvio of every response, unless RECORDS_PER_SUBMISSION (1000) records are waiting first.
// - Records go in the order they were generated (art. 16.4). If sending fails, retry at least once an hour, flag the
//   affected messages (RemisionVoluntaria/Incidencia = S) and show her how many records are still unsent.
// - Responses (section 5.1): a SOAP Fault with faultcode soapenv:Server or no XML answer means send the same message
//   again; soapenv:Client means the message is wrong and must be fixed first. EstadoEnvio is Correcto,
//   ParcialmenteCorrecto or Incorrecto; each record's EstadoRegistro is Correcto, AceptadoConErrores or Incorrecto,
//   and an Incorrecto record is sent again corrected, with Subsanacion = S and RechazoPrevio = S.

/** RespuestaSuministro: the message's overall state (lista L18), or NoEnviado when nothing left the panel. */
export type SubmissionState = 'NoEnviado' | 'Correcto' | 'ParcialmenteCorrecto' | 'Incorrecto';

export interface SubmissionResult {
  state: SubmissionState;
  /** Seconds to wait before the next submission (TiempoEsperaEnvio). */
  waitSeconds: number;
}

export interface VerifactuSubmitter {
  /** Sends one SOAP message built by soapRequest(). */
  submit(xml: string): Promise<SubmissionResult>;
}

/** Art. 16.2: the wait between submissions before the AEAT has answered with its own. */
export const INITIAL_WAIT_SECONDS = 60;

/** Registro and test modes: nothing leaves the panel. */
export const testSubmitter: VerifactuSubmitter = {
  submit: async () => ({ state: 'NoEnviado', waitSeconds: INITIAL_WAIT_SECONDS }),
};

/** The submitter for a mode; production has none until the server side exists. */
export function submitterFor(mode: VerifactuState['mode']): VerifactuSubmitter {
  if (mode !== 'production') return testSubmitter;
  throw new Error('El envío a Hacienda todavía no está activado.');
}
