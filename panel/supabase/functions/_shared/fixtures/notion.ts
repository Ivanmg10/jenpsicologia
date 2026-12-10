// Notion responses recorded in the shapes the API reference shows (version 2026-03-11), with her column names from
// context/brief.md and the fictional practice's patients. https://developers.notion.com/reference

import type { NotionMapping } from '../contract.ts';

export const PATIENTS_DS = '1f6c3a2b-0000-4000-8000-0000000000a1';
export const SESSIONS_DS = '1f6c3a2b-0000-4000-8000-0000000000b1';
export const page = (n: number) => `2a9e7f10-0000-4000-8000-${String(n).padStart(12, '0')}`;

export const tokenResponse = {
  access_token: 'ntn_test_access',
  token_type: 'bearer',
  refresh_token: 'nrt_test_refresh',
  bot_id: 'b0b0b0b0-0000-4000-8000-000000000001',
  workspace_id: 'w0w0w0w0-0000-4000-8000-000000000001',
  workspace_name: 'Edén Psicología',
  workspace_icon: null,
  owner: { type: 'user', user: { object: 'user', id: 'u0u0u0u0-0000-4000-8000-000000000001' } },
  duplicated_template_id: null,
  request_id: 'r0r0r0r0-0000-4000-8000-000000000001',
};

const rich = (text: string) => (text ? [{ type: 'text', text: { content: text, link: null }, annotations: {}, plain_text: text, href: null }] : []);
const option = (name: string) => ({ id: name.slice(0, 4), name, color: 'default', description: null });

export const patientsSource = {
  object: 'data_source',
  id: PATIENTS_DS,
  title: rich('Pacientes'),
  parent: { type: 'database_id', database_id: '1f6c3a2b-0000-4000-8000-0000000000a0' },
  url: 'https://www.notion.so/1f6c3a2b0000400080000000000000a0',
  in_trash: false,
  properties: {
    Nombre: { id: 'title', name: 'Nombre', type: 'title', title: {} },
    Estado: { id: 'sEst', name: 'Estado', type: 'select', select: { options: [option('Activo'), option('Fin tratamiento')] } },
    'Número': { id: 'sNum', name: 'Número', type: 'number', number: { format: 'number' } },
    'Fecha primera sesión': { id: 'sFec', name: 'Fecha primera sesión', type: 'date', date: {} },
    Precio: { id: 'sPre', name: 'Precio', type: 'number', number: { format: 'euro' } },
    DNI: { id: 'sDni', name: 'DNI', type: 'rich_text', rich_text: {} },
    'Teléfono': { id: 'sTel', name: 'Teléfono', type: 'phone_number', phone_number: {} },
    'Dirección': { id: 'sDir', name: 'Dirección', type: 'rich_text', rich_text: {} },
  },
};

export const sessionsSource = {
  object: 'data_source',
  id: SESSIONS_DS,
  title: rich('Sesiones Mensuales'),
  parent: { type: 'database_id', database_id: '1f6c3a2b-0000-4000-8000-0000000000b0' },
  url: 'https://www.notion.so/1f6c3a2b0000400080000000000000b0',
  in_trash: false,
  properties: {
    Tipo: { id: 'title', name: 'Tipo', type: 'title', title: {} },
    Fecha: { id: 'tFec', name: 'Fecha', type: 'date', date: {} },
    Pacientes: { id: 'tPac', name: 'Pacientes', type: 'relation', relation: { database_id: '1f6c3a2b-0000-4000-8000-0000000000a0', data_source_id: PATIENTS_DS, type: 'dual_property', dual_property: {} } },
    Tratamiento: { id: 'tTra', name: 'Tratamiento', type: 'rich_text', rich_text: {} },
    Precio: { id: 'tPre', name: 'Precio', type: 'number', number: { format: 'euro' } },
    Pagado: { id: 'tPag', name: 'Pagado', type: 'select', select: { options: [option('Efectivo'), option('Transferencia'), option('Bizum'), option('Tarjeta')] } },
    Anotaciones: { id: 'tAno', name: 'Anotaciones', type: 'rich_text', rich_text: {} },
  },
};

export const searchResponse = { object: 'list', type: 'page_or_data_source', page_or_data_source: {}, results: [patientsSource, sessionsSource], next_cursor: null, has_more: false };

