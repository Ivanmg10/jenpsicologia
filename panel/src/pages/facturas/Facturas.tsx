import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { downloadInvoicePdf, downloadInvoicesZip, monthZipName, quarterZipName } from '../../documents';
import { formatInvoiceNumber } from '../../domain/numbering';
import { ledgerTotal, periodLedger } from '../../domain/rectify';
import type { Invoice, Month, Session, Settings } from '../../domain/types';
import { dateShort, euros, todayIso } from '../../format';
import { Icon } from '../../Icon';
import { PageTitle } from '../../PageTitle';
import { madridDate } from '../../domain/verifactu';
import { useData } from '../../store';
import { Button, Chip, LinkButton } from '../../ui';
import { clinicPending, closeOpensOn, closesEarly, closeWhenText, invoiceMonths, monthName, monthTitle, numberRanges, oldestPendingMonth, prepareClose, quarterOf, type ClinicDue, type MonthState, type Practice } from './billing';
import { kindCounts } from '../sesiones/schedule';
import { documentName } from '../pacientes/patients';
import { InvoiceTable } from './InvoiceTable';
import { useDownload } from './useDownload';

const plain = (value: string) => value.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
const plural = (n: number, one: string, many: string) => (n === 1 ? `1 ${one}` : `${n} ${many}`);
const thisYear = () => Number(todayIso().slice(0, 4));
/** "3 sesiones nuevas · 1 informe": what a month has still to invoice. */
const pendingText = (pending: MonthState['pending']) => {
  const { count, reports } = kindCounts(pending);
  return [count > 0 && plural(count, 'sesión nueva', 'sesiones nuevas'), reports > 0 && plural(reports, 'informe', 'informes')].filter(Boolean).join(' · ');
};
/** "Octubre", or "Octubre 2025" outside the current year. */
const monthLabel = (month: Month) => (Number(month.slice(0, 4)) === thisYear() ? monthTitle(month) : `${monthTitle(month)} ${month.slice(0, 4)}`);

export function Facturas() {
  const patients = useData((d) => d.patients);
  const sessions = useData((d) => d.sessions);
  const invoices = useData((d) => d.invoices);
  const settings = useData((d) => d.settings);
  const discreet = useData((d) => d.ui.discreet);
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState('');
  const { busy, run } = useDownload();

  const practice = useMemo<Practice>(() => ({ patients, sessions, invoices, settings }), [patients, sessions, invoices, settings]);
  const months = useMemo(() => invoiceMonths(sessions, invoices, settings.billedOutsideUntil), [sessions, invoices, settings.billedOutsideUntil]);
  const patientsById = useMemo(() => new Map(patients.map((p) => [p.id, p])), [patients]);
  const sessionsById = useMemo(() => new Map(sessions.map((s) => [s.id, s])), [sessions]);
  const pendingMonth = oldestPendingMonth(months);
  const clinicDue = clinicPending(settings, invoices, madridDate(new Date()));
  const issued = months.filter((m) => m.invoices.length > 0);
  const selected = issued.find((m) => m.month === params.get('mes')) ?? issued[0];
  const select = (month: Month) => setParams({ mes: month }, { replace: true });

  const needle = plain(query.trim());
  const results = needle
    ? invoices
        .filter((i) => [i.number, i.billTo.name, patientsById.get(i.patientId ?? '')?.name ?? ''].some((v) => plain(v).includes(needle)))
        .sort((a, b) => (a.date === b.date ? b.sequence - a.sequence : a.date < b.date ? 1 : -1))
    : null;

  const table = (list: Invoice[]) => (
    <div className="overflow-x-auto">
      <InvoiceTable
        invoices={list}
        patients={patientsById}
        sessions={sessionsById}
        discreet={discreet}
        busy={busy}
        onDownload={(invoice) => run(invoice.number, () => downloadInvoicePdf(invoice))}
        all={invoices}
      />
    </div>
  );
  const zipButton = (key: string, label: string, list: Invoice[], name: string, summary = false) => (
    <Button className="text-sm font-semibold" disabled={busy !== null || list.length === 0} onClick={() => run(key, () => downloadInvoicesZip(list, name, summary))}>
      <Icon name="download" />
      {busy === key ? 'Preparando…' : label}
    </Button>
  );

  return (
    <>
      <PageTitle title="Facturas">
        <label className="flex min-h-11 min-w-0 items-center gap-2 rounded-control border border-field bg-surface px-3 text-ink-2 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent-ink">
          <Icon name="search" />
          <span className="sr-only">Buscar factura o paciente</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar factura o paciente"
            className="w-52 min-w-0 bg-transparent text-ink outline-none placeholder:text-muted"
          />
        </label>
      </PageTitle>

      {pendingMonth && <PendingBanner month={pendingMonth} practice={practice} />}
      {/* The same month's close already holds the clinic's step. */}
      {clinicDue && clinicDue.month !== pendingMonth && <ClinicBanner due={clinicDue} />}

      {results ? (
        <section aria-labelledby="res-h" className="rounded-card border border-line bg-surface shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5 pb-3.5">
            <div className="flex flex-col gap-0.5">
              <h2 id="res-h" className="font-serif text-[22px] font-medium">Resultados</h2>
              <span className="text-sm text-ink-2">{plural(results.length, 'factura', 'facturas')}</span>
            </div>
            {zipButton('resultados', 'Descargar (ZIP)', results, `Facturas ${query.trim().replace(/[\\/:*?"<>|]/g, '-')}.zip`)}
          </div>
          {results.length ? table(results) : <p className="border-t border-line-soft px-5 py-5 text-ink-2">Sin resultados</p>}
        </section>
      ) : selected ? (
        <div className="flex items-start gap-6">
          <MonthNav months={months} invoices={invoices} sessions={sessions} selected={selected.month} onSelect={select} />
          <section aria-labelledby="mes-h" className="min-w-0 flex-1 rounded-card border border-line bg-surface shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5 pb-3.5">
              <div className="flex flex-col gap-0.5">
                <h2 id="mes-h" className="font-serif text-[22px] font-medium">{monthLabel(selected.month)}</h2>
                <span className="text-sm text-ink-2 tabular-nums">
                  {numberRanges(selected.invoices)} · {dateShort(selected.invoices[0].date)}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="md:hidden">
                  <span className="sr-only">Mes</span>
                  <select value={selected.month} onChange={(e) => select(e.target.value)} className="min-h-11 rounded-control border border-field bg-surface px-3 font-semibold text-ink">
                    {issued.map((m) => (
                      <option key={m.month} value={m.month}>
                        {monthLabel(m.month)}
                      </option>
                    ))}
                  </select>
                </label>
                {zipButton('mes', `Descargar ${monthName(selected.month)} (ZIP)`, selected.invoices, monthZipName(selected.month))}
                <QuarterButton month={selected.month} invoices={invoices} busy={busy} run={run} />
              </div>
            </div>
            {selected.pending.length > 0 && (
              <p className="px-5 pb-3">
                <Link to={`/facturas/cerrar/${selected.month}`} className="font-semibold">
                  {pendingText(selected.pending)} sin facturar
                </Link>
              </p>
            )}
            {table(selected.invoices)}
            <NumberingLine settings={settings} />
          </section>
        </div>
      ) : (
        <section className="rounded-card border border-line bg-surface shadow-card">
          <p className="px-5 py-5 text-ink-2">Aún no hay facturas emitidas</p>
          <NumberingLine settings={settings} />
        </section>
      )}
    </>
  );
}

