import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { downloadInvoicesZip, quarterZipName } from '../../documents';
import { isBillable, isReport } from '../../domain/sessions';
import { ledgerTotal, periodLedger } from '../../domain/rectify';
import { originsOf } from '../../domain/labels';
import { methodRows, monthKinds, monthTotals, percentShares, type KindRow } from '../../domain/totals';
import type { Invoice, IsoDate, Month, Patient, PaymentMethod, Session } from '../../domain/types';
import { dateShort, displayName, euros, monthLong, todayIso } from '../../format';
import { Icon } from '../../Icon';
import { PageTitle } from '../../PageTitle';
import { actions, useData } from '../../store';
import { Button, Chip } from '../../ui';
import { closeOpensOn, closeWhenText, invoiceMonths, monthName, monthTitle, numberRanges, pendingInvoiceCount, quarterOf } from '../facturas/billing';
import { CobrarButton } from '../facturas/Cobrar';
import { JumpTo, Stepper, stepTo, usePaymentMethods, YearPicker } from '../sesiones/parts';
import { addMonths, countText, isShownMonth, yearsOf } from '../sesiones/schedule';
import { useDownload } from '../facturas/useDownload';
import { axisTicks, inYear, withMonth, yearSeries } from './chart';

const plural = (n: number, one: string, many: string) => (n === 1 ? `1 ${one}` : `${n} ${many}`);
const card = 'rounded-card border border-line bg-surface shadow-card';
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
/** "noviembre", or "noviembre de 2025" outside the year of `today` (with no `today`, always with its year). */
const monthWords = (month: Month, today?: IsoDate) => (today?.startsWith(month.slice(0, 4)) ? monthName(month) : `${monthName(month)} de ${month.slice(0, 4)}`);

export function Ingresos() {
  const sessions = useData((d) => d.sessions);
  const patients = useData((d) => d.patients);
  const invoices = useData((d) => d.invoices);
  const discreet = useData((d) => d.ui.discreet);
  const origins = useData((d) => d.settings.origins);
  const today = todayIso();
  const thisMonth = today.slice(0, 7);
  const [params, setParams] = useSearchParams();
  // The month she picked ("mes", as Sesiones keeps it); anything else in the URL opens this one.
  const asked = params.get('mes');
  const month: Month = isShownMonth(asked) ? asked : thisMonth;
  // The chart shows the picked month's year, among every year with sessions or invoices and this one.
  const year = month.slice(0, 4);
  const years = useMemo(() => yearsOf([...sessions.map((s) => s.date), ...invoices.map((i) => i.date), month], today), [sessions, invoices, month, today]);
  const pick = (m: Month) => setParams(withMonth(params, m), { replace: true });

  const totals = useMemo(() => monthTotals(sessions, month), [sessions, month]);
  const kinds = useMemo(() => monthKinds(sessions, month, originsOf({ origins })), [sessions, month, origins]);
  const series = useMemo(() => yearSeries(sessions, year), [sessions, year]);
  const words = monthWords(month, today);
  const inWords = `en ${words}`;

  return (
    <>
      <PageTitle title="Ingresos" />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Stepper label={['Mes anterior', 'Mes siguiente']} prev={stepTo(isShownMonth, addMonths(month, -1), pick)} next={stepTo(isShownMonth, addMonths(month, 1), pick)}>
            <h2 className="min-w-44 text-center font-serif text-[22px] font-medium">{capital(monthLong(month))}</h2>
          </Stepper>
          <span className="flex items-center gap-1">
            <button type="button" onClick={() => pick(thisMonth)} className="min-h-11 rounded-control px-3 text-sm font-semibold text-ink-2 hover:bg-surface-2 sm:min-h-9">
              Este mes
            </button>
            <JumpTo kind="month" value={month} onJump={pick} />
          </span>
        </div>
        <Link to={`/sesiones?mes=${month}`} className="inline-flex min-h-11 items-center gap-1 font-semibold sm:min-h-9">
          Ver sesiones de {words}
          <Icon name="chevron" size={16} />
        </Link>
      </div>
      <div className="flex flex-wrap gap-4">
        <Tile label="Cobrado" value={euros(totals.paid.cents)} note={month === thisMonth ? 'hasta hoy' : inWords} />
        {/* A month still to come has nothing pending yet, unless a session in it was marked ahead. */}
        {(month <= thisMonth || totals.pending.cents > 0) && <Tile label="Pendiente" value={euros(totals.pending.cents)} note={countText(totals.pending)} tone="warn" />}
        <Tile label={month < thisMonth ? 'Total' : 'Previsto'} value={euros(totals.expected.cents)} note={`${countText(totals.expected)} ${inWords}`} />
      </div>
      {/* Each card keeps its own height: a long Por tipo would otherwise leave an empty band under the chart. */}
      <div className="flex flex-wrap items-start gap-6">
        <ByMethod paid={totals.paid} />
        <ByKind kinds={kinds} />
        <section aria-labelledby="anio-h" className={`${card} flex min-w-0 flex-[999_1_520px] flex-col gap-4 px-6 py-5`}>
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
            <h2 id="anio-h">
              <YearPicker years={years} value={year} onChange={(y) => pick(inYear(month, y))} />
            </h2>
            <span className="flex items-center gap-4 text-[13px] text-ink-2">
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className="size-3 rounded-[3px] bg-accent-ink" />
                Cobrado
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className="size-3 rounded-[3px] border-[1.5px] border-accent-ink bg-accent-ink/15" />
                Previsto
              </span>
            </span>
          </div>
          <YearChart series={series} selected={month} search={(m) => withMonth(params, m).toString()} />
        </section>
      </div>
      <div className="flex flex-wrap items-start gap-6">
        <Pending sessions={sessions} patients={patients} discreet={discreet} />
        <QuarterBlock month={thisMonth} sessions={sessions} invoices={invoices} />
      </div>
    </>
  );
}

