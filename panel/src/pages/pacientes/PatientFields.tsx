import { isMonthOnly } from '../../domain/sessions';
import type { IsoDate, Modality, Settings } from '../../domain/types';
import { monthLong } from '../../format';
import { Button, Field, Switch } from '../../ui';
import { Choices, EurosField, SelectField, usePaymentMethods } from '../sesiones/parts';
import { IdFields } from './IdFields';
import { sinceNote, withModality, type DraftErrors, type PatientDraft } from './patients';

const FieldError = ({ text }: { text?: string }) => (text ? <span className="text-xs font-semibold text-miss-fg">{text}</span> : null);

type AddressKeys = { address: keyof PatientDraft; postalCode: keyof PatientDraft; city: keyof PatientDraft; province: keyof PatientDraft };

/** Street, then postcode, city and province: what the invoice's "A la atención de" prints. All optional. */
function AddressFields({ id, draft, keys, set }: { id: (name: string) => string; draft: PatientDraft; keys: AddressKeys; set: (patch: Partial<PatientDraft>) => void }) {
  const field = (key: keyof PatientDraft) => ({ value: draft[key] as string, onChange: (e: React.ChangeEvent<HTMLInputElement>) => set({ [key]: e.target.value }) });
  return (
    <>
      <Field id={id('direccion')} label="Dirección" autoComplete="off" {...field(keys.address)} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Field id={id('cp')} label="Código postal" inputMode="numeric" autoComplete="off" {...field(keys.postalCode)} />
        <Field id={id('ciudad')} label="Ciudad" autoComplete="off" {...field(keys.city)} />
        <Field id={id('provincia')} label="Provincia" autoComplete="off" {...field(keys.province)} />
      </div>
    </>
  );
}

/** The patient's details as fields, shared by Nuevo paciente and the file's Editar (with their first session, if any). */
export function PatientFields({ idPrefix, draft, onChange, errors, prices, firstSession }: { idPrefix: string; draft: PatientDraft; onChange: (d: PatientDraft) => void; errors: DraftErrors; prices: Settings['prices']; firstSession?: IsoDate | null }) {
  const note = sinceNote(draft.since, firstSession);
  const methods = usePaymentMethods();
  const set = (patch: Partial<PatientDraft>) => onChange({ ...draft, ...patch });
  const id = (name: string) => `${idPrefix}-${name}`;
  const tutorId = (name: string) => `${idPrefix}-tutor-${name}`;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <Field id={id('nombre')} label="Nombre" autoComplete="off" value={draft.name} onChange={(e) => set({ name: e.target.value })} aria-invalid={!!errors.name} />
        <FieldError text={errors.name} />
      </div>
      <IdFields
        id={id}
        value={{ kind: draft.idKind, number: draft.dni, country: draft.idCountry }}
        error={errors.dni}
        onChange={(v) => set({ idKind: v.kind, dni: v.number, idCountry: v.country })}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id={id('tel')} label="Teléfono" type="tel" value={draft.phone} onChange={(e) => set({ phone: e.target.value })} />
        <Field id={id('email')} label="Email" type="email" value={draft.email} onChange={(e) => set({ email: e.target.value })} />
      </div>
      <div className="flex flex-col gap-1">
        <Field id={id('meet')} label="Enlace de Meet" inputMode="url" autoComplete="off" placeholder="https://meet.google.com/…" value={draft.meetLink} onChange={(e) => set({ meetLink: e.target.value })} aria-invalid={!!errors.meetLink} />
        <FieldError text={errors.meetLink} />
      </div>
      <AddressFields id={id} draft={draft} keys={{ address: 'address', postalCode: 'postalCode', city: 'city', province: 'province' }} set={set} />
      <div className="flex flex-col gap-1.5">
        <span className="text-sm text-ink-2">Modalidad</span>
        <Choices
          label="Modalidad"
          value={draft.modality}
          // The price follows her usual one for the modality until she types her own.
          onChange={(modality: Modality) => onChange(withModality(draft, modality, prices))}
          options={[
            { value: 'online', label: 'Online' },
            { value: 'inPerson', label: 'Presencial' },
          ]}
        />
        <FieldError text={errors.modality} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <EurosField id={id('precio')} label="Precio por sesión" value={draft.price} onChange={(price) => set({ price })} error={errors.price} />
        <SelectField id={id('cobro')} label="Cobro habitual" value={draft.defaultPayment ?? ''} onChange={(v) => set({ defaultPayment: v || null })}>
          <option value="">Sin decidir</option>
          {methods.offer(draft.defaultPayment).map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </SelectField>
      </div>
      <div className="flex flex-col gap-1">
        <div className="flex items-end gap-2">
          <div className="flex-1">
            <Field
              id={id('primera')}
              label="Primera sesión"
              type="date"
              // An older import's month alone shows no day; it stays until she picks one.
              value={isMonthOnly(draft.since) ? '' : draft.since}
              onChange={(e) => set({ since: e.target.value })}
              aria-invalid={!!errors.since}
            />
          </div>
          {draft.since && (
            <Button variant="ghost" onClick={() => set({ since: '' })}>
              Quitar
            </Button>
          )}
        </div>
        {isMonthOnly(draft.since) && <span className="text-xs text-muted">Solo consta el mes: {monthLong(draft.since)}. Elige el día si lo sabes.</span>}
        {note && <span className="text-xs text-muted">{note}</span>}
        <FieldError text={errors.since} />
      </div>
      <Switch id={id('menor')} label="Es menor" checked={draft.minor} onChange={(minor) => set({ minor })} />
      {draft.minor && (
        <div className="flex flex-col gap-4 rounded-control bg-surface-2 p-3">
          <div className="flex flex-col gap-1">
            <Field id={id('tutor')} label="Tutor o tutora" value={draft.tutorName} onChange={(e) => set({ tutorName: e.target.value })} aria-invalid={!!errors.tutorName} />
            <FieldError text={errors.tutorName} />
          </div>
          <IdFields
            id={tutorId}
            whose=" del tutor"
            value={{ kind: draft.tutorIdKind, number: draft.tutorDni, country: draft.tutorIdCountry }}
            error={errors.tutorDni}
            onChange={(v) => set({ tutorIdKind: v.kind, tutorDni: v.number, tutorIdCountry: v.country })}
          />
          <Field id={tutorId('tel')} label="Teléfono del tutor" type="tel" value={draft.tutorPhone} onChange={(e) => set({ tutorPhone: e.target.value })} />
          <Field id={tutorId('email')} label="Email del tutor" type="email" value={draft.tutorEmail} onChange={(e) => set({ tutorEmail: e.target.value })} />
          <AddressFields id={tutorId} draft={draft} keys={{ address: 'tutorAddress', postalCode: 'tutorPostalCode', city: 'tutorCity', province: 'tutorProvince' }} set={set} />
        </div>
      )}
    </div>
  );
}
