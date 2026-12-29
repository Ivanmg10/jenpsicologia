import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, Navigate, useParams } from 'react-router';
import { downloadInvoicePdf, downloadInvoicesZip, monthZipName } from '../../documents';
import { amountDue, unitCents } from '../../domain/clinic';
import { countries, foreignIdTypes, idProblem, idText, normalizeId } from '../../domain/idDocument';
import { numberHead } from '../../domain/numbering';
import { correctionOf } from '../../domain/rectify';
import { lastDayOfMonth } from '../../domain/invoices';
import { chargeNoShow, newReport } from '../../domain/sessions';
import type { Clinic, Invoice, InvoiceDraft, Month, Patient, Settings } from '../../domain/types';
import { madridDate, VerifactuError, verifactuProblems } from '../../domain/verifactu';
import { dateShort, displayName, euros, eurosInvoice, percentNumber, todayIso } from '../../format';
import { Icon } from '../../Icon';
import { PageTitle } from '../../PageTitle';
import { actions, newId, StoreError, useData } from '../../store';
import { Button, Chip, Segmented, Switch, useToast } from '../../ui';
import { EurosField, inputClass } from '../sesiones/parts';
import { countText, eurosField, parseEuros } from '../sesiones/schedule';
import { clinicDueBy, closeOpensOn, closesEarly, earlyCloseBlock, earlyCloseText, emitBlock, lastClinicQuantities, lineCounts, monthName, prepareClose, reviewRows, type Close, type Practice, type ReviewRow } from './billing';
import { CobrarButton } from './Cobrar';
import { InvoiceActions } from './InvoiceActions';
import { useDownload } from './useDownload';
import { useChangeSession } from '../sesiones/SessionEditor';
import { documentName, type IdKind } from '../pacientes/patients';

type Step = 1 | 2 | 3;
/** The clinic's invoice in this close: issued with it, left for later (until the 15th), or none this month. */
type ClinicWhen = 'now' | 'later' | 'skip';

/** A quantity as she types it: empty is 0, anything but a whole number is NaN. */
const quantityOf = (text: string | undefined) => (!text?.trim() ? 0 : /^\d+$/.test(text.trim()) ? Number(text) : NaN);

const plural = (n: number, one: string, many: string) => (n === 1 ? `1 ${one}` : `${n} ${many}`);
const range = (invoices: Invoice[]) => (invoices.length > 1 ? `${invoices[0].number} a ${invoices.at(-1)?.number}` : (invoices[0]?.number ?? ''));
const total = (list: InvoiceDraft[]) => list.reduce((sum, i) => sum + i.totalCents, 0);

export function CerrarMes() {
  const { month = '' } = useParams();
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return <Navigate to="/facturas" replace />;
  return <CloseMonth key={month} month={month} />;
}

