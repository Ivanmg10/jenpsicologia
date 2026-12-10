import { clinicBlocked, clinicProblems, newClinic, unitCents } from '../../../domain/clinic';
import type { Clinic, ClinicLine, Numbering } from '../../../domain/types';
import { eurosInvoice, percentNumber } from '../../../format';
import { Icon } from '../../../Icon';
import { useData } from '../../../store';
import { Button, Field, Segmented, Switch } from '../../../ui';
import { Group, MoneyField, PercentField, SaveBar, SectionCard, useSettingsForm, Warn } from '../form';
import { numberingPreview, numberingProblem, numberingYear, otherSeries } from '../numberingCheck';

const iconButton = 'grid size-11 shrink-0 place-items-center rounded-control text-ink-2 hover:bg-surface-2 hover:text-ink disabled:opacity-30 disabled:pointer-events-none';

/**
 * Ajustes > Clínica: her monthly invoice to the clinic. Whom it goes to, its lines (each at a fixed amount or her
 * percentage of a price), the IRPF the clinic withholds, and its series. She sets it once; Cerrar el mes asks only the
 * quantities.
 */
export function Clinica() {
  const f = useSettingsForm('clinica', ['clinic']);
  const invoices = useData((d) => d.invoices);
  const saved = f.settings.clinic;
  const clinic = f.value.clinic;
  const general = f.settings.numbering;
  const year = numberingYear(clinic?.numbering ?? general, new Date());
  const set = (patch: Partial<Clinic>) => clinic && f.set({ clinic: { ...clinic, ...patch } });
  const toggle = (enabled: boolean) => {
    if (clinic) f.set({ clinic: !enabled && saved === null ? null : { ...clinic, enabled } });
    else f.set({ clinic: newClinic() });
  };
  const ownSeries = (): Numbering =>
    saved?.numbering ?? { prefix: 'C', includeYear: general.includeYear, shortYear: general.shortYear, digits: general.digits, yearlyReset: general.yearlyReset, last: null };
  const series = clinic?.numbering;
  const seriesProblem = series ? numberingProblem(series, year, 'clinic', invoices, otherSeries({ ...f.settings, clinic }, 'clinic')) : null;
  const preview = numberingPreview(series ?? general, year).next;
  const on = !!clinic?.enabled;
  const problems = clinic && on ? clinicProblems(clinic) : null;
  const lines = clinic?.lines ?? [];
  const setLines = (next: ClinicLine[]) => set({ lines: next });
  const setLine = (id: string, patch: Partial<ClinicLine>) => setLines(lines.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  const move = (index: number, by: -1 | 1) => {
    const next = [...lines];
    [next[index], next[index + by]] = [next[index + by], next[index]];
    setLines(next);
  };
  const add = () => setLines([...lines, { id: `linea-${Date.now().toString(36)}`, label: '', enabled: true, price: { kind: 'fixed', cents: null } }]);

  return (
    <SectionCard id="clinica" title="Clínica">
      <Switch id="clinica-on" label="Facturo a una clínica" checked={on} onChange={toggle} />
      {on && clinic && (
        <>
          <Group title="A la atención de">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="clinica-nombre" label="Nombre" value={clinic.name} onChange={(e) => set({ name: e.target.value })} hint={problems?.recipient.name && <Warn>{problems.recipient.name}</Warn>} />
              <Field
                id="clinica-nif"
                label="NIF o DNI"
                autoComplete="off"
                value={clinic.taxId ?? ''}
                onChange={(e) => set({ taxId: e.target.value.toUpperCase() || null })}
                hint={problems?.recipient.taxId && <Warn>{problems.recipient.taxId}</Warn>}
              />
              <div className="sm:col-span-2">
                <Field
                  id="clinica-direccion"
                  label="Dirección"
                  value={clinic.address ?? ''}
                  onChange={(e) => set({ address: e.target.value })}
                  hint={problems?.recipient.address && <Warn>{problems.recipient.address}</Warn>}
                />
              </div>
              <Field id="clinica-cp" label="Código postal" inputMode="numeric" value={clinic.postalCode ?? ''} onChange={(e) => set({ postalCode: e.target.value })} />
              <Field id="clinica-ciudad" label="Ciudad" value={clinic.city ?? ''} onChange={(e) => set({ city: e.target.value })} />
              <Field id="clinica-provincia" label="Provincia" value={clinic.province ?? ''} onChange={(e) => set({ province: e.target.value })} />
            </div>
          </Group>

          <Group title="Líneas de la factura">
            <p className="text-sm text-ink-2">Al cerrar el mes escribes cuántas de cada una. Las desactivadas no salen.</p>
            <ul className="flex flex-col">
              {lines.map((line, index) => (
                <LineEditor
                  key={line.id}
                  line={line}
                  first={index === 0}
                  last={index === lines.length - 1}
                  problem={problems?.lines[line.id] ?? null}
                  onChange={(patch) => setLine(line.id, patch)}
                  onMove={(by) => move(index, by)}
                  onRemove={() => setLines(lines.filter((l) => l.id !== line.id))}
                />
              ))}
            </ul>
            <Button onClick={add} className="self-start">
              <Icon name="plus" />
              Añadir línea
            </Button>
            {problems?.list && <Warn>{problems.list}</Warn>}
          </Group>

          <Group title="Retención IRPF">
            <div className="w-40">
              <PercentField id="clinica-retencion" label="Retención" value={clinic.retentionPercent} onChange={(retentionPercent) => set({ retentionPercent })} />
            </div>
            {problems?.retention && <Warn>{problems.retention}</Warn>}
            <p className="text-sm text-ink-2">
              Lo habitual es el 15 %. El año en que empiezas como profesional y los dos siguientes puede ser el 7 %, si se lo comunicas a la clínica por
              escrito (RIRPF art. 95.1). Con 0 no se aplica.
            </p>
          </Group>

          <Group title="Numeración">
            <div className="flex flex-wrap items-end gap-4">
              <Segmented
                label="Serie"
                value={series ? 'propia' : 'misma'}
                options={[
                  { value: 'misma', label: 'Misma serie' },
                  { value: 'propia', label: 'Serie propia' },
                ]}
                onChange={(v) => set({ numbering: v === 'propia' ? ownSeries() : null })}
              />
              {series && (
                <div className="w-40">
                  <Field id="clinica-prefijo" label="Prefijo" value={series.prefix} onChange={(e) => set({ numbering: { ...series, prefix: e.target.value } })} />
                </div>
              )}
            </div>
            <p aria-live="polite" className="flex flex-wrap items-center gap-2 text-ink-2">
              Próxima factura de la clínica: <strong className="text-ink tabular-nums">{preview}</strong>
              {seriesProblem && <Warn>{seriesProblem}</Warn>}
            </p>
          </Group>
        </>
      )}
      <SaveBar dirty={f.dirty} blocked={seriesProblem !== null || (problems !== null && clinicBlocked(problems))} onSave={() => f.save()} />
    </SectionCard>
  );
}

/** One line: on or off, its concept, its place in the list, and its price as a fixed amount or her share of a price. */
function LineEditor({
  line,
  first,
  last,
  problem,
  onChange,
  onMove,
  onRemove,
}: {
  line: ClinicLine;
  first: boolean;
  last: boolean;
  problem: string | null;
  onChange: (patch: Partial<ClinicLine>) => void;
  onMove: (by: -1 | 1) => void;
  onRemove: () => void;
}) {
  const name = line.label || 'línea nueva';
  const { price } = line;
  const unit = unitCents(price);
  const id = `linea-${line.id}`;
  return (
    <li className="flex flex-col gap-3 border-t border-line-soft py-3 first:border-t-0">
      <Field id={`${id}-concepto`} label="Concepto" value={line.label} onChange={(e) => onChange({ label: e.target.value })} />
      <div className="flex flex-wrap items-start gap-x-4 gap-y-3">
        <div className="flex flex-col gap-1.5">
          <span className="text-sm text-ink-2">Precio</span>
          <Segmented
            label={`Precio: ${name}`}
            value={price.kind}
            options={[
              { value: 'fixed', label: 'Importe' },
              { value: 'percent', label: 'Porcentaje' },
            ]}
            // A percentage turned into an amount keeps what it came to.
            onChange={(kind) => onChange({ price: kind === 'fixed' ? { kind, cents: unit !== null && Number.isFinite(unit) ? unit : null } : { kind, percent: null, ofCents: null } })}
          />
        </div>
        {price.kind === 'fixed' ? (
          <div className="w-36">
            <MoneyField optional id={`${id}-importe`} label="Por unidad" cents={price.cents} onChange={(cents) => onChange({ price: { kind: 'fixed', cents } })} />
          </div>
        ) : (
          <>
            <div className="w-28">
              <PercentField optional id={`${id}-porcentaje`} label="Tu parte" value={price.percent} onChange={(percent) => onChange({ price: { kind: 'percent', percent, ofCents: price.ofCents } })} />
            </div>
            <div className="w-36">
              <MoneyField optional id={`${id}-de`} label="De un precio de" cents={price.ofCents} onChange={(ofCents) => onChange({ price: { kind: 'percent', percent: price.percent, ofCents } })} />
            </div>
          </>
        )}
      </div>
      <p aria-live="polite" className="text-sm text-ink-2 tabular-nums">
        {unit === null
          ? 'Sin precio: ponlo antes de facturar esta línea'
          : Number.isFinite(unit) &&
            (price.kind === 'percent' && price.percent !== null && price.ofCents !== null
              ? `${percentNumber(price.percent)} % de ${eurosInvoice(price.ofCents)} = ${eurosInvoice(unit)} por unidad`
              : `${eurosInvoice(unit)} por unidad`)}
      </p>
      {problem && <Warn>{problem}</Warn>}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="w-32">
          <Switch id={`${id}-activa`} label="Activa" checked={line.enabled} onChange={(enabled) => onChange({ enabled })} />
        </div>
        <div className="flex items-center gap-1">
          <button type="button" aria-label={`Subir: ${name}`} disabled={first} onClick={() => onMove(-1)} className={iconButton}>
            <Icon name="up" />
          </button>
          <button type="button" aria-label={`Bajar: ${name}`} disabled={last} onClick={() => onMove(1)} className={iconButton}>
            <Icon name="down" />
          </button>
          <button type="button" aria-label={`Quitar: ${name}`} onClick={onRemove} className={iconButton}>
            <Icon name="x" />
          </button>
        </div>
      </div>
    </li>
  );
}
