import { useState } from 'react';
import { Link } from 'react-router';
import { modalityLabel, originOf } from '../../domain/labels';
import { chargeNoShow, isReport } from '../../domain/sessions';
import type { PaymentMethod, Session } from '../../domain/types';
import { dayShort, euros, todayIso } from '../../format';
import { Icon } from '../../Icon';
import { actions, useData } from '../../store';
import { Switch, useToast } from '../../ui';
import { Choices, EurosField, Sheet, SheetHeader, inputClass, nameOf, useOrigins, usePatientMap, usePaymentMethods } from './parts';
import { addDays, clashes, eurosField, parseEuros } from './schedule';

/** Applies a change to a session and offers to undo it. */
export function useChangeSession() {
  const toast = useToast();
  return (prev: Session, patch: Partial<Session>, text: string) => {
    actions.updateSession(prev.id, patch);
    toast(text, () => actions.saveSession(prev));
  };
}

/**
 * Records a session in two taps (Hecha, then how it was paid) and edits or deletes it. A no-show she charges (she was
 * not told in time) takes its payment here too. An informe has no Hecha or No acude: only its payment, date, price and
 * note.
 */
export function SessionEditor({ sessionId, onClose }: { sessionId: string; onClose: () => void }) {
  const session = useData((d) => d.sessions.find((s) => s.id === sessionId));
  const sessions = useData((d) => d.sessions);
  const sessionMinutes = useData((d) => d.settings.hours.sessionMinutes);
  const discreet = useData((d) => d.ui.discreet);
  const invoices = useData((d) => d.invoices);
  const patients = usePatientMap();
  const change = useChangeSession();
  const toast = useToast();
  const paymentMethods = usePaymentMethods();
  const origins = useOrigins();
  const [choice, setChoice] = useState<'done' | 'noShow'>(session?.status === 'noShow' ? 'noShow' : 'done');
  const [draft, setDraft] = useState(() => ({ date: session?.date ?? '', time: session?.time ?? '', price: eurosField(session?.priceCents ?? 0), note: session?.note ?? '' }));
  // What the fields held when the sheet opened: only what she changed here is written, so a change made meanwhile on another
  // device or tab is never put back.
  const [opened] = useState(draft);
  const [saved, setSaved] = useState(false);
  // A session still to mark shows neither button pressed: Hecha lights up once she taps it (or it was recorded so).
  const [picked, setPicked] = useState(session?.status !== undefined && session.status !== 'upcoming');
  const [confirmDelete, setConfirmDelete] = useState(false);
  if (!session) return null;

  const report = isReport(session);
  const patient = patients.get(session.patientId);
  const name = nameOf(patients, session.patientId, discreet);
  const registered = session.status !== 'upcoming';
  const priceCents = parseEuros(draft.price);
  const clash = report ? [] : clashes(sessions, draft.date, draft.time, sessionMinutes, session.id);
  // A recorded no-show takes a payment only once she charges it; it stays a no-show.
  const noShow = choice === 'noShow' && session.status === 'noShow';
  const charged = noShow && session.noShowBillable === true;
  const showCobro = report || choice === 'done' || charged;
  // An issued invoice already bills this session: editing here changes the panel, not that invoice.
  const invoiced = invoices.filter((i) => i.lines.some((l) => l.sessionId === session.id)).at(-1);
  // Billed already: what the invoice says (day, time, price, modality, held or not) changes only through Rectificar.
  const locked = !!invoiced;
  const minDate = `${Number(todayIso().slice(0, 4)) - 1}-01-01`;
  const maxDate = report ? todayIso() : addDays(todayIso(), 366);

  const finish = (patch: Partial<Session>, text: string) => {
    change(session, patch, text);
    onClose();
  };
  const pay = (method: PaymentMethod | null) =>
    finish(noShow ? { payment: method } : { status: 'done', payment: method, noShowBillable: false }, method ? `${name}: cobrado ${euros(session.priceCents)} · ${paymentMethods.label(method)}` : `${name}: por cobrar`);
  // Her enabled methods in her order, the one already recorded even if now switched off, then Luego.
  const methods: (PaymentMethod | null)[] = [...paymentMethods.offer(session.payment).map((m) => m.id), null];
  const origin = originOf(session);
  const setOrigin = (next: string) => {
    if (next === origin) return;
    actions.updateSession(session.id, { origin: next });
    setSaved(true);
  };
  const charge = (on: boolean) => {
    change(session, chargeNoShow(on), on ? `${name}: se cobra igualmente` : `${name}: no se cobra`);
    setSaved(true);
  };
  const saveFields = () => {
    const patch: Partial<Session> = {};
    if (draft.date && draft.date !== opened.date && draft.date !== session.date && draft.date >= minDate && draft.date <= maxDate) patch.date = draft.date;
    if (draft.time && draft.time !== opened.time && draft.time !== session.time) patch.time = draft.time;
    if (priceCents !== null && draft.price !== opened.price && priceCents !== session.priceCents) patch.priceCents = priceCents;
    if (draft.note !== opened.note && draft.note.trim() !== (session.note ?? '')) patch.note = draft.note.trim() || undefined;
    if (Object.keys(patch).length === 0) return;
    actions.updateSession(session.id, patch);
    setSaved(true);
  };
  // Esc, the X and the backdrop all keep what she typed.
  const close = () => {
    saveFields();
    onClose();
  };
  const remove = () => {
    actions.deleteSession(session.id);
    toast(report ? 'Informe borrado' : 'Sesión borrada', () => actions.saveSession(session));
    onClose();
  };
  const nameLink = patient ? <Link to={`/pacientes/${patient.id}`} className="text-ink hover:underline">{name}</Link> : name;

  return (
    <Sheet labelledBy="sesion-t" onClose={close}>
      <SheetHeader
        id="sesion-t"
        title={report ? <>Informe · {nameLink}</> : nameLink}
        subtitle={
          report
            ? `${dayShort(session.date)} · ${euros(session.priceCents)}`
            : `${dayShort(session.date)} · ${session.time || 'sin hora'} · ${modalityLabel[session.modality]} · ${euros(session.priceCents)}`
        }
        onClose={close}
      />

      {!report && !registered && session.modality === 'online' && patient?.meetLink && (
        <a href={patient.meetLink} target="_blank" rel="noreferrer" className="flex h-12 items-center justify-center gap-2 rounded-xl border border-field font-semibold text-ink no-underline hover:bg-surface-2">
          <Icon name="video" />
          Entrar en Meet
        </a>
      )}

      {!report && (
        <div role="group" aria-label="Estado" className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            aria-pressed={picked && choice === 'done'}
            disabled={locked}
            onClick={() => {
              setChoice('done');
              setPicked(true);
            }}
            className={`flex h-14 items-center justify-center gap-2 rounded-xl text-base font-semibold ${picked && choice === 'done' ? 'bg-ok-fg text-surface' : 'border border-field text-ok-fg hover:bg-surface-2'}`}
          >
            {picked && choice === 'done' && <Icon name="check" />}
            Hecha
          </button>
          <button
            type="button"
            aria-pressed={choice === 'noShow'}
            disabled={locked}
            onClick={() => (session.status === 'noShow' ? setChoice('noShow') : finish({ status: 'noShow', payment: null, noShowBillable: false }, `${name}: no acude`))}
            className={`h-14 rounded-xl text-base font-semibold ${choice === 'noShow' ? 'border border-miss-fg bg-miss-bg text-miss-fg' : 'border border-field text-miss-fg hover:bg-surface-2'}`}
          >
            No acude
          </button>
        </div>
      )}

      {/* Once an invoice bills it, the charge can only change through Rectificar (the note below links it). */}
      {noShow && !invoiced && <Switch id="sesion-cobrar" label="Se cobra igualmente (no avisó a tiempo)" checked={session.noShowBillable === true} onChange={charge} />}

      {showCobro && (
        <div role="group" aria-labelledby="cobro-t" className="flex flex-col gap-2">
          <span id="cobro-t" className="text-[13px] font-semibold tracking-wider text-muted uppercase">
            Cobro
          </span>
          <div className="grid grid-cols-2 gap-2.5">
            {methods.map((m) => {
              const current = (session.status === 'done' || charged) && session.payment === m;
              const usual = !registered && m !== null && patient?.defaultPayment === m;
              const mark = current ? 'Actual' : usual ? 'Habitual' : '';
              return (
                <button
                  key={m ?? 'later'}
                  type="button"
                  onClick={() => pay(m)}
                  className={`flex h-14 flex-col items-center justify-center rounded-xl text-base font-semibold hover:bg-surface-2 ${
                    mark ? 'border-2 border-ok-fg' : m === null ? 'border border-dashed border-warn-fg' : 'border border-field'
                  } ${m === null ? 'text-warn-fg' : 'bg-page text-ink'}`}
                >
                  {m ? paymentMethods.label(m) : 'Luego'}
                  {mark && <span className="text-[11px] font-semibold text-muted">{mark}</span>}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1.5">
          <span className="text-sm text-ink-2">Fecha</span>
          <input type="date" required min={minDate} max={maxDate} disabled={locked} value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} onBlur={saveFields} className={`${inputClass} px-2`} />
        </label>
        {!report && (
          <label className="flex flex-col gap-1.5">
            <span className="text-sm text-ink-2">Hora</span>
            <input type="time" required step={300} disabled={locked} value={draft.time} onChange={(e) => setDraft({ ...draft, time: e.target.value })} onBlur={saveFields} className={`${inputClass} px-2`} />
          </label>
        )}
        <EurosField id="sesion-precio" label="Precio" disabled={locked} value={draft.price} onChange={(price) => setDraft({ ...draft, price })} onBlur={saveFields} error={priceCents === null ? 'Importe no válido' : undefined} />
        <label className={`flex flex-col gap-1.5 ${report ? 'col-span-2' : ''}`}>
          <span className="text-sm text-ink-2">Nota</span>
          <input value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} onBlur={saveFields} className={inputClass} />
        </label>
      </div>
      {!report && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <span className="text-sm text-ink-2">Modalidad</span>
            <Choices
              disabled={locked}
              label="Modalidad"
              value={session.modality}
              onChange={(modality) => {
                if (modality === session.modality) return;
                actions.updateSession(session.id, { modality });
                setSaved(true);
              }}
              options={(['online', 'inPerson'] as const).map((m) => ({ value: m, label: modalityLabel[m] }))}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-sm text-ink-2">Origen</span>
            <Choices label="Origen" value={origin} onChange={setOrigin} options={origins.offer(origin).map((o) => ({ value: o.id, label: o.label }))} />
          </div>
        </div>
      )}
      {invoiced && (
        <p className="rounded-control bg-surface-2 px-3 py-2 text-sm text-ink-2">
          Ya está en la factura {invoiced.number}: lo que cambies aquí no cambia esa factura.{' '}
          <Link to={`/facturas/${invoiced.number}/rectificar`} className="font-semibold text-accent-ink underline-offset-2 hover:underline">
            Rectificarla
          </Link>
        </p>
      )}
      {clash.length > 0 && (
        <p role="alert" className="rounded-control bg-warn-bg px-3 py-2 text-sm text-warn-fg">
          A esa hora ya está {clash.map((s) => nameOf(patients, s.patientId, discreet)).join(', ')}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <span aria-live="polite" className="text-sm text-muted">
          {saved && 'Guardado'}
        </span>
        <div className="flex flex-wrap items-center gap-2">
          {registered && !report && !locked && (
            <button type="button" onClick={() => finish({ status: 'upcoming', payment: null, noShowBillable: false }, `${name}: registro quitado`)} className="min-h-11 rounded-control px-3 text-sm text-ink-2 hover:bg-surface-2">
              Quitar registro
            </button>
          )}
          {locked ? null : confirmDelete ? (
            <span className="flex items-center gap-2" role="group" aria-label="Confirmar borrado">
              <span className="text-sm text-ink-2">¿Borrar?</span>
              <button type="button" onClick={remove} className="min-h-11 rounded-control bg-miss-bg px-3 text-sm font-semibold text-miss-fg">
                Borrar
              </button>
              <button type="button" onClick={() => setConfirmDelete(false)} className="min-h-11 rounded-control px-3 text-sm text-ink-2 hover:bg-surface-2">
                Cancelar
              </button>
            </span>
          ) : (
            <button type="button" onClick={() => setConfirmDelete(true)} className="min-h-11 rounded-control px-3 text-sm text-miss-fg hover:bg-surface-2">
              {report ? 'Borrar informe' : 'Borrar sesión'}
            </button>
          )}
        </div>
      </div>
    </Sheet>
  );
}