function CloseMonth({ month }: { month: Month }) {
  const patients = useData((d) => d.patients);
  const sessions = useData((d) => d.sessions);
  const invoices = useData((d) => d.invoices);
  const settings = useData((d) => d.settings);
  const discreet = useData((d) => d.ui.discreet);
  const verifactuMode = useData((d) => d.verifactu.mode);
  const [step, setStep] = useState<Step>(1);
  // Which invoice the preview beside Numerar shows: the row she taps.
  const [previewAt, setPreviewAt] = useState(0);
  const [issued, setIssued] = useState<Invoice[] | null>(null);
  const [issuing, setIssuing] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const issuingOnce = useRef(false);
  // Before the month's last day she says, in so many words, that she closes it early.
  const [earlyConfirmed, setEarlyConfirmed] = useState(false);
  // Closing early with her patients' invoices, the clinic's waits unless she says now; opened on its own, it is what she came for.
  const [clinicWhen, setClinicWhen] = useState<Exclude<ClinicWhen, 'skip'>>(() =>
    closesEarly(month, madridDate(new Date())) && !invoices.some((i) => i.kind === 'patient' && i.month === month) ? 'later' : 'now',
  );
  // Last month's quantities to start from: most months are alike.
  const [quantityText, setQuantityText] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(lastClinicQuantities(invoices, month)).map(([line, n]) => [line, String(n)])),
  );

  const practice = useMemo<Practice>(() => ({ patients, sessions, invoices, settings }), [patients, sessions, invoices, settings]);
  const monthInvoices = useMemo(() => invoices.filter((i) => i.month === month), [invoices, month]);
  const sessionsById = useMemo(() => new Map(sessions.map((s) => [s.id, s])), [sessions]);
  // The sessions a list of invoices bills, informes apart (an informe is no session).
  const sessionsIn = (list: InvoiceDraft[]) => lineCounts(list.flatMap((i) => i.lines), sessionsById);
  // Her date in Madrid: invoices carry the day they are issued, and the store refuses any other.
  const today = madridDate(new Date());
  const clinic = settings.clinic?.enabled ? settings.clinic : null;
  // Offered whenever the month may close, early too.
  const offerClinic = clinic !== null && !monthInvoices.some((i) => i.kind === 'clinic') && today >= closeOpensOn(sessions, month, today);
  const skipped = settings.clinicSkipped?.includes(month) ?? false;
  const clinicChoice: ClinicWhen = skipped ? 'skip' : clinicWhen;
  const clinicLines = useMemo(() => clinic?.lines.filter((l) => l.enabled) ?? [], [clinic]);
  const quantities = useMemo(() => Object.fromEntries(clinicLines.map((l) => [l.id, quantityOf(quantityText[l.id])])), [clinicLines, quantityText]);
  const close = useMemo(
    () => prepareClose(practice, month, offerClinic ? { include: clinicChoice === 'now', quantities } : null, today),
    [practice, month, offerClinic, clinicChoice, quantities, today],
  );
  // "Este mes no" is kept with her settings, so Hoy stops asking; the other two only shape this close.
  const chooseClinic = (next: ClinicWhen) => {
    const others = (settings.clinicSkipped ?? []).filter((m) => m !== month);
    if (next === 'skip') actions.saveSettings({ clinicSkipped: [...others, month] });
    else {
      if (skipped) actions.saveSettings({ clinicSkipped: others });
      setClinicWhen(next);
    }
  };
  const rows = useMemo(() => reviewRows(practice, month, close), [practice, month, close]);
  const name = (n: string) => displayName({ name: n }, discreet);
  const unknown = close.blocking.filter((p) => p.kind === 'unknownPatient');
  const heading = (title: string) => (
    <div className="flex flex-col gap-1">
      <Link to="/facturas" className="inline-flex min-h-11 items-center gap-1.5 self-start text-sm font-semibold">
        <Icon name="arrowLeft" size={16} />
        Facturas
      </Link>
      <PageTitle title={title} />
    </div>
  );

  if (close.billedOutside) {
    return (
      <>
        {heading(`Facturas de ${monthName(month)}`)}
        <section className="rounded-card border border-line bg-surface px-6 py-5 text-ink-2 shadow-card">
          Facturaste {monthName(month)} fuera del panel · <Link to="/ajustes/facturacion">Ajustes, Facturación</Link>
        </section>
      </>
    );
  }
  if (issued) {
    return (
      <>
        {heading(`Cerrar ${monthName(month)}`)}
        <Steps step={3} />
        <Issued month={month} invoices={issued} name={name} />
      </>
    );
  }
  if (rows.length === 0 && unknown.length === 0 && !offerClinic) {
    return (
      <>
        {heading(`Facturas de ${monthName(month)}`)}
        {monthInvoices.length ? (
          <Issued month={month} invoices={monthInvoices} name={name} />
        ) : (
          <section className="rounded-card border border-line bg-surface px-6 py-5 text-ink-2 shadow-card">Sin sesiones que facturar en {monthName(month)}</section>
        )}
      </>
    );
  }

  const drafts = close.patients.status === 'ready' ? close.patients.invoices : close.patients.drafts;
  const toIssue = close.invoices ?? [];
  const withoutDocument = rows.filter((r) => r.missingTaxId).map((r) => r.patient);
  const missingDni = withoutDocument.length;
  const missingText = missingDni === 1 ? `Falta 1 ${documentName(withoutDocument)}` : `Faltan ${missingDni} ${documentName(withoutDocument, true)}`;
  const missingAddress = rows.filter((r) => r.missingAddress).length;
  const unpaid = rows.reduce((n, r) => n + r.unpaid.length, 0);
  const nifMissing = !settings.fiscal.taxId.trim();
  const addressMissing = !settings.fiscal.address.trim();
  const clinicNow = offerClinic && clinicChoice === 'now';
  const earlyText = closesEarly(month, today) ? earlyCloseText(month, { patients: drafts.some((d) => d.patientId), clinic: clinicNow }) : '';
  const clinicBadQuantity = clinicNow && clinicLines.some((l) => Number.isNaN(quantities[l.id]));
  const clinicEmpty = clinicNow && !clinicLines.some((l) => quantities[l.id] > 0);
  const clinicNoPrice = close.blocking.find((p) => p.kind === 'missingPrice');
  const clinicNoName = close.blocking.some((p) => p.kind === 'missingName');
  const clinicNoTaxId = close.blocking.some((p) => p.kind === 'missingTaxId' && p.patientId === null);
  const clinicNoAddress = close.blocking.some((p) => p.kind === 'missingAddress' && p.patientId === null);
  const reason = nifMissing
    ? 'Falta tu NIF'
    : addressMissing
      ? 'Falta tu dirección'
      : missingDni
        ? missingText
        : missingAddress
          ? missingAddress === 1 ? 'Falta 1 dirección' : `Faltan ${missingAddress} direcciones`
          : clinicBadQuantity
            ? 'Revisa las cantidades de la clínica'
            : clinicEmpty
            ? 'Escribe las cantidades de la clínica'
            : clinicNoPrice?.kind === 'missingPrice'
            ? `Falta el precio de «${clinicNoPrice.line}»`
            : clinicNoName
              ? 'Falta el nombre de la clínica'
            : clinicNoTaxId
              ? 'Falta el NIF de la clínica'
              : clinicNoAddress
                ? 'Falta la dirección de la clínica'
                : unknown.length
            ? 'Hay sesiones sin paciente'
            : close.numberingError
              ? 'La numeración ya va por un año posterior'
              : today < close.opensOn
                ? `Se puede facturar a partir del ${dateShort(close.opensOn).slice(0, 5)}`
                : toIssue.length === 0
                ? 'Nada que facturar'
                : null;
  // The same check issueInvoices makes, run first so Emitir says why it waits (a month whose last day is still ahead).
  const emitReason = reason ?? earlyCloseBlock(month, today, earlyConfirmed) ?? emitBlock(verifactuProblems(toIssue, verifactuMode, new Date(), settings.verifactuProducer));

  const emit = async () => {
    if (issuingOnce.current || emitReason) return;
    issuingOnce.current = true;
    setIssuing(true);
    setFailure(null);
    try {
      setIssued(await actions.issueInvoices(toIssue));
      setStep(3);
    } catch (error) {
      console.error(error);
      issuingOnce.current = false;
      setFailure(error instanceof VerifactuError || error instanceof StoreError ? error.message : 'No se pudieron emitir. Inténtalo de nuevo.');
    } finally {
      setIssuing(false);
    }
  };

  return (
    <>
      {heading(`Cerrar ${monthName(month)}`)}
      <Steps step={step} onGo={setStep} />

      {step === 1 && (
        <section aria-labelledby="rev-h" className="rounded-card border border-line bg-surface shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-3 px-6 pt-5 pb-3.5">
            <div className="flex flex-col gap-0.5">
              <h2 id="rev-h" className="font-serif text-[22px] font-medium">Revisar</h2>
              <span className="text-sm text-ink-2 tabular-nums">
                {rows.length || unknown.length
                  ? `${plural(drafts.filter((d) => d.patientId).length, 'paciente', 'pacientes')} · ${countText(sessionsIn(drafts))} · ${euros(total(drafts))}`
                  : 'Las facturas de tus pacientes ya están emitidas'}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {missingDni > 0 && <Chip tone="miss">{missingText}</Chip>}
              {missingAddress > 0 && <Chip tone="miss">{missingAddress === 1 ? 'Falta 1 dirección' : `Faltan ${missingAddress} direcciones`}</Chip>}
              {unpaid > 0 && <Chip tone="warn">{unpaid} sin cobrar</Chip>}
              {!missingDni && !missingAddress && !unpaid && !nifMissing && !addressMissing && !clinicBadQuantity && !clinicEmpty && !clinicNoPrice && !clinicNoName && !clinicNoTaxId && !clinicNoAddress && !unknown.length && !close.numberingError && (
                <Chip tone="ok">
                  <Icon name="check" size={14} />
                  Todo listo
                </Chip>
              )}
            </div>
          </div>

          {(nifMissing || addressMissing) && (
            <Notice>
              {nifMissing && addressMissing ? 'Faltan tu NIF y tu dirección' : nifMissing ? 'Falta tu NIF' : 'Falta tu dirección'} para emitir ·{' '}
              <Link to="/ajustes/facturacion">Completar en Ajustes</Link>
            </Notice>
          )}
          {unknown.length > 0 && (
            <Notice>
              {plural(unknown.reduce((n, p) => n + (p.kind === 'unknownPatient' ? p.sessionIds.length : 0), 0), 'sesión', 'sesiones')} sin paciente ·{' '}
              <Link to="/sesiones">Revisar en Sesiones</Link>
            </Notice>
          )}
          {close.numberingError && (
            <Notice>
              {close.numberingError} · <Link to="/ajustes/facturacion">Numeración</Link>
            </Notice>
          )}
          {today > close.opensOn && <p className="mx-6 mb-3 text-sm text-ink-2 tabular-nums">Las facturas llevan la fecha de hoy, {dateShort(today)}.</p>}
          {earlyText && today >= close.opensOn && <p className="mx-6 mb-3 rounded-control bg-warn-bg px-4 py-2.5 text-sm text-warn-fg">{earlyText}</p>}

          <ul>
            {rows.map((row) => (
              <ReviewLine key={row.patient.id} row={row} name={name} month={month} />
            ))}
          </ul>

          {offerClinic && clinic && (
            <ClinicStep
              clinic={clinic}
              month={month}
              today={today}
              choice={clinicChoice}
              onChoose={chooseClinic}
              quantityText={quantityText}
              onQuantity={(line, text) => setQuantityText({ ...quantityText, [line]: text })}
              close={close}
              missing={{ name: clinicNoName, taxId: clinicNoTaxId, address: clinicNoAddress }}
              name={name}
            />
          )}

          <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2 border-t border-line-soft px-6 py-4">
            {reason && <span className="text-sm text-ink-2">{reason}</span>}
            <Button variant="primary" disabled={reason !== null} onClick={() => setStep(2)} className="px-5">
              Continuar
              <Icon name="arrowRight" />
            </Button>
          </div>
        </section>
      )}

      {step === 2 && (
        <div className="flex flex-wrap items-start gap-6">
          <section aria-labelledby="num-h" className="min-w-0 flex-[999_1_520px] rounded-card border border-line bg-surface shadow-card">
            <div className="flex flex-col gap-0.5 px-6 pt-5 pb-3.5">
              <h2 id="num-h" className="font-serif text-[22px] font-medium">Numerar</h2>
              <span className="text-sm text-ink-2 tabular-nums">
                {range(toIssue)} · {toIssue[0] && dateShort(toIssue[0].date)}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse tabular-nums">
                <thead>
                  <tr className="border-t border-line-soft text-left text-[13px] font-semibold text-ink-2">
                    <th scope="col" className="py-2.5 pr-3 pl-6">Nº</th>
                    <th scope="col" className="px-3 py-2.5">A nombre de</th>
                    <th scope="col" className="hidden px-3 py-2.5 text-right sm:table-cell">Sesiones</th>
                    <th scope="col" className="py-2.5 pr-6 pl-3 text-right">Importe</th>
                  </tr>
                </thead>
                <tbody>
                  {toIssue.map((invoice, index) => {
                    const patient = patients.find((p) => p.id === invoice.patientId);
                    return (
                      <tr
                        key={invoice.number}
                        tabIndex={0}
                        aria-selected={index === Math.min(previewAt, toIssue.length - 1)}
                        title="Ver en la vista previa"
                        onClick={() => setPreviewAt(index)}
                        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setPreviewAt(index)}
                        className={`cursor-pointer border-t border-line-soft hover:bg-surface-2 ${index === Math.min(previewAt, toIssue.length - 1) ? 'bg-surface-2' : ''}`}
                      >
                        <td className="py-3 pr-3 pl-6 font-semibold whitespace-nowrap">{invoice.number}</td>
                        <td className="px-3 py-3">
                          <span className="flex flex-col leading-snug">
                            <span>{name(invoice.billTo.name)}</span>
                            {patient && patient.name !== invoice.billTo.name && <span className="text-[13px] text-ink-2">Paciente: {name(patient.name)}</span>}
                          </span>
                        </td>
                        <td className="hidden px-3 py-3 text-right sm:table-cell">{countText(sessionsIn([invoice]))}</td>
                        <td className="py-3 pr-6 pl-3 text-right font-semibold">
                          <span className="flex flex-col items-end leading-snug">
                            {euros(invoice.totalCents)}
                            {invoice.retention && <span className="text-[13px] font-normal text-ink-2">a pagar {euros(amountDue(invoice))}</span>}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t border-line font-semibold">
                    <td colSpan={2} className="py-3 pr-3 pl-6">{plural(toIssue.length, 'factura', 'facturas')}</td>
                    <td className="hidden px-3 py-3 text-right sm:table-cell">{countText(sessionsIn(toIssue))}</td>
                    <td className="py-3 pr-6 pl-3 text-right">{euros(total(toIssue))}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
            {earlyText && (
              <label className="flex items-start gap-3 border-t border-line-soft px-6 py-4 text-sm">
                <input type="checkbox" checked={earlyConfirmed} onChange={(e) => setEarlyConfirmed(e.target.checked)} className="mt-0.5 size-5 flex-none accent-accent" />
                <span>{earlyText}</span>
              </label>
            )}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line-soft px-6 py-4">
              <Button variant="ghost" onClick={() => setStep(1)}>
                <Icon name="arrowLeft" />
                Atrás
              </Button>
              <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2">
                {failure ? (
                  <span role="alert" className="text-sm font-semibold text-miss-fg">
                    {failure}
                  </span>
                ) : (
                  emitReason && <span className="text-sm text-ink-2">{emitReason}</span>
                )}
                <Button variant="primary" disabled={issuing || emitReason !== null} onClick={emit} className="px-5">
                  {issuing ? 'Emitiendo…' : `Emitir ${plural(toIssue.length, 'factura', 'facturas')}`}
                </Button>
              </div>
            </div>
          </section>
          <aside className="flex min-w-0 flex-[1_1_240px] flex-col gap-3 lg:max-w-[300px]">
            {toIssue.length > 0 && <MiniInvoice invoice={toIssue[Math.min(previewAt, toIssue.length - 1)]} name={name} />}
            <p className="text-sm text-ink-2 tabular-nums">
              Formato {numberFormat(settings, Number(month.slice(0, 4)))} · <Link to="/ajustes/facturacion">cambiar en Ajustes</Link>
            </p>
          </aside>
        </div>
      )}
    </>
  );
}

/** "26-NNN": how her numbers print, from Ajustes. */
const numberFormat = ({ numbering }: Settings, year: number) => `${numberHead(numbering, year)}${'N'.repeat(numbering.digits)}`;

function Notice({ children }: { children: ReactNode }) {
  return <p className="mx-6 mb-3 rounded-control bg-miss-bg px-4 py-2.5 text-sm font-semibold text-miss-fg">{children}</p>;
}

function Steps({ step, onGo }: { step: Step; onGo?: (step: Step) => void }) {
  return (
    <nav aria-label="Pasos" className="flex flex-col gap-3">
      <ol className="flex flex-wrap gap-2">
        {(['Revisar', 'Numerar', 'Listo'] as const).map((label, i) => {
          const n = (i + 1) as Step;
          const done = n < step;
          const current = n === step;
          return (
            <li key={label}>
              <button
                type="button"
                disabled={!done || !onGo}
                aria-current={current ? 'step' : undefined}
                onClick={() => onGo?.(n)}
                className="flex min-h-11 items-center gap-2.5 rounded-control px-3 text-ink enabled:hover:bg-surface-2"
              >
                <span
                  aria-hidden="true"
                  className={`grid size-7 place-items-center rounded-full border text-sm font-semibold ${
                    done ? 'border-ok-bg bg-ok-bg text-ok-fg' : current ? 'border-accent bg-accent text-on-accent' : 'border-field text-ink-2'
                  }`}
                >
                  {done ? <Icon name="check" size={16} /> : n}
                </span>
                <span className={current ? 'font-bold' : 'font-medium'}>{label}</span>
              </button>
            </li>
          );
        })}
      </ol>
      <div role="progressbar" aria-label="Progreso" aria-valuemin={1} aria-valuemax={3} aria-valuenow={step} className="h-1.5 overflow-hidden rounded-full bg-surface-2">
        <div className="h-full rounded-full bg-accent-ink transition-[width]" style={{ width: `${Math.round((step / 3) * 100)}%` }} />
      </div>
    </nav>
  );
}

function ReviewLine({ row, name, month }: { row: ReviewRow; name: (n: string) => string; month: Month }) {
  const change = useChangeSession();
  const { patient, draft, counts } = row;
  const unpaidCents = row.unpaid.reduce((sum, s) => sum + s.priceCents, 0);
  return (
    <li className="flex min-h-16 flex-wrap items-center gap-x-4 gap-y-2 border-t border-line-soft px-6 py-3">
      <div className="flex min-w-0 flex-[1_1_220px] flex-col leading-snug">
        <span className="font-semibold">{name(patient.name)}</span>
        {patient.tutor ? (
          <span className="text-[13px] text-ink-2">
            Menor · factura a {name(patient.tutor.name)}
            {patient.tutor.dni && ` · ${patient.tutor.foreignId ? '' : 'DNI '}${idText(patient.tutor.dni, patient.tutor.foreignId)}`}
          </span>
        ) : (
          patient.dni && <span className="text-[13px] text-ink-2 tabular-nums">{patient.foreignId ? '' : 'DNI '}{idText(patient.dni, patient.foreignId)}</span>
        )}
      </div>
      <div className="flex flex-[1_1_auto] flex-wrap items-center justify-end gap-2">
        {row.missingTaxId && <DniFix patient={patient} />}
        {row.missingAddress && <AddressFix patient={patient} />}
        {row.invalidTaxId && (
          <>
            <Chip tone="warn">Revisa el {documentName([patient])}</Chip>
            <Link to={`/pacientes/${patient.id}`} className="inline-flex min-h-11 items-center text-sm font-semibold">
              Editar
            </Link>
          </>
        )}
        {row.unpaid.length > 0 && (
          <>
            <Chip tone="warn">
              {row.unpaid.length} sin cobrar · {euros(unpaidCents)}
            </Chip>
            <CobrarButton patient={patient} sessions={row.unpaid} label="Marcar cobrado" ariaLabel={`Marcar cobrado: ${name(patient.name)}`} />
          </>
        )}
        <ReportAdd patient={patient} month={month} name={name} />
        {row.noShows.map((s) => (
          <span key={s.id} className="flex flex-wrap items-center justify-end gap-2">
            <Chip tone="miss">
              {dateShort(s.date).slice(0, 5)} No acude · {s.noShowBillable ? 'Se factura' : 'No se factura'}
            </Chip>
            <span className="w-52">
              <Switch id={`ns-${s.id}`} label="Facturar igualmente" checked={s.noShowBillable === true} onChange={(on) => change(s, chargeNoShow(on), on ? `${dateShort(s.date).slice(0, 5)}: se factura` : `${dateShort(s.date).slice(0, 5)}: no se factura`)} />
            </span>
          </span>
        ))}
      </div>
      <div className="ml-auto flex items-center gap-4 tabular-nums">
        <span className="flex w-24 flex-col text-right leading-snug text-ink-2">
          {(counts.count > 0 || counts.reports === 0) && plural(counts.count, 'sesión', 'sesiones')}
          {counts.reports > 0 && <span>{plural(counts.reports, 'informe', 'informes')}</span>}
          {row.notHeld.some((s) => s.date < todayIso()) && (
            <span className="text-[13px] text-muted">{row.notHeld.filter((s) => s.date < todayIso()).length} sin marcar</span>
          )}
          {row.notHeld.some((s) => s.date >= todayIso()) && (
            <span className="text-[13px] text-muted">{row.notHeld.filter((s) => s.date >= todayIso()).length} por celebrar</span>
          )}
        </span>
        <span className="w-20 text-right font-semibold">{draft ? euros(draft.totalCents) : '·'}</span>
      </div>
    </li>
  );
}

/**
 * "+ Informe": an informe she wrote for this patient this month, added right here so it goes on the invoice being
 * reviewed (the same record Nueva sesión and the patient file make).
 */
function ReportAdd({ patient, month, name }: { patient: Patient; month: Month; name: (n: string) => string }) {
  const toast = useToast();
  const reportPrice = useData((d) => d.settings.prices.report);
  const today = todayIso();
  const first = `${month}-01`;
  const last = lastDayOfMonth(month) < today ? lastDayOfMonth(month) : today;
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ date: last, price: reportPrice ? eurosField(reportPrice) : '', note: '' });
  const saved = useRef(false);
  const cents = parseEuros(form.price);
  const ready = cents !== null && cents > 0 && form.date >= first && form.date <= last;
  if (last < first) return null;
  if (!open)
    return (
      <Button
        variant="ghost"
        onClick={() => {
          // Each opening is a new informe: the guard only stops a double tap on Añadir.
          saved.current = false;
          setForm({ date: last, price: reportPrice ? eurosField(reportPrice) : '', note: '' });
          setOpen(true);
        }}
        className="text-sm"
        aria-label={`Añadir informe: ${name(patient.name)}`}
      >
        <Icon name="plus" />
        Informe
      </Button>
    );
  const save = () => {
    if (saved.current || !ready || cents === null) return;
    saved.current = true;
    const created = newReport(newId('s'), patient, form.date, cents, form.note);
    actions.saveSession(created);
    toast(`Informe añadido: ${name(patient.name)}, ${euros(cents)}`, () => actions.deleteSession(created.id));
    setOpen(false);
  };
  const id = `inf-${patient.id}`;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      aria-label={`Nuevo informe: ${name(patient.name)}`}
      className="flex w-full flex-wrap items-end justify-end gap-2 rounded-control bg-surface-2 p-3"
    >
      <span className="w-28">
        <EurosField id={`${id}-precio`} label="Precio" value={form.price} onChange={(price) => setForm({ ...form, price })} error={form.price && cents === null ? 'Importe no válido' : undefined} />
      </span>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm text-ink-2">Fecha</span>
        <input type="date" required min={first} max={last} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className={`${inputClass} px-2`} />
      </label>
      <label className="flex min-w-40 flex-1 flex-col gap-1.5">
        <span className="text-sm text-ink-2">Nota (no sale en la factura)</span>
        <input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} className={inputClass} />
      </label>
      <Button variant="primary" type="submit" disabled={!ready}>
        Añadir
      </Button>
      <Button variant="ghost" onClick={() => setOpen(false)}>
        Cancelar
      </Button>
    </form>
  );
}

