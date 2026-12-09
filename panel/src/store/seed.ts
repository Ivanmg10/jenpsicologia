import { buildMonthInvoices, lastDayOfMonth } from '../domain/invoices';
import { advanceNumbering } from '../domain/numbering';
import { sinceDay } from '../domain/sessions';
import type { Invoice, IsoDate, Month, Patient, Session, Settings, Task, WorkingDay } from '../domain/types';
import { initialVerifactuState } from '../domain/verifactu';
import { todayIso } from '../format';
import { samplePatients, sampleSettings } from '../sample';
import data from '../sample/sample-data.json';
import type { AppData } from './index';

// The practice a fresh browser starts with: the fictional patients of the design data, their weekly slots, past
// sessions held and mostly paid, six weeks booked ahead, and every month before last invoiced through the domain, so
// last month is left to close. Start months move with `today` so the practice looks the same whatever day she opens
// it, and a given day always builds the same practice.

/** A patient's weekly slot (weekday 1 = Monday). Fortnightly ones come every other week, counted from this week. */
interface Slot {
  weekday: number;
  time: string;
  fortnight?: 0 | 1;
  fromThisWeek?: true;
}

const slots: Record<string, Slot> = {
  lucia: { weekday: 1, time: '16:00' },
  daniel: { weekday: 1, time: '17:00' },
  clara: { weekday: 1, time: '18:00' },
  raul: { weekday: 1, time: '19:00', fromThisWeek: true },
  sergio: { weekday: 2, time: '10:00' },
  andres: { weekday: 2, time: '16:00' },
  hugo: { weekday: 2, time: '17:00' },
  elena: { weekday: 3, time: '10:00', fortnight: 0 },
  pablo: { weekday: 3, time: '16:00' },
  nuria: { weekday: 3, time: '17:00' },
  marta: { weekday: 4, time: '16:00', fortnight: 1 },
  // Irene's slot until she finished; her treatment is taken as the six months up to her last one, paid by transfer.
  irene: { weekday: 4, time: '17:00' },
};
const ireneMonths = 6;
const followUpPatient = 'elena';
const ireneDni = '12121212M';

const hours: WorkingDay[] = [
  { weekday: 1, start: '16:00', end: '20:00' },
  ...[2, 3, 4].flatMap((weekday) => [
    { weekday, start: '10:00', end: '13:00' },
    { weekday, start: '16:00', end: '20:00' },
  ]),
  { weekday: 5, start: '10:00', end: '13:00' },
];

const settings: Settings = {
  ...sampleSettings,
  fiscal: {
    name: 'Jennifer Márquez García',
    // An example NIF with a valid check letter; Ajustes shows it as an example until she types hers.
    taxId: '12345678Z',
    address: 'Calle Dr. Alonso de Espejo 10, 30007 Murcia',
    licence: 'MU05251',
    profession: 'Psicóloga General Sanitaria',
    email: 'jenmarquezpsicologia@gmail.com',
  },
  numbering: { ...sampleSettings.numbering, last: null },
  prices: { online: 6000, inPerson: 6000 },
  hours: { ...sampleSettings.hours, days: hours },
  clinic: null,
  theme: 'auto',
};

const weeksAhead = 6;
/** Recent sessions left unpaid, so Hoy, Ingresos and the month close have something pending. */
const unpaidRecent = 5;
const unpaidWindowDays = 35;
const noShowChance = 1 / 30;

/** The month the design data describes, which the patients' start months are relative to. */
const designMonth = data.sesionesNoviembre[0].fecha.split('/').slice(1).reverse().join('-');
const ireneEnd = /fin de tratamiento (\d{2})\/(\d{4})/.exec(data.pacienteFinTratamiento);
if (!ireneEnd) throw new Error('Sample data: no end month for the finished patient');
const designEndMonth = `${ireneEnd[2]}-${ireneEnd[1]}`;

