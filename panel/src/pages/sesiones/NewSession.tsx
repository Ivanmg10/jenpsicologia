import { useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import { directOrigin } from '../../domain/labels';
import { newReport } from '../../domain/sessions';
import type { Modality, Patient, Session, SessionKind } from '../../domain/types';
import { dayShort, displayName, euros, todayIso } from '../../format';
import { Icon } from '../../Icon';
import { PageTitle } from '../../PageTitle';
import { actions, newId, useData } from '../../store';
import { Button, Card, Switch, useToast } from '../../ui';
import { Choices, EurosField, inputClass, ModalityChip, nameOf, useOrigins, usePatientMap } from './parts';
import { addDays, clashes, clock, eurosField, fold, nextFreeSlot, parseEuros, recentFirst, weeklyDates } from './schedule';

/**
 * New session: patient (recent first), the next free slot in her hours, the patient's modality and price, optional weekly
 * repeat. Or a new informe (?tipo=informe): patient, the day she delivers it (today), her informe price and a private note.
 */
export function NewSession() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const sessions = useData((d) => d.sessions);
  const allPatients = useData((d) => d.patients);
  const hours = useData((d) => d.settings.hours);
  const reportPrice = useData((d) => d.settings.prices.report);
  const discreet = useData((d) => d.ui.discreet);
  const patientMap = usePatientMap();
  const origins = useOrigins();

  const preset = patientMap.get(params.get('paciente') ?? '');
  const [kind, setKind] = useState<SessionKind>(params.get('tipo') === 'informe' ? 'report' : 'session');
  // An informe's own fields, kept apart so switching Sesión and Informe loses neither.
  const [report, setReport] = useState(() => ({ date: todayIso(), price: reportPrice === undefined ? '' : eurosField(reportPrice), note: '' }));
  const [form, setForm] = useState(() => {
    const slot = nextFreeSlot(sessions, hours, new Date());
    return {
      patientId: preset?.id ?? null,
      date: params.get('fecha') ?? slot?.date ?? todayIso(),
      time: params.get('hora') ?? (params.get('fecha') ? '' : slot?.time ?? ''),
      modality: (preset?.modality ?? null) as Modality | null,
      price: preset ? eurosField(preset.priceCents) : '',
      origin: directOrigin,
      repeat: false,
      every: '1' as '1' | '2',
      until: '',
    };
  });
  const [query, setQuery] = useState('');
  const patient = form.patientId ? patientMap.get(form.patientId) : undefined;
  const ordered = useMemo(() => recentFirst(allPatients, sessions, todayIso()), [allPatients, sessions]);
  const found = ordered.filter((p) => fold(p.name).includes(fold(query.trim())));

  const isReport = kind === 'report';
  const priceCents = parseEuros(form.price);
  const reportCents = parseEuros(report.price);
  const dates = form.repeat ? (form.until ? weeklyDates(form.date, form.until, Number(form.every)) : []) : [form.date];
  const clash = !isReport && form.time ? dates.flatMap((date) => clashes(sessions, date, form.time, hours.sessionMinutes)) : [];
  // Dates within reason: from the start of last year; an informe up to today (it is delivered), a session up to a year ahead.
  const minDate = `${Number(todayIso().slice(0, 4)) - 1}-01-01`;
  const maxDate = isReport ? todayIso() : addDays(todayIso(), 366);
  const inRange = (date: string) => date >= minDate && date <= maxDate;
  const ready = isReport
    ? !!patient && !!report.date && inRange(report.date) && reportCents !== null
    : !!patient && !!form.date && inRange(form.date) && (!form.repeat || inRange(form.until)) && !!form.time && !!form.modality && priceCents !== null && dates.length > 0;

  const pick = (p: Patient) => setForm({ ...form, patientId: p.id, modality: p.modality, price: eurosField(p.priceCents) });
  const back = () => (location.key === 'default' ? navigate('/sesiones') : navigate(-1));

  // One tap saves once: a double click must not save twice nor go back twice.
  const saving = useRef(false);
  const saveReport = () => {
    if (saving.current || !ready || !patient || reportCents === null) return;
    saving.current = true;
    const created = newReport(newId('s'), patient, report.date, reportCents, report.note);
    actions.saveSession(created);
    toast(`Informe guardado: ${displayName(patient, discreet)}, ${dayShort(report.date)}`, () => actions.deleteSession(created.id));
    back();
  };

  const save = () => {
    if (isReport) return saveReport();
    if (saving.current || !ready || !patient || !form.modality || priceCents === null) return;
    saving.current = true;
    const now = new Date();
    const past = (date: string) => date + form.time < todayIso(now) + clock(now);
    const created: Session[] = dates.map((date) => ({
      id: newId('s'),
      patientId: patient.id,
      date,
      time: form.time,
      modality: form.modality!,
      priceCents,
      // Recorded after the fact, it took place; otherwise it is still to come.
      status: past(date) ? 'done' : 'upcoming',
      payment: null,
      source: 'panel',
      ...(form.origin !== directOrigin && { origin: form.origin }),
    }));
    for (const s of created) actions.saveSession(s);
    const repeat = created.length > 1 ? ` · ${created.length} sesiones` : '';
    toast(`Sesión guardada: ${displayName(patient, discreet)}, ${dayShort(form.date)}, ${form.time}${repeat}`, () => created.forEach((s) => actions.deleteSession(s.id)));
    back();
  };

  return (
    <>
      <PageTitle title={isReport ? 'Nuevo informe' : 'Nueva sesión'}>
        <Choices
          label="Tipo"
          value={kind}
          onChange={setKind}
          options={[
            { value: 'session', label: 'Sesión' },
            { value: 'report', label: 'Informe' },
          ]}
        />
      </PageTitle>
      <Card className="max-w-2xl">
        <form
          className="flex flex-col gap-5 p-5 sm:p-6"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1.5 text-sm text-ink-2">Paciente</legend>
            {patient ? (
              <div className="flex min-h-14 items-center justify-between gap-3 rounded-control border border-accent-ink bg-surface-2 px-4">
                <span className="flex flex-col">
                  <span className="font-semibold">{displayName(patient, discreet)}</span>
                  <span className="text-[13px] text-ink-2">
                    Nº {patient.number}
                    {patient.tutor ? ' · Menor' : ''}
                  </span>
                </span>
                <Button variant="ghost" onClick={() => setForm({ ...form, patientId: null })}>
                  Cambiar
                </Button>
              </div>
            ) : (
              <>
                <label className="relative">
                  <span className="sr-only">Buscar paciente</span>
                  <span className="absolute top-1/2 left-3 -translate-y-1/2 text-muted">
                    <Icon name="search" />
                  </span>
                  <input type="search" placeholder="Buscar" value={query} onChange={(e) => setQuery(e.target.value)} className={`${inputClass} pl-10`} />
                </label>
                <div role="group" aria-label="Pacientes, recientes primero" className="flex max-h-72 flex-col overflow-y-auto rounded-control border border-line-soft">
                  {found.map((p) => (
                    <button key={p.id} type="button" onClick={() => pick(p)} className="flex min-h-12 items-center justify-between gap-3 border-b border-line-soft px-4 text-left last:border-b-0 hover:bg-surface-2">
                      <span className="font-semibold">{displayName(p, discreet)}</span>
                      <span className="flex items-center gap-2 text-[13px] text-ink-2">
                        <ModalityChip modality={p.modality} />
                        {euros(p.priceCents)}
                      </span>
                    </button>
                  ))}
                  {found.length === 0 && <p className="px-4 py-3 text-ink-2">Sin resultados</p>}
                </div>
              </>
            )}
          </fieldset>

          {isReport ? (
            <>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1.5">
                  <span className="text-sm text-ink-2">Fecha</span>
                  <input type="date" required min={minDate} max={maxDate} value={report.date} onChange={(e) => setReport({ ...report, date: e.target.value })} className={inputClass} />
                </label>
                <EurosField id="ni-precio" label="Precio" value={report.price} onChange={(price) => setReport({ ...report, price })} error={report.price && reportCents === null ? 'Importe no válido' : undefined} />
              </div>
              <label className="flex flex-col gap-1.5">
                <span className="text-sm text-ink-2">Nota</span>
                <input value={report.note} onChange={(e) => setReport({ ...report, note: e.target.value })} className={inputClass} />
                <span className="inline-flex items-center gap-1.5 text-[13px] text-muted">
                  <Icon name="lock" size={14} />
                  Nunca sale en facturas
                </span>
              </label>
            </>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1.5">
                  <span className="text-sm text-ink-2">Fecha</span>
                  <input type="date" required min={minDate} max={maxDate} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className={inputClass} />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="text-sm text-ink-2">Hora</span>
                  <input type="time" required step={300} value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} className={inputClass} />
                </label>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <span className="text-sm text-ink-2">Modalidad</span>
                  <Choices
                    label="Modalidad"
                    value={form.modality}
                    onChange={(modality) => setForm({ ...form, modality })}
                    options={[
                      { value: 'online', label: 'Online' },
                      { value: 'inPerson', label: 'Presencial' },
                    ]}
                  />
                </div>
                <EurosField id="ns-precio" label="Precio" value={form.price} onChange={(price) => setForm({ ...form, price })} error={form.price && priceCents === null ? 'Importe no válido' : undefined} />
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-sm text-ink-2">Origen</span>
                <Choices
                  label="Origen"
                  value={form.origin}
                  onChange={(origin) => setForm({ ...form, origin })}
                  options={origins.offer(form.origin).map((o) => ({ value: o.id, label: o.label }))}
                />
              </div>

              <div className="flex flex-col gap-2">
                <Switch id="ns-repetir" label="Repetir" checked={form.repeat} onChange={(repeat) => setForm({ ...form, repeat })} />
                {form.repeat && (
                  <Choices
                    label="Cada cuánto"
                    value={form.every}
                    onChange={(every) => setForm({ ...form, every })}
                    options={[
                      { value: '1', label: 'Cada semana' },
                      { value: '2', label: 'Cada 2 semanas' },
                    ]}
                  />
                )}
                {form.repeat && (
                  <label className="flex flex-col gap-1.5">
                    <span className="text-sm text-ink-2">Hasta</span>
                    <input type="date" required min={form.date} max={maxDate} value={form.until} onChange={(e) => setForm({ ...form, until: e.target.value })} className={inputClass} />
                    {dates.length > 1 && <span className="text-xs text-muted">{dates.length} sesiones</span>}
                  </label>
                )}
              </div>
            </>
          )}

          {clash.length > 0 && (
            <p role="alert" className="rounded-control bg-warn-bg px-3 py-2 text-sm text-warn-fg">
              Ya hay sesión a esa hora: {clash.map((s) => `${nameOf(patientMap, s.patientId, discreet)} (${dayShort(s.date)}, ${s.time})`).join(', ')}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" variant="primary" disabled={!ready}>
              Guardar
            </Button>
            <Button variant="ghost" onClick={back}>
              Cancelar
            </Button>
          </div>
        </form>
      </Card>
    </>
  );
}
