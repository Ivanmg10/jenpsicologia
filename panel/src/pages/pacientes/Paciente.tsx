import { useMemo, useState, type ReactNode } from 'react';
import { InvoiceActions } from '../facturas/InvoiceActions';
import { Link, useNavigate, useParams } from 'react-router';
import { downloadInvoicePdf, downloadInvoicesZip } from '../../documents';
import { idText } from '../../domain/idDocument';
import { modalityLabel } from '../../domain/labels';
import { patientStatuses, statusLabel } from '../../domain/patientStatus';
import { isReport } from '../../domain/sessions';
import type { Invoice, Patient, Session } from '../../domain/types';
import { dateShort, dayMonthShort, dayShort, displayName, euros, monthLong, todayIso } from '../../format';
import { Icon } from '../../Icon';
import { PageTitle } from '../../PageTitle';
import { actions, useData } from '../../store';
import { Button, Card, Chip, LinkButton, useToast } from '../../ui';
import { correctionOf } from '../../domain/rectify';
import { Choices, ModalityChip, ReportChip, StateChip, TimeText, usePaymentMethods, useYear, YearPicker } from '../sesiones/parts';
import { byDateTime, countText, isUnpaid, listTotals, yearsOf } from '../sesiones/schedule';
import { SessionEditor } from '../sesiones/SessionEditor';
import { PatientFields } from './PatientFields';
import { Documents } from './Documentos';
import { addressText, applyDraft, arrivalOf, draftErrors, draftOf, firstSessionOf, missingDni, sinceText } from './patients';
import { RemovePatient } from './RemovePatient';

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Runs a document download and shows its message when it cannot (the invoices module may not be there yet). */
function useDownload() {
  const toast = useToast();
  return async (run: () => Promise<void>) => {
    try {
      await run();
    } catch (error) {
      toast(error instanceof Error ? error.message : 'No se ha podido descargar.');
    }
  };
}

export function Paciente() {
  const { id } = useParams();
  const patient = useData((d) => d.patients.find((p) => p.id === id));
  const discreet = useData((d) => d.ui.discreet);
  const toast = useToast();
  const download = useDownload();
  const navigate = useNavigate();
  // The year her sessions and the invoice download show: any with this patient's sessions or invoices, and this one.
  const sessions = useData((d) => d.sessions);
  const invoices = useData((d) => d.invoices);
  const years = useMemo(
    () => yearsOf([...sessions.filter((s) => s.patientId === id).map((s) => s.date), ...invoices.filter((i) => i.patientId === id).map((i) => i.date)], todayIso()),
    [sessions, invoices, id],
  );
  const [year, setYear] = useYear(years);

  if (!patient) {
    return (
      <>
        <PageTitle title="Paciente no encontrado" />
        <Link to="/pacientes">Volver a Pacientes</Link>
      </>
    );
  }

  const name = displayName(patient, discreet);
  const setStatus = (status: Patient['status']) => {
    if (status === patient.status) return;
    actions.savePatient({ ...patient, status });
    toast(`${name}: ${statusLabel[status].toLowerCase()}`, () => actions.savePatient(patient));
  };

  return (
    <>
      <Link to="/pacientes" className="-mb-3 inline-flex min-h-11 items-center gap-1 self-start text-sm font-semibold">
        <Icon name="back" />
        Pacientes
      </Link>
      <PageTitle title={name}>
        <Choices
          label="Estado"
          value={patient.status}
          onChange={setStatus}
          options={patientStatuses.map((value) => ({ value, label: statusLabel[value] }))}
        />
      </PageTitle>
      <div className="-mt-3 flex flex-wrap items-center gap-2">
        <span className="text-sm text-ink-2">Nº {patient.number}</span>
        <ModalityChip modality={patient.modality} />
        {patient.tutor && <Chip>Menor</Chip>}
        {missingDni(patient) && <Chip tone="warn">Falta DNI</Chip>}
        {patient.archived && <Chip>Archivado</Chip>}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <LinkButton to={`/sesiones/nueva?paciente=${patient.id}`}>
          <Icon name="plus" />
          Nueva sesión
        </LinkButton>
        <LinkButton to={`/sesiones/nueva?paciente=${patient.id}&tipo=informe`}>
          <Icon name="document" />
          Nuevo informe
        </LinkButton>
        <YearZip patient={patient} year={year} download={download} />
        {patient.phone && (
          <span className="inline-flex min-h-11 items-center gap-2 rounded-control border border-line bg-surface pr-1 pl-3">
            <span className="text-ok-fg"><Icon name="phone" size={16} /></span>
            <span className="text-sm text-ink-2">WhatsApp</span>
            <span className="font-semibold tabular-nums">{patient.phone}</span>
            <button
              type="button"
              aria-label="Copiar número"
              title="Copiar"
              onClick={() => navigator.clipboard.writeText(patient.phone!).then(() => toast('Número copiado'), () => toast('No se ha podido copiar'))}
              className="grid size-9 place-items-center rounded-lg text-ink-2 hover:bg-surface-2 hover:text-ink"
            >
              <Icon name="copy" />
            </button>
          </span>
        )}
        {patient.meetLink && (
          <span className="inline-flex min-h-11 items-center gap-2 rounded-control border border-line bg-surface pr-1 pl-3">
            <a href={patient.meetLink} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 font-semibold">
              <Icon name="video" size={16} />
              Entrar en Meet
            </a>
            <button
              type="button"
              aria-label="Copiar enlace de Meet"
              title="Copiar"
              onClick={() => navigator.clipboard.writeText(patient.meetLink!).then(() => toast('Enlace copiado'), () => toast('No se ha podido copiar'))}
              className="grid size-9 place-items-center rounded-lg text-ink-2 hover:bg-surface-2 hover:text-ink"
            >
              <Icon name="copy" />
            </button>
          </span>
        )}
        <RemovePatient patient={patient} onDone={(outcome) => outcome === 'deleted' && navigate('/pacientes')} />
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <div className="flex flex-col gap-6">
          <Details patient={patient} />
          <Notes patient={patient} />
          <Documents key={patient.id} patient={patient} />
        </div>
        <div className="flex flex-col gap-6">
          <YearSessions patient={patient} year={year} years={years} onYear={setYear} />
          <Invoices patient={patient} download={download} />
        </div>
      </div>
    </>
  );
}

