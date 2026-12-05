import { readFileSync } from 'node:fs';
import { buildMonthInvoices } from '../domain/invoices';
import type { Invoice, TemplateFonts } from '../domain/types';
import { novemberSessions, samplePatients, sampleSettings } from '../sample';
import type { InvoiceAssets, InvoiceFonts } from './pdf';

// Test fixtures for the documents tests (Node only; the panel never imports this file).

const read = (path: string) => new Uint8Array(readFileSync(new URL(path, import.meta.url)));
const files = new Map<string, Uint8Array>();
/** One array per file, as the panel's fetch cache gives, so roles sharing a file embed it once. */
const font = (name: string) => files.get(name) ?? files.set(name, read(`./fonts/${name}.ttf`)).get(name)!;

export const testFonts: Record<TemplateFonts, InvoiceFonts> = {
  'raleway-roboto': { name: font('Raleway-Bold'), title: font('Roboto-Bold'), regular: font('Roboto-Regular'), bold: font('Roboto-Bold'), italic: font('Roboto-Italic') },
  'lora-figtree': { name: font('Lora-SemiBold'), title: font('Lora-Medium'), regular: font('Figtree-Regular'), bold: font('Figtree-SemiBold'), italic: font('Figtree-Regular') },
};

export const herLogo = read('./logos/eden-jennifer.png');
export const rotuloLogo = read('../../../src/assets/eden-rotulo-transparente.png');

/** "Su diseño": Raleway and Roboto with her logo. */
export const testAssets: InvoiceAssets = { fonts: testFonts['raleway-roboto'], logo: herLogo };

// Clara and Raúl have no DNI in the design data; valid made-up ones let November issue.
const patients = samplePatients.map((p, i) => (p.dni || p.tutor ? p : { ...p, dni: ['12345678Z', '00000000T'][i % 2] }));
const run = buildMonthInvoices(patients, novemberSessions, '2026-11', sampleSettings, '2026-11-30');
if (run.status !== 'ready') throw new Error('November should issue');

/** November of the design data issued: 2026-108 to 2026-118. */
export const sampleInvoices: Invoice[] = run.invoices;
export const invoiceOf = (patientId: string): Invoice => sampleInvoices.find((i) => i.patientId === patientId)!;
