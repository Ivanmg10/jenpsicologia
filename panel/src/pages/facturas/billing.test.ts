import { describe, expect, it } from 'vitest';
import { lastDayOfMonth } from '../../domain/invoices';
import { herClinicLines } from '../../domain/clinic';
import { advanceSeries } from '../../domain/numbering';
import type { Clinic, Invoice, Session } from '../../domain/types';
import { novemberSessions, octoberSessions, samplePatients, sampleSettings } from '../../sample';
import { initialVerifactuState, registerInvoices, verifactuProblems } from '../../domain/verifactu';
import { chargeNoShow } from '../../domain/sessions';
import { billedOutsideProblem, closeOpensOn, closeWhenText, earlyCloseBlock, earlyCloseText, clinicDueBy, clinicPending, emitBlock, invoiceMonths, lastClinicQuantities, lineCounts, numberRanges, oldestPendingMonth, pendingInvoiceCount, prepareClose, quarterOf, reviewRows, type Practice } from './billing';

const withDni = samplePatients.map((p, i) => (p.dni || p.tutor ? p : { ...p, dni: ['12345678Z', '00000000T'][i % 2] }));
const base: Practice = { patients: withDni, sessions: [...octoberSessions, ...novemberSessions], invoices: [], settings: sampleSettings };
const clinic: Clinic = { enabled: true, name: 'Clínica de ejemplo', taxId: 'B00000000', address: 'Avenida Inventada, 3, Murcia', lines: herClinicLines(), retentionPercent: 15, numbering: null };
const issue = (practice: Practice, month: string): Practice => {
  const close = prepareClose(practice, month, null, lastDayOfMonth(month));
  if (!close.invoices) throw new Error(`${month} should issue`);
  const last = close.invoices.at(-1)!;
  return { ...practice, invoices: [...practice.invoices, ...close.invoices], settings: { ...practice.settings, numbering: { ...practice.settings.numbering, last: { year: last.year, sequence: last.sequence } } } };
};

describe('invoiceMonths', () => {
  it('lists months newest first and finds the oldest still to invoice', () => {
    const months = invoiceMonths(base.sessions, base.invoices, undefined);
    expect(months.map((m) => m.month)).toEqual(['2026-11', '2026-10']);
    expect(oldestPendingMonth(months)).toBe('2026-10');
    expect(pendingInvoiceCount(months[1])).toBe(10);
  });

  it('moves on to the next month once one is issued', () => {
    const after = issue(base, '2026-10');
    const months = invoiceMonths(after.sessions, after.invoices, undefined);
    expect(months[1]).toMatchObject({ month: '2026-10', pending: [] });
    expect(months[1].invoices).toHaveLength(10);
    expect(oldestPendingMonth(months)).toBe('2026-11');
  });

  it('leaves out the months she invoiced outside the panel, and the sessions the import marked so', () => {
    const months = invoiceMonths(base.sessions, base.invoices, '2026-10');
    expect(months.map((m) => m.month)).toEqual(['2026-11']);
    expect(oldestPendingMonth(months)).toBe('2026-11');
    const imported = novemberSessions.map((s) => ({ ...s, billedOutside: true as const }));
    expect(invoiceMonths(imported, [], undefined)).toEqual([]);
  });

  it('leaves out no-shows she does not bill', () => {
    const [november] = invoiceMonths(novemberSessions, [], undefined);
    expect(november.pending.some((s) => s.status === 'noShow')).toBe(false);
    expect(november.pending).toHaveLength(novemberSessions.length - 1);
  });
});

describe('billedOutsideProblem', () => {
  it('keeps a month the panel invoiced, and a month not begun, out of her previous system', () => {
    const october = [{ series: 'general' as const, month: '2026-10' }];
    expect(billedOutsideProblem('2026-09', october, '2026-11-24')).toBeNull();
    expect(billedOutsideProblem('2026-10', october, '2026-11-24')).toBe('El panel ya facturó octubre de 2026: elige un mes anterior');
    expect(billedOutsideProblem('2026-10', [{ series: 'rectification', month: '2026-10' }], '2026-11-24')).toBeNull();
    expect(billedOutsideProblem('2026-12', [], '2026-11-24')).toBe('Ese mes aún no ha empezado');
  });
});

