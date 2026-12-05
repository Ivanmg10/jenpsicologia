import { describe, expect, it } from 'vitest';
import { herClinicLines } from '../domain/clinic';
import { defaultReminderTemplate, defaultReminderTemplateMinor } from '../domain/reminders';
import { templatePresets } from '../domain/template';
import { defaultSettings, readSettings } from './defaults';

describe('defaults', () => {
  it('start a new account with nothing of hers', () => {
    const settings = defaultSettings();
    expect(settings.onboarded).toBe(false);
    expect(settings.fiscal).toEqual({ name: '', taxId: '', address: '', licence: '' });
    expect(settings.numbering.last).toBeNull();
    expect(settings.rectificationNumbering).toEqual({ ...settings.numbering, prefix: 'R', last: null });
    expect(settings.legalText).toMatch(/exento de IVA.*Ley 37\/1992/);
    expect(Number.isNaN(settings.prices.online) && Number.isNaN(settings.prices.inPerson)).toBe(true);
    expect(settings.hours.days).toEqual([]);
    expect(settings.clinic).toBeNull();
  });

  it('read back what JSON stored: empty prices stay empty, missing keys take their defaults', () => {
    const stored = JSON.parse(JSON.stringify({ ...defaultSettings(), onboarded: true }));
    delete stored.security;
    const settings = readSettings(stored);
    expect(Number.isNaN(settings.prices.online)).toBe(true);
    expect(settings.onboarded).toBe(true);
    expect(settings.security).toEqual(defaultSettings().security);
    expect(readSettings({ ...stored, prices: { online: 5500, inPerson: 0 } }).prices).toEqual({ online: 5500, inPerson: 0 });
  });

  it("bring a clinic saved before her lines and retention to her template's lines and 15%", () => {
    const stored = JSON.parse(JSON.stringify(defaultSettings()));
    const old = { enabled: true, name: 'Clínica de ejemplo', taxId: 'B00000000', address: 'Avenida Inventada, 3', sessionPriceCents: 6000, numbering: null };
    expect(readSettings({ ...stored, clinic: old }).clinic).toEqual({ enabled: true, name: 'Clínica de ejemplo', taxId: 'B00000000', address: 'Avenida Inventada, 3', numbering: null, lines: herClinicLines(), retentionPercent: 15 });
    expect(readSettings(stored).clinic).toBeNull();
  });

  it('read an informe price only when she set one, so a row from before informes needs nothing', () => {
    const stored = JSON.parse(JSON.stringify({ ...defaultSettings(), prices: { online: 6000, inPerson: 5000 } }));
    expect(readSettings(stored).prices).toEqual({ online: 6000, inPerson: 5000 });
    expect(readSettings({ ...stored, prices: { online: 6000, inPerson: 5000, report: 15_000 } }).prices.report).toBe(15_000);
    expect(readSettings({ ...stored, prices: { online: 6000, inPerson: 5000, report: null } }).prices).not.toHaveProperty('report');
  });

  it('give reminders her defaults, keeping what she set', () => {
    const stored = JSON.parse(JSON.stringify(defaultSettings()));
    expect(readSettings(stored).reminders).toEqual({ template: defaultReminderTemplate, templateMinor: defaultReminderTemplateMinor, windowHours: 48, emailAuto: false });
    expect(readSettings({ ...stored, reminders: { template: 'Hola {nombre}', emailAuto: true } }).reminders).toEqual({ template: 'Hola {nombre}', templateMinor: defaultReminderTemplateMinor, windowHours: 48, emailAuto: true });
  });

  it('give a design saved before informes the default informe concept, and keep hers', () => {
    const stored = JSON.parse(JSON.stringify(defaultSettings()));
    const older = { ...templatePresets.minima, concepts: { online: 'Terapia online', inPerson: 'Terapia' } };
    expect(readSettings({ ...stored, template: older }).template?.concepts).toEqual({ online: 'Terapia online', inPerson: 'Terapia', report: 'Informe psicológico' });
    const own = { ...older, concepts: { ...older.concepts, report: 'Informe clínico' } };
    expect(readSettings({ ...stored, template: own }).template).toEqual(own);
    expect(readSettings(stored)).not.toHaveProperty('template');
  });
});
