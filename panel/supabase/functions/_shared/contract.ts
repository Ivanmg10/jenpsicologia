// Shapes the connector functions and the panel exchange. Import-free, so Deno and the panel's TypeScript both read it.

export type Provider = 'google' | 'notion';

/** One row of connector_status(): what the panel shows for a connection. */
export interface ConnectorStatus {
  provider: Provider;
  /** Her Google address or Notion workspace name. */
  account: string | null;
  connected_at: string;
  /** The provider refused the stored grant: she connects again. */
  broken: boolean;
  /** Notion only; empty for Google, whose choices live in settings. */
  config: NotionConfig;
  last_sync_at: string | null;
  pending: number;
  failing: number;
  last_error: string | null;
}

/** A calendar she owns, for the picker. */
export interface CalendarInfo {
  id: string;
  name: string;
  primary: boolean;
  timeZone: string;
}

/** A timed event in her calendar that no session owns: date and time on the calendar's clock. */
export interface InboxEvent {
  id: string;
  date: string;
  time: string;
  minutes: number;
  title: string;
  /** She said "No es sesión": the panel lists it only under "Ver ocultos", where "Mostrar" brings it back. */
  hidden?: boolean;
}

export interface NotionProperty {
  id: string;
  name: string;
  type: string;
  /** Option names of a select or status column. */
  options?: string[];
}

export interface NotionDataSource {
  id: string;
  title: string;
  url: string | null;
  properties: NotionProperty[];
}

/** A patient's state (Patient.status in the panel): Activo, Seguimiento (still a current patient) or Fin de tratamiento. */
export type PatientStatus = 'active' | 'followUp' | 'ended';

export type PatientField = 'name' | 'status' | 'number' | 'since' | 'price' | 'dni' | 'phone' | 'address';
export type SessionField = 'modality' | 'date' | 'patient' | 'price' | 'payment' | 'note' | 'noShow';

/** Notion column types each panel field can read from; unique_id and formula are read but never written. */
export const patientColumnTypes: Record<PatientField, string[]> = {
  name: ['title', 'rich_text'],
  status: ['select', 'status'],
  number: ['number', 'unique_id'],
  since: ['date'],
  price: ['number'],
  dni: ['rich_text'],
  phone: ['phone_number', 'rich_text'],
  address: ['rich_text'],
};
export const sessionColumnTypes: Record<SessionField, string[]> = {
  modality: ['title', 'select', 'rich_text'],
  date: ['date'],
  patient: ['relation'],
  price: ['number'],
  payment: ['select', 'status'],
  note: ['rich_text'],
  noShow: ['rich_text', 'select', 'status', 'checkbox'],
};
/** A record cannot be imported without these. */
export const requiredPatientFields: PatientField[] = ['name'];
export const requiredSessionFields: SessionField[] = ['modality', 'date', 'patient'];
export const readOnlyColumnTypes = ['unique_id', 'formula'];

export interface NotionColumn {
  id: string;
  name: string;
  type: string;
}

/** The mapping she confirms before importing; Panel → Notion writes back through the same columns. */
export interface NotionMapping {
  /** Her clock, from the browser that imported: Notion times are read and written in it. */
  timeZone: string;
  patients: {
    dataSourceId: string;
    columns: Partial<Record<PatientField, NotionColumn>>;
    /** Estado option → patient status. A status no option stands for is not written to Notion. */
    statusValues: Record<string, PatientStatus>;
  };
  sessions: {
    dataSourceId: string;
    columns: Partial<Record<SessionField, NotionColumn>>;
    /** Pagado option → the panel's payment method id, or null for an option that means unpaid. */
    paymentValues: Record<string, string | null>;
    /** What a session's Tipo says for each modality ("Cita online"); filled from her rows at import. */
    modalityText: { online: string; inPerson: string };
    /** What marks a no-show in its column ("NO ACUDE"). */
    noShowText: string;
    /** Whether her Fecha column holds times; set at import from her rows. */
    withTime: boolean;
  };
}

export type ReviewReason = 'noName' | 'noDate' | 'noPatient' | 'unknownPatient' | 'unknownModality' | 'unknownPayment';

/** A Notion row that was not imported, and why; fixed in Notion (or, for a payment, in Ajustes > Cobros), the next import takes it. */
export interface ImportReview {
  kind: 'patient' | 'session';
  title: string;
  reason: ReviewReason;
  url: string | null;
  /** unknownPayment: her Pagado option, which she can add as one of her methods. */
  payment?: string;
}

/** One of her payment methods as settings.paymentMethods lists it (Choice in panel/src/domain/types.ts). */
export interface PaymentChoice {
  id: string;
  label: string;
  enabled: boolean;
}

/** The methods every account starts with; settings.paymentMethods replaces the list once she edits it (Ajustes > Cobros). */
export const builtInPaymentMethods: readonly PaymentChoice[] = [
  { id: 'cash', label: 'Efectivo', enabled: true },
  { id: 'transfer', label: 'Transferencia', enabled: true },
  { id: 'bizum', label: 'Bizum', enabled: true },
  { id: 'card', label: 'Tarjeta', enabled: true },
];

/** Her payment methods from her settings data. */
export const paymentMethodsIn = (settings: { paymentMethods?: unknown }): readonly PaymentChoice[] =>
  Array.isArray(settings.paymentMethods) ? (settings.paymentMethods as PaymentChoice[]) : builtInPaymentMethods;

export interface ImportCounts {
  patients: number;
  sessions: number;
  duplicates: number;
}

export interface ImportResult extends ImportCounts {
  review: ImportReview[];
}

/** connector_tokens.config for Notion. */
export interface NotionConfig {
  workspaceId?: string;
  mapping?: NotionMapping;
  importedAt?: string;
  result?: ImportCounts & { review: number };
}

/** Why a connect round trip came back without a connection (the ?google= or ?notion= value on her return). */
export type ConnectOutcome = 'conectado' | 'cancelado' | 'permisos' | 'caducado' | 'error';
