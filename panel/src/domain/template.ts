import type { InvoiceTemplate, Session, Settings, TemplatePreset } from './types';

// Her invoice designs. "Su diseño" is her own Google Sheets template rebuilt (Ajustes > Plantilla de factura edits it);
// Clásica and Mínima are the same layout in the panel's brand and in black.

/** The VAT exemption note as her template words it; "Restaurar su diseño" puts it back. */
export const herNotes = '*Servicio exento de IVA. Art. 20. Uno. 3º Ley 37/1992';

/** An informe's line until she words it herself (Ajustes > Plantilla). */
export const reportConcept = 'Informe psicológico';

const concepts: InvoiceTemplate['concepts'] = {
  online: 'Servicios Sanitarios, Atención Psicológica Online',
  inPerson: 'Servicios Sanitarios, Atención Psicológica Presencial',
  report: reportConcept,
};

const show: InvoiceTemplate['show'] = {
  band: true,
  stripes: true,
  phone: true,
  email: false,
  licence: false,
  profession: false,
  clientPhone: true,
  payment: true,
};

export const templatePresets: Record<TemplatePreset, InvoiceTemplate> = {
  'su-diseno': {
    preset: 'su-diseno',
    logo: 'builtin:eden-jennifer',
    // Read from her template's PDF export: band and accent red, olive name and date, Sheets' blue labels.
    colors: { band: '#85200c', accent: '#85200c', heading: '#5e5d33', labels: '#2a3990' },
    fonts: 'raleway-roboto',
    headerLines: [],
    concepts,
    lines: 'modality',
    show,
  },
  clasica: {
    preset: 'clasica',
    logo: 'builtin:eden-rotulo',
    colors: { band: '#a42a2e', accent: '#a42a2e', heading: '#2a211b', labels: '#5b4b3d' },
    fonts: 'lora-figtree',
    headerLines: [],
    concepts,
    lines: 'session',
    show: { ...show, stripes: false, email: true, licence: true, profession: true },
  },
  minima: {
    preset: 'minima',
    logo: null,
    colors: { band: '#111111', accent: '#111111', heading: '#111111', labels: '#555555' },
    fonts: 'lora-figtree',
    headerLines: [],
    concepts,
    lines: 'session',
    show: { ...show, band: false, stripes: false, phone: false, clientPhone: false },
  },
};

export const presetNames: Record<TemplatePreset, string> = { 'su-diseno': 'Su diseño', clasica: 'Clásica', minima: 'Mínima' };

/** The design invoices are issued with now: the one she saved, else hers. */
export const templateOf = (settings: Pick<Settings, 'template'>): InvoiceTemplate => settings.template ?? templatePresets['su-diseno'];

/** The line text her template gives a session (its modality's) or an informe. */
export const conceptOf = (template: Pick<InvoiceTemplate, 'concepts'>, session: Pick<Session, 'kind' | 'modality'>): string =>
  session.kind === 'report' ? template.concepts.report?.trim() || reportConcept : template.concepts[session.modality];

/** A design saved before informes, with the informe's default text, so Ajustes shows it and "Su diseño" still matches. */
export const withReportConcept = (template: InvoiceTemplate): InvoiceTemplate =>
  template.concepts.report === undefined ? { ...template, concepts: { ...template.concepts, report: reportConcept } } : template;

/** A preset's look on her template: colours, fonts, logo, lines and fields change; her concepts and extra lines stay. */
export const withPreset = (template: InvoiceTemplate, preset: TemplatePreset): InvoiceTemplate => ({
  ...templatePresets[preset],
  concepts: template.concepts,
  headerLines: template.headerLines,
});

/** Logo keys in use: by her template and by any issued invoice, which must keep rendering as it was issued. */
export function logosInUse(template: InvoiceTemplate, invoices: { template?: InvoiceTemplate }[]): Set<string> {
  return new Set([template.logo, ...invoices.map((i) => i.template?.logo)].filter((key): key is string => !!key && !key.startsWith('builtin:')));
}