describe('numberRanges', () => {
  const inv = (series: 'general' | 'clinic' | 'rectification', number: string, sequence: number) => ({ series, number, year: 2026, sequence });
  it('shows one range per series, general, then the clinic, then the rectificativas', () => {
    const month = [inv('rectification', 'R2026-001', 1), ...Array.from({ length: 10 }, (_, k) => inv('general', `2026-0${69 + k}`, 69 + k)), inv('clinic', 'C2026-004', 4)];
    expect(numberRanges(month)).toBe('2026-069 a 2026-078 · C2026-004 · R2026-001');
    expect(numberRanges([inv('general', '2026-069', 69), inv('rectification', 'R2026-002', 2), inv('rectification', 'R2026-001', 1)])).toBe('2026-069 · R2026-001 a R2026-002');
    expect(numberRanges([])).toBe('');
  });
});

describe('prepareClose', () => {
  it('dates a month\'s invoices the day they are issued, and their VeriFactu records with them (RD 1619/2012 art. 11.1)', async () => {
    const close = prepareClose(base, '2026-10', null, '2026-11-24');
    expect(close.invoices?.map((i) => i.date)).toEqual(Array.from({ length: 10 }, () => '2026-11-24'));
    const { state } = await registerInvoices({ ...initialVerifactuState, mode: 'test' }, close.invoices!, base.settings, new Date('2026-11-24T10:00:00Z'));
    expect(new Set(state.records.map((r) => r.tipo === 'alta' && r.IDFactura.FechaExpedicionFactura))).toEqual(new Set(['24-11-2026']));
  });

  it('issues nothing for a month on or before the one she invoiced outside the panel', () => {
    const practice = { ...base, settings: { ...sampleSettings, billedOutsideUntil: '2026-10' } };
    const october = prepareClose(practice, '2026-10', null, '2026-11-24');
    expect([october.invoices, october.billedOutside]).toEqual([null, true]);
    expect(prepareClose(practice, '2026-11', null, '2026-11-30')).toMatchObject({ billedOutside: false, invoices: expect.any(Array) });
    const imported = { ...base, sessions: base.sessions.map((s) => (s.date.startsWith('2026-11') ? { ...s, billedOutside: true as const } : s)) };
    expect(prepareClose(imported, '2026-11', null, '2026-11-30').invoices).toEqual([]);
  });

  it('keeps a month closed while any of its sessions is still to come, and opens it on its last day', () => {
    // November has sessions booked on the 30th.
    const early = prepareClose(base, '2026-11', null, '2026-11-29');
    expect(early.invoices).toBeNull();
    expect(early.opensOn).toBe('2026-11-30');
    expect(prepareClose(base, '2026-11', null, '2026-11-30').invoices).toHaveLength(11);
  });

  it('closes a month early once every session in it has happened, dated the day it is issued (art. 11 and 13.2)', () => {
    // Her last November sessions held on the 25th and nothing booked after: she closes on the 26th.
    const held = base.sessions.filter((s) => s.date < '2026-11-26').map((s) => (s.status === 'upcoming' ? { ...s, status: 'done' as const } : s));
    const close = prepareClose({ ...base, sessions: held }, '2026-11', null, '2026-11-26');
    expect(close.opensOn).toBe('2026-11-25');
    expect(close.invoices?.map((i) => i.date)).toEqual(Array.from({ length: close.invoices!.length }, () => '2026-11-26'));
    // The numbers run on from the last invoice as on any other day.
    expect(close.invoices?.[0].number).toBe('2026-108');
    // Before that day's session is held the month waits; marked held, it closes the same day.
    const today = held.map((s) => (s.date === '2026-11-25' ? { ...s, status: 'upcoming' as const } : s));
    expect(prepareClose({ ...base, sessions: today }, '2026-11', null, '2026-11-25').invoices).toBeNull();
    expect(prepareClose({ ...base, sessions: held }, '2026-11', null, '2026-11-25').invoices).not.toBeNull();
    // Sessions left unmarked on days already past do not hold it back: they show as not held, as on the last day.
    expect(prepareClose({ ...base, sessions: today }, '2026-11', null, '2026-11-26').invoices).not.toBeNull();
  });

  it('issues the clinic invoice with an early close when she includes it, and never before the month may close', () => {
    const held = base.sessions.filter((s) => s.date < '2026-11-26').map((s) => (s.status === 'upcoming' ? { ...s, status: 'done' as const } : s));
    const practice = { ...base, sessions: held, settings: { ...sampleSettings, clinic } };
    const early = prepareClose(practice, '2026-11', { include: true, quantities: { basica: 48 } }, '2026-11-26');
    expect(early.invoices?.at(-1)).toMatchObject({ kind: 'clinic', month: '2026-11', date: '2026-11-26' });
    expect(prepareClose(practice, '2026-11', { include: false, quantities: { basica: 48 } }, '2026-11-26').invoices?.some((i) => i.kind === 'clinic')).toBe(false);
    // Her patients already invoiced early: the clinic's goes out alone.
    const issued = { ...practice, invoices: prepareClose(practice, '2026-11', null, '2026-11-26').invoices! };
    expect(prepareClose(issued, '2026-11', { include: true, quantities: { basica: 48 } }, '2026-11-27').invoices?.map((i) => i.kind)).toEqual(['clinic']);
    // A session still to come keeps the whole month closed.
    const ahead = { ...practice, sessions: [...held, { ...held[0], id: 'ahead', date: '2026-11-28', status: 'upcoming' as const }] };
    expect(prepareClose(ahead, '2026-11', { include: true, quantities: { basica: 48 } }, '2026-11-26')).toMatchObject({ clinic: null, invoices: null });
    expect(prepareClose(practice, '2026-11', { include: true, quantities: { basica: 48 } }, '2026-11-30').invoices?.at(-1)?.kind).toBe('clinic');
  });

  it('dates the clinic invoice the day it is issued, and knows when it is late (art. 13.2: before the 16th)', () => {
    const close = prepareClose({ ...base, settings: { ...sampleSettings, clinic } }, '2026-11', { include: true, quantities: { basica: 48 } }, '2026-12-20');
    expect(close.invoices?.at(-1)).toMatchObject({ kind: 'clinic', date: '2026-12-20' });
    expect(clinicDueBy('2026-11')).toBe('2026-12-15');
    expect(clinicDueBy('2026-12')).toBe('2027-01-15');
  });

  it('numbers October after the last invoice, closed on its last day', () => {
    const close = prepareClose(base, '2026-10', null, '2026-10-31');
    expect(close.invoices?.map((i) => i.number)).toEqual(Array.from({ length: 10 }, (_, i) => `2026-${108 + i}`));
    expect(close.invoices?.every((i) => i.date === lastDayOfMonth('2026-10'))).toBe(true);
  });

  it('invoices a session added after the month was closed on its own, never twice', () => {
    const closed = issue(base, '2026-11');
    const late: Session = { ...novemberSessions[0], id: 'late', date: '2026-11-27', payment: null };
    const close = prepareClose({ ...closed, sessions: [...closed.sessions, late] }, '2026-11', null, '2026-11-30');
    expect(close.invoices).toHaveLength(1);
    expect(close.invoices?.[0].lines.map((l) => l.sessionId)).toEqual(['late']);
  });

  it('blocks on a missing DNI and says whose', () => {
    const close = prepareClose({ ...base, patients: samplePatients }, '2026-11', null, '2026-11-30');
    expect(close.invoices).toBeNull();
    expect(close.blocking.map((p) => p.kind === 'missingTaxId' && p.billTo)).toEqual(['Clara Iglesias Prieto', 'Raúl Herrero Marín']);
  });

  it('adds the clinic after the patients in a shared series', () => {
    const practice = { ...base, settings: { ...sampleSettings, clinic } };
    const close = prepareClose(practice, '2026-11', { include: true, quantities: { basica: 48 } }, '2026-11-30');
    expect(close.invoices?.map((i) => i.number).slice(-2)).toEqual(['2026-118', '2026-119']);
    expect(close.invoices?.at(-1)).toMatchObject({ kind: 'clinic', totalCents: 48 * 3600, retention: { percent: 15, amountCents: 25_920 }, series: 'general' });
    expect(prepareClose(practice, '2026-11', { include: false, quantities: { basica: 48 } }, '2026-11-30').invoices).toHaveLength(11);
    expect(prepareClose({ ...practice, settings: { ...practice.settings, clinic: { ...clinic, taxId: null } } }, '2026-11', { include: true, quantities: { basica: 48 } }, '2026-11-30').invoices).toBeNull();
  });

  it('keeps every series gapless in one mixed run of patient and clinic invoices, shared or own series', () => {
    const shared = prepareClose({ ...base, settings: { ...sampleSettings, clinic } }, '2026-11', { include: true, quantities: { basica: 50, otros: 2 } }, '2026-11-30');
    // The rule the store and issue_invoices apply: each invoice takes the next number of its series, in order.
    const afterShared = advanceSeries({ ...sampleSettings, clinic }, shared.invoices!);
    expect(shared.invoices?.map((i) => i.sequence)).toEqual(Array.from({ length: 12 }, (_, k) => 108 + k));
    expect(afterShared.numbering.last).toEqual({ year: 2026, sequence: 119 });

    const own = { ...clinic, numbering: { prefix: 'C', includeYear: true, digits: 3, yearlyReset: true, last: { year: 2026, sequence: 9 } } };
    const separate = prepareClose({ ...base, settings: { ...sampleSettings, clinic: own } }, '2026-11', { include: true, quantities: { basica: 50 } }, '2026-11-30');
    expect(separate.invoices?.map((i) => i.number).slice(-2)).toEqual(['2026-118', 'C2026-010']);
    const afterOwn = advanceSeries({ ...sampleSettings, clinic: own }, separate.invoices!);
    expect([afterOwn.numbering.last, afterOwn.clinic?.numbering?.last]).toEqual([{ year: 2026, sequence: 118 }, { year: 2026, sequence: 10 }]);

    // The clinic alone, once her patients' invoices went out: it continues where they left the shared series.
    const issued = issue(base, '2026-11');
    const alone = prepareClose({ ...issued, settings: { ...issued.settings, clinic } }, '2026-11', { include: true, quantities: { basica: 50 } }, '2026-12-03');
    expect(alone.invoices?.map((i) => [i.kind, i.number])).toEqual([['clinic', '2026-119']]);
  });

  it('reports a month the numbering can no longer place instead of failing', () => {
    const later = { ...sampleSettings, numbering: { ...sampleSettings.numbering, last: { year: 2027, sequence: 3 } } };
    const close = prepareClose({ ...base, settings: later }, '2026-11', null, '2026-11-30');
    expect(close.invoices).toBeNull();
    expect(close.numberingError).toMatch(/2027/);
  });
});

