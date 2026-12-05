// The VeriFactu module (RD 1007/2023, Orden HAC/1177/2024): every issued invoice gets a chained registro de
// facturación, a fingerprint and a tax QR, and the records export as the AEAT's XML message. Sending needs a server.

export { printedQrUrl, verifactuQrDataUrl, verifactuQrUrl } from './qr';
export { problemText, registerAnnulment, registerInvoices, VerifactuError, verifactuProblems, type VerifactuProblem } from './registro';
export { huella, huellaInput, verifyChain, type ChainCheck } from './huella';
export { exportFiles, regFactuXml, soapRequest, submissions, RECORDS_PER_SUBMISSION, type Submission } from './xml';
export { invoiceIdOf, madridDate } from './fields';
export { declaracionResponsable, faltanText, producerGaps, SISTEMA } from './sistema';
export { submitterFor, testSubmitter, type SubmissionResult, type VerifactuSubmitter } from './envio';
export type * from './types';

import type { VerifactuState } from './types';

/** Records from her first invoice, nothing sent until sending is activated (obligatory from 1 July 2027). */
export const initialVerifactuState: VerifactuState = { mode: 'registro', lastHash: null, records: [] };