function Tile({ label, value, note, tone }: { label: string; value: string; note: string; tone?: 'warn' }) {
  return (
    <div className={`${card} flex min-w-0 flex-[1_1_200px] flex-col gap-1 px-6 py-5`}>
      <span className="text-sm text-ink-2">{label}</span>
      <span className={`font-serif text-[32px] leading-tight font-medium tabular-nums ${tone === 'warn' ? 'text-warn-fg' : 'text-ink'}`}>{value}</span>
      <span className="text-[13px] text-muted">{note}</span>
    </div>
  );
}

function ByMethod({ paid }: { paid: { cents: number; byMethod: Record<PaymentMethod, number> } }) {
  const methods = usePaymentMethods();
  const rows = methodRows(methods.all, paid.byMethod);
  const percents = percentShares(rows.map((row) => row.cents));
  return (
    <section aria-labelledby="met-h" className={`${card} flex min-w-0 flex-[1_1_280px] flex-col gap-5 px-6 py-5`}>
      <h2 id="met-h" className="font-serif text-[22px] font-medium">Por método</h2>
      {rows.map((row, i) => {
        const share = paid.cents ? row.cents / paid.cents : 0;
        return (
          <div key={row.id} className="flex flex-col gap-1.5">
            <div className="flex justify-between gap-3 tabular-nums">
              <span className="font-semibold">{row.label}</span>
              <span className="text-ink-2">
                {euros(row.cents)} · {percents[i]} %
              </span>
            </div>
            <div aria-hidden="true" className="h-3 overflow-hidden rounded-full bg-surface-2">
              <div className="h-full rounded-full bg-accent-ink" style={{ width: `${(share * 100).toFixed(1)}%` }} />
            </div>
          </div>
        );
      })}
    </section>
  );
}