export function seed(now: Date): AppData {
  const today = dayNumber(todayIso(now));
  const thisMonth = isoDate(today).slice(0, 7);
  const lastMonth = addMonths(thisMonth, -1);
  const monday = today - weekday(today) + 1;
  const shift = monthIndex(thisMonth) - monthIndex(designMonth);
  const endMonth = addMonths(designEndMonth, shift);
  const random = seededRandom(isoDate(today));

  const patients = samplePatients.map((patient): Patient => {
    if (slots[patient.id]?.fromThisWeek) return { ...patient, since: isoDate(monday) };
    // Her fortnightly patient is in follow-up (Seguimiento), so all three states show.
    if (patient.id === followUpPatient) return { ...patient, status: 'followUp', since: patient.since && addMonths(patient.since, shift) };
    if (patient.status === 'ended') {
      return { ...patient, dni: ireneDni, defaultPayment: 'transfer', since: addMonths(endMonth, 1 - ireneMonths) };
    }
    return { ...patient, since: patient.since && addMonths(patient.since, shift) };
  }).map(withPhone);

  const sessions: Session[] = patients.flatMap((patient) => {
    const slot = slots[patient.id];
    if (!slot || !patient.since) throw new Error(`Seed: no slot or start for ${patient.name}`);
    const start = slot.fromThisWeek ? monday : dayNumber(sinceDay(patient.since)!);
    const end = patient.status === 'ended' ? dayNumber(lastDayOfMonth(endMonth)) : today + weeksAhead * 7;
    const days: number[] = [];
    for (let day = start + ((slot.weekday - weekday(start) + 7) % 7); day <= end; day += 7) {
      const onWeek = slot.fortnight === undefined || mod(Math.floor((day - monday) / 7), 2) === slot.fortnight;
      if (onWeek && !onHoliday(day)) days.push(day);
    }
    return days.map((day, index): Session => {
      const date = isoDate(day);
      const held = day < today;
      return {
        id: `ses-${date}-${slot.time.replace(':', '')}`,
        patientId: patient.id,
        date,
        time: slot.time,
        modality: patient.modality,
        priceCents: patient.priceCents,
        status: held ? 'done' : 'upcoming',
        payment: held ? patient.defaultPayment : null,
        source: 'panel',
        ...(index === 0 && { note: 'Primera sesión' }),
      };
    });
  });
  sessions.sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));

  // An occasional no-show (never a first session), and always one last month so its close shows the case.
  const missable = sessions.filter((s) => s.status === 'done' && !s.note);
  for (const session of missable) if (random() < noShowChance) missAppointment(session);
  if (!sessions.some((s) => s.status === 'noShow' && s.date.startsWith(lastMonth))) {
    const lastMonths = missable.filter((s) => s.date.startsWith(lastMonth));
    if (lastMonths.length) missAppointment(lastMonths[Math.floor(random() * lastMonths.length)]);
  }
  const recent = sessions.filter((s) => s.status === 'done' && s.payment !== null && dayNumber(s.date) >= today - unpaidWindowDays);
  for (const session of pick(recent, unpaidRecent, random)) session.payment = null;

  let numbering = settings.numbering;
  const invoices: Invoice[] = [];
  for (let month = sessions[0].date.slice(0, 7); month < lastMonth; month = addMonths(month, 1)) {
    // Each month closed on its last day, the day its invoices go out.
    const run = buildMonthInvoices(patients, sessions, month, { ...settings, numbering }, lastDayOfMonth(month));
    if (run.status === 'blocked') throw new Error(`Seed: ${month} cannot be invoiced (${run.blocking.map((p) => p.kind).join(', ')})`);
    invoices.push(...run.invoices);
    numbering = advanceNumbering(numbering, run.invoices);
  }

  return {
    version: 1,
    patients,
    sessions,
    tasks: seedTasks(today),
    invoices,
    settings: { ...settings, numbering },
    verifactu: initialVerifactuState,
    ui: { discreet: false },
  };
}

/**
 * Invented mobile numbers, so Hoy's reminders have someone to write to: a minor's goes to the tutor. Clara and Hugo's
 * tutor have none, so "Sin teléfono" shows too.
 */
function withPhone(patient: Patient): Patient {
  if (patient.id === 'clara') return patient;
  const phone = `600 000 ${String(100 + patient.number)}`;
  if (!patient.tutor) return { ...patient, phone };
  return patient.id === 'hugo' ? patient : { ...patient, tutor: { ...patient.tutor, phone } };
}

/** A few of her own tasks: one due today (so Por hacer lists it), one later, one without a day and one done. */
function seedTasks(today: number): Task[] {
  const at = (day: number) => `${isoDate(day)}T09:00:00.000Z`;
  return [
    { id: 'tarea-1', text: 'Llamar a la clínica por el horario de enero', done: false, due: isoDate(today), createdAt: at(today - 3) },
    { id: 'tarea-2', text: 'Renovar el seguro de responsabilidad civil', done: false, due: isoDate(today + 5), createdAt: at(today - 2) },
    { id: 'tarea-3', text: 'Comprar cuadernos para la consulta', done: false, createdAt: at(today - 1) },
    { id: 'tarea-4', text: 'Preparar el material del taller de ansiedad', done: true, createdAt: at(today - 6) },
  ];
}

function missAppointment(session: Session): void {
  session.status = 'noShow';
  session.payment = null;
}

/** She takes most of August off (her income that month is about a third of the others). */
const onHoliday = (day: number): boolean => isoDate(day).slice(5, 7) === '08' && Number(isoDate(day).slice(8)) <= 23;

/** `count` items of `list` chosen with `random`, in the list's order. */
function pick<T>(list: T[], count: number, random: () => number): T[] {
  const indexes = list.map((_, i) => i);
  for (let i = 0; i < Math.min(count, indexes.length); i++) {
    const j = i + Math.floor(random() * (indexes.length - i));
    [indexes[i], indexes[j]] = [indexes[j], indexes[i]];
  }
  return indexes.slice(0, count).sort((a, b) => a - b).map((i) => list[i]);
}

/** mulberry32, seeded from a string. */
function seededRandom(seedText: string): () => number {
  let state = [...seedText].reduce((hash, char) => Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0, 2166136261);
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Calendar arithmetic on whole UTC days, so local time zones and daylight saving never shift a date.
const msPerDay = 86_400_000;
const dayNumber = (date: IsoDate): number => Date.parse(`${date}T00:00:00Z`) / msPerDay;
const isoDate = (day: number): IsoDate => new Date(day * msPerDay).toISOString().slice(0, 10);
const weekday = (day: number): number => ((new Date(day * msPerDay).getUTCDay() + 6) % 7) + 1;
const mod = (n: number, m: number): number => ((n % m) + m) % m;
const monthIndex = (month: Month): number => Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1;
const addMonths = (month: Month, count: number): Month => {
  const index = monthIndex(month) + count;
  return `${Math.floor(index / 12)}-${String(mod(index, 12) + 1).padStart(2, '0')}`;
};
