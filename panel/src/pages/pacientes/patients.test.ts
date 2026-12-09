import { describe, expect, it } from 'vitest';
import { samplePatients, sampleSessions } from '../../sample';
import type { Patient } from '../../domain/types';
import { addressText, applyDraft, arrivalOf, arrivals, draftErrors, draftOf, emptyDraft, matchesPatient, missingDni, newPatientDraft, nextPatientNumber, removalText, sinceNote, sinceText, sortPatients, statsByPatient, withModality } from './patients';

const named = (id: string): Patient => samplePatients.find((p) => p.id === id)!;

describe('patients', () => {
  it('flags the DNI an invoice needs: the tutor\'s for a minor', () => {
    expect(samplePatients.filter((p) => p.status === 'active' && missingDni(p)).map((p) => p.id).sort()).toEqual(['clara', 'raul']);
    expect(missingDni(named('daniel'))).toBe(false);
    expect(missingDni({ ...named('daniel'), tutor: { name: 'Ana', dni: null } })).toBe(true);
  });

  it('numbers a new patient after the highest number, with no gaps assumed', () => {
    expect(nextPatientNumber(samplePatients)).toBe(samplePatients.length + 1);
    expect(nextPatientNumber([])).toBe(1);
    expect(nextPatientNumber([{ ...named('lucia'), number: 40 }])).toBe(41);
  });

  it('finds by name without accents, by phone without spaces, and by DNI', () => {
    const lucia = { ...named('lucia'), phone: '600 111 222' };
    expect(matchesPatient(lucia, 'lucia')).toBe(true);
    expect(matchesPatient(lucia, 'FERNÁNDEZ')).toBe(true);
    expect(matchesPatient(lucia, '600111')).toBe(true);
    expect(matchesPatient(lucia, '11111111h')).toBe(true);
    expect(matchesPatient(lucia, 'pablo')).toBe(false);
    expect(matchesPatient(lucia, '  ')).toBe(true);
  });

  it('counts this month\'s sessions and every unpaid one', () => {
    const stats = statsByPatient(sampleSessions, '2026-11');
    const pending = [...stats.values()].reduce((t, s) => t + s.pendingCents, 0);
    expect(pending).toBe(23_500); // the November design figure; October is fully paid
    expect(stats.get('irene')).toBeUndefined();
  });

  it("leaves an informe out of a patient's sessions this month, and counts it in what she owes", () => {
    const informe = { ...sampleSessions[0], id: 'inf', patientId: 'lucia', kind: 'report' as const, date: '2026-11-20', time: '', status: 'done' as const, payment: null, priceCents: 15_000 };
    const before = statsByPatient(sampleSessions, '2026-11').get('lucia')!;
    const after = statsByPatient([...sampleSessions, informe], '2026-11').get('lucia')!;
    expect(after.month).toBe(before.month);
    expect(after.pendingCents).toBe(before.pendingCents + 15_000);
  });
});

