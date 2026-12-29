// The panel's data model: plain data, no UI. Money is integer cents; dates are ISO strings on her local calendar.

import type { PatientStatus } from '../../supabase/functions/_shared/contract';

/** A patient's state, shared with the Notion connector: Activo, Seguimiento or Fin de tratamiento (domain/patientStatus.ts). */
export type { PatientStatus };

export type Modality = 'online' | 'inPerson';
/** Id of one of her payment methods (Settings.paymentMethods): cash, transfer, bizum, card or one she added. */
export type PaymentMethod = string;
/** Id of one of her booking origins (Settings.origins): direct, doctoralia or one she added. */
export type Origin = string;
export type SessionStatus = 'done' | 'upcoming' | 'noShow';
/** What a session record is: a session she holds, or an informe (a psychological report) she writes for the patient. */
export type SessionKind = 'session' | 'report';
/** Where the record came from (how it was booked is `origin`). */
export type SessionSource = 'panel' | 'googleCalendar' | 'notion';
export type Theme = 'auto' | 'dia' | 'noche';

/** A calendar month, 'YYYY-MM'. */
export type Month = string;
/** A calendar date, 'YYYY-MM-DD'. */
export type IsoDate = string;

/**
 * A document other than a Spanish DNI or NIE that identifies the person billed (domain/idDocument.ts): its kind as
 * VeriFactu's IDOtro names it (lista L7: 02 NIF-IVA, 03 pasaporte, 04 documento oficial de identificación expedido por el
 * país de residencia, 05 certificado de residencia, 06 otro documento probatorio) and the country that issued it.
 */
export interface ForeignId {
  type: '02' | '03' | '04' | '05' | '06';
  /** ISO 3166-1 alpha-2 (CodigoPais). */
  country: string;
}

/** The parent or guardian a minor's invoices go to. */
export interface Tutor {
  name: string;
  /** The number of their DNI or NIE, or of the document `foreignId` names. */
  dni: string | null;
  /** Absent for a Spanish DNI or NIE. */
  foreignId?: ForeignId;
  address?: string;
  postalCode?: string;
  city?: string;
  province?: string;
  phone?: string;
  /** Where a minor's email reminders go (never the child's own). */
  email?: string;
}

export interface Patient {
  id: string;
  /** Her sequential patient number (Notion "Número"); a month's invoices follow it. */
  number: number;
  name: string;
  /** active: in treatment; followUp: seguimiento (occasional check-ins, still a current patient); ended: fin de tratamiento. */
  status: PatientStatus;
  /** The number of their DNI or NIE, or of the document `foreignId` names. */
  dni: string | null;
  /** Absent for a Spanish DNI or NIE. */
  foreignId?: ForeignId;
  /** Defaults for a new session. */
  modality: Modality;
  priceCents: number;
  defaultPayment: PaymentMethod | null;
  /**
   * The first session's day, which she can set on the file (Primera sesión); or only its month ('YYYY-MM', read as its
   * first day), as imports before 2026-12 kept it, until a day replaces it.
   */
  since: IsoDate | Month | null;
  phone?: string;
  email?: string;
  address?: string;
  postalCode?: string;
  city?: string;
  province?: string;
  /** Hidden from lists; kept because issued invoices name them (patients without invoices are deleted instead). */
  archived?: boolean;
  tutor?: Tutor;
  privateNotes?: string;
  /** Their own video call (a Google Meet she keeps for them), an https address (domain/meet.ts). */
  meetLink?: string;
  notionPageId?: string;
}

export interface Session {
  id: string;
  patientId: string;
  /**
   * Absent reads as a session. An informe is billed on the patient's month invoice at the price she sets (its own line,
   * Ajustes > Plantilla's informe concept) and is no appointment: it has no time (''), is 'done' from the start, and stays
   * out of the week grid, Hoy's agenda, clash checks and Google Calendar. Its modality is the patient's, never printed.
   */
  kind?: SessionKind;
  /** The day it was held, or the day an informe was delivered. */
  date: IsoDate;
  /** 'HH:MM'; '' for an informe and for a session imported without one. */
  time: string;
  modality: Modality;
  priceCents: number;
  status: SessionStatus;
  /** How it was paid; null while unpaid. */
  payment: PaymentMethod | null;
  /** A no-show is invoiced only when she marks it billable. */
  noShowBillable?: boolean;
  source: SessionSource;
  /** How it was booked; absent reads as direct (Directa). */
  origin?: Origin;
  gcalEventId?: string;
  notionPageId?: string;
  note?: string;
  /** Invoiced in her previous system (the Notion import marks the months before the panel): never invoiced here. */
  billedOutside?: boolean;
  /** When she was reminded of it (ISO timestamp): by WhatsApp from Hoy, or by the email sender. Moving it clears this. */
  remindedAt?: string;
  reminderChannel?: 'whatsapp' | 'email';
}