/** The missing document of the person billed, typed in place: a DNI or NIE, or another document with its country. */
function DniFix({ patient }: { patient: Patient }) {
  const toast = useToast();
  const payer = patient.tutor ?? patient;
  const [value, setValue] = useState('');
  const [kind, setKind] = useState<IdKind>(payer.foreignId?.type ?? 'dni');
  const [country, setCountry] = useState(payer.foreignId?.country ?? '');
  const foreignId = kind === 'dni' ? undefined : { type: kind, country };
  const dni = normalizeId(value, foreignId);
  const problem = idProblem(dni, foreignId);
  const valid = problem === null;
  // A DNI or NIE is judged once it has its nine characters; another document as soon as it is typed.
  const wrong = (foreignId ? dni.length > 0 : dni.length >= 9) && !valid;
  const id = `dni-${patient.id}`;
  const whose = patient.tutor ? ' del tutor' : '';
  const save = () => {
    if (!valid) return;
    const filled = { dni, foreignId };
    actions.savePatient(patient.tutor ? { ...patient, tutor: { ...patient.tutor, ...filled } } : { ...patient, ...filled });
    toast(foreignId ? 'Documento guardado' : 'DNI guardado', () => actions.savePatient(patient));
  };
  const select = `min-h-11 rounded-control border border-field bg-surface px-2 text-sm text-ink`;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      className="flex flex-wrap items-center justify-end gap-2"
    >
      <label htmlFor={id} className="text-[13px] font-semibold text-miss-fg">
        {foreignId ? `Falta el documento${whose}` : `Falta DNI${whose}`}
      </label>
      <select aria-label={`Documento${whose}`} value={kind} onChange={(e) => setKind(e.target.value as IdKind)} className={select}>
        <option value="dni">DNI o NIE</option>
        {foreignIdTypes.map((t) => (
          <option key={t.type} value={t.type}>
            {t.label}
          </option>
        ))}
      </select>
      {foreignId && (
        <select aria-label="País que lo expide" value={country} onChange={(e) => setCountry(e.target.value)} className={`${select} max-w-44`}>
          <option value="">Elige el país</option>
          {countries.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name}
            </option>
          ))}
        </select>
      )}
      <input
        id={id}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        maxLength={foreignId ? 24 : 12}
        autoComplete="off"
        aria-invalid={wrong}
        aria-describedby={wrong ? `${id}-error` : undefined}
        className={`min-h-11 w-32 rounded-control border bg-surface px-3 text-ink uppercase tabular-nums ${wrong ? 'border-miss-fg' : 'border-field'}`}
      />
      <Button type="submit" disabled={!valid} className="px-3 text-sm font-semibold">
        Guardar
      </Button>
      {wrong && (
        <span id={`${id}-error`} role="alert" className="basis-full text-right text-[13px] font-semibold text-miss-fg">
          {problem}
        </span>
      )}
    </form>
  );
}

