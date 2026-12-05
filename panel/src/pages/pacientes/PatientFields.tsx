import type { Modality, Settings } from '../../domain/types';
import { Field, Switch } from '../../ui';
import { Choices, EurosField, SelectField, usePaymentMethods } from '../sesiones/parts';
import { eurosField } from '../sesiones/schedule';
import type { DraftErrors, PatientDraft } from './patients';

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

/** The patient's details as fields, shared by Nuevo paciente and the file's Editar. */
export function PatientFields({ idPrefix, draft, onChange, errors, prices }: { idPrefix: string; draft: PatientDraft; onChange: (d: PatientDraft) => void; errors: DraftErrors; prices: Settings['prices'] }) {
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
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1">
          <Field id={id('dni')} label="DNI" autoComplete="off" value={draft.dni} onChange={(e) => set({ dni: e.target.value })} aria-invalid={!!errors.dni} />
          <FieldError text={errors.dni} />
        </div>
        <Field id={id('tel')} label="Teléfono" type="tel" value={draft.phone} onChange={(e) => set({ phone: e.target.value })} />
      </div>
      <Field id={id('email')} label="Email" type="email" value={draft.email} onChange={(e) => set({ email: e.target.value })} />
      <AddressFields id={id} draft={draft} keys={{ address: 'address', postalCode: 'postalCode', city: 'city', province: 'province' }} set={set} />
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
      <div className="flex flex-col gap-1.5">
        <span className="text-sm text-ink-2">Modalidad</span>
        <Choices
          label="Modalidad"
          value={draft.modality}
          // Her default price for that modality fills an empty price; she can change it.
          onChange={(modality: Modality) => set({ modality, price: draft.price || eurosField(prices[modality]) })}
          options={[
            { value: 'online', label: 'Online' },
            { value: 'inPerson', label: 'Presencial' },
          ]}
        />
        <FieldError text={errors.modality} />
      </div>
      <Switch id={id('menor')} label="Es menor" checked={draft.minor} onChange={(minor) => set({ minor })} />
      {draft.minor && (
        <div className="flex flex-col gap-4 rounded-control bg-surface-2 p-3">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1">
              <Field id={id('tutor')} label="Tutor o tutora" value={draft.tutorName} onChange={(e) => set({ tutorName: e.target.value })} aria-invalid={!!errors.tutorName} />
              <FieldError text={errors.tutorName} />
            </div>
            <div className="flex flex-col gap-1">
              <Field id={id('tutor-dni')} label="DNI del tutor" value={draft.tutorDni} onChange={(e) => set({ tutorDni: e.target.value })} aria-invalid={!!errors.tutorDni} />
              <FieldError text={errors.tutorDni} />
            </div>
          </div>
          <Field id={tutorId('tel')} label="Teléfono del tutor" type="tel" value={draft.tutorPhone} onChange={(e) => set({ tutorPhone: e.target.value })} />
          <Field id={tutorId('email')} label="Email del tutor" type="email" value={draft.tutorEmail} onChange={(e) => set({ tutorEmail: e.target.value })} />
          <AddressFields id={tutorId} draft={draft} keys={{ address: 'tutorAddress', postalCode: 'tutorPostalCode', city: 'tutorCity', province: 'tutorProvince' }} set={set} />
        </div>
      )}
    </div>
  );
}
