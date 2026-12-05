import { describe, expect, it } from 'vitest';
import { paymentMethodsOf } from '../../domain/labels';
import { remindersOf } from '../../domain/reminders';
import { templatePresets } from '../../domain/template';
import type { Settings } from '../../domain/types';
import { defaultSettings } from '../../store/defaults';
import { isDirty, type Draft } from './form';
import { billingToSave, choicesToSave, hoursToSave, profileShown, profileToSave, remindersToSave, securityToSave, templateToSave, producerToSave } from './prepare';

// "Sin guardar" in Ajustes: a form set back to what is saved has nothing to save, however she got back there.
// Invented practice only.

const saved: Settings = {
  ...defaultSettings(),
  fiscal: { name: 'Clara Prueba', taxId: '12345678Z', address: 'Calle Mayor 1, 30001 Murcia', licence: 'MU-0000' },
  prices: { online: 5000, inPerson: 6000 },
  hours: { sessionMinutes: 55, days: [{ weekday: 1, start: '10:00', end: '14:00' }, { weekday: 2, start: '16:00', end: '20:00' }] },
  // As an account stores them before she ever saves these sections.
  profile: undefined,
  security: undefined,
  paymentMethods: undefined,
  origins: undefined,
  reminders: undefined,
  template: undefined,
  logos: undefined,
};

const draft = <K extends keyof Settings>(keys: K[], value: Pick<Settings, K>, prepare: (v: Pick<Settings, K>, s: Settings) => Pick<Settings, K>): Draft => ({
  keys,
  value,
  prepare: (v, s) => prepare(v as Pick<Settings, K>, s),
});

describe('Ajustes forms set back to what is saved', () => {
  it('Perfil: the name and email it showed before she saved a profile', () => {
    const shown = profileShown(saved, 'clara@example.com');
    expect(isDirty(draft(['profile'], { profile: { ...shown } }, profileToSave('clara@example.com')), saved)).toBe(false);
    expect(isDirty(draft(['profile'], { profile: { ...shown, phone: '600000000' } }, profileToSave('clara@example.com')), saved)).toBe(true);
  });

  it('Perfil: a space after her name is no change, and is not saved', () => {
    const shown = profileShown(saved, 'clara@example.com');
    const spaced = { profile: { ...shown, name: `${shown.name} ` } };
    expect(isDirty(draft(['profile'], spaced, profileToSave('clara@example.com')), saved)).toBe(false);
    expect(profileToSave('clara@example.com')(spaced, saved).profile?.name).toBe('Clara Prueba');
  });

  it('Facturación: an optional field typed in and emptied again, or a space after a value', () => {
    const value = { fiscal: saved.fiscal, numbering: saved.numbering, rectificationNumbering: saved.rectificationNumbering, defaultPayment: saved.defaultPayment, billedOutsideUntil: saved.billedOutsideUntil };
    const keys = Object.keys(value) as (keyof typeof value)[];
    expect(isDirty(draft(keys, { ...value, fiscal: { ...saved.fiscal, phone: '', email: '', iban: '' } }, billingToSave), saved)).toBe(false);
    expect(isDirty(draft(keys, { ...value, fiscal: { ...saved.fiscal, address: 'Calle Mayor 1, 30001 Murcia ' } }, billingToSave), saved)).toBe(false);
    expect(isDirty(draft(keys, { ...value, fiscal: { ...saved.fiscal, phone: '600000000' } }, billingToSave), saved)).toBe(true);
  });

  it('Sesiones y horario: a day switched off and on again, which puts it last', () => {
    const [monday, tuesday] = saved.hours.days;
    const again = { prices: saved.prices, hours: { ...saved.hours, days: [tuesday, monday] } };
    expect(isDirty(draft(['prices', 'hours'], again, hoursToSave), saved)).toBe(false);
    expect(isDirty(draft(['prices', 'hours'], { ...again, hours: { ...again.hours, days: [tuesday] } }, hoursToSave), saved)).toBe(true);
  });

  it('Seguridad, Cobros, Recordatorios and Plantilla: the defaults they show before she saves them', () => {
    expect(isDirty(draft(['security'], { security: { discreetByDefault: false, autoLockMinutes: 15 } }, securityToSave), saved)).toBe(false);
    expect(isDirty(draft(['security'], { security: { discreetByDefault: false, autoLockMinutes: 30 } }, securityToSave), saved)).toBe(true);
    expect(isDirty(draft(['paymentMethods', 'origins'], { paymentMethods: [...paymentMethodsOf(saved)], origins: undefined }, choicesToSave), saved)).toBe(false);
    const reminders = remindersOf(saved);
    expect(isDirty(draft(['reminders'], { reminders: { ...reminders, template: `${reminders.template}  ` } }, remindersToSave), saved)).toBe(false);
    expect(isDirty(draft(['reminders'], { reminders: { ...reminders, windowHours: reminders.windowHours === 72 ? 24 : 72 } }, remindersToSave), saved)).toBe(true);
    const template = templatePresets['su-diseno'];
    expect(isDirty(draft(['template', 'logos', 'legalText'], { template, logos: {}, legalText: saved.legalText }, templateToSave([])), saved)).toBe(false);
    expect(isDirty(draft(['template', 'logos', 'legalText'], { template: { ...template, lines: 'session' }, logos: {}, legalText: saved.legalText }, templateToSave([])), saved)).toBe(true);
  });
});

describe('VeriFactu producer', () => {
  const none = { name: '', taxId: '', address: '', place: '', signedOn: '' as const };
  const producer = { name: 'Ana Prueba', taxId: '12345678Z', address: 'Calle Falsa 1, Murcia', place: 'Murcia', signedOn: '2026-12-05' as const };

  it('is no change when she types in a field and clears it again before any producer is saved', () => {
    expect(isDirty(draft(['verifactuProducer'], { verifactuProducer: none }, producerToSave), saved)).toBe(false);
    expect(isDirty(draft(['verifactuProducer'], { verifactuProducer: { ...none, name: 'a' } }, producerToSave), saved)).toBe(true);
  });

  it('is no change for spaces around saved values, and saves them trimmed with the NIF upper-cased', () => {
    const withProducer = { ...saved, verifactuProducer: producer };
    expect(isDirty(draft(['verifactuProducer'], { verifactuProducer: { ...producer, place: 'Murcia ', taxId: '12345678z ' } }, producerToSave), withProducer)).toBe(false);
    expect(producerToSave({ verifactuProducer: { ...producer, name: ' Ana Prueba ' } }).verifactuProducer?.name).toBe('Ana Prueba');
  });
});
