import { readClinic } from '../domain/clinic';
import { remindersOf } from '../domain/reminders';
import { rectificationFor } from '../domain/numbering';
import { withReportConcept } from '../domain/template';
import type { Numbering, Settings } from '../domain/types';

// What a brand-new account starts with: nothing of hers yet. The first-sign-in wizard (Bienvenida) and Ajustes fill it.

export function defaultSettings(): Settings {
  const numbering: Numbering = { prefix: '', includeYear: true, digits: 3, yearlyReset: true, last: null };
  return {
    onboarded: false,
    fiscal: { name: '', taxId: '', address: '', licence: '' },
    numbering,
    // Stored with the rest from the start: issue_invoices moves only a series the settings row holds.
    rectificationNumbering: rectificationFor(numbering),
    // Her own wording, from her invoice template.
    legalText: 'Servicio exento de IVA. Art. 20. Uno. 3º Ley 37/1992.',
    // Empty until she types them (Ajustes shows an empty field and will not save one).
    prices: { online: NaN, inPerson: NaN },
    hours: { sessionMinutes: 60, days: [] },
    clinic: null,
    theme: 'auto',
    // The lock the design proposed; she changes it in Ajustes > Seguridad.
    security: { discreetByDefault: false, autoLockMinutes: 15 },
  };
}

/**
 * Settings as stored (the database row or the local cache, both JSON) back to the panel's shape: keys the stored copy
 * lacks take their defaults, the empty prices JSON wrote as null are empty again (an informe's price, optional, is left
 * out instead), a clinic saved before its lines existed takes her template's (readClinic), a design saved before
 * informes takes the informe's default concept, and reminders take the defaults she has not changed (domain/reminders.ts).
 */
export function readSettings(stored: Partial<Settings>): Settings {
  const settings = { ...defaultSettings(), ...stored };
  const price = (cents: unknown) => (typeof cents === 'number' ? cents : NaN);
  const report: unknown = settings.prices.report;
  return {
    ...settings,
    prices: { online: price(settings.prices.online), inPerson: price(settings.prices.inPerson), ...(typeof report === 'number' && Number.isFinite(report) ? { report } : {}) },
    clinic: readClinic(settings.clinic),
    reminders: remindersOf(settings),
    ...(settings.template ? { template: withReportConcept(settings.template) } : {}),
  };
}
