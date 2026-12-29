import { describe, expect, it } from 'vitest';
import * as server from '../../supabase/functions/_shared/reminders';
import { defaultReminders, reminderText } from './reminders';

// WhatsApp (panel) and email (server) send the same words: same defaults, same filled text, minors included.
describe('reminder text, panel and email sender', () => {
  const session = { date: '2026-12-01', time: '17:00', modality: 'online' as const };
  it('start from the same defaults', () => {
    expect(server.defaultReminders).toEqual(defaultReminders);
  });
  it('fill a template the same way, for an adult and for a minor', () => {
    expect(server.fillTemplate(defaultReminders.template, 'Lucía Fernández Ortega', session)).toBe(reminderText(defaultReminders.template, { name: 'Lucía Fernández Ortega' }, session));
    expect(server.fillTemplate(defaultReminders.templateMinor, 'Daniel Gil', session, 'Ana Gil')).toBe(reminderText(defaultReminders.templateMinor, { name: 'Daniel Gil', tutor: { name: 'Ana Gil' } }, session));
    for (const modality of ['online', 'inPerson'] as const) {
      const s = { ...session, date: '2026-12-06', time: '09:05', modality };
      for (const meetLink of [undefined, 'https://meet.google.com/abc-defg-hij'])
        for (const t of ['Hola {nombre}\nEnlace: {enlace}\nUn saludo', '{hora} {enlace}\nUn saludo', 'Hola\n{enlace}'])
          expect(server.fillTemplate(t, 'Íñigo Ruiz', s, undefined, meetLink)).toBe(reminderText(t, { name: 'Íñigo Ruiz', meetLink }, s));
      expect(server.fillTemplate('{nombre} {dia} {hora} {modalidad}', 'Íñigo Ruiz', s)).toBe(reminderText('{nombre} {dia} {hora} {modalidad}', { name: 'Íñigo Ruiz' }, s));
    }
  });
});