describe('patient order', () => {
  const p = (id: string, number: number, name: string, since: string | null = null): Patient => ({ ...named('lucia'), id, number, name, since });
  const s = (patientId: string, date: string, kind?: 'report') => ({ ...sampleSessions[0], id: `${patientId}-${date}`, patientId, date, ...(kind && { kind }) });
  const list = [p('ana', 1, 'Ana', '2025-01'), p('bea', 2, 'Bea', '2026-03'), p('carla', 3, 'Carla'), p('dani', 4, 'Dani'), p('eva', 5, 'Éva')];
  const sessions = [s('ana', '2026-02-10'), s('carla', '2026-05-04'), s('carla', '2026-06-01'), s('bea', '2026-01-01', 'report'), s('bea', '2026-03-20')];

  it('dates an arrival by the earlier of her Primera sesión and the first session in the panel, else none', () => {
    // Ana started in January 2025 (a month alone, from an older import): earlier than her first session in the panel.
    // Bea's month, March 2026, is the month of her first session, the 20th (the old import took it from there); her
    // informe is no session.
    expect(Object.fromEntries(arrivals(list, sessions))).toEqual({ ana: '2025-01-01', bea: '2026-03-20', carla: '2026-05-04', dani: null, eva: null });
  });

  it("reads a month alone as the day of her first session in it, else as the month's first day", () => {
    const at = (since: string | null, ...dates: string[]) => arrivalOf({ ...named('lucia'), since }, dates.map((d) => s('lucia', d)));
    expect(at('2025-10', '2025-10-14', '2025-11-03')).toBe('2025-10-14');
    // No session in that month: only the month is known, which orders from its 1st.
    expect(at('2025-10', '2025-11-03')).toBe('2025-10');
    expect(arrivals([{ ...named('lucia'), since: '2025-10' }], [s('lucia', '2025-11-03')]).get('lucia')).toBe('2025-10-01');
    // A session before that month is still the earlier one.
    expect(at('2025-10', '2025-09-30', '2025-10-14')).toBe('2025-09-30');
    expect(at('2025-10')).toBe('2025-10');
    // A day she set, or none (after Quitar): the earlier of it and her first session.
    expect(at('2025-10-20', '2025-10-14')).toBe('2025-10-14');
    expect(at(null, '2025-10-14', '2025-11-03')).toBe('2025-10-14');
    expect(at(null)).toBeNull();
  });

  it('takes whichever comes first, her Primera sesión or a session in the panel', () => {
    const withDay = [p('ana', 1, 'Ana', '2026-02-14'), p('bea', 2, 'Bea', '2025-10-03')];
    const booked = [s('ana', '2026-02-10'), s('bea', '2026-11-04')];
    // Ana's session in the panel came before the day on her file; Bea was imported with only her November sessions.
    expect(Object.fromEntries(arrivals(withDay, booked))).toEqual({ ana: '2026-02-10', bea: '2025-10-03' });
    expect(sortPatients(withDay, 'antiguos', booked).map((x) => x.id)).toEqual(['bea', 'ana']);
  });

  it('sorts patients imported with only their latest sessions by the day they really started', () => {
    // As her Notion import left them: every first session in November, Primera sesión years apart.
    const imported = [p('ana', 1, 'Ana', '2024-05-06'), p('bea', 2, 'Bea', '2026-09-15'), p('carla', 3, 'Carla', '2025-02')];
    const november = [s('ana', '2026-11-03'), s('bea', '2026-11-02'), s('carla', '2026-11-04')];
    expect(sortPatients(imported, 'antiguos', november).map((x) => x.id)).toEqual(['ana', 'carla', 'bea']);
    expect(sortPatients(imported, 'recientes', november).map((x) => x.id)).toEqual(['bea', 'carla', 'ana']);
  });

  it('orders patients who arrived the same day by their number', () => {
    const sameDay = [p('bea', 2, 'Bea', '2026-03-05'), p('carla', 3, 'Carla', '2026-03'), p('ana', 1, 'Ana'), p('dani', 4, 'Dani', '2026-03')];
    const booked = [s('ana', '2026-03-05'), s('carla', '2026-03-05')];
    // Ana, Bea and Carla (her month is that of her session on the 5th) share the 5th; Dani's month alone counts from the 1st.
    expect(sortPatients(sameDay, 'antiguos', booked).map((x) => x.id)).toEqual(['dani', 'ana', 'bea', 'carla']);
  });

  it('sorts by name the Spanish way, and by arrival either way, a patient with nothing booked yet as the newest', () => {
    expect(sortPatients(list, 'nombre', sessions).map((x) => x.id)).toEqual(['ana', 'bea', 'carla', 'dani', 'eva']);
    expect(sortPatients(list, 'antiguos', sessions).map((x) => x.id)).toEqual(['ana', 'bea', 'carla', 'dani', 'eva']);
    expect(sortPatients(list, 'recientes', sessions).map((x) => x.id)).toEqual(['eva', 'dani', 'carla', 'bea', 'ana']);
    // Bea's first session moves before Ana's start: she is now the older arrival.
    expect(sortPatients(list, 'antiguos', [...sessions, s('bea', '2024-12-01')]).map((x) => x.id).slice(0, 2)).toEqual(['bea', 'ana']);
  });
});

