import { describe, expect, it } from 'vitest';
import { dayText, defaultReminders, movedSinceReminder, placeholders, placeholdersMinor, strayPlaceholders, reminderPhone, reminders, reminderText, remindersOf, waPhone, whatsAppLink } from './reminders';
import type { Patient, Session } from './types';

// Invented patients only. "Now" is Monday 30 November 2026, 10:00 on her clock.
const now = new Date('2026-11-30T10:00:00');
const patient = (id: string, over: Partial<Patient> = {}): Patient => ({
  id, number: 1, name: 'Lucía Fernández Ortega', status: 'active', dni: '11111111H', modality: 'online', priceCents: 6000, defaultPayment: null, since: '2026-01', phone: '600 111 222', ...over,
});
const session = (id: string, patientId: string, date: string, time: string, over: Partial<Session> = {}): Session => ({
  id, patientId, date, time, modality: 'online', priceCents: 6000, status: 'upcoming', payment: null, source: 'panel', ...over,
});

describe('reminders', () => {
  const patients = [patient('lucia'), patient('pablo', { name: 'Pablo Ruiz', phone: undefined }), patient('daniel', { name: 'Daniel Gil', phone: '611 000 000', tutor: { name: 'Ana Gil', dni: null, phone: '622 333 444' } })];
  const ids = (list: { session: Session }[]) => list.map((r) => r.session.id);

  it('takes the sessions still to come that start within the window, soonest first', () => {
    const sessions = [
      session('past', 'lucia', '2026-11-30', '09:30'),
      session('later-today', 'lucia', '2026-11-30', '18:00'),
      session('edge', 'lucia', '2026-12-02', '10:00'),
      session('beyond', 'lucia', '2026-12-02', '10:01'),
      session('tomorrow', 'lucia', '2026-12-01', '09:00'),
    ];
    expect(ids(reminders(sessions, patients, now, defaultReminders).due)).toEqual(['later-today', 'tomorrow', 'edge']);
    expect(ids(reminders(sessions, patients, now, { ...defaultReminders, windowHours: 24 }).due)).toEqual(['later-today', 'tomorrow']);
    expect(ids(reminders(sessions, patients, now, { ...defaultReminders, windowHours: 72 }).due)).toEqual(['later-today', 'tomorrow', 'edge', 'beyond']);
  });

  it('sends none to an archived patient (the email sender skips them too)', () => {
    const archived = [patient('arch', { archived: true })];
    expect(reminders([session('a1', 'arch', '2026-12-01', '10:00')], archived, now, defaultReminders)).toEqual({ due: [], reminded: [], noPhone: [] });
  });

  it('leaves out what is no appointment to remind: held, no-shows, informes, no time, a deleted patient', () => {
    const sessions = [
      session('done', 'lucia', '2026-12-01', '10:00', { status: 'done' }),
      session('noshow', 'lucia', '2026-12-01', '11:00', { status: 'noShow' }),
      session('informe', 'lucia', '2026-12-01', '', { kind: 'report' }),
      session('untimed', 'lucia', '2026-12-01', ''),
      session('nobody', 'gone', '2026-12-01', '12:00'),
    ];
    expect(reminders(sessions, patients, now, defaultReminders)).toEqual({ due: [], reminded: [], noPhone: [] });
  });

  it('folds the reminded ones and lists apart those with no number', () => {
    const sessions = [session('s1', 'lucia', '2026-12-01', '10:00', { remindedAt: '2026-11-30T08:00:00.000Z', reminderChannel: 'email' }), session('s2', 'pablo', '2026-12-01', '11:00'), session('s3', 'lucia', '2026-12-01', '12:00')];
    const list = reminders(sessions, patients, now, defaultReminders);
    expect([ids(list.due), ids(list.reminded), ids(list.noPhone)]).toEqual([['s3'], ['s1'], ['s2']]);
  });

  it("sends a minor's reminder to the tutor's phone, never the minor's own", () => {
    const [due] = reminders([session('d1', 'daniel', '2026-12-01', '17:00')], patients, now, defaultReminders).due;
    expect(due.phone).toBe('34622333444');
    // Addressed to the tutor, naming the child.
    expect(due.text).toBe('Hola Ana, te recuerdo la cita de Daniel del martes 1 de diciembre a las 17:00 (Online). Si no puede venir, avísame cuanto antes. Un saludo, Jennifer');
    expect(reminderPhone({ phone: '611 000 000', tutor: { name: 'Ana Gil', dni: null } })).toBeNull();
  });

  it('writes the phone as wa.me takes it: digits, with 34 before a Spanish number', () => {
    expect(waPhone('600 111 222')).toBe('34600111222');
    expect(waPhone('968-12-34-56')).toBe('34968123456');
    expect(waPhone('+34 600 111 222')).toBe('34600111222');
    expect(waPhone('0034600111222')).toBe('34600111222');
    expect(waPhone('34600111222')).toBe('34600111222');
    expect(waPhone('+44 7700 900123')).toBe('447700900123');
    expect(waPhone('(+33) 6 12 34 56 78')).toBe('33612345678');
    expect(waPhone('600 111')).toBeNull();
    expect(waPhone('')).toBeNull();
    expect(waPhone(undefined)).toBeNull();
    expect(waPhone('500 111 222')).toBeNull();
  });

  it('fills her template: first name, the day in words, the time and the modality, accents kept', () => {
    const text = reminderText(defaultReminders.template, { name: '  Íñigo   Núñez Peña' }, { date: '2026-12-01', time: '09:30', modality: 'inPerson' });
    expect(text).toBe('Hola Íñigo, te recuerdo tu cita del martes 1 de diciembre a las 09:30 (Presencial). Si no puedes venir, avísame cuanto antes. Un saludo, Jennifer');
    expect(reminderText('{nombre} {nombre} · {modalidad} · {otro}', { name: 'Lucía' }, { date: '2026-12-02', time: '10:00', modality: 'online' })).toBe('Lucía Lucía · Online · {otro}');
    expect(dayText('2026-12-02')).toBe('miércoles 2 de diciembre');
    expect(dayText('2027-01-09')).toBe('sábado 9 de enero');
  });

  it('builds a wa.me link on a phone and a WhatsApp Web one on a computer, the message encoded, accents and all', () => {
    const web = new URL(whatsAppLink('34600111222', 'Hola Lucía, ¿vienes? 10:00 & más', false));
    expect(web.origin + web.pathname).toBe('https://web.whatsapp.com/send');
    expect(Object.fromEntries(web.searchParams)).toEqual({ phone: '34600111222', text: 'Hola Lucía, ¿vienes? 10:00 & más' });
    const link = whatsAppLink('34600111222', 'Hola Lucía, ¿vienes? 10:00 & más', true);
    expect(link).toBe('https://wa.me/34600111222?text=Hola%20Luc%C3%ADa%2C%20%C2%BFvienes%3F%2010%3A00%20%26%20m%C3%A1s');
    expect(decodeURIComponent(new URL(link).searchParams.get('text')!)).toBe('Hola Lucía, ¿vienes? 10:00 & más');
  });

  it('gives an online session the link of the file, and drops its line where there is none', () => {
    const at = { date: '2026-12-01', time: '17:00' };
    const template = 'Hola {nombre}\nEnlace: {enlace}\nUn saludo';
    const meetLink = 'https://meet.google.com/abc-defg-hij';
    expect(reminderText(template, { name: 'Lucía', meetLink }, { ...at, modality: 'online' })).toBe(`Hola Lucía\nEnlace: ${meetLink}\nUn saludo`);
    expect(reminderText(template, { name: 'Lucía', meetLink }, { ...at, modality: 'inPerson' })).toBe('Hola Lucía\nUn saludo');
    expect(reminderText(template, { name: 'Lucía' }, { ...at, modality: 'online' })).toBe('Hola Lucía\nUn saludo');
    // On the line that names the session, only the link goes.
    expect(reminderText('{nombre} a las {hora} {enlace}\nUn saludo', { name: 'Lucía' }, { ...at, modality: 'online' })).toBe('Lucía a las 17:00 \nUn saludo');
  });

  it('finds what in braces would reach the patient as written', () => {
    expect(strayPlaceholders(defaultReminders.template, placeholders)).toEqual([]);
    expect(strayPlaceholders(defaultReminders.templateMinor, placeholdersMinor)).toEqual([]);
    expect(strayPlaceholders('Hola {Nombre}, {desconocido} {Nombre} {tutor}', placeholders)).toEqual(['{Nombre}', '{desconocido}', '{tutor}']);
    expect(strayPlaceholders('Hola {tutor}', placeholdersMinor)).toEqual([]);
  });

  it('starts from her defaults and keeps what she set', () => {
    expect(remindersOf({})).toEqual({ template: defaultReminders.template, templateMinor: defaultReminders.templateMinor, windowHours: 48, emailAuto: false });
    expect(remindersOf({ reminders: { windowHours: 24 } })).toEqual({ ...defaultReminders, windowHours: 24 });
  });

  it('asks again for a session moved since its reminder, unless the move itself reminds it', () => {
    const before = session('s1', 'lucia', '2026-12-01', '10:00', { remindedAt: '2026-11-30T08:00:00.000Z', reminderChannel: 'whatsapp' });
    expect(movedSinceReminder(before, { ...before, time: '11:00' })).toEqual(session('s1', 'lucia', '2026-12-01', '11:00'));
    expect(movedSinceReminder(before, { ...before, date: '2026-12-02' })).not.toHaveProperty('remindedAt');
    expect(movedSinceReminder(before, { ...before, note: 'x' })).toEqual({ ...before, note: 'x' });
    const remindedAgain = { ...before, time: '11:00', remindedAt: '2026-11-30T09:00:00.000Z' };
    expect(movedSinceReminder(before, remindedAgain)).toEqual(remindedAgain);
    expect(movedSinceReminder(undefined, before)).toEqual(before);
  });
});
