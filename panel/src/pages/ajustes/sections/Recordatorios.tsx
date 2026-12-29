import { defaultReminderTemplate, defaultReminderTemplateMinor, placeholders, placeholdersMinor, reminderText, reminderWindows, remindersOf, strayPlaceholders } from '../../../domain/reminders';
import { todayIso } from '../../../format';
import { Segmented, Switch } from '../../../ui';
import { addDays } from '../../sesiones/schedule';
import { Group, SaveBar, SectionCard, TextAreaField, useSettingsForm, Warn } from '../form';
import { remindersToSave } from '../prepare';

/** An invented patient and session for the preview: never one of hers. */
const example = { patient: { name: 'Lucía Fernández Ortega', meetLink: 'https://meet.google.com/abc-defg-hij' }, minor: { name: 'Pablo Sánchez Rubio', meetLink: 'https://meet.google.com/abc-defg-hij', tutor: { name: 'Marta Rubio Gil' } }, session: { time: '17:00', modality: 'online' as const } };

const Codes = ({ list }: { list: readonly string[] }) => (
  <span className="text-[13px] text-muted">
    Se rellenan solos:{' '}
    {list.map((p, i) => (
      <span key={p}>
        <code className="rounded bg-surface-2 px-1 text-ink-2">{p}</code>
        {i < list.length - 2 ? ', ' : i === list.length - 2 ? ' y ' : ''}
      </span>
    ))}
    . Pon {'{enlace}'} (el Meet de su ficha) en una línea aparte: en las citas presenciales o sin enlace, esa línea no sale.
  </span>
);

/** Why a message cannot be saved yet: braces that would reach the patient as written. */
const strayText = (list: string[]) =>
  `${list.join(', ')} no se rellena${list.length > 1 ? 'n' : ''} solo: usa los de la lista, en minúsculas${list.includes('{tutor}') ? ' ({tutor} solo va en el mensaje para menores)' : ''}`;

/** Ajustes > Recordatorios: her message, how far ahead Hoy asks for each reminder, and the automatic email. */
export function Recordatorios() {
  const f = useSettingsForm('recordatorios', ['reminders'], remindersToSave);
  const reminders = remindersOf(f.value);
  const set = (patch: Partial<typeof reminders>) => f.set({ reminders: { ...reminders, ...patch } });
  const empty = !reminders.template.trim() || !reminders.templateMinor.trim();
  const stray = strayPlaceholders(reminders.template, placeholders);
  const strayMinor = strayPlaceholders(reminders.templateMinor, placeholdersMinor);
  const day = { ...example.session, date: addDays(todayIso(), 1) };
  const preview = reminderText(reminders.template, example.patient, day);
  const previewMinor = reminderText(reminders.templateMinor, example.minor, day);
  return (
    <SectionCard id="recordatorios" title="Recordatorios">
      <Group title="Mensaje">
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="flex flex-col gap-2">
            <TextAreaField id="rec-mensaje" label="Texto" rows={5} value={reminders.template} onChange={(template) => set({ template })} />
            <Codes list={placeholders} />
            {!reminders.template.trim() && <Warn>Escribe el mensaje</Warn>}
            {stray.length > 0 && <Warn>{strayText(stray)}</Warn>}
            {reminders.template !== defaultReminderTemplate && (
              <button type="button" onClick={() => set({ template: defaultReminderTemplate })} className="min-h-11 self-start rounded-control px-2 text-sm font-semibold text-accent-ink hover:bg-surface-2">
                Volver al texto inicial
              </button>
            )}
          </div>
          <div aria-live="polite" className="flex flex-col gap-1.5">
            <span className="text-sm text-ink-2">Así lo recibe {example.patient.name.split(' ')[0]} (ejemplo)</span>
            <p className="rounded-[14px] rounded-tl-sm bg-ok-bg px-4 py-3 break-words whitespace-pre-wrap text-ink">{preview}</p>
          </div>
        </div>
      </Group>
      <Group title="Mensaje para menores (lo recibe el tutor o la tutora)">
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="flex flex-col gap-2">
            <TextAreaField id="rec-mensaje-menor" label="Texto" rows={5} value={reminders.templateMinor} onChange={(templateMinor) => set({ templateMinor })} />
            <Codes list={placeholdersMinor} />
            {!reminders.templateMinor.trim() && <Warn>Escribe el mensaje</Warn>}
            {strayMinor.length > 0 && <Warn>{strayText(strayMinor)}</Warn>}
            {reminders.templateMinor !== defaultReminderTemplateMinor && (
              <button type="button" onClick={() => set({ templateMinor: defaultReminderTemplateMinor })} className="min-h-11 self-start rounded-control px-2 text-sm font-semibold text-accent-ink hover:bg-surface-2">
                Volver al texto inicial
              </button>
            )}
          </div>
          <div aria-live="polite" className="flex flex-col gap-1.5">
            <span className="text-sm text-ink-2">Así lo recibe {example.minor.tutor.name.split(' ')[0]}, tutora de {example.minor.name.split(' ')[0]} (ejemplo)</span>
            <p className="rounded-[14px] rounded-tl-sm bg-ok-bg px-4 py-3 break-words whitespace-pre-wrap text-ink">{previewMinor}</p>
          </div>
        </div>
      </Group>
      <Group title="Cuándo y desde dónde">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <span className="text-ink">Avisar de las citas de las próximas</span>
          <Segmented
            label="Avisar de las citas de las próximas"
            value={String(reminders.windowHours)}
            options={reminderWindows.map((h) => ({ value: String(h), label: `${h} h` }))}
            onChange={(h) => set({ windowHours: Number(h) })}
          />
        </div>
        <p className="text-[13px] text-muted">En el ordenador, WhatsApp se abre en WhatsApp Web, en la misma ventana de Chrome que el panel, con el número que tengas vinculado ahí. En el móvil se abre la aplicación.</p>
        <div className="flex flex-col">
          <Switch id="rec-email" label="Enviar también por email automáticamente" checked={reminders.emailAuto} onChange={(emailAuto) => set({ emailAuto })} />
          <span className="text-[13px] text-muted">Sale de citas@edenpsicologia.com hacia el email de su ficha (en menores, el de su tutor). Si te responden, te llega a tu email de facturas.</span>
        </div>
      </Group>
      <SaveBar dirty={f.dirty} blocked={empty || stray.length + strayMinor.length > 0} onSave={() => f.save()} />
    </SectionCard>
  );
}