type Download = ReturnType<typeof useDownload>;

function YearZip({ patient, year, download }: { patient: Patient; year: string; download: Download }) {
  const invoices = useData((d) => d.invoices);
  const toast = useToast();
  const ofYear = invoices.filter((i) => i.patientId === patient.id && i.year === Number(year));
  return (
    <Button onClick={() => (ofYear.length ? download(() => downloadInvoicesZip(ofYear, `Facturas ${year} ${patient.name}`)) : toast(`Aún no hay facturas de ${year}`))}>
      <Icon name="download" />
      Facturas de {year}
    </Button>
  );
}

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-line-soft py-2.5 last:border-b-0">
      <dt className="flex-none text-ink-2">{label}</dt>
      <dd className="min-w-0 text-right break-words">{children || <span className="text-muted">-</span>}</dd>
    </div>
  );
}

function Details({ patient }: { patient: Patient }) {
  const discreet = useData((d) => d.ui.discreet);
  const sessions = useData((d) => d.sessions);
  const prices = useData((d) => d.settings.prices);
  const methods = usePaymentMethods();
  const toast = useToast();
  const [draft, setDraft] = useState<ReturnType<typeof draftOf> | null>(null);
  const [tried, setTried] = useState(false);

  if (draft) {
    const errors = draftErrors(draft);
    const save = () => {
      setTried(true);
      if (Object.keys(errors).length) return;
      actions.savePatient(applyDraft(draft, patient));
      toast('Datos guardados', () => actions.savePatient(patient));
      setDraft(null);
    };
    return (
      <Card title="Datos">
        <form
          className="flex flex-col gap-5 px-6 pb-6"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <PatientFields idPrefix="ed" draft={draft} onChange={setDraft} errors={tried ? errors : {}} prices={prices} firstSession={firstSessionOf(patient, sessions)} />
          <div className="flex gap-3">
            <Button type="submit" variant="primary">Guardar</Button>
            <Button variant="ghost" onClick={() => setDraft(null)}>Cancelar</Button>
          </div>
        </form>
      </Card>
    );
  }

  const billTo = patient.tutor ?? patient;
  return (
    <Card
      title="Datos"
      actions={
        <Button variant="ghost" onClick={() => { setTried(false); setDraft(draftOf(patient)); }}>
          Editar
        </Button>
      }
    >
      <dl className="px-6">
        <Item label="Teléfono">{patient.phone}</Item>
        <Item label="Email">{patient.email}</Item>
        <Item label="Enlace de Meet">{patient.meetLink?.replace('https://', '')}</Item>
        <Item label={patient.foreignId ? 'Documento' : 'DNI'}>{patient.dni ? idText(patient.dni, patient.foreignId) : patient.tutor ? '' : <span className="font-semibold text-warn-fg">Falta</span>}</Item>
        <Item label="Dirección">{addressText(patient)}</Item>
        <Item label="Precio por sesión">{euros(patient.priceCents)}</Item>
        <Item label="Modalidad">{modalityLabel[patient.modality]}</Item>
        <Item label="Cobro habitual">{patient.defaultPayment ? methods.label(patient.defaultPayment) : ''}</Item>
        <Item label="Desde">{sinceText(arrivalOf(patient, sessions))}</Item>
      </dl>
      <h3 className="px-6 pt-4 pb-1 text-[13px] font-semibold tracking-wider text-muted uppercase">Facturar a</h3>
      <dl className="px-6 pb-4">
        <Item label={patient.tutor ? 'Tutor o tutora' : 'Nombre'}>{displayName(billTo, discreet)}</Item>
        <Item label={billTo.foreignId ? 'Documento' : 'DNI'}>{billTo.dni ? idText(billTo.dni, billTo.foreignId) : <span className="font-semibold text-warn-fg">Falta</span>}</Item>
        {patient.tutor && (
          <>
            <Item label="Teléfono">{patient.tutor.phone}</Item>
            <Item label="Email">{patient.tutor.email}</Item>
            <Item label="Dirección">{addressText(patient.tutor)}</Item>
          </>
        )}
      </dl>
    </Card>
  );
}