const pageOf = (id: string, dataSource: string, properties: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({
  object: 'page',
  id,
  created_time: '2026-03-04T09:00:00.000Z',
  last_edited_time: '2026-11-20T09:00:00.000Z',
  in_trash: false,
  is_locked: false,
  url: `https://www.notion.so/${id.replace(/-/g, '')}`,
  public_url: null,
  parent: { type: 'data_source_id', data_source_id: dataSource },
  properties,
  ...extra,
});

export function patientPage(n: number, p: { name: string; estado?: string | null; numero?: number | null; fecha?: string | null; precio?: number | null; dni?: string; telefono?: string | null; direccion?: string }, extra: Record<string, unknown> = {}) {
  return pageOf(page(n), PATIENTS_DS, {
    Nombre: { id: 'title', type: 'title', title: rich(p.name) },
    Estado: { id: 'sEst', type: 'select', select: p.estado ? option(p.estado) : null },
    'Número': { id: 'sNum', type: 'number', number: p.numero ?? null },
    'Fecha primera sesión': { id: 'sFec', type: 'date', date: p.fecha ? { start: p.fecha, end: null, time_zone: null } : null },
    Precio: { id: 'sPre', type: 'number', number: p.precio ?? null },
    DNI: { id: 'sDni', type: 'rich_text', rich_text: rich(p.dni ?? '') },
    'Teléfono': { id: 'sTel', type: 'phone_number', phone_number: p.telefono ?? null },
    'Dirección': { id: 'sDir', type: 'rich_text', rich_text: rich(p.direccion ?? '') },
  }, extra);
}

export function sessionPage(n: number, s: { tipo: string; fecha?: string | null; paciente?: string[]; tratamiento?: string; precio?: number | null; pagado?: string | null; anotaciones?: string }) {
  return pageOf(page(n), SESSIONS_DS, {
    Tipo: { id: 'title', type: 'title', title: rich(s.tipo) },
    Fecha: { id: 'tFec', type: 'date', date: s.fecha ? { start: s.fecha, end: null, time_zone: null } : null },
    Pacientes: { id: 'tPac', type: 'relation', relation: (s.paciente ?? []).map((id) => ({ id })), has_more: false },
    Tratamiento: { id: 'tTra', type: 'rich_text', rich_text: rich(s.tratamiento ?? '') },
    Precio: { id: 'tPre', type: 'number', number: s.precio ?? null },
    Pagado: { id: 'tPag', type: 'select', select: s.pagado ? option(s.pagado) : null },
    Anotaciones: { id: 'tAno', type: 'rich_text', rich_text: rich(s.anotaciones ?? '') },
  });
}

export const patientPages = [
  patientPage(1, { name: 'Lucía Fernández Ortega', estado: 'Activo', numero: 1, fecha: '2025-03-04', precio: 60, dni: '11111111H', telefono: '600 000 001', direccion: 'Calle Inventada 1, Murcia' }),
  patientPage(2, { name: 'Pablo Sánchez Rubio', estado: 'Activo', numero: 2, precio: 50, dni: '22222222J' }),
  patientPage(3, { name: 'Marta Gil Navarro', estado: 'Fin tratamiento', numero: 3, fecha: '2026-01-10' }),
  patientPage(4, { name: '' }),
  patientPage(5, { name: 'En la papelera' }, { in_trash: true }),
];

export const sessionPages = [
  sessionPage(11, { tipo: 'Cita online', fecha: '2026-10-05T10:00:00.000+02:00', paciente: [page(1)], tratamiento: 'Primera sesión', precio: 60, pagado: 'Transferencia', anotaciones: 'Pide informe' }),
  sessionPage(12, { tipo: 'Cita presencial', fecha: '2026-10-07T17:00:00.000+02:00', paciente: [page(2)], precio: 50, pagado: 'Efectivo' }),
  sessionPage(13, { tipo: 'Cita online', fecha: '2026-10-12T10:00:00.000+02:00', paciente: [page(1)], tratamiento: 'NO ACUDE', precio: 60 }),
  sessionPage(14, { tipo: 'Cita presencial', fecha: '2026-10-14T17:00:00.000+02:00', paciente: [page(2)], precio: 50, pagado: 'Tarjeta' }),
  sessionPage(15, { tipo: 'Llamada', fecha: '2026-10-15T09:00:00.000+02:00', paciente: [page(1)] }),
  sessionPage(16, { tipo: 'Cita online', paciente: [page(1)] }),
  sessionPage(17, { tipo: 'Cita online', fecha: '2026-10-20T10:00:00.000+02:00' }),
  sessionPage(18, { tipo: 'Cita online', fecha: '2026-10-21T10:00:00.000+02:00', paciente: [page(99)] }),
  sessionPage(19, { tipo: 'Cita online', fecha: '2026-12-01T10:00:00.000+01:00', paciente: [page(3)], precio: 60 }),
];

export const queryResponse = (results: unknown[], next: string | null = null) => ({
  object: 'list',
  type: 'page_or_data_source',
  page_or_data_source: {},
  results,
  next_cursor: next,
  has_more: next !== null,
  request_status: { type: 'complete' },
});

export const notionError = (status: number, code: string, message: string) => ({ object: 'error', status, code, message, request_id: 'r0r0r0r0-0000-4000-8000-0000000000ee' });

/** Her mapping as the panel proposes it for these columns. */
export const mapping: NotionMapping = {
  timeZone: 'Europe/Madrid',
  patients: {
    dataSourceId: PATIENTS_DS,
    columns: {
      name: { id: 'title', name: 'Nombre', type: 'title' },
      status: { id: 'sEst', name: 'Estado', type: 'select' },
      number: { id: 'sNum', name: 'Número', type: 'number' },
      since: { id: 'sFec', name: 'Fecha primera sesión', type: 'date' },
      price: { id: 'sPre', name: 'Precio', type: 'number' },
      dni: { id: 'sDni', name: 'DNI', type: 'rich_text' },
      phone: { id: 'sTel', name: 'Teléfono', type: 'phone_number' },
      address: { id: 'sDir', name: 'Dirección', type: 'rich_text' },
    },
    statusValues: { Activo: 'active', 'Fin tratamiento': 'ended' },
  },
  sessions: {
    dataSourceId: SESSIONS_DS,
    columns: {
      modality: { id: 'title', name: 'Tipo', type: 'title' },
      date: { id: 'tFec', name: 'Fecha', type: 'date' },
      patient: { id: 'tPac', name: 'Pacientes', type: 'relation' },
      price: { id: 'tPre', name: 'Precio', type: 'number' },
      payment: { id: 'tPag', name: 'Pagado', type: 'select' },
      note: { id: 'tAno', name: 'Anotaciones', type: 'rich_text' },
      noShow: { id: 'tTra', name: 'Tratamiento', type: 'rich_text' },
    },
    paymentValues: { Efectivo: 'cash', Transferencia: 'transfer', Bizum: 'bizum' },
    modalityText: { online: 'Online', inPerson: 'Presencial' },
    noShowText: 'NO ACUDE',
    withTime: true,
  },
};
