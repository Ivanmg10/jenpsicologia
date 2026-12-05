import { useState, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { spanishDniIsValid } from '../../domain/dni';
import { formatIban, ibanIsValid } from '../../domain/iban';
import { rectificationFor } from '../../domain/numbering';
import type { FiscalData, Settings } from '../../domain/types';
import { Icon } from '../../Icon';
import { actions, useData } from '../../store';
import { Button, Field, LinkButton, useToast } from '../../ui';
import { numberingProblem, numberingYear, otherSeries } from '../ajustes/numberingCheck';
import { billedOutsideProblem } from '../facturas/billing';
import { addMonths } from '../sesiones/schedule';
import { todayIso } from '../../format';
import { BackLink } from '../ajustes/form';
import { hoursToSave } from '../ajustes/prepare';
import { AppMovil } from '../ajustes/sections/App';
import { sessionsBlocked, SessionsFields } from '../ajustes/sections/Sesiones';
import { joinAddress, numberingFor, splitAddress, wizardPath, wizardStepAt, wizardSteps, type WizardStep } from './wizard';

/** /bienvenida: her first sign-in, six skippable steps; Listo marks her as onboarded. */
export function Bienvenida() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const steps = wizardSteps.map((s) => s.label);
  const step = wizardStepAt(params.get('paso'));
  const at = (id: WizardStep) => wizardSteps[step - 1].id === id;
  const go = (next: number) => setParams({ paso: String(next) });
  const finish = () => {
    actions.saveSettings({ onboarded: true });
    toast('Todo listo');
    navigate('/hoy', { replace: true });
  };
  const next = () => (step === steps.length ? finish() : go(step + 1));

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h1 className="font-serif text-[28px] leading-tight font-medium text-ink">Bienvenida</h1>
        <ol aria-label="Pasos" className="flex flex-wrap items-center gap-2 text-sm">
          {steps.map((label, i) => (
            <li key={label} aria-current={i + 1 === step ? 'step' : undefined} className="flex items-center gap-2">
              <span className={`grid size-6 place-items-center rounded-full text-xs font-semibold ${i + 1 <= step ? 'bg-accent text-on-accent' : 'bg-surface-2 text-ink-2'}`}>{i + 1}</span>
              <span className={i + 1 === step ? 'font-semibold text-ink' : 'max-sm:sr-only text-ink-2'}>{label}</span>
            </li>
          ))}
        </ol>
      </div>
      {at('datos') && <Datos onNext={next} />}
      {at('numeracion') && <Numeracion onNext={next} />}
      {at('sesiones') && <SessionsStep onNext={next} />}
      {at('pacientes') && (
        <Step title="Tus pacientes" onNext={next} nextLabel="Siguiente">
          <div className="flex flex-col gap-3 sm:flex-row">
            <LinkButton to="/ajustes/conexiones/notion" className="flex-1">
              Importar de Notion
            </LinkButton>
            <LinkButton to="/pacientes?nuevo=1" className="flex-1">
              <Icon name="plus" />
              Añadir pacientes
            </LinkButton>
          </div>
        </Step>
      )}
      {at('calendario') && (
        <Step title="Google Calendar" onNext={next} nextLabel="Siguiente">
          <LinkButton to="/ajustes/conexiones/calendario" className="self-start">
            <Icon name="calendar" />
            Conectar el calendario
          </LinkButton>
        </Step>
      )}
      {at('app') && (
        <>
          <AppMovil />
          <Nav onNext={finish} nextLabel="Listo" />
        </>
      )}
      {step > 1 && (
        <button type="button" onClick={() => go(step - 1)} className="inline-flex min-h-11 items-center gap-1 self-start rounded-control pr-2 text-sm font-semibold text-accent-ink">
          <Icon name="back" />
          Atrás
        </button>
      )}
    </div>
  );
}