// Two columns on a phone (the street across both), one line from sm up.
const placeFields = [
  { key: 'address', label: 'Dirección', width: 'col-span-2 sm:w-56', autoComplete: 'street-address' },
  { key: 'postalCode', label: 'Código postal', width: 'sm:w-36', autoComplete: 'postal-code' },
  { key: 'city', label: 'Ciudad', width: 'sm:w-36', autoComplete: 'address-level2' },
  { key: 'province', label: 'Provincia', width: 'sm:w-36', autoComplete: 'address-level1' },
] as const;

/** The address of the person billed, typed in place: the invoice prints it (RD 1619/2012 art. 6.1.e). */
function AddressFix({ patient }: { patient: Patient }) {
  const toast = useToast();
  const payer = patient.tutor ?? patient;
  const [place, setPlace] = useState({ address: payer.address ?? '', postalCode: payer.postalCode ?? '', city: payer.city ?? '', province: payer.province ?? '' });
  const ready = place.address.trim() !== '';
  const save = () => {
    if (!ready) return;
    const typed = Object.fromEntries(Object.entries(place).map(([key, value]) => [key, value.trim() || undefined]));
    actions.savePatient(patient.tutor ? { ...patient, tutor: { ...patient.tutor, ...typed } } : { ...patient, ...typed });
    toast('Dirección guardada', () => actions.savePatient(patient));
  };
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      aria-label={patient.tutor ? 'Dirección del tutor' : 'Dirección'}
      className="grid basis-full grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center sm:justify-end"
    >
      <span className="col-span-2 text-[13px] font-semibold text-miss-fg">{patient.tutor ? 'Falta la dirección del tutor' : 'Falta la dirección'}</span>
      {placeFields.map((field) => (
        <input
          key={field.key}
          aria-label={field.label}
          placeholder={field.label}
          autoComplete={field.autoComplete}
          inputMode={field.key === 'postalCode' ? 'numeric' : undefined}
          value={place[field.key]}
          onChange={(e) => setPlace({ ...place, [field.key]: e.target.value })}
          className={`min-h-11 min-w-0 rounded-control border border-field bg-surface px-3 text-ink ${field.width}`}
        />
      ))}
      <Button type="submit" disabled={!ready} className="px-3 text-sm font-semibold">
        Guardar
      </Button>
    </form>
  );
}