describe('reviewRows', () => {
  it('shows each billed patient with what to look at, and a patient who only missed a session', () => {
    const marta = novemberSessions.filter((s) => s.patientId === 'marta');
    const onlyNoShow = novemberSessions.filter((s) => s.patientId !== 'marta' || s.status === 'noShow');
    const practice = { ...base, sessions: onlyNoShow };
    const rows = reviewRows(practice, '2026-11', prepareClose(practice, '2026-11', null, '2026-11-30'));
    expect(rows).toHaveLength(11);
    const martaRow = rows.find((r) => r.patient.id === 'marta')!;
    expect(martaRow.draft).toBeNull();
    expect(martaRow.noShows.map((s) => s.id)).toEqual(marta.filter((s) => s.status === 'noShow').map((s) => s.id));
    const andres = rows.find((r) => r.patient.id === 'andres')!;
    expect(andres.unpaid.map((s) => s.date)).toEqual(['2026-11-10', '2026-11-17']);
    expect(andres.notHeld).toHaveLength(1);
  });

  it('marks the patients whose address is missing, the tutor\'s for a minor', () => {
    const housed = base.patients.map((p) => ({ ...p, address: 'Calle Inventada, 1', ...(p.tutor && { tutor: { ...p.tutor, address: p.id === 'daniel' ? '' : 'Calle Inventada, 2' } }) }));
    const practice = { ...base, patients: housed.map((p) => (p.id === 'lucia' ? { ...p, address: undefined } : p)) };
    const rows = reviewRows(practice, '2026-11', prepareClose(practice, '2026-11', null, '2026-11-30'));
    expect(rows.filter((r) => r.missingAddress).map((r) => r.patient.id)).toEqual(['lucia', 'daniel']);
  });

  it('marks the patients whose DNI is missing', () => {
    const practice = { ...base, patients: samplePatients };
    const rows = reviewRows(practice, '2026-11', prepareClose(practice, '2026-11', null, '2026-11-30'));
    expect(rows.filter((r) => r.missingTaxId).map((r) => r.patient.id)).toEqual(['clara', 'raul']);
  });
});