/** One line of her own to-do list (Hoy > Mis tareas): hers alone, never sent to Notion or Google. */
export interface Task {
  id: string;
  text: string;
  done: boolean;
  /** The day it is due; due today or earlier, it shows in Por hacer too. */
  due?: IsoDate;
  /** ISO timestamp. */
  createdAt: string;
}

/** Her own details as printed on every invoice. */
export interface FiscalData {
  name: string;
  taxId: string;
  address: string;
  /** Colegiada number. */
  licence: string;
  /** Printed under her name, e.g. "Psicóloga General Sanitaria". */
  profession?: string;
  /** Her account for transfers, grouped in fours as invoices print it. */
  iban?: string;
  email?: string;
  phone?: string;
}

export interface InvoiceLine {
  /** The concept as printed: her text for the session's modality or for an informe (template), or the clinic line's. */
  description: string;
  date?: IsoDate;
  sessionId?: string;
  /** The clinic line it bills (ClinicLine.id), so the next month's close starts from its quantity. */
  clinicLine?: string;
  quantity: number;
  unitCents: number;
  amountCents: number;
}

/** Who an invoice is addressed to ("A la atención de"): the patient, a minor's guardian, or the clinic. */
export interface BillTo {
  name: string;
  /** Their NIF, DNI or NIE, or the number of the document `foreignId` names. */
  taxId: string | null;
  /** Absent for a Spanish NIF, DNI or NIE. */
  foreignId?: ForeignId;
  address?: string;
  postalCode?: string;
  city?: string;
  province?: string;
  phone?: string;
}

/** An invoice before it has a number: what a month would issue. */
export interface InvoiceDraft {
  kind: 'patient' | 'clinic';
  patientId: string | null;
  month: Month;
  /** The day it is issued (RD 1619/2012 art. 11.1): the day its VeriFactu record is generated too. */
  date: IsoDate;
  billTo: BillTo;
  lines: InvoiceLine[];
  /**
   * The invoice's importe total: its lines added up, which is its base imponible (her services are VAT-exempt), before
   * any retention. VeriFactu's ImporteTotal (domain/verifactu/registro.ts).
   */
  totalCents: number;
  /** IRPF the client withholds (the clinic does); it pays totalCents less this (amountDue). Absent: none. */
  retention?: Retention;
}

/** IRPF withheld on her fees by a business client and paid to the tax office on her account (RIRPF art. 95.1). */
export interface Retention {
  /** The rate, e.g. 15. */
  percent: number;
  /** totalCents × percent, to the cent (domain/clinic.ts percentOf). */
  amountCents: number;
}

export interface Invoice extends InvoiceDraft {
  billTo: BillTo & { taxId: string };
  /** The numbering it took: hers, the clinic's own, or the rectificativas' (RD 1619/2012 art. 6.1.a). */
  series: 'general' | 'clinic' | 'rectification';
  sequence: number;
  year: number;
  number: string;
  /** Her details and the legal text as they were when the invoice was issued. */
  issuer: FiscalData;
  legalText: string;
  /** The design it was issued with, so a later change to the template never changes it (absent before templates). */
  template?: InvoiceTemplate;
  /** Number of the invoice this one corrects (a factura rectificativa por sustitución). */
  corrects?: string;
  /** Why and how a factura rectificativa corrects `corrects` (domain/rectify.ts builds it). */
  rectification?: Rectification;
  /** The tax-office record, set when the invoice is issued. */
  verifactu?: InvoiceVerifactu;
}

/**
 * A factura rectificativa por sustitución: it replaces the whole invoice it corrects, which stays issued. `type` is the
 * AEAT's TipoFactura for its cause (VeriFactu "Diseño de registros" v1.0, lista L2): R1 error fundado en derecho or
 * art. 80 Uno y Dos LIVA (the amount was wrong, a return, a discount), R4 any other cause (a wrong name, NIF or
 * address). R2 and R3 (art. 80 Tres y Cuatro) concern VAT charged on taxed operations; hers are exempt.
 */
export interface Rectification {
  type: 'R1' | 'R4';
  /** The cause in words, printed on the invoice (RD 1619/2012 art. 15: it states that it rectifies, and why). */
  reason: string;
  /** What the corrected invoice said, which a substitution states (VeriFactu ImporteRectificacion). */
  corrected: { number: string; date: IsoDate; baseCents: number; taxCents: number };
}