/** What the clinic's invoice still lacks of whom it goes to. */
interface ClinicMissing {
  name: boolean;
  taxId: boolean;
  address: boolean;
}

/** "el nombre, el NIF y la dirección". */
const listed = (parts: string[]) => (parts.length > 1 ? `${parts.slice(0, -1).join(', ')} y ${parts.at(-1)}` : parts[0]);

/**
 * Whom the clinic's invoice goes to, completed in place as a patient's DNI or address is: it prints their name, NIF and
 * address (RD 1619/2012 art. 6.1.d and e). Saved to Ajustes > Clínica, as typed there.
 */
function ClinicFix({ clinic, missing }: { clinic: Clinic; missing: ClinicMissing }) {
  const toast = useToast();
  const [typed, setTyped] = useState({ name: '', taxId: '', address: '', postalCode: clinic.postalCode ?? '', city: clinic.city ?? '', province: clinic.province ?? '' });
  const parts = [missing.name && 'el nombre', missing.taxId && 'el NIF', missing.address && 'la dirección'].filter((p): p is string => !!p);
  const ready = (!missing.name || typed.name.trim() !== '') && (!missing.taxId || typed.taxId.trim() !== '') && (!missing.address || typed.address.trim() !== '');
  const save = () => {
    if (!ready) return;
    const place = Object.fromEntries(placeFields.map(({ key }) => [key, typed[key].trim() || undefined]));
    actions.saveSettings({
      clinic: {
        ...clinic,
        ...(missing.name && { name: typed.name.trim() }),
        ...(missing.taxId && { taxId: typed.taxId.trim().toUpperCase() }),
        ...(missing.address && place),
      },
    });
    toast('Datos de la clínica guardados', () => actions.saveSettings({ clinic }));
  };
  const input = 'min-h-11 min-w-0 rounded-control border border-field bg-surface px-3 text-ink';
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      aria-label="Datos de la clínica"
      className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center"
    >
      <span className="col-span-2 basis-full text-[13px] font-semibold text-miss-fg">
        {parts.length > 1 ? 'Faltan' : 'Falta'} {listed(parts)} de la clínica
      </span>
      {missing.name && (
        <input aria-label="Nombre de la clínica" placeholder="Nombre" autoComplete="organization" value={typed.name} onChange={(e) => setTyped({ ...typed, name: e.target.value })} className={`${input} col-span-2 sm:w-56`} />
      )}
      {missing.taxId && (
        <input aria-label="NIF de la clínica" placeholder="NIF" autoComplete="off" value={typed.taxId} onChange={(e) => setTyped({ ...typed, taxId: e.target.value })} className={`${input} col-span-2 uppercase tabular-nums sm:w-36`} />
      )}
      {missing.address &&
        placeFields.map((field) => (
          <input
            key={field.key}
            aria-label={`${field.label} de la clínica`}
            placeholder={field.label}
            autoComplete={field.autoComplete}
            inputMode={field.key === 'postalCode' ? 'numeric' : undefined}
            value={typed[field.key]}
            onChange={(e) => setTyped({ ...typed, [field.key]: e.target.value })}
            className={`${input} ${field.width}`}
          />
        ))}
      <Button type="submit" disabled={!ready} className="px-3 text-sm font-semibold">
        Guardar
      </Button>
    </form>
  );
}