describe('patient form', () => {
  const valid = { ...emptyDraft, name: '  Ana   Ruiz ', price: '55', modality: 'online' as const };

  it('needs a name, a modality and a price; a DNI may be empty but never wrong', () => {
    expect(Object.keys(draftErrors(emptyDraft)).sort()).toEqual(['modality', 'name', 'price']);
    expect(draftErrors(valid)).toEqual({});
    expect(draftErrors({ ...valid, dni: '12345678A' }).dni).toBeDefined();
    expect(draftErrors({ ...valid, dni: '12345678z' })).toEqual({});
  });

  it('takes a foreign document with its kind and country instead of a DNI, and checks it', () => {
    const passport = { ...valid, dni: 'ab 1234567', idKind: '03' as const, idCountry: 'FR' };
    expect(draftErrors(passport)).toEqual({});
    expect(draftErrors({ ...passport, idCountry: '' }).dni).toBe('Elige el país que lo expidió');
    expect(draftErrors({ ...passport, idKind: '04', idCountry: 'ES' }).dni).toBe('De España, elige DNI o NIE, o pasaporte');
    // Typed as a DNI, the same number is refused.
    expect(draftErrors({ ...valid, dni: 'AB1234567' }).dni).toBe('DNI o NIE no válido: revisa la letra');
    const saved = applyDraft(passport, named('lucia'));
    expect(saved).toMatchObject({ dni: 'AB1234567', foreignId: { type: '03', country: 'FR' } });
    expect(draftOf(saved)).toMatchObject({ dni: 'AB1234567', idKind: '03', idCountry: 'FR' });
    // Back to a DNI, the foreign document goes.
    expect(applyDraft({ ...draftOf(saved), dni: '12345678Z', idKind: 'dni' }, saved).foreignId).toBeUndefined();
  });

  it('keeps a foreign document\'s kind and country while its number is still missing, like a missing DNI', () => {
    const noNumber = { ...valid, idKind: '03' as const, idCountry: 'FR' };
    expect(draftErrors(noNumber)).toEqual({});
    const saved = applyDraft(noNumber, named('lucia'));
    expect(saved).toMatchObject({ dni: null, foreignId: { type: '03', country: 'FR' } });
    expect(missingDni(saved)).toBe(true);
    expect(draftOf(saved)).toMatchObject({ dni: '', idKind: '03', idCountry: 'FR' });
    // Its kind and country are checked all the same.
    expect(draftErrors({ ...noNumber, idCountry: '' }).dni).toBe('Elige el país que lo expidió');
    expect(draftErrors({ ...valid, minor: true, tutorName: 'Luis', tutorIdKind: '04', tutorIdCountry: 'ES' }).tutorDni).toBe('De España, elige DNI o NIE, o pasaporte');
  });

  it("takes a tutor's foreign document too", () => {
    const tutor = { ...valid, minor: true, tutorName: 'Luis', tutorDni: 'T22000129', tutorIdKind: '04' as const, tutorIdCountry: 'DE' };
    expect(draftErrors(tutor)).toEqual({});
    expect(applyDraft(tutor, named('daniel')).tutor).toMatchObject({ dni: 'T22000129', foreignId: { type: '04', country: 'DE' } });
    expect(draftErrors({ ...tutor, tutorIdCountry: '' }).tutorDni).toBe('Elige el país que lo expidió');
  });

  it('asks for the tutor of a minor and checks the tutor DNI letter', () => {
    expect(draftErrors({ ...valid, minor: true }).tutorName).toBeDefined();
    expect(draftErrors({ ...valid, minor: true, tutorName: 'Luis', tutorDni: '00000000A' }).tutorDni).toBeDefined();
    expect(draftErrors({ ...valid, minor: true, tutorName: 'Luis', tutorDni: '00000000T' })).toEqual({});
  });

  it('saves tidy values and drops the tutor when no longer a minor', () => {
    const daniel = named('daniel');
    const saved = applyDraft({ ...valid, dni: '12.345.678-z' }, daniel);
    expect(saved).toMatchObject({ id: 'daniel', number: daniel.number, name: 'Ana Ruiz', dni: '12345678Z', priceCents: 5500, modality: 'online' });
    expect(saved.tutor).toBeUndefined();
    expect(saved.phone).toBeUndefined();
  });

  it('keeps the address lines of the patient and of the tutor, and drops empty ones', () => {
    const typed = {
      ...valid,
      address: ' Calle Mayor 3 ', postalCode: '30001', city: 'Murcia', province: '',
      minor: true, tutorName: 'Luis', tutorPhone: '600 000 000', tutorAddress: 'Plaza Nueva 1', tutorPostalCode: '30002', tutorCity: 'Molina', tutorProvince: 'Murcia',
    };
    const saved = applyDraft(typed, named('daniel'));
    expect(saved).toMatchObject({ address: 'Calle Mayor 3', postalCode: '30001', city: 'Murcia' });
    expect(saved.province).toBeUndefined();
    expect(saved.tutor).toMatchObject({ name: 'Luis', phone: '600 000 000', address: 'Plaza Nueva 1', postalCode: '30002', city: 'Molina', province: 'Murcia' });
    expect(draftOf(saved)).toMatchObject({ tutorAddress: 'Plaza Nueva 1', tutorProvince: 'Murcia', postalCode: '30001' });
  });

  it('writes an address on one line', () => {
    expect(addressText({ address: 'Calle Mayor 3', postalCode: '30001', city: 'Murcia', province: 'Murcia' })).toBe('Calle Mayor 3, 30001 Murcia');
    expect(addressText({ address: 'Plaza Nueva 1', postalCode: '30500', city: 'Molina de Segura', province: 'Murcia' })).toBe('Plaza Nueva 1, 30500 Molina de Segura (Murcia)');
    expect(addressText({})).toBe('');
  });

  it('round-trips every patient of the sample through the form unchanged', () => {
    for (const p of samplePatients) {
      expect(draftErrors(draftOf(p))).toEqual({});
      expect(applyDraft(draftOf(p), p)).toEqual(Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined)));
    }
  });

  it('takes an optional Primera sesión: a real day, not in the future, which she can clear', () => {
    const today = '2026-12-09';
    expect(draftErrors({ ...valid, since: '' }, today)).toEqual({});
    expect(draftErrors({ ...valid, since: '2025-03-04' }, today)).toEqual({});
    expect(draftErrors({ ...valid, since: today }, today)).toEqual({});
    expect(draftErrors({ ...valid, since: '2026-12-10' }, today).since).toBe('No puede ser una fecha futura');
    expect(draftErrors({ ...valid, since: '2025-02-30' }, today).since).toBe('Fecha no válida');
    expect(draftErrors({ ...valid, since: '4/3/2025' }, today).since).toBe('Fecha no válida');
    // Before 1900, as the calendar's years (FIRST_YEAR): a typo.
    expect(draftErrors({ ...valid, since: '1899-12-31' }, today).since).toBe('Fecha no válida');
    expect(draftErrors({ ...valid, since: '1900-01-01' }, today)).toEqual({});
    const lucia = named('lucia');
    expect(applyDraft({ ...valid, since: '2025-03-04' }, lucia).since).toBe('2025-03-04');
    expect(applyDraft({ ...draftOf({ ...lucia, since: '2025-03-04' }), since: '' }, lucia).since).toBeNull();
  });

  it("keeps an older import's month until she picks a day", () => {
    const lucia = { ...named('lucia'), since: '2025-03' };
    expect(draftOf(lucia).since).toBe('2025-03');
    expect(draftErrors(draftOf(lucia))).toEqual({});
    expect(applyDraft(draftOf(lucia), lucia).since).toBe('2025-03');
    expect(applyDraft({ ...draftOf(lucia), since: '2025-03-04' }, lucia).since).toBe('2025-03-04');
  });

  it('notes, gently, when the day she types comes after a session she already has', () => {
    expect(sinceNote('2025-10-15', '2025-10-01')).toBe('Tiene sesiones desde el 01/10/2025; para el orden cuenta la primera.');
    expect(sinceNote('2025-10-01', '2025-10-01')).toBeNull();
    expect(sinceNote('2025-09-20', '2025-10-01')).toBeNull();
    expect(sinceNote('2025-10-15', null)).toBeNull();
    expect(sinceNote('', '2025-10-01')).toBeNull();
    // An older import's month is not something she typed.
    expect(sinceNote('2025-11', '2025-10-01')).toBeNull();
  });

  it("shows Desde with the day when it is known, else the month", () => {
    expect(sinceText('2025-03-04')).toBe('4 de marzo de 2025');
    expect(sinceText('2025-03')).toBe('Marzo 2025');
    expect(sinceText(null)).toBe('');
  });

  it('says what deleting a patient takes with them, documents included', () => {
    expect(removalText('Ana', 0, 0)).toBe('Se elimina Ana');
    expect(removalText('Ana', 3, 0)).toBe('Se eliminan Ana y 3 sesiones');
    expect(removalText('Ana', 1, 2)).toBe('Se eliminan Ana, 1 sesión y 2 documentos');
    expect(removalText('Ana', 0, 1)).toBe('Se eliminan Ana y 1 documento');
  });
});