describe('closing a month with informes and charged no-shows', () => {
  const informe: Session = { id: 'inf-1', patientId: 'lucia', kind: 'report', date: '2026-11-20', time: '', modality: 'online', priceCents: 12_000, status: 'done', payment: null, source: 'panel' };
  const practice: Practice = { ...base, sessions: [...base.sessions, informe] };
  const close = prepareClose(practice, '2026-11', null, '2026-11-30');
  const rows = reviewRows(practice, '2026-11', close);
  const lucia = rows.find((r) => r.patient.id === 'lucia')!;
  const before = reviewRows(base, '2026-11', prepareClose(base, '2026-11', null, '2026-11-30')).find((r) => r.patient.id === 'lucia')!;

  it("bills the informe with its patient's sessions and reads her row as sessions and informes", () => {
    expect(lucia.draft?.lines.at(-1)).toMatchObject({ sessionId: 'inf-1', description: 'Informe psicológico', unitCents: 12_000 });
    expect(lucia.counts).toEqual({ count: before.counts.count, reports: 1 });
    expect(lucia.draft!.totalCents).toBe(before.draft!.totalCents + 12_000);
    expect(close.invoices?.length).toBe(prepareClose(base, '2026-11', null, '2026-11-30').invoices?.length);
  });

  it('counts an unpaid informe as sin cobrar, so Marcar cobrado takes it with the sessions', () => {
    expect(lucia.unpaid.map((s) => s.id)).toContain('inf-1');
    expect(lucia.unpaid).toHaveLength(before.unpaid.length + 1);
  });

  it('lists the informe among the month still to invoice, and none once issued', () => {
    const [november] = invoiceMonths(practice.sessions, [], undefined);
    expect(november.pending.map((s) => s.id)).toContain('inf-1');
    expect(invoiceMonths(practice.sessions, close.invoices!, undefined)[0].pending).toEqual([]);
  });

  it('counts the sessions and the informes an invoice bills, a clinic line by its quantity', () => {
    const byId = new Map(practice.sessions.map((s) => [s.id, s]));
    expect(lineCounts(lucia.draft!.lines, byId)).toEqual(lucia.counts);
    expect(lineCounts([{ quantity: 50 }, { quantity: 1, sessionId: 'inf-1' }, { quantity: 1, sessionId: 'gone' }], byId)).toEqual({ count: 51, reports: 1 });
  });

  it('bills a no-show she charges, in Cerrar el mes or in the session sheet alike, and drops its payment when she stops', () => {
    const noShow = practice.sessions.find((s) => s.status === 'noShow' && s.date.startsWith('2026-11'))!;
    const withCharge = (patch: Partial<Session>): Practice => ({ ...practice, sessions: practice.sessions.map((s) => (s.id === noShow.id ? { ...s, ...patch } : s)) });
    const row = (p: Practice) => reviewRows(p, '2026-11', prepareClose(p, '2026-11', null, '2026-11-30')).find((r) => r.patient.id === noShow.patientId)!;
    const charged = withCharge(chargeNoShow(true));
    expect(row(charged).unpaid.map((s) => s.id)).toContain(noShow.id);
    expect(row(charged).draft?.lines.some((l) => l.sessionId === noShow.id)).toBe(true);
    const paid = withCharge({ ...chargeNoShow(true), payment: 'bizum' });
    expect(row(paid).unpaid.map((s) => s.id)).not.toContain(noShow.id);
    const stopped = { ...noShow, noShowBillable: true, payment: 'bizum', ...chargeNoShow(false) };
    expect(stopped).toMatchObject({ noShowBillable: false, payment: null, status: 'noShow' });
    expect(row(withCharge(chargeNoShow(false))).draft?.lines.some((l) => l.sessionId === noShow.id) ?? false).toBe(false);
  });
});