function MiniInvoice({ invoice, name }: { invoice: Invoice; name: (n: string) => string }) {
  return (
    <figure aria-label={`Vista previa de ${invoice.number}`} className="flex flex-col gap-2.5 rounded-control border border-line bg-surface p-4 text-xs leading-snug text-ink shadow-card">
      <div className="flex items-baseline justify-between gap-2 border-b border-accent-ink pb-2">
        <span className="font-serif text-base text-accent-ink">Factura</span>
        <span className="tabular-nums">
          {invoice.number} · {dateShort(invoice.date)}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <span className="flex min-w-0 flex-col">
          <span className="font-bold text-accent-ink">EMISORA</span>
          <span>{invoice.issuer.name}</span>
          <span>NIF {invoice.issuer.taxId}</span>
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="font-bold text-accent-ink">CLIENTE</span>
          <span>{name(invoice.billTo.name)}</span>
          <span>{idText(invoice.billTo.taxId, invoice.billTo.foreignId)}</span>
        </span>
      </div>
      <ul className="tabular-nums">
        {invoice.lines.map((line, i) => (
          <li key={line.sessionId ?? i} className="flex justify-between gap-2 border-b border-line-soft py-0.5">
            <span className="min-w-0 truncate">{line.date ? `${dateShort(line.date)} · ${line.description}` : line.description}</span>
            <span>{eurosInvoice(line.amountCents)}</span>
          </li>
        ))}
      </ul>
      {invoice.retention && (
        <>
          <div className="flex justify-between tabular-nums">
            <span>Importe total factura</span>
            <span>{eurosInvoice(invoice.totalCents)}</span>
          </div>
          <div className="flex justify-between tabular-nums">
            <span>Retención ({percentNumber(invoice.retention.percent)}%)</span>
            <span>-{eurosInvoice(invoice.retention.amountCents)}</span>
          </div>
        </>
      )}
      <div className="flex justify-between font-serif text-sm font-semibold">
        <span>{invoice.retention ? 'Total a pagar' : 'Total'}</span>
        <span className="text-accent-ink">{eurosInvoice(amountDue(invoice))}</span>
      </div>
    </figure>
  );
}

