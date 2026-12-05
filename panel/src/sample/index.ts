import { builtInPaymentMethods, modalityLabel } from '../domain/labels';
import { rectificationFor } from '../domain/numbering';
import type { IsoDate, Month, Numbering, Patient, Session, SessionStatus, Settings } from '../domain/types';
import data from './sample-data.json';

// The fictional practice from the design rounds (a copy of design/sample-data.json): invented patients only. Tests and
// the staging seed (store/seed.ts) use it; the panel itself shows only her account's data.

interface RawPatient {
  n: string;
  mod: string;
  precio: number;
  metodo: string | null;
  dni: string | null;
  menor?: string;
  desde: string;
}

interface RawSession {
  fecha: string;
  hora: string;
  paciente: string;
  modalidad: string;
  precio: number;
  estado: string;
  cobro: string | null;
  nota: string;
}

const statusLabel: Record<SessionStatus, string> = { done: 'hecha', upcoming: 'proxima', noShow: 'noacude' };

const paymentLabels = Object.fromEntries(builtInPaymentMethods.map((m) => [m.id, m.label]));

function keyFor<K extends string>(labels: Record<K, string>, label: string): K {
  const key = (Object.keys(labels) as K[]).find((k) => labels[k].toLowerCase() === label.toLowerCase());
  if (key === undefined) throw new Error(`Sample data: unknown value "${label}"`);
  return key;
}

/** 'DD/MM/YYYY' to 'YYYY-MM-DD'. */
const isoDate = (date: string): IsoDate => date.split('/').reverse().join('-');
/** 'MM/YYYY' or 'DD/MM/YYYY' to 'YYYY-MM'. */
const monthOf = (date: string): Month => date.split('/').slice(-2).reverse().join('-');

/** An invented address: every invoice prints the address of the person billed (RD 1619/2012 art. 6.1.e). */
const placeOf = (n: number) => ({ address: `Calle Inventada, ${n}`, postalCode: '30001', city: 'Murcia', province: 'Murcia' });

const rawPatients: Record<string, RawPatient> = data.pacientes;
const active: Patient[] = Object.entries(rawPatients).map(([id, p], index) => {
  const [tutorName, tutorDni] = p.menor?.split(' · DNI ') ?? [];
  return {
    ...placeOf(index + 1),
    id,
    number: index + 1,
    name: p.n,
    status: 'active',
    dni: p.dni,
    modality: keyFor(modalityLabel, p.mod),
    priceCents: p.precio * 100,
    defaultPayment: p.metodo === null ? null : keyFor(paymentLabels, p.metodo),
    since: monthOf(p.desde),
    tutor: tutorName ? { name: tutorName, dni: tutorDni, ...placeOf(index + 1) } : undefined,
  };
});

// One finished patient, given as a sentence: "Name (fin de tratamiento MM/YYYY, modality, N €)".
const ended = /^(.+) \(fin de tratamiento [\d/]+, (\w+), (\d+) €\)$/.exec(data.pacienteFinTratamiento);
if (!ended) throw new Error('Sample data: pacienteFinTratamiento no longer parses');

export const samplePatients: Patient[] = [
  ...active,
  {
    id: 'irene',
    number: active.length + 1,
    name: ended[1],
    status: 'ended',
    dni: null,
    modality: keyFor(modalityLabel, ended[2]),
    priceCents: Number(ended[3]) * 100,
    defaultPayment: null,
    since: null,
    ...placeOf(active.length + 1),
  },
];

const byName = new Map(samplePatients.map((patient) => [patient.name, patient]));
function patientNamed(name: string): Patient {
  const patient = byName.get(name);
  if (!patient) throw new Error(`Sample data: no patient named ${name}`);
  return patient;
}

const rawNovember: RawSession[] = data.sesionesNoviembre;
export const novemberSessions: Session[] = rawNovember.map((s) => {
  const date = isoDate(s.fecha);
  return {
    id: `${date}T${s.hora}`,
    patientId: patientNamed(s.paciente).id,
    date,
    time: s.hora,
    modality: keyFor(modalityLabel, s.modalidad),
    priceCents: s.precio * 100,
    status: keyFor(statusLabel, s.estado),
    payment: s.cobro === null ? null : keyFor(paymentLabels, s.cobro),
    // The design marks a booking seen only in Google Calendar, and a Doctoralia one, through its note.
    source: s.nota.startsWith('Google Calendar') ? 'googleCalendar' : 'panel',
    ...(s.nota.includes('Doctoralia') && { origin: 'doctoralia' }),
    note: s.nota || undefined,
  };
});

// October exists in the design data only as its invoices (sessions and amount per patient). Each becomes that many
// paid sessions on the patient's November weekday and time, the last ones of the month, so October replays too.
export const octoberSessions: Session[] = data.facturasOctubre.flatMap((invoice) => {
  const patient = patientNamed(invoice.paciente);
  const usual = novemberSessions.find((s) => s.patientId === patient.id);
  if (!usual) throw new Error(`Sample data: ${patient.name} has no November session to copy`);
  const lastDay = isoDate(invoice.fecha);
  const weekday = (date: IsoDate) => new Date(`${date}T00:00:00Z`).getUTCDay();
  const days = Array.from({ length: Number(lastDay.slice(8)) }, (_, i) => `${lastDay.slice(0, 8)}${String(i + 1).padStart(2, '0')}`)
    .filter((date) => weekday(date) === weekday(usual.date))
    .slice(-invoice.sesiones);
  return days.map((date): Session => ({
    ...usual,
    id: `${date}T${usual.time}`,
    date,
    priceCents: (invoice.importe * 100) / invoice.sesiones,
    status: 'done',
    payment: patient.defaultPayment,
    source: 'panel',
    note: undefined,
  }));
});

export const sampleSessions: Session[] = [...octoberSessions, ...novemberSessions];

/** Sessions at the clinic in November, settled with one invoice. */
export const sampleClinicSessions: number = data.clinica.sesionesNoviembre;

const [lastYear, lastSequence] = data.facturasOctubre[data.facturasOctubre.length - 1].numero.split('-').map(Number);

const sampleNumbering: Numbering = { prefix: '', includeYear: true, digits: 3, yearlyReset: true, last: { year: lastYear, sequence: lastSequence } };

/** Her settings as of the sample's day: October issued, November not yet. Bracketed values are placeholders. */
export const sampleSettings: Settings = {
  onboarded: true,
  fiscal: { name: 'Jennifer Márquez García', taxId: '[NIF]', address: '[DIRECCIÓN FISCAL]', licence: 'MU05251', profession: 'Psicóloga General Sanitaria' },
  numbering: sampleNumbering,
  // No rectificativa yet: the series is there from the start, as in a new account.
  rectificationNumbering: rectificationFor(sampleNumbering),
  legalText: 'Operación exenta de IVA según el artículo 20.Uno.3º de la Ley 37/1992.',
  prices: { online: 6000, inPerson: 5000 },
  hours: { sessionMinutes: 60, days: [1, 2, 3, 4].map((weekday) => ({ weekday, start: '10:00', end: '20:00' })) },
  clinic: null,
  theme: 'auto',
};