/** An issued invoice's VeriFactu record, as the invoice and its QR need it. */
export interface InvoiceVerifactu {
  /** SHA-256 fingerprint chained to the previous record, uppercase hex. */
  hash: string;
  /** When the record was generated, ISO 8601 with offset. */
  generatedAt: string;
  /** URL the printed QR encodes, set only while sending to the AEAT is active (production). */
  qrUrl?: string;
  /**
   * recorded: generated and chained, sending not active yet (no QR printed). test: generated in test mode, never sent
   * (no QR printed). pending, accepted, rejected: sending active; only these invoices print the tax QR.
   */
  status: 'recorded' | 'test' | 'pending' | 'accepted' | 'rejected';
}

/** One invoice series: how its numbers print and where it stands. */
export interface Numbering {
  prefix: string;
  /** Prints the invoice's year and a hyphen before the sequence. */
  includeYear: boolean;
  /** With includeYear, the year's last two digits only: "26-077" instead of "2026-077". */
  shortYear?: boolean;
  /** Zero-padded width of the sequence. */
  digits: number;
  /** Starts again at 1 with the first invoice of each year. */
  yearlyReset: boolean;
  last: { year: number; sequence: number } | null;
}

/** How a clinic line prices one unit: a fixed amount, or her percentage of a price (70% of a 60 € session). Null: still empty. */
export type ClinicPrice = { kind: 'fixed'; cents: number | null } | { kind: 'percent'; percent: number | null; ofCents: number | null };

/** One service on her monthly clinic invoice, in her words and at her price (Ajustes > Clínica). */
export interface ClinicLine {
  id: string;
  /** The concept as printed. */
  label: string;
  /** Offered at month close; switched off, it stays for her to switch back on. */
  enabled: boolean;
  price: ClinicPrice;
}

/** The clinic that settles her sessions there once a month, and how she invoices it. */
export interface Clinic {
  enabled: boolean;
  /** Whom the invoice is addressed to ("A la atención de"): the clinic's owner, or the clinic itself. */
  name: string;
  /** Their NIF or DNI. */
  taxId: string | null;
  address?: string;
  postalCode?: string;
  city?: string;
  province?: string;
  /** The lines of her invoice, in her order. */
  lines: ClinicLine[];
  /** IRPF the clinic withholds, in percent: 15, or 7 in a professional's first years (RIRPF art. 95.1); 0 for none. */
  retentionPercent: number;
  /** Its own series, or null to share the general one. */
  numbering: Numbering | null;
}

export interface WorkingDay {
  /** 1 = Monday … 7 = Sunday. */
  weekday: number;
  start: string;
  end: string;
}

export interface Settings {
  /** False until she finishes the first-sign-in wizard (Bienvenida); the panel sends her there until then. */
  onboarded: boolean;
  fiscal: FiscalData;
  numbering: Numbering;
  /**
   * Her facturas rectificativas' own series (RD 1619/2012 art. 6.1.a: "series específicas"), stored from the start
   * (defaults, seed, the wizard's numbering step), because issue_invoices moves only a stored series.
   */
  rectificationNumbering: Numbering;
  /** VAT exemption wording printed on every invoice. */
  legalText: string;
  /** Her invoice design; the default ("Su diseño") until she changes it in Ajustes > Plantilla de factura. */
  template?: InvoiceTemplate;
  /** Logos she uploaded, by the key a template names them with; kept while any issued invoice uses one. */
  logos?: Record<string, string>;
  /** Default price of a new patient's sessions, and of an informe once she sets one (absent: she types it each time). */
  prices: Record<Modality, number> & { report?: number };
  hours: { sessionMinutes: number; days: WorkingDay[] };
  /** Null until she sets the clinic up. */
  clinic: Clinic | null;
  /** Months she said had no clinic invoice (Cerrar el mes), so Hoy stops asking for one. */
  clinicSkipped?: Month[];
  theme: Theme;
  /** Who signs in (Ajustes > Perfil); unset until she edits it, then screens fall back to the fiscal name. */
  profile?: Profile;
  /** Payment method a new patient starts with. */
  defaultPayment?: PaymentMethod;
  /**
   * The last month she invoiced outside the panel (Bienvenida, Ajustes > Facturación): it and earlier take no invoice
   * here. Absent until she sets it, null once she clears it (a settings patch cannot remove a key).
   */
  billedOutsideUntil?: Month | null;
  /** Her payment methods in her order (Ajustes > Cobros y origen); unset until she edits them, then the built-ins. */
  paymentMethods?: Choice[];
  /** How sessions get booked, in her order; unset until she edits them, then the built-ins. */
  origins?: Choice[];
  security?: SecuritySettings;
  googleCalendar?: GoogleCalendarSettings;
  notion?: NotionSettings;
  /** Session reminders (Ajustes > Recordatorios); readSettings fills the defaults (domain/reminders.ts). */
  reminders?: ReminderSettings;
  /** The day of her last complete "Descargar todo", documents included; Hoy asks for the next one a month later. */
  lastBackup?: IsoDate;
  /** Who produced this billing system (Ajustes > VeriFactu): its declaración responsable and every record name them. */
  verifactuProducer?: VerifactuProducer;
}

