import { formatIban } from '../../domain/iban';
import { originsOf, paymentMethodsOf } from '../../domain/labels';
import { remindersOf } from '../../domain/reminders';
import { logosInUse, reportConcept, templatePresets } from '../../domain/template';
import type { Invoice, Profile, SecuritySettings, Settings, VerifactuProducer } from '../../domain/types';
import { sortDays } from './fields';

// What each Ajustes form writes on Guardar, from the value it shows: useSettingsForm saves through these and compares
// through them, so a value set back to the saved one is not a change.

/** Her profile before she saves one: the name and contact of her invoices, else the email she signs in with. */
export const profileShown = (settings: Settings, signInEmail: string): Profile =>
  settings.profile ?? { name: settings.fiscal.name, email: settings.fiscal.email || signInEmail, phone: settings.fiscal.phone ?? '' };

/** Perfil: her name, email and phone trimmed. */
export const profileToSave =
  (signInEmail: string) =>
  (value: Pick<Settings, 'profile'>, settings: Settings): Pick<Settings, 'profile'> => {
    const { name, email, phone } = value.profile ?? profileShown(settings, signInEmail);
    return { profile: { name: name.trim(), email: email.trim(), phone: phone.trim() } };
  };

type Billing = Pick<Settings, 'fiscal' | 'numbering' | 'rectificationNumbering' | 'defaultPayment' | 'billedOutsideUntil'>;

/** Facturación: her details trimmed, an empty optional one left out, the IBAN grouped by four. */
export function billingToSave(value: Billing): Billing {
  const { fiscal } = value;
  const iban = fiscal.iban?.trim() ?? '';
  return {
    ...value,
    fiscal: {
      ...fiscal,
      address: fiscal.address.trim(),
      profession: fiscal.profession?.trim() || undefined,
      iban: iban ? formatIban(iban) : undefined,
      phone: fiscal.phone?.trim() || undefined,
      email: fiscal.email?.trim() || undefined,
    },
  };
}

/** Sesiones y horario: her week in order, by day and then by start. */
export const hoursToSave = (value: Pick<Settings, 'prices' | 'hours'>): Pick<Settings, 'prices' | 'hours'> => ({
  ...value,
  hours: { ...value.hours, days: sortDays(value.hours.days) },
});

/** Names shown, and the 15 minutes the design proposes, until she sets them. */
export const securityShown = (settings: Pick<Settings, 'security'>): SecuritySettings => settings.security ?? { discreetByDefault: false, autoLockMinutes: 15 };

export const securityToSave = (value: Pick<Settings, 'security'>): Pick<Settings, 'security'> => ({ security: securityShown(value) });

/** Cobros y origen: the lists she sees, built-in ones included. */
export const choicesToSave = (value: Pick<Settings, 'paymentMethods' | 'origins'>): Pick<Settings, 'paymentMethods' | 'origins'> => ({
  paymentMethods: [...paymentMethodsOf(value)],
  origins: [...originsOf(value)],
});

/** Recordatorios: both messages trimmed, the defaults she has not changed filled in. */
export function remindersToSave(value: Pick<Settings, 'reminders'>): Pick<Settings, 'reminders'> {
  const reminders = remindersOf(value);
  return { reminders: { ...reminders, template: reminders.template.trim(), templateMinor: reminders.templateMinor.trim() } };
}

/** Plantilla: the design she sees (Su diseño until she picks one), its texts trimmed, and only the logos still in use. */
export const templateToSave =
  (invoices: Invoice[]) =>
  (value: Pick<Settings, 'template' | 'logos' | 'legalText'>): Pick<Settings, 'template' | 'logos' | 'legalText'> => {
    const template = value.template ?? templatePresets['su-diseno'];
    const clean = {
      ...template,
      concepts: { online: template.concepts.online.trim(), inPerson: template.concepts.inPerson.trim(), report: (template.concepts.report ?? reportConcept).trim() },
      headerLines: template.headerLines.map((l) => l.trim()).filter(Boolean),
    };
    // Hers now, and every issued invoice's, which must keep printing as issued.
    const keep = logosInUse(clean, invoices);
    return { ...value, template: clean, logos: Object.fromEntries(Object.entries(value.logos ?? {}).filter(([key]) => keep.has(key))) };
  };

/** VeriFactu's producer: every field trimmed and the NIF upper-cased; nothing typed at all is no producer, as before. */
export function producerToSave(value: Pick<Settings, 'verifactuProducer'>): Pick<Settings, 'verifactuProducer'> {
  const p = value.verifactuProducer;
  if (!p) return { verifactuProducer: undefined };
  const trimmed: VerifactuProducer = { name: p.name.trim(), taxId: p.taxId.trim().toUpperCase(), address: p.address.trim(), place: p.place.trim(), signedOn: p.signedOn };
  return { verifactuProducer: Object.values(trimmed).some((v) => v !== '') ? trimmed : undefined };
}