function QuarterButton({ month, invoices, busy, run }: { month: Month; invoices: Invoice[]; busy: string | null; run: (key: string, task: () => Promise<void>) => void }) {
  const quarter = quarterOf(month);
  // By issue date: a correction issued later belongs to the quarter it was issued in.
  const list = invoices.filter((i) => quarter.months.includes(i.date.slice(0, 7)));
  return (
    <Button
      className="text-sm font-semibold"
      disabled={busy !== null || list.length === 0}
      onClick={() => run('trimestre', () => downloadInvoicesZip(list, quarterZipName(quarter.year, quarter.quarter), true))}
    >
      <Icon name="download" />
      {busy === 'trimestre' ? 'Preparando…' : 'Exportar trimestre'}
    </Button>
  );
}

function NumberingLine({ settings }: { settings: Settings }) {
  const { numbering } = settings;
  const last = numbering.last && formatInvoiceNumber(numbering, numbering.last.sequence, numbering.last.year);
  return (
    <p className="border-t border-line-soft px-5 pt-3.5 pb-4.5 text-sm text-ink-2 tabular-nums">
      Numeración: {last ? `${last} es la última` : 'aún sin facturas'} · <Link to="/ajustes/facturacion">Editar</Link>
    </p>
  );
}

function PendingBanner({ month, practice }: { month: Month; practice: Practice }) {
  const today = madridDate(new Date());
  const close = useMemo(() => prepareClose(practice, month, null, today), [practice, month, today]);
  const drafts = close.patients.status === 'ready' ? close.patients.invoices : close.patients.drafts;
  // Whose document is missing: the clinic's NIF is asked for in the close itself.
  const without = practice.patients.filter((p) => close.blocking.some((b) => b.kind === 'missingTaxId' && b.patientId === p.id));
  const missing = without.length;
  const total = drafts.reduce((sum, d) => sum + d.totalCents, 0);
  // Before its last day the month waits for it, or closes early only once she confirms (Cerrar el mes).
  const title = closesEarly(month, today)
    ? `${drafts.length === 1 ? '1 factura lista' : `${drafts.length} facturas listas`} ${closeWhenText(close.opensOn, month, today)}`
    : `${plural(drafts.length, 'factura', 'facturas')} por emitir`;
  // The numbers they would take, also while the month has days to go.
  const numbered = close.patients.status === 'ready' ? close.patients.invoices : [];
  const detail = numbered.length ? numberRanges(numbered) : missing ? (missing === 1 ? `Falta 1 ${documentName(without)}` : `Faltan ${missing} ${documentName(without, true)}`) : null;
  return (
    <section aria-labelledby="pend-h" className="flex flex-col gap-3.5 rounded-card border border-line bg-surface px-6 py-5.5 shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-[13px] font-semibold tracking-[.08em] text-muted uppercase">{monthLabel(month)}</span>
          <h2 id="pend-h" className="font-serif text-[26px] leading-tight font-medium">{title}</h2>
          <span className="text-sm text-ink-2 tabular-nums">{[detail, euros(total)].filter(Boolean).join(' · ')}</span>
        </div>
        <LinkButton variant="primary" to={`/facturas/cerrar/${month}`} className="px-5">
          Preparar facturas
          <Icon name="arrowRight" />
        </LinkButton>
      </div>
      {!practice.settings.clinic?.enabled && (
        <Link to="/ajustes/clinica" className="flex min-h-11 items-center gap-3 rounded-control border border-dashed border-field px-3.5 text-sm text-muted no-underline hover:bg-surface-2">
          <Icon name="document" />
          Factura de la clínica · activar en Ajustes
        </Link>
      )}
    </section>
  );
}