/** The month's billable entries by kind (Presencial and Online always, the rest when it has any), then by origin. */
function ByKind({ kinds }: { kinds: { kinds: KindRow[]; origins: KindRow[] | null } }) {
  const shown = kinds.kinds.filter((row) => row.id === 'inPerson' || row.id === 'online' || row.count + row.reports > 0);
  return (
    <section aria-labelledby="tip-h" className={`${card} flex min-w-0 flex-[1_1_280px] flex-col gap-3 px-6 py-5`}>
      <h2 id="tip-h" className="font-serif text-[22px] font-medium">
        Por tipo
      </h2>
      <KindRows rows={shown} />
      {kinds.origins && (
        <>
          <h3 className="pt-2 text-sm font-semibold text-ink-2">Por origen</h3>
          <KindRows rows={kinds.origins} />
        </>
      )}
    </section>
  );
}

function KindRows({ rows }: { rows: KindRow[] }) {
  return (
    <ul className="flex flex-col tabular-nums">
      {rows.map((row) => (
        <li key={row.id} className="flex items-center justify-between gap-3 border-t border-line-soft py-2 first:border-t-0">
          <span className="flex min-w-0 flex-col leading-snug">
            <span className="font-semibold">{row.label}</span>
            <span className="text-[13px] text-ink-2">{countText(row)}</span>
          </span>
          <span className="font-semibold">{euros(row.cents)}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * Paid per month as solid bars, what is still to be paid or held stacked lighter, drawn to scale at the card's width.
 * Each month is a link under the drawing that opens it above (its whole column, so a phone's narrow bars are still a tall
 * target); the open one is shaded and underlined in the solid colour.
 */
function YearChart({ series, selected, search }: { series: { month: Month; paid: number; expected: number }[]; selected: Month; search: (month: Month) => string }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const height = 240;
  const axis = 52;
  const top = 20;
  const bottom = 26;
  const plotWidth = Math.max(width - axis, 0);
  const plotHeight = height - top - bottom;
  const ticks = axisTicks(Math.max(...series.map((s) => Math.max(s.paid, s.expected))));
  const ceiling = ticks.at(-1) ?? 1;
  const y = (cents: number) => top + plotHeight - (cents / ceiling) * plotHeight;
  const slot = plotWidth / series.length;
  const bar = Math.min(36, slot * 0.6);
  // Initials when a month's slot is too narrow for "sept".
  const label = (m: Month) => {
    const short = new Date(`${m}-01T12:00:00`).toLocaleDateString('es-ES', { month: 'short' }).replace('.', '');
    return slot >= 34 ? short : short[0].toUpperCase();
  };
  return (
    <div ref={box} className="relative w-full" style={{ height }}>
      <ul aria-label="Meses" className="absolute inset-y-0 right-0 flex" style={{ left: axis }}>
        {series.map((s) => (
          <li key={s.month} className="flex min-w-0 flex-1">
            <Link
              to={{ search: search(s.month) }}
              replace
              aria-current={s.month === selected ? 'true' : undefined}
              aria-label={`Ver ${monthWords(s.month)}: ${euros(s.paid)} cobrados${s.expected > s.paid ? ` de ${euros(s.expected)}` : ''}`}
              className={`w-full rounded-t-control border-b-[3px] ${s.month === selected ? 'border-accent-ink bg-accent-ink/10' : 'border-transparent hover:bg-surface-2'}`}
            />
          </li>
        ))}
      </ul>
      {width > 0 && (
        <svg width={width} height={height} aria-hidden="true" className="pointer-events-none relative block">
          {ticks.map((t) => (
            <g key={t}>
              <line x1={axis} x2={width} y1={y(t)} y2={y(t)} className={t ? 'stroke-line-soft' : 'stroke-line'} strokeDasharray={t ? '4 4' : undefined} />
              <text x={axis - 8} y={y(t)} dy="0.32em" textAnchor="end" fontSize={11} className="fill-ink-2 tabular-nums">
                {euros(t)}
              </text>
            </g>
          ))}
          {series.map((s, i) => {
            const x = axis + i * slot + (slot - bar) / 2;
            const isSelected = s.month === selected;
            const shown = Math.max(s.paid, s.expected);
            return (
              <g key={s.month}>
                {/* Outlined in the solid colour: a light fill alone is under 3:1 against the card (WCAG 1.4.11), in Día and Noche. */}
                {s.expected > s.paid && (
                  <rect x={x + 0.75} y={y(s.expected) + 0.75} width={bar - 1.5} height={Math.max(0, y(s.paid) - y(s.expected) - 0.75)} rx={3} strokeWidth={1.5} className="fill-accent-ink/15 stroke-accent-ink" />
                )}
                {s.paid > 0 && <rect x={x} y={y(s.paid)} width={bar} height={y(0) - y(s.paid)} rx={3} className="fill-accent-ink" />}
                {shown > 0 && slot >= 44 && (
                  <text x={x + bar / 2} y={y(shown) - 5} textAnchor="middle" fontSize={11} fontWeight={isSelected ? 700 : 400} className="fill-ink-2 tabular-nums">
                    {euros(shown).replace(/\s?€/, '')}
                  </text>
                )}
                <text x={x + bar / 2} y={height - 10} textAnchor="middle" fontSize={12} fontWeight={isSelected ? 700 : 400} className={isSelected ? 'fill-ink' : 'fill-ink-2'}>
                  {label(s.month)}
                </text>
              </g>
            );
          })}
        </svg>
      )}
    </div>
  );
}

function Pending({ sessions, patients, discreet }: { sessions: Session[]; patients: Patient[]; discreet: boolean }) {
  // Rows she just marked stay in place (with Deshacer) so the next row does not slide under her finger.
  const [marked, setMarked] = useState<ReadonlySet<string>>(new Set());
  const byId = useMemo(() => new Map(patients.map((p) => [p.id, p])), [patients]);
  const rows = sessions
    .filter((s) => isBillable(s) && s.status !== 'upcoming' && (s.payment === null || marked.has(s.id)))
    .sort((a, b) => (a.date === b.date ? (a.time < b.time ? -1 : 1) : a.date < b.date ? -1 : 1));
  const open = rows.filter((s) => s.payment === null);
  const cents = open.reduce((sum, s) => sum + s.priceCents, 0);
  const thisYear = todayIso().slice(0, 4);
  const methods = usePaymentMethods();
  return (
    <section aria-labelledby="pen-h" className={`${card} min-w-0 flex-[999_1_520px]`}>
      <div className="flex flex-wrap items-baseline justify-between gap-3 px-6 pt-5 pb-3">
        <h2 id="pen-h" className="font-serif text-[22px] font-medium">Pendiente de cobro</h2>
        <span className="font-semibold text-warn-fg tabular-nums">{euros(cents)}</span>
      </div>
      <ul>
        {rows.map((session) => {
          const patient = byId.get(session.patientId);
          const name = patient ? displayName(patient, discreet) : 'Paciente desconocido';
          const date = session.date.startsWith(thisYear) ? dateShort(session.date).slice(0, 5) : dateShort(session.date);
          const method = patient?.defaultPayment ? methods.label(patient.defaultPayment) : 'Sin forma de pago';
          return (
            <li key={session.id} className="flex min-h-15 flex-wrap items-center gap-x-4 gap-y-2 border-t border-line-soft px-6 py-2">
              <span className="flex min-w-0 flex-[1_1_180px] flex-col leading-snug">
                <span className="font-semibold">{name}</span>
                <span className="text-[13px] text-ink-2 tabular-nums">
                  {date}
                  {isReport(session) ? ' · Informe' : session.status === 'noShow' ? ' · No acude' : ''} · {method}
                </span>
              </span>
              <span className="w-16 text-right font-semibold tabular-nums">{euros(session.priceCents)}</span>
              <span className="ml-auto flex items-center justify-end gap-1.5">
                {session.payment !== null ? (
                  <>
                    <Chip tone="ok">
                      <Icon name="check" size={14} />
                      Cobrado
                    </Chip>
                    <Button variant="ghost" className="px-3 text-sm" onClick={() => actions.updateSession(session.id, { payment: null })}>
                      Deshacer
                    </Button>
                  </>
                ) : (
                  patient && (
                    <CobrarButton
                      patient={patient}
                      sessions={[session]}
                      label="Cobrado"
                      ariaLabel={`Cobrado: ${name}, ${date}`}
                      onPaid={() => setMarked((m) => new Set(m).add(session.id))}
                    />
                  )
                )}
              </span>
            </li>
          );
        })}
      </ul>
      {open.length === 0 && <p className="border-t border-line-soft px-6 py-3.5 font-semibold text-ok-fg">Todo cobrado</p>}
      <div className="h-3" />
    </section>
  );
}

function QuarterBlock({ month, sessions, invoices }: { month: Month; sessions: Session[]; invoices: Invoice[] }) {
  const { busy, run } = useDownload();
  const quarter = quarterOf(month);
  const until = useData((d) => d.settings.billedOutsideUntil);
  const states = useMemo(() => new Map(invoiceMonths(sessions, invoices, until).map((m) => [m.month, m])), [sessions, invoices, until]);
  // By issue date (a correction belongs to the quarter it was issued in), each sale once, as the asesora's sheet counts it.
  const issued = invoices.filter((i) => quarter.months.includes(i.date.slice(0, 7)));
  const cents = ledgerTotal(periodLedger(issued, invoices), (i) => i.totalCents);
  const today = todayIso();
  const day = (m: Month) => closeWhenText(closeOpensOn(sessions, m, today), m, today);
  return (
    <section aria-labelledby="tri-h" className={`${card} flex min-w-0 flex-[1_1_300px] flex-col gap-4 px-6 py-5`}>
      <div className="flex flex-col gap-0.5">
        <h2 id="tri-h" className="font-serif text-[22px] font-medium">{quarter.quarter}º trimestre para la asesora</h2>
        <span className="text-sm text-ink-2">
          {monthName(quarter.months[0])} a {monthName(quarter.months[2])}
        </span>
      </div>
      <dl className="grid grid-cols-2 gap-3">
        <div className="rounded-xl bg-surface-2 px-3.5 py-3">
          <dt className="text-[13px] text-ink-2">Facturas</dt>
          <dd className="text-[22px] font-semibold tabular-nums">{issued.length}</dd>
        </div>
        <div className="rounded-xl bg-surface-2 px-3.5 py-3">
          <dt className="text-[13px] text-ink-2">Importe</dt>
          <dd className="text-[22px] font-semibold tabular-nums">{euros(cents)}</dd>
        </div>
      </dl>
      <ul className="flex flex-col text-sm tabular-nums">
        {quarter.months.map((m) => {
          const state = states.get(m);
          const list = state?.invoices ?? [];
          const pendingCents = state?.pending.reduce((sum, s) => sum + s.priceCents, 0) ?? 0;
          return (
            <li key={m} className="flex min-h-13 items-center justify-between gap-3 border-t border-line-soft py-2 first:border-t-0">
              <span className="flex flex-col leading-snug">
                <span className="font-semibold">{monthTitle(m)}</span>
                {list.length > 0 && (
                  <span className="text-[13px] text-ink-2">{numberRanges(list)}</span>
                )}
                {list.length === 0 && state && state.pending.length > 0 && (
                  <span className="text-[13px] text-ink-2">
                    {plural(pendingInvoiceCount(state), 'factura', 'facturas')} · {euros(pendingCents)}
                  </span>
                )}
              </span>
              {list.length > 0 ? (
                <span className="font-semibold">{euros(ledgerTotal(periodLedger(list, invoices), (i) => i.totalCents))}</span>
              ) : state?.pending.length ? (
                <Chip tone="warn">{day(m)}</Chip>
              ) : (
                <span className="text-ink-2">{day(m)}</span>
              )}
            </li>
          );
        })}
      </ul>
      <Button
        variant="primary"
        disabled={busy !== null || issued.length === 0}
        onClick={() => run('trimestre', () => downloadInvoicesZip(issued, quarterZipName(quarter.year, quarter.quarter), true))}
      >
        <Icon name="download" />
        {busy === 'trimestre' ? 'Preparando…' : 'Exportar trimestre'}
      </Button>
      <span className="text-center text-[13px] text-muted">ZIP con los PDF + hoja resumen</span>
    </section>
  );
}
