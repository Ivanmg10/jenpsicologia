import { countries, foreignIdTypes } from '../../domain/idDocument';
import { Field } from '../../ui';
import { SelectField } from '../sesiones/parts';
import type { IdKind } from './patients';

/**
 * Which document identifies the person billed, its number and, for one that is not a DNI or NIE, the country that issued
 * it (domain/idDocument.ts checks them). `whose`: '' for the patient, ' del tutor' for a minor's tutor.
 */
export interface IdValue {
  kind: IdKind;
  number: string;
  country: string;
}

export function IdFields({ id, whose = '', value, error, onChange }: { id: (name: string) => string; whose?: string; value: IdValue; error?: string; onChange: (value: IdValue) => void }) {
  const { kind, number, country } = value;
  const set = (patch: Partial<IdValue>) => onChange({ ...value, ...patch });
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <SelectField id={id('documento')} label={`Documento${whose}`} value={kind} onChange={(v) => set({ kind: v as IdKind })}>
        <option value="dni">DNI o NIE</option>
        {foreignIdTypes.map((t) => (
          <option key={t.type} value={t.type}>
            {t.label}
          </option>
        ))}
      </SelectField>
      <div className="flex flex-col gap-1">
        <Field id={id('dni')} label={kind === 'dni' ? `DNI o NIE${whose}` : 'Número'} autoComplete="off" value={number} onChange={(e) => set({ number: e.target.value })} aria-invalid={!!error} />
        {error && <span className="text-xs font-semibold text-miss-fg">{error}</span>}
      </div>
      {kind !== 'dni' && (
        <SelectField id={id('pais')} label="País que lo expide" value={country} onChange={(v) => set({ country: v })}>
          <option value="">Elige el país</option>
          {countries.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name}
            </option>
          ))}
        </SelectField>
      )}
    </div>
  );
}