describe('Nuevo paciente: her usual price', () => {
  const same = { online: 6000, inPerson: 6000 };
  const differ = { online: 6000, inPerson: 5000 };

  it('is in the price field when she opens the form, if both modalities cost the same', () => {
    expect(newPatientDraft(same, 'bizum')).toEqual({ ...emptyDraft, price: '60', defaultPayment: 'bizum' });
    expect(newPatientDraft(differ, null).price).toBe('');
    // Before she sets her prices in Ajustes: empty, never "NaN".
    expect(newPatientDraft({ online: NaN, inPerson: NaN }, null).price).toBe('');
  });

  it('follows the modality she picks, also when she changes it', () => {
    const online = withModality(newPatientDraft(differ, null), 'online', differ);
    expect(online.price).toBe('60');
    expect(withModality(online, 'inPerson', differ).price).toBe('50');
    expect(withModality(newPatientDraft(same, null), 'inPerson', same).price).toBe('60');
    expect(withModality(newPatientDraft({ online: NaN, inPerson: NaN }, null), 'online', { online: NaN, inPerson: NaN }).price).toBe('');
  });

  it('keeps a price she typed herself', () => {
    const own = { ...withModality(newPatientDraft(differ, null), 'online', differ), price: '45' };
    expect(withModality(own, 'inPerson', differ).price).toBe('45');
  });
});

describe('a patient\'s price', () => {
  const valid = { ...emptyDraft, name: 'Ana Prueba', modality: 'online' as const };
  it('may be 0 €, and not more than 9.999,99 € (a typo guard)', () => {
    expect(draftErrors({ ...valid, price: '0' }).price).toBeUndefined();
    expect(draftErrors({ ...valid, price: '9999,99' }).price).toBeUndefined();
    expect(draftErrors({ ...valid, price: '6000' }).price).toBeUndefined();
    expect(draftErrors({ ...valid, price: '60000' }).price).toBe('Como mucho 9.999,99 €');
  });
});