function Notes({ patient }: { patient: Patient }) {
  const [saved, setSaved] = useState(false);
  return (
    <Card
      title={<label htmlFor="notas">Notas privadas</label>}
      actions={<span aria-live="polite" className="text-sm text-muted">{saved && 'Guardado'}</span>}
    >
      <div className="flex flex-col gap-2 px-6 pb-5">
        <textarea
          id="notas"
          rows={5}
          value={patient.privateNotes ?? ''}
          onChange={(e) => {
            actions.savePatient({ ...patient, privateNotes: e.target.value || undefined });
            setSaved(true);
          }}
          className="w-full rounded-control border border-field bg-surface p-3 text-ink"
        />
        <span className="inline-flex items-center gap-1.5 text-[13px] text-muted">
          <Icon name="lock" size={14} />
          Nunca sale en facturas
        </span>
      </div>
    </Card>
  );
}

/** A year of the patient's sessions: this month's and any ahead one by one, every earlier month as one line. */
function YearSessions({ patient, year, years, onYear }: { patient: Patient; year: string; years: string[]; onYear: (year: string) => void }) {
  const sessions = useData((d) => d.sessions);
  const [editing, setEditing] = useState<string | null>(null);
  const today = todayIso();
  const month = today.slice(0, 7);
  const thisYear = year === today.slice(0, 4);
  const ofYear = useMemo(() => sessions.filter((s) => s.patientId === patient.id && s.date.startsWith(year)).sort(byDateTime).reverse(), [sessions, patient.id, year]);
  // This month and anything ahead one by one; earlier months as one line each.
  const recent = ofYear.filter((s) => s.date >= `${month}-01`);
  const earlier = [...new Set(ofYear.filter((s) => s.date < `${month}-01`).map((s) => s.date.slice(0, 7)))];
  const thisMonth = ofYear.filter((s) => s.date.startsWith(month));
  const pending = listTotals(thisMonth).pendingCents;
  const reports = thisMonth.filter(isReport).length;
  const yearTotals = listTotals(ofYear);

  return (
    <Card
      title={
        <span className="flex items-center gap-2">
          Sesiones
          <YearPicker years={years} value={year} onChange={onYear} />
        </span>
      }
      actions={
        thisYear ? (
          <span className="text-sm text-ink-2">
            {capital(monthLong(month).split(' ')[0])}: {thisMonth.filter((s) => s.status !== 'noShow' && !isReport(s)).length}
            {reports > 0 && ` · ${plural(reports, 'informe', 'informes')}`}
            {pending > 0 && <> · pendiente <strong className="text-warn-fg">{euros(pending)}</strong></>}
          </span>
        ) : (
          <span className="text-sm text-ink-2 tabular-nums">
            {countText(yearTotals)} · {euros(yearTotals.cents)}
          </span>
        )
      }
    >
      <div className="flex flex-col px-3 pb-2">
        {recent.map((s: Session) => (
          <button key={s.id} type="button" aria-haspopup="dialog" onClick={() => setEditing(s.id)} className="flex min-h-12 items-center gap-3 rounded-control border-b border-line-soft px-3 text-left last:border-b-0 hover:bg-surface-2">
            <span className="w-24 flex-none">{s.date.startsWith(month) ? dayShort(s.date) : dayMonthShort(s.date)}</span>
            <span className="w-14 flex-none text-ink-2 tabular-nums"><TimeText session={s} /></span>
            <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 tabular-nums">
              {euros(s.priceCents)}
              {isReport(s) && <ReportChip />}
            </span>
            <StateChip session={s} />
          </button>
        ))}
        {earlier.map((m) => {
          const list = ofYear.filter((s) => s.date.startsWith(m));
          const t = listTotals(list);
          return (
            <div key={m} className="flex min-h-12 items-center gap-3 border-b border-line-soft px-3 py-1.5 last:border-b-0">
              {/* On a phone the month sits over its sessions and total, so neither breaks across lines. */}
              <span className="flex min-w-0 flex-1 flex-col sm:flex-row sm:items-center sm:gap-3">
                <span className="sm:w-34 sm:flex-none">{capital(monthLong(m).split(' ')[0])}</span>
                <span className="text-ink-2 tabular-nums">
                  <span className="whitespace-nowrap">{countText(t)}</span> · <span className="whitespace-nowrap">{euros(t.cents)}</span>
                </span>
              </span>
              {list.some(isUnpaid) ? <Chip tone="warn">Pendiente {euros(t.pendingCents)}</Chip> : <Chip tone="ok">Cobrada</Chip>}
            </div>
          );
        })}
        {ofYear.length === 0 && <p className="px-3 py-4 text-ink-2">{thisYear ? 'Sin sesiones este año' : `Sin sesiones en ${year}`}</p>}
      </div>
      <div className="px-6 pb-5">
        <Link to={`/sesiones?mes=${thisYear ? month : (ofYear[0]?.date.slice(0, 7) ?? `${year}-12`)}`} className="text-sm font-semibold">Ver en Sesiones</Link>
      </div>
      {editing && <SessionEditor sessionId={editing} onClose={() => setEditing(null)} />}
    </Card>
  );
}