describe('quarterOf', () => {
  it('finds the quarter and its months', () => {
    expect(quarterOf('2026-11')).toEqual({ year: 2026, quarter: 4, months: ['2026-10', '2026-11', '2026-12'] });
    expect(quarterOf('2027-01').quarter).toBe(1);
  });
});


describe('emitBlock', () => {
  it('waits for the last day of a month still running', () => {
    const november = prepareClose(base, '2026-11', null, '2026-11-30').invoices;
    if (!november) throw new Error('November should be ready');
    expect(emitBlock(verifactuProblems(november, 'test', new Date('2026-11-23T10:00:00Z'), undefined))).toBe('Se puede emitir a partir del 30/11');
    expect(emitBlock(verifactuProblems(november, 'test', new Date('2026-11-30T10:00:00Z'), undefined))).toBeNull();
  });

  it('names a number Hacienda would refuse and a wrong NIF', () => {
    expect(emitBlock([{ kind: 'numberCharacters', number: 'Nº 1' }])).toBe('El número Nº 1 lleva caracteres que Hacienda no admite');
    expect(emitBlock([{ kind: 'issuerNif', nif: '[NIF]' }])).toBe('Revisa tu NIF en Ajustes');
    expect(emitBlock([])).toBeNull();
  });
});

describe('clinicPending', () => {
  const settings = { ...sampleSettings, clinic, billedOutsideUntil: '2026-10' };
  const clinicInvoice = (month: string) => ({ kind: 'clinic', month }) as Invoice;

  it("asks for this month's clinic invoice from its last day, with the patients' (art. 13.2)", () => {
    expect(clinicPending(settings, [], '2026-11-29')).toBeNull();
    expect(clinicPending(settings, [], '2026-11-30')).toEqual({ month: '2026-11', dueBy: '2026-12-15', late: false });
  });

  it('asks for it as soon as her patients are invoiced early, until it is issued or skipped', () => {
    const patients = { kind: 'patient', month: '2026-11' } as Invoice;
    expect(clinicPending(settings, [patients], '2026-11-28')).toEqual({ month: '2026-11', dueBy: '2026-12-15', late: false });
    expect(clinicPending(settings, [patients, clinicInvoice('2026-11')], '2026-11-28')).toBeNull();
    expect(clinicPending({ ...settings, clinicSkipped: ['2026-11'] }, [patients], '2026-11-28')).toBeNull();
  });

  it('keeps asking until the 15th of the next month, then says it is late, and lets the month go once the next one ends', () => {
    expect(clinicPending(settings, [], '2026-12-15')).toEqual({ month: '2026-11', dueBy: '2026-12-15', late: false });
    expect(clinicPending(settings, [], '2026-12-16')).toEqual({ month: '2026-11', dueBy: '2026-12-15', late: true });
    // On December's last day November is still owed, and comes first.
    expect(clinicPending(settings, [], '2026-12-31')).toMatchObject({ month: '2026-11', late: true });
    expect(clinicPending(settings, [], '2027-01-05')).toEqual({ month: '2026-12', dueBy: '2027-01-15', late: false });
  });

  it('stops asking once issued, skipped, or for a month billed outside the panel, and without a clinic', () => {
    expect(clinicPending(settings, [clinicInvoice('2026-11')], '2026-12-03')).toBeNull();
    expect(clinicPending({ ...settings, clinicSkipped: ['2026-11'] }, [], '2026-12-03')).toBeNull();
    expect(clinicPending(settings, [], '2026-11-05')).toBeNull();
    expect(clinicPending({ ...settings, clinic: { ...clinic, enabled: false } }, [], '2026-12-03')).toBeNull();
    expect(clinicPending({ ...settings, clinic: null }, [], '2026-12-03')).toBeNull();
  });
});