function Issued({ month, invoices, name }: { month: Month; invoices: Invoice[]; name: (n: string) => string }) {
  const { busy, run } = useDownload();
  const all = useData((d) => d.invoices);
  return (
    <section aria-labelledby="listo-h" className="rounded-card border border-line bg-surface shadow-card">
      <div className="flex flex-col items-center gap-2.5 px-6 pt-8 pb-6 text-center">
        <span aria-hidden="true" className="grid size-14 place-items-center rounded-full bg-ok-bg text-ok-fg">
          <Icon name="check" size={28} />
        </span>
        <h2 id="listo-h" className="font-serif text-[28px] font-medium">
          {invoices.length === 1 ? '1 factura emitida' : `${invoices.length} facturas emitidas`}
        </h2>
        <span className="text-sm text-ink-2 tabular-nums">
          {range(invoices)} · {dateShort(invoices[0].date)} · {euros(total(invoices))}
        </span>
        <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-3 pt-2">
          <Button variant="primary" disabled={busy !== null} onClick={() => run('zip', () => downloadInvoicesZip(invoices, monthZipName(month)))} className="px-5">
            <Icon name="download" />
            {busy === 'zip' ? 'Preparando…' : 'Descargar ZIP'}
          </Button>
          <Link to={`/facturas?mes=${month}`} className="inline-flex min-h-11 items-center font-semibold">
            Ver facturas
          </Link>
        </div>
      </div>
      <ul>
        {invoices.map((invoice) => (
          <li key={invoice.number} className="flex min-h-14 items-center gap-3 border-t border-line-soft py-1.5 pr-3 pl-5 tabular-nums sm:gap-4 sm:pr-6 sm:pl-6">
            <span className="hidden text-muted sm:inline">
              <Icon name="document" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col leading-snug sm:flex-row sm:items-center sm:gap-4">
              <span className="font-semibold whitespace-nowrap sm:w-20">{invoice.number}</span>
              <span className="min-w-0 truncate">{name(invoice.billTo.name)}</span>
            </span>
            <span className="text-right font-semibold whitespace-nowrap sm:w-20">{euros(invoice.totalCents)}</span>
            <InvoiceActions invoice={invoice} replaced={correctionOf(all, invoice) !== undefined} busy={busy} onDownload={() => run(invoice.number, () => downloadInvoicePdf(invoice))} />
          </li>
        ))}
      </ul>
    </section>
  );
}