function Step({ title, children, onNext, nextLabel, blocked = false, onSkip }: { title: string; children: ReactNode; onNext: () => void; nextLabel: string; blocked?: boolean; onSkip?: () => void }) {
  return (
    <section aria-labelledby="paso-h" className="flex flex-col gap-5 rounded-card border border-line bg-surface px-[clamp(18px,3vw,32px)] py-6 shadow-card">
      <h2 id="paso-h" className="font-serif text-[22px] leading-tight font-medium text-ink">
        {title}
      </h2>
      {children}
      <Nav onNext={onNext} nextLabel={nextLabel} blocked={blocked} onSkip={onSkip} />
    </section>
  );
}

/** The step's one primary action, and Saltar (every step can be skipped and done later in Ajustes). */
function Nav({ onNext, nextLabel, blocked = false, onSkip }: { onNext: () => void; nextLabel: string; blocked?: boolean; onSkip?: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-3 border-t border-line-soft pt-5">
      <Button variant="primary" disabled={blocked} onClick={onNext}>
        {nextLabel}
      </Button>
      {onSkip && (
        <Button variant="ghost" onClick={onSkip}>
          Saltar
        </Button>
      )}
    </div>
  );
}

/** While she has not finished Bienvenida, a page it sends her to leads back to its step; once she has, `children` (that page's usual way back). */
export function BackToWizard({ step, children = null }: { step: WizardStep; children?: ReactNode }) {
  const onboarded = useData((d) => d.settings.onboarded);
  return onboarded ? children : <BackLink to={wizardPath(step)}>Bienvenida</BackLink>;
}

/** Her prices, session length and week: the same settings as Ajustes > Sesiones y horario, saved the same way. */
export function SessionsStep({ onNext }: { onNext: () => void }) {
  const saved = useData((d) => d.settings);
  const [value, setValue] = useState<Pick<Settings, 'prices' | 'hours'>>(() => ({ prices: saved.prices, hours: saved.hours }));
  const save = () => {
    actions.saveSettings(hoursToSave(value));
    onNext();
  };
  return (
    <Step title="Precios y horario" onNext={save} nextLabel="Guardar y seguir" blocked={sessionsBlocked(value)} onSkip={onNext}>
      <SessionsFields value={value} saved={saved.hours.days} onChange={(patch) => setValue((current) => ({ ...current, ...patch }))} />
    </Step>
  );
}

function Datos({ onNext }: { onNext: () => void }) {
  const fiscal = useData((d) => d.settings.fiscal);
  const [form, setForm] = useState(() => ({ ...fiscal, ...splitAddress(fiscal.address), phone: fiscal.phone ?? '', iban: fiscal.iban ?? '' }));
  const set = (patch: Partial<typeof form>) => setForm({ ...form, ...patch });
  const nifWrong = form.taxId.trim() !== '' && !spanishDniIsValid(form.taxId);
  const ibanWrong = form.iban.trim() !== '' && !ibanIsValid(form.iban);
  const save = () => {
    const { street, postalCode, city, ...rest } = form;
    const next: FiscalData = {
      ...rest,
      name: rest.name.trim(),
      taxId: rest.taxId.replace(/[\s.-]/g, '').toUpperCase(),
      address: joinAddress({ street, postalCode, city }),
      licence: rest.licence.trim(),
      phone: rest.phone.trim() || undefined,
      iban: rest.iban.trim() ? formatIban(rest.iban) : undefined,
    };
    actions.saveSettings({ fiscal: next });
    onNext();
  };
  const warn = (text: string) => <span className="font-semibold text-warn-fg">{text}</span>;
  return (
    <Step title="Tus datos de facturación" onNext={save} nextLabel="Guardar y seguir" blocked={nifWrong || ibanWrong} onSkip={onNext}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="bv-nombre" label="Nombre y apellidos" autoComplete="name" value={form.name} onChange={(e) => set({ name: e.target.value })} />
        <Field id="bv-nif" label="NIF" autoComplete="off" value={form.taxId} onChange={(e) => set({ taxId: e.target.value.toUpperCase() })} aria-invalid={nifWrong} hint={nifWrong && warn('Revisa la letra')} />
        <div className="sm:col-span-2">
          <Field id="bv-direccion" label="Dirección" autoComplete="street-address" value={form.street} onChange={(e) => set({ street: e.target.value })} />
        </div>
        <Field id="bv-cp" label="Código postal" inputMode="numeric" autoComplete="postal-code" value={form.postalCode} onChange={(e) => set({ postalCode: e.target.value })} />
        <Field id="bv-ciudad" label="Ciudad" autoComplete="address-level2" value={form.city} onChange={(e) => set({ city: e.target.value })} />
        <Field id="bv-telefono" label="Teléfono" type="tel" autoComplete="tel" value={form.phone} onChange={(e) => set({ phone: e.target.value })} />
        <Field id="bv-colegiada" label="Nº de colegiada" autoComplete="off" value={form.licence} onChange={(e) => set({ licence: e.target.value })} />
        <div className="sm:col-span-2">
          <Field
            id="bv-iban"
            label="IBAN (opcional)"
            autoComplete="off"
            spellCheck={false}
            value={form.iban}
            onChange={(e) => set({ iban: e.target.value.toUpperCase() })}
            aria-invalid={ibanWrong}
            hint={ibanWrong && warn('Revisa el IBAN')}
          />
        </div>
      </div>
    </Step>
  );
}