describe('lastClinicQuantities', () => {
  const clinicInvoice = (month: string, quantities: Record<string, number>, extra: Partial<Invoice> = {}) =>
    ({
      kind: 'clinic',
      month,
      number: `C-${month}`,
      lines: Object.entries(quantities).map(([clinicLine, quantity]) => ({ description: clinicLine, clinicLine, quantity, unitCents: 100, amountCents: quantity * 100 })),
      ...extra,
    }) as Invoice;

  it("starts a month from the latest clinic invoice before it, line by line", () => {
    const invoices = [clinicInvoice('2026-10', { basica: 50 }), clinicInvoice('2026-11', { basica: 48, otros: 2 }), clinicInvoice('2027-01', { basica: 1 })];
    expect(lastClinicQuantities(invoices, '2026-12')).toEqual({ basica: 48, otros: 2 });
    expect(lastClinicQuantities(invoices, '2026-11')).toEqual({ basica: 50 });
    expect(lastClinicQuantities([], '2026-11')).toEqual({});
  });

  it('reads the correction of a corrected clinic invoice, and no patient invoice', () => {
    const october = clinicInvoice('2026-10', { basica: 50 });
    const corrected = clinicInvoice('2026-10', { basica: 49 }, { number: 'R-1', corrects: october.number });
    const patient = { ...clinicInvoice('2026-10', { x: 3 }), kind: 'patient' } as Invoice;
    expect(lastClinicQuantities([october, corrected, patient], '2026-11')).toEqual({ basica: 49 });
  });
});

