import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { addChoice, isBuiltIn, moveChoice, originsOf, paymentMethodsOf, usedOrigins, usedPaymentMethods } from '../../../domain/labels';
import type { Choice } from '../../../domain/types';
import { Icon } from '../../../Icon';
import { useData } from '../../../store';
import { Button } from '../../../ui';
import { Group, SaveBar, SectionCard, useSettingsForm, Warn } from '../form';
import { choicesToSave } from '../prepare';

/** Ajustes > Cobros y origen: her payment methods and booking origins, which every screen and invoice reads. */
export function Cobros() {
  const f = useSettingsForm('cobros', ['paymentMethods', 'origins'], choicesToSave);
  const sessions = useData((d) => d.sessions);
  const patients = useData((d) => d.patients);
  const methods = paymentMethodsOf(f.value);
  const origins = originsOf(f.value);
  const usedMethods = usedPaymentMethods(sessions, patients, f.settings);
  const used = usedOrigins(sessions);
  const methodsProblem = listProblem(methods) ?? (methods.some((m) => m.enabled) ? null : 'Deja al menos una activa');
  const originsProblem = listProblem(origins);
  // From Notion's import: a Pagado option that is not one of her methods yet, ready to add.
  const [params] = useSearchParams();

  return (
    <SectionCard id="cobros" title="Cobros y origen">
      <Group title="Formas de pago">
        <ChoiceEditor
          list={methods}
          inUse={usedMethods}
          suggested={params.get('nueva') ?? ''}
          addLabel="Nueva forma de pago"
          onChange={(paymentMethods) => f.set({ paymentMethods })}
        />
        {methodsProblem && <Warn>{methodsProblem}</Warn>}
      </Group>
      <Group title="Origen de las sesiones">
        <ChoiceEditor list={origins} inUse={used} suggested="" addLabel="Nuevo origen" onChange={(next) => f.set({ origins: next })} />
        {originsProblem && <Warn>{originsProblem}</Warn>}
      </Group>
      <SaveBar dirty={f.dirty} blocked={methodsProblem !== null || originsProblem !== null} onSave={() => f.save()} />
    </SectionCard>
  );
}

function listProblem(list: readonly Choice[]): string | null {
  if (list.some((c) => !c.label.trim())) return 'Escribe un nombre en cada una';
  const names = list.map((c) => c.label.trim().toLowerCase());
  return new Set(names).size === names.length ? null : 'Hay dos con el mismo nombre';
}

/** Rename, switch on or off, reorder and add; an entry she added and no record uses can also be removed. */
/** `suggested`: what the add field starts with. */
function ChoiceEditor({ list, inUse, suggested, addLabel, onChange }: { list: readonly Choice[]; inUse: ReadonlySet<string>; suggested: string; addLabel: string; onChange: (next: Choice[]) => void }) {
  const [adding, setAdding] = useState(suggested);
  const set = (index: number, patch: Partial<Choice>) => onChange(list.map((c, i) => (i === index ? { ...c, ...patch } : c)));
  const add = () => {
    if (!adding.trim()) return;
    onChange(addChoice(list, adding));
    setAdding('');
  };
  const iconButton = 'grid size-11 shrink-0 place-items-center rounded-control text-ink-2 hover:bg-surface-2 hover:text-ink disabled:opacity-30 disabled:pointer-events-none';
  return (
    <div className="flex flex-col gap-2">
      <ul className="flex flex-col">
        {list.map((choice, i) => {
          const name = choice.label || '…';
          const removable = !isBuiltIn(choice.id) && !inUse.has(choice.id);
          return (
            <li key={choice.id} className="flex items-center gap-1.5 border-t sm:gap-2 border-line-soft py-2 first:border-t-0">
              <button
                type="button"
                role="switch"
                aria-checked={choice.enabled}
                aria-label={`Activa: ${name}`}
                onClick={() => set(i, { enabled: !choice.enabled })}
                className="grid h-11 shrink-0 place-items-center rounded-control px-0.5"
              >
                <span className={`relative h-7 w-12 rounded-full transition-colors ${choice.enabled ? 'bg-accent' : 'bg-field'}`}>
                  <span className={`absolute top-1 size-5 rounded-full bg-surface transition-[left] ${choice.enabled ? 'left-6' : 'left-1'}`} />
                </span>
              </button>
              <input
                aria-label={`Nombre: ${name}`}
                value={choice.label}
                onChange={(e) => set(i, { label: e.target.value })}
                className={`min-h-11 min-w-0 flex-1 rounded-control border border-field bg-surface px-3 ${choice.enabled ? 'text-ink' : 'text-muted'}`}
              />
              <button type="button" aria-label={`Subir: ${name}`} disabled={i === 0} onClick={() => onChange(moveChoice(list, i, -1))} className={iconButton}>
                <Icon name="up" />
              </button>
              <button type="button" aria-label={`Bajar: ${name}`} disabled={i === list.length - 1} onClick={() => onChange(moveChoice(list, i, 1))} className={iconButton}>
                <Icon name="down" />
              </button>
              {removable ? (
                <button type="button" aria-label={`Quitar: ${name}`} onClick={() => onChange(list.filter((_, j) => j !== i))} className={iconButton}>
                  <Icon name="x" />
                </button>
              ) : (
                // Built-in or used by a record: it can be switched off, not removed.
                <span aria-hidden="true" className="size-11 shrink-0 max-sm:hidden" />
              )}
            </li>
          );
        })}
      </ul>
      <form
        className="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <input aria-label={addLabel} placeholder={addLabel} value={adding} onChange={(e) => setAdding(e.target.value)} className="min-h-11 min-w-0 flex-1 rounded-control border border-field bg-surface px-3 text-ink placeholder:text-muted" />
        <Button type="submit" disabled={!adding.trim()}>
          <Icon name="plus" />
          Añadir
        </Button>
      </form>
    </div>
  );
}
