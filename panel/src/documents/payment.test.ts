import { describe, expect, it } from 'vitest';
import { builtInPaymentMethods } from '../domain/labels';
import type { Invoice, Patient, Session } from '../domain/types';
import { novemberSessions, samplePatients } from '../sample';
import { invoicePayment, methodsText, paymentLine } from './payment';
import { invoiceOf as of } from './fixtures';

const byId = <T extends { id: string }>(list: T[]) => new Map(list.map((x) => [x.id, x]));
const sessions = byId<Session>(novemberSessions);
const patients = byId<Patient>(samplePatients);
const methods = builtInPaymentMethods;
const unpaid = new Map([...sessions].map(([id, s]) => [id, { ...s, payment: null }]));
/** The line as it reads on the invoice. */
const sentence = (...args: Parameters<typeof paymentLine>) => {
  const line = paymentLine(...args);
  return line && `${line.lead} ${line.how}`;
};
const paidWith = (invoice: Invoice, method: string) =>
  new Map([...sessions].map(([id, s]) => [id, invoice.lines.some((l) => l.sessionId === id) ? { ...s, payment: method } : s]));

describe('invoicePayment', () => {
  it('is paid only when every session on it is', () => {
    expect(invoicePayment(of('marta'), sessions)).toEqual({ paid: true, methods: ['bizum'] });
    expect(invoicePayment(of('lucia'), sessions)).toEqual({ paid: false, methods: ['transfer'] });
    expect(invoicePayment(of('andres'), sessions)).toEqual({ paid: false, methods: ['cash'] });
  });

  it('has no payment state for an invoice without sessions', () => {
    const clinic: Invoice = { ...of('lucia'), kind: 'clinic', patientId: null, lines: [{ description: 'Clínica', quantity: 48, unitCents: 2500, amountCents: 120_000 }] };
    expect(invoicePayment(clinic, sessions)).toEqual({ paid: null, methods: [] });
  });
});

describe('paymentLine', () => {
  it('says "Pagado mediante" once every session is paid, with her label', () => {
    expect(sentence(of('marta'), sessions, patients, methods)).toBe('Pagado mediante Bizum');
    expect(sentence(of('marta'), paidWith(of('marta'), 'card'), patients, methods)).toBe('Pagado mediante tarjeta');
    const renamed = methods.map((m) => (m.id === 'card' ? { ...m, label: 'TPV' } : m));
    expect(sentence(of('marta'), paidWith(of('marta'), 'card'), patients, renamed)).toBe('Pagado mediante TPV');
  });

  it('says "Pago mediante" how it was or will be paid, else nothing', () => {
    expect(sentence(of('lucia'), sessions, patients, methods)).toBe('Pago mediante transferencia');
    expect(sentence(of('pablo'), unpaid, patients, methods)).toBe('Pago mediante efectivo');
    expect(sentence(of('raul'), unpaid, patients, methods)).toBeNull();
  });

  it('joins mixed methods, each as it reads inside a sentence', () => {
    expect(methodsText(['transfer', 'bizum'], methods)).toBe('Transferencia y Bizum');
    const [first, ...rest] = of('lucia').lines.map((l) => l.sessionId!);
    const mixed = new Map([...paidWith(of('lucia'), 'bizum')].map(([id, s]) => [id, id === first ? { ...s, payment: 'transfer' } : s]));
    expect(rest.length).toBeGreaterThan(0);
    expect(paymentLine(of('lucia'), mixed, patients, methods)).toEqual({ lead: 'Pagado mediante', how: 'transferencia y Bizum' });
  });

  it('adds her IBAN, as issued, to a transfer or to an invoice with no method', () => {
    const withIban = (invoice: Invoice): Invoice => ({ ...invoice, issuer: { ...invoice.issuer, iban: 'ES91 2100 0418 4502 0005 1332' } });
    expect(sentence(withIban(of('lucia')), sessions, patients, methods)).toBe('Pago mediante transferencia · IBAN ES91 2100 0418 4502 0005 1332');
    expect(sentence(withIban(of('marta')), sessions, patients, methods)).toBe('Pagado mediante Bizum');
    expect(sentence(withIban(of('raul')), unpaid, patients, methods)).toBe('Pago mediante transferencia · IBAN ES91 2100 0418 4502 0005 1332');
  });
});