describe('closeOpensOn', () => {
  const s = (date: string, status: Session['status'] = 'done') => ({ date, status });
  it('opens on the last session held, the day after one still to come, and never past the last day or before the first', () => {
    expect(closeOpensOn([s('2026-11-12'), s('2026-11-20')], '2026-11', '2026-11-22')).toBe('2026-11-20');
    expect(closeOpensOn([s('2026-11-12'), s('2026-11-24', 'upcoming')], '2026-11', '2026-11-22')).toBe('2026-11-25');
    expect(closeOpensOn([s('2026-11-22', 'upcoming')], '2026-11', '2026-11-22')).toBe('2026-11-23');
    expect(closeOpensOn([s('2026-11-30', 'upcoming')], '2026-11', '2026-11-22')).toBe('2026-11-30');
    // Unmarked on a day already past: it has happened.
    expect(closeOpensOn([s('2026-11-18', 'upcoming')], '2026-11', '2026-11-22')).toBe('2026-11-18');
    // Marked held ahead of its day: still waits for that day.
    expect(closeOpensOn([s('2026-11-27')], '2026-11', '2026-11-22')).toBe('2026-11-27');
    expect(closeOpensOn([s('2026-10-30'), s('2026-12-02', 'upcoming')], '2026-11', '2026-11-22')).toBe('2026-11-01');
  });
});

describe('closing a month early', () => {
  it('needs her confirmation before the last day, saying it bills only what is held and a later session goes in a second invoice', () => {
    expect(earlyCloseBlock('2026-11', '2026-11-10', false)).toBe('Confirma que cierras el mes antes de tiempo');
    expect(earlyCloseBlock('2026-11', '2026-11-10', true)).toBeNull();
    expect(earlyCloseBlock('2026-11', '2026-11-30', false)).toBeNull();
    expect(earlyCloseBlock('2026-10', '2026-11-10', false)).toBeNull();
    const patients = 'Cierras noviembre antes del 30/11: estas facturas cobran solo las sesiones hechas hasta hoy. Si después añades otra sesión de noviembre, irá en una segunda factura a final de mes.';
    const clinicOnce = 'La factura de la clínica de noviembre sale una sola vez: si aún te quedan sesiones allí este mes, elige «Más tarde».';
    expect(earlyCloseText('2026-11', { patients: true, clinic: false })).toBe(patients);
    expect(earlyCloseText('2026-11', { patients: false, clinic: true })).toBe(clinicOnce);
    expect(earlyCloseText('2026-11', { patients: true, clinic: true })).toBe(`${patients} ${clinicOnce}`);
    expect(earlyCloseText('2026-11', { patients: false, clinic: false })).toBe('');
  });

  it('tells the lists the last day, and that it may close before only if she confirms', () => {
    expect(closeWhenText('2026-11-30', '2026-11', '2026-11-10')).toBe('el 30/11');
    expect(closeWhenText('2026-11-09', '2026-11', '2026-11-10')).toBe('el 30/11, o antes si lo confirmas');
    // A month over, or not begun, has only its last day.
    expect(closeWhenText('2026-10-01', '2026-10', '2026-11-10')).toBe('el 31/10');
    expect(closeWhenText('2026-12-01', '2026-12', '2026-11-10')).toBe('el 31/12');
  });
});