/** The producer of the billing system, as Orden HAC/1177/2024 art. 15.1 h) to j) and l) ask; empty until typed. */
export interface VerifactuProducer {
  /** Nombre y apellidos o razón social. */
  name: string;
  /** Its Spanish NIF (a person's or an entity's). */
  taxId: string;
  /** Dirección postal completa de contacto. */
  address: string;
  /** Where the declaración is signed (lugar de suscripción). */
  place: string;
  /** The day it is signed, 'YYYY-MM-DD', or '' until then. */
  signedOn: IsoDate | '';
}

export interface ReminderSettings {
  /** The message, with {nombre} {dia} {hora} {modalidad} {enlace}: the WhatsApp text, and the email sender's. */
  template: string;
  /** The message to a minor's tutor, with {tutor} too. */
  templateMinor: string;
  /** How far ahead a session asks for its reminder: 24, 48 or 72 hours. */
  windowHours: number;
  /** The email sender reminds by itself once the panel's mail is set up. */
  emailAuto: boolean;
}

/** One entry of a list she edits herself: shown when enabled, kept (only switched off) once data uses it. */
export interface Choice {
  id: string;
  label: string;
  enabled: boolean;
}

export type TemplatePreset = 'su-diseno' | 'clasica' | 'minima';

/** Font roles on the invoice: her name, then everything else. */
export type TemplateFonts = 'raleway-roboto' | 'lora-figtree';

/** How the invoice looks. Colours are '#rrggbb'; the layout is her own template's (context: Ajustes > Plantilla). */
export interface InvoiceTemplate {
  /** The preset it started from: what the picker shows and "Restaurar" goes back to. */
  preset: TemplatePreset;
  /** 'builtin:<name>' for a logo shipped with the panel, a key of Settings.logos for one she uploaded, null for none. */
  logo: string | null;
  colors: {
    /** The band across the top. */
    band: string;
    /** "Factura", the table header and the total. */
    accent: string;
    /** Her name and the issue date. */
    heading: string;
    /** Subtotal and IVA labels. */
    labels: string;
  };
  fonts: TemplateFonts;
  /** Extra lines under her details, as she types them. */
  headerLines: string[];
  /** The line text for each modality, and for an informe (absent on designs saved before informes: reportConcept). */
  concepts: Record<Modality, string> & { report?: string };
  /** One line per modality (and informe) at each price with the number of sessions, or one line per session with its date. */
  lines: 'modality' | 'session';
  /** What she may leave out. Her NIF, her address and the address of the person billed always print (RD 1619/2012 art. 6.1.d and e). */
  show: {
    band: boolean;
    /** Alternating grey rows in the table. */
    stripes: boolean;
    phone: boolean;
    email: boolean;
    licence: boolean;
    profession: boolean;
    clientPhone: boolean;
    payment: boolean;
  };
}

export interface Profile {
  name: string;
  email: string;
  phone: string;
}

export interface SecuritySettings {
  /** Names show as initials when she signs in. */
  discreetByDefault: boolean;
  /** Sign out after this many idle minutes; null never. */
  autoLockMinutes: number | null;
}

export interface GoogleCalendarSettings {
  /** Calendar the sessions go to; empty means her main calendar. */
  calendar: string;
  /** What a session event shows of the patient. */
  eventTitle: 'name' | 'initials';
  createOnSave: boolean;
}

export interface NotionSettings {
  /** Which side wins: the panel writes to Notion, or Notion's changes are copied into the panel. */
  direction: 'panelToNotion' | 'notionToPanel';
}

/** Something to fix before (blocking) or to look at when (warning) issuing invoices. */
export type Problem =
  | { kind: 'missingName'; patientId: null }
  | { kind: 'missingTaxId'; patientId: string | null; billTo: string }
  | { kind: 'missingAddress'; patientId: string | null; billTo: string }
  | { kind: 'missingPrice'; patientId: null; line: string }
  | { kind: 'unknownPatient'; patientId: string; sessionIds: string[] }
  | { kind: 'invalidTaxId'; patientId: string; taxId: string }
  | { kind: 'unpaid'; patientId: string; sessionIds: string[] }
  | { kind: 'notHeld'; patientId: string; sessionIds: string[] };