/** The clinic's invoice still owed for a month whose patients are invoiced: it opens that month's close on its own. */
function ClinicBanner({ due }: { due: ClinicDue }) {
  const day = dateShort(due.dueBy).slice(0, 5);
  return (
    <section aria-labelledby="clinica-h" className="flex flex-wrap items-center justify-between gap-4 rounded-card border border-line bg-surface px-6 py-5.5 shadow-card">
      <div className="flex min-w-0 flex-col gap-1">
        <span className="text-[13px] font-semibold tracking-[.08em] text-muted uppercase">{monthLabel(due.month)}</span>
        <h2 id="clinica-h" className="font-serif text-[26px] leading-tight font-medium">
          Factura de la clínica
        </h2>
        <span className={`text-sm tabular-nums ${due.late ? 'font-semibold text-miss-fg' : 'text-ink-2'}`}>{due.late ? `Fuera de plazo: era hasta el ${day}` : `Hasta el ${day}`}</span>
      </div>
      <LinkButton variant="primary" to={`/facturas/cerrar/${due.month}`} className="px-5">
        Preparar factura
        <Icon name="arrowRight" />
      </LinkButton>
    </section>
  );
}

function MonthNav({ months, invoices, sessions, selected, onSelect }: { months: MonthState[]; invoices: Invoice[]; sessions: Session[]; selected: Month; onSelect: (month: Month) => void }) {
  const today = madridDate(new Date());
  const groups = new Map<string, MonthState[]>();
  for (const m of months) {
    const { year, quarter } = quarterOf(m.month);
    const label = `${quarter}º trimestre${year === thisYear() ? '' : ` ${year}`}`;
    groups.set(label, [...(groups.get(label) ?? []), m]);
  }
  const row = 'flex min-h-13 w-full items-center justify-between gap-2.5 px-5 py-2 text-left text-ink no-underline';
  return (
    <nav aria-label="Meses" className="hidden w-64 shrink-0 flex-col rounded-card border border-line bg-surface py-3 shadow-card md:flex lg:w-72">
      {[...groups].map(([label, list]) => (
        <div key={label} className="flex flex-col">
          <h2 className="px-5 pt-2.5 pb-1.5 text-xs font-semibold tracking-[.08em] text-muted uppercase">{label}</h2>
          <ul>
            {list.map((m) => {
              const cents = ledgerTotal(periodLedger(m.invoices, invoices), (i) => i.totalCents);
              const content = (
                <>
                  <span className="flex flex-col leading-tight">
                    <span className="font-semibold">{monthTitle(m.month)}</span>
                    <span className="text-[13px] text-ink-2 tabular-nums">
                      {m.invoices.length ? `${plural(m.invoices.length, 'factura', 'facturas')} · ${euros(cents)}` : closeWhenText(closeOpensOn(sessions, m.month, today), m.month, today)}
                    </span>
                  </span>
                  {m.pending.length ? <Chip tone="warn">Pendiente</Chip> : <Chip tone="ok">Emitidas</Chip>}
                </>
              );
              const current = m.month === selected;
              return (
                <li key={m.month} className="border-t border-line-soft first:border-t-0">
                  {m.invoices.length ? (
                    <button
                      type="button"
                      aria-current={current ? 'true' : undefined}
                      onClick={() => onSelect(m.month)}
                      className={`${row} ${current ? 'border-l-[3px] border-accent-ink bg-surface-2 pl-[17px]' : 'hover:bg-surface-2'}`}
                    >
                      {content}
                    </button>
                  ) : (
                    <Link to={`/facturas/cerrar/${m.month}`} className={`${row} hover:bg-surface-2`}>
                      {content}
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