function Numeracion({ onNext }: { onNext: () => void }) {
  const settings = useData((d) => d.settings);
  const invoices = useData((d) => d.invoices);
  const [text, setText] = useState('');
  const today = new Date();
  // The month her last invoice billed: usually last month's sessions, invoiced at its end.
  const [billed, setBilled] = useState(() => addMonths(todayIso(today).slice(0, 7), -1));
  const billedProblem = billed ? billedOutsideProblem(billed, invoices, todayIso(today)) : null;
  const read = numberingFor(text, today);
  const next = read?.numbering ?? null;
  // Her rectificativas take her format with the prefix R. Only before her first invoice: then no rectificativa can be
  // issued meanwhile on another device, whose series this write would set back.
  const rectification = next && invoices.length === 0 ? rectificationFor(next) : null;
  // Never a number already issued in the panel, nor one another series prints.
  const problem = next
    ? numberingProblem(next, numberingYear(next, today), 'general', invoices, otherSeries({ ...settings, numbering: next, rectificationNumbering: rectification ?? settings.rectificationNumbering }, 'general'))
    : null;
  const save = () => {
    if (next) actions.saveSettings({ numbering: next, ...(rectification && { rectificationNumbering: rectification }), ...(billed && { billedOutsideUntil: billed }) });
    onNext();
  };
  return (
    <Step title="Tu numeración" onNext={save} nextLabel="Guardar y seguir" blocked={!next || problem !== null || billedProblem !== null} onSkip={onNext}>
      <Field id="bv-ultima" label="¿Cuál fue tu última factura?" placeholder="26-077" autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} />
      <Field
        id="bv-mes"
        label="¿De qué mes eran sus sesiones?"
        type="month"
        value={billed}
        max={todayIso(today).slice(0, 7)}
        onChange={(e) => setBilled(e.target.value)}
        hint={<span className={`text-sm ${billedProblem ? 'font-semibold text-warn-fg' : 'text-muted'}`}>{billedProblem ?? 'Ese mes y los anteriores ya están facturados: el panel no los vuelve a facturar.'}</span>}
      />
      <p aria-live="polite" className="flex flex-col gap-1">
        {read && (
          <span className="text-ink-2">
            La próxima será <strong className="font-serif text-2xl font-medium text-ink tabular-nums">{read.next}</strong>
          </span>
        )}
        {read?.january && <span className="text-sm text-muted tabular-nums">En enero: {read.january}</span>}
        {text.trim() !== '' && !read && <span className="text-sm font-semibold text-warn-fg">Escribe el número tal cual, por ejemplo 26-077</span>}
        {problem && <span className="text-sm font-semibold text-warn-fg">{problem}</span>}
      </p>
    </Step>
  );
}