const whenOptions: { value: ClinicWhen; label: string }[] = [
  { value: 'now', label: 'Ahora' },
  { value: 'later', label: 'Más tarde' },
  { value: 'skip', label: 'Este mes no' },
];

/**
 * The clinic's invoice in the close: her quantity of each line (last month's to start from), with the subtotal, the
 * retention and the total to pay as she types. Its deadline is the 15th of the next month (RD 1619/2012 art. 13.2).
 */
function ClinicStep({
  clinic,
  month,
  today,
  choice,
  onChoose,
  quantityText,
  onQuantity,
  close,
  missing,
  name,
}: {
  clinic: Clinic;
  month: Month;
  today: string;
  choice: ClinicWhen;
  onChoose: (choice: ClinicWhen) => void;
  quantityText: Record<string, string>;
  onQuantity: (line: string, text: string) => void;
  close: Close;
  missing: ClinicMissing;
  name: (n: string) => string;
}) {
  const dueBy = clinicDueBy(month);
  const run = close.clinic;
  const draft = run ? (run.status === 'ready' ? run.invoices[0] : run.drafts[0]) : undefined;
  return (
    <div className="flex flex-col gap-3 border-t border-line px-6 py-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h3 className="font-semibold">Factura de la clínica</h3>
          <span className="text-[13px] text-ink-2 tabular-nums">
            {clinic.name ? `A la atención de ${name(clinic.name)} · ` : ''}hasta el {dateShort(dueBy).slice(0, 5)}
          </span>
        </div>
        <Segmented label="Factura de la clínica" value={choice} options={whenOptions} onChange={onChoose} />
      </div>
      {choice === 'now' ? (
        <>
          <ul className="flex flex-col">
            {clinic.lines
              .filter((line) => line.enabled)
              .map((line) => {
                const unit = unitCents(line.price);
                const quantity = quantityOf(quantityText[line.id]);
                const id = `cli-${line.id}`;
                return (
                  <li key={line.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line-soft py-2.5 first:border-t-0">
                    <label htmlFor={id} className="flex min-w-0 flex-[1_1_220px] flex-col leading-snug">
                      <span>{line.label}</span>
                      <span className="text-[13px] text-ink-2 tabular-nums">
                        {unit === null ? (
                          <>
                            Sin precio · <Link to="/ajustes/clinica">ponlo en Ajustes</Link>
                          </>
                        ) : line.price.kind === 'percent' && line.price.percent !== null && line.price.ofCents !== null ? (
                          `${percentNumber(line.price.percent)} % de ${eurosInvoice(line.price.ofCents)} = ${eurosInvoice(unit)}`
                        ) : (
                          eurosInvoice(unit)
                        )}
                      </span>
                    </label>
                    <span className="ml-auto flex items-center gap-3 tabular-nums">
                      <input
                        id={id}
                        inputMode="numeric"
                        autoComplete="off"
                        placeholder="0"
                        value={quantityText[line.id] ?? ''}
                        onChange={(e) => onQuantity(line.id, e.target.value)}
                        disabled={unit === null && !(quantity > 0)}
                        aria-invalid={Number.isNaN(quantity)}
                        className={`min-h-11 w-20 rounded-control border bg-surface px-3 text-right text-ink disabled:bg-surface-2 ${Number.isNaN(quantity) ? 'border-miss-fg' : 'border-field'}`}
                      />
                      <span className="w-24 text-right font-semibold">{unit !== null && quantity > 0 ? eurosInvoice(quantity * unit) : '·'}</span>
                    </span>
                  </li>
                );
              })}
          </ul>
          {draft && (
            <dl aria-live="polite" className="ml-auto flex w-full max-w-xs flex-col gap-1 tabular-nums">
              <div className="flex justify-between gap-4">
                <dt className="text-ink-2">{draft.retention ? 'Importe total factura' : 'Subtotal'}</dt>
                <dd>{eurosInvoice(draft.totalCents)}</dd>
              </div>
              {draft.retention && (
                <div className="flex justify-between gap-4">
                  <dt className="text-ink-2">Retención ({percentNumber(draft.retention.percent)}%)</dt>
                  <dd>-{eurosInvoice(draft.retention.amountCents)}</dd>
                </div>
              )}
              <div className="flex justify-between gap-4 border-t border-line-soft pt-1 font-semibold">
                <dt>Total a pagar</dt>
                <dd className="text-accent-ink">{eurosInvoice(amountDue(draft))}</dd>
              </div>
            </dl>
          )}
          {today > dueBy && (
            <span className="text-[13px] font-semibold text-warn-fg tabular-nums">
              Fuera de plazo: la de la clínica se emite hasta el {dateShort(dueBy).slice(0, 5)}. Va con fecha de hoy.
            </span>
          )}
          {(missing.name || missing.taxId || missing.address) && <ClinicFix clinic={clinic} missing={missing} />}
        </>
      ) : (
        <p className="text-sm text-ink-2 tabular-nums">
          {choice === 'later' ? `La emites cuando quieras hasta el ${dateShort(dueBy).slice(0, 5)}: Hoy te lo recuerda.` : 'Este mes no hay factura de la clínica.'}
        </p>
      )}
    </div>
  );
}