function Invoices({ patient, download }: { patient: Patient; download: Download }) {
  const invoices = useData((d) => d.invoices);
  const discreet = useData((d) => d.ui.discreet);
  const mine = invoices.filter((i: Invoice) => i.patientId === patient.id).sort((a, b) => b.date.localeCompare(a.date) || b.sequence - a.sequence);
  return (
    <Card title="Facturas" actions={patient.tutor && <span className="text-sm text-ink-2">A nombre de {displayName(patient.tutor, discreet)}</span>}>
      <div className="flex flex-col px-3 pb-3">
        {mine.map((i) => (
          <div key={i.number} className="flex min-h-12 flex-wrap items-center gap-x-3 border-b border-line-soft px-3 last:border-b-0">
            <span className="w-24 font-semibold tabular-nums">{i.number}</span>
            <span className="flex flex-1 flex-col leading-snug">
              <span>
                {capital(monthLong(i.month).split(' ')[0])} · <span className="text-ink-2">{dateShort(i.date)}</span>
              </span>
              {i.corrects && <span className="text-[13px] text-ink-2">Rectifica la {i.corrects}</span>}
              {correctionOf(invoices, i) && <span className="text-[13px] text-muted">Rectificada por la {correctionOf(invoices, i)!.number}</span>}
            </span>
            <span className="tabular-nums">{euros(i.totalCents)}</span>
            <InvoiceActions invoice={i} replaced={correctionOf(invoices, i) !== undefined} busy={null} onDownload={() => download(() => downloadInvoicePdf(i))} />
          </div>
        ))}
        {mine.length === 0 && <p className="px-3 py-4 text-ink-2">Sin facturas todavía</p>}
      </div>
    </Card>
  );
}
