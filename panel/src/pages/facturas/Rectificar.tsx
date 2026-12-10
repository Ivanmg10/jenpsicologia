import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { downloadInvoicePdf } from '../../documents';
import { amountDue, retentionOf } from '../../domain/clinic';
import { spanishDniIsValid } from '../../domain/dni';
import { idProblem } from '../../domain/idDocument';
import { buildRectification, correctionOf, rectifyCauses, rectifyProblems, type RectifyCause, type RectifyEdits } from '../../domain/rectify';
import type { Invoice } from '../../domain/types';
import { madridDate } from '../../domain/verifactu';
import { dateShort, euros, percentNumber } from '../../format';
import { Icon } from '../../Icon';
import { PageTitle } from '../../PageTitle';
import { actions, useData } from '../../store';
import { Button, Card, Field, LinkButton, useToast } from '../../ui';
import { EurosField } from '../sesiones/parts';
import { IdFields, type IdValue } from '../pacientes/IdFields';
import { eurosField, parseEuros } from '../sesiones/schedule';
import { PercentField } from '../ajustes/form';
import { useDownload } from './useDownload';

interface LineDraft {
  key: string;
  description: string;
  quantity: string;
  price: string;
  /** Kept from the original line, so its sessions stay linked to the invoice and a clinic line to its type. */
  date?: string;
  sessionId?: string;
  clinicLine?: string;
}

const draftLines = (invoice: Invoice): LineDraft[] =>
  invoice.lines.map((l, i) => ({ key: String(i), description: l.description, quantity: String(l.quantity), price: eurosField(l.unitCents), date: l.date, sessionId: l.sessionId, clinicLine: l.clinicLine }));

const quantityOf = (text: string) => (/^\d+$/.test(text.trim()) ? Number(text) : NaN);

/** /facturas/:id/rectificar (the id is the invoice number): correct an issued invoice with one that replaces it. */
export function Rectificar() {
  const { id } = useParams();
  const invoices = useData((d) => d.invoices);
  const invoice = invoices.find((i) => i.number === id);
  if (!invoice) {
    return (
      <>
        <PageTitle title="Factura no encontrada" />
        <Link to="/facturas">Volver a Facturas</Link>
      </>
    );
  }
  return <RectifyForm key={invoice.number} invoice={invoice} />;
}

function RectifyForm({ invoice }: { invoice: Invoice }) {
  const invoices = useData((d) => d.invoices);
  const settings = useData((d) => d.settings);
  const toast = useToast();
  const [name, setName] = useState(invoice.billTo.name);
  // A patient's document may be a DNI or NIE or a foreign one; the clinic's is a NIF.
  const [id, setId] = useState<IdValue>({ kind: invoice.billTo.foreignId?.type ?? 'dni', number: invoice.billTo.taxId, country: invoice.billTo.foreignId?.country ?? '' });
  const foreignId = id.kind === 'dni' ? undefined : { type: id.kind, country: id.country };
  const [place, setPlace] = useState({ address: invoice.billTo.address ?? '', postalCode: invoice.billTo.postalCode ?? '', city: invoice.billTo.city ?? '', province: invoice.billTo.province ?? '' });
  const [lines, setLines] = useState(() => draftLines(invoice));
  // The clinic's IRPF rate, which a correction may change alone (15% where it should have been 7%).
  const [rate, setRate] = useState(invoice.retention?.percent ?? 0);
  const [cause, setCause] = useState<RectifyCause | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [issued, setIssued] = useState<Invoice | null>(null);
  const replaced = correctionOf(invoices, invoice);
  if (issued) return <Done issued={issued} original={invoice} />;

  const edits: RectifyEdits = {
    billTo: { name, taxId: id.number, ...(foreignId && { foreignId }), ...place },
    lines: lines.map((l) => {
      const quantity = quantityOf(l.quantity);
      const unitCents = parseEuros(l.price) ?? NaN;
      return {
        description: l.description,
        quantity,
        unitCents,
        amountCents: quantity * unitCents,
        ...(l.date && { date: l.date }),
        ...(l.sessionId && { sessionId: l.sessionId }),
        ...(l.clinicLine && { clinicLine: l.clinicLine }),
      };
    }),
    retentionPercent: rate,
  };
  // Her date in Madrid, as the store checks it: a rectificativa carries the day it is issued.
  const today = madridDate(new Date());
  const problems = rectifyProblems(invoice, edits, invoices, settings, today);
  // The number it will take; the cause changes only its type, so any one previews it.
  const preview = problems.length ? null : buildRectification(invoice, edits, cause ?? 'data', invoices, settings, today);
  const total = edits.lines.reduce((sum, l) => sum + (Number.isFinite(l.amountCents) ? l.amountCents : 0), 0);
  const retention = retentionOf(total, rate);
  const setLine = (key: string, patch: Partial<LineDraft>) => setLines(lines.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const issue = async () => {
    if (!cause || !preview) return;
    setBusy(true);
    try {
      const [done] = await actions.issueInvoices([buildRectification(invoice, edits, cause, invoices, settings, madridDate(new Date()))]);
      setIssued(done);
    } catch (error) {
      toast(error instanceof Error ? error.message : 'No se ha podido emitir.');
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  };

  return (
    <>
      <Link to={`/facturas?mes=${invoice.month}`} className="-mb-3 inline-flex min-h-11 items-center gap-1 self-start text-sm font-semibold">
        <Icon name="back" />
        Facturas
      </Link>
      <PageTitle title={`Rectificar ${invoice.number}`} />
      <p className="-mt-3 text-sm text-ink-2 tabular-nums">
        {dateShort(invoice.date)} · {euros(invoice.totalCents)} · se queda guardada
      </p>
      {replaced ? (
        <Card>
          <p className="flex flex-wrap items-center gap-3 p-6">
            Ya la rectifica la {replaced.number}.
            <LinkButton to={`/facturas/${encodeURIComponent(replaced.number)}/rectificar`}>Rectificar la {replaced.number}</LinkButton>
          </p>
        </Card>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[3fr_2fr]">
          <div className="flex flex-col gap-6">
            <Card title="A nombre de">
              <div className="grid gap-4 px-6 pb-6 sm:grid-cols-2">
                <Field id="rect-nombre" label="Nombre" value={name} onChange={(e) => setName(e.target.value)} />
                {invoice.kind === 'clinic' ? (
                  <Field
                    id="rect-dni"
                    label="NIF"
                    value={id.number}
                    onChange={(e) => setId({ ...id, number: e.target.value })}
                    hint={id.number.trim() && !spanishDniIsValid(id.number) ? <span className="font-semibold text-warn-fg">Revisa la letra</span> : undefined}
                  />
                ) : (
                  <div className="sm:col-span-2">
                    <IdFields id={(n) => `rect-${n}`} value={id} error={id.number.trim() ? (idProblem(id.number, foreignId) ?? undefined) : undefined} onChange={setId} />
                  </div>
                )}
                <div className="sm:col-span-2">
                  <Field id="rect-direccion" label="Dirección" value={place.address} onChange={(e) => setPlace({ ...place, address: e.target.value })} />
                </div>
                <Field id="rect-cp" label="Código postal" inputMode="numeric" value={place.postalCode} onChange={(e) => setPlace({ ...place, postalCode: e.target.value })} />
                <Field id="rect-ciudad" label="Ciudad" value={place.city} onChange={(e) => setPlace({ ...place, city: e.target.value })} />
                <Field id="rect-provincia" label="Provincia" value={place.province} onChange={(e) => setPlace({ ...place, province: e.target.value })} />
              </div>
            </Card>
            <Card title="Líneas">
              <ul className="flex flex-col px-6">
                {lines.map((l, i) => (
                  <li key={l.key} className="grid grid-cols-[1fr_auto] items-end gap-3 border-t border-line-soft py-3 first:border-t-0 sm:grid-cols-[1fr_5rem_8rem_auto]">
                    <div className="col-span-2 sm:col-span-1">
                      <Field id={`rect-linea-${l.key}`} label={`Concepto${l.date ? ` · ${dateShort(l.date)}` : ''}`} value={l.description} onChange={(e) => setLine(l.key, { description: e.target.value })} />
                    </div>
                    <div className="grid grid-cols-2 gap-3 sm:contents">
                      <Field id={`rect-cant-${l.key}`} label="Cantidad" inputMode="numeric" value={l.quantity} onChange={(e) => setLine(l.key, { quantity: e.target.value })} />
                      <EurosField id={`rect-precio-${l.key}`} label="Precio" value={l.price} onChange={(price) => setLine(l.key, { price })} error={parseEuros(l.price) === null ? 'Importe no válido' : undefined} />
                    </div>
                    <button
                      type="button"
                      aria-label={`Quitar línea ${i + 1}`}
                      onClick={() => setLines(lines.filter((x) => x.key !== l.key))}
                      className="grid size-11 place-items-center self-end rounded-control text-ink-2 hover:bg-surface-2 hover:text-ink"
                    >
                      <Icon name="x" />
                    </button>
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap items-end justify-between gap-3 px-6 pt-2 pb-5">
                <Button variant="ghost" onClick={() => setLines([...lines, { key: `n${Date.now()}`, description: invoice.lines[0]?.description ?? '', quantity: '1', price: '' }])}>
                  <Icon name="plus" />
                  Línea
                </Button>
                {invoice.kind === 'clinic' && (
                  <div className="w-36">
                    <PercentField id="rect-retencion" label="Retención IRPF" value={rate} onChange={setRate} />
                  </div>
                )}
                <span className="flex flex-col items-end font-semibold tabular-nums">
                  {retention ? 'Importe total factura' : 'Total'} {euros(total)}
                  {retention && (
                    <span className="text-sm font-normal text-ink-2">
                      Retención {percentNumber(retention.percent)} % · a pagar {euros(amountDue({ totalCents: total, retention }))}
                    </span>
                  )}
                </span>
              </div>
            </Card>
          </div>

          <Card title="¿Por qué la corriges?">
            <div role="radiogroup" aria-label="Motivo" className="flex flex-col gap-2 px-6">
              {rectifyCauses.map((c) => (
                <label key={c.cause} className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-control border px-3 py-2 ${cause === c.cause ? 'border-accent-ink bg-surface-2' : 'border-field hover:bg-surface-2'}`}>
                  <input type="radio" name="motivo" value={c.cause} checked={cause === c.cause} onChange={() => setCause(c.cause)} className="size-5 accent-accent" />
                  <span>{c.label}</span>
                </label>
              ))}
            </div>
            <p className="px-6 pt-3 text-sm text-muted">Si no te la pagan, la factura sigue siendo válida: no se rectifica.</p>
            <div aria-live="polite" className="flex flex-col gap-3 px-6 pt-5 pb-6">
              {problems.length > 0 && <p className="rounded-control bg-warn-bg px-3 py-2 text-sm font-semibold text-warn-fg">{problems[0]}</p>}
              {preview && (
                <p className="text-ink-2">
                  Se emite la <strong className="text-ink tabular-nums">{preview.number}</strong>, con fecha de hoy, y sustituye a la {invoice.number}.
                </p>
              )}
              {confirming ? (
                <span role="group" aria-label="Confirmar" className="flex flex-wrap items-center gap-2">
                  <span className="text-sm text-ink">No se puede deshacer.</span>
                  <Button variant="primary" autoFocus disabled={busy} onClick={issue}>
                    {busy ? 'Emitiendo…' : `Emitir ${preview?.number ?? ''}`}
                  </Button>
                  <Button variant="ghost" onClick={() => setConfirming(false)}>
                    Cancelar
                  </Button>
                </span>
              ) : (
                <Button variant="primary" disabled={!preview || !cause} onClick={() => setConfirming(true)} className="self-start">
                  Emitir rectificativa
                </Button>
              )}
            </div>
          </Card>
        </div>
      )}
    </>
  );
}

function Done({ issued, original }: { issued: Invoice; original: Invoice }) {
  const { busy, run } = useDownload();
  return (
    <section aria-labelledby="rect-ok" className="flex flex-col items-center gap-3 rounded-card border border-line bg-surface px-6 py-10 text-center shadow-card">
      <span aria-hidden="true" className="grid size-14 place-items-center rounded-full bg-ok-bg text-ok-fg">
        <Icon name="check" size={28} />
      </span>
      <h1 id="rect-ok" className="font-serif text-[28px] font-medium">
        Rectificativa {issued.number} emitida
      </h1>
      <span className="text-sm text-ink-2 tabular-nums">
        Sustituye a la {original.number} · {euros(issued.totalCents)}
      </span>
      <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-3 pt-2">
        <Button variant="primary" disabled={busy !== null} onClick={() => run(issued.number, () => downloadInvoicePdf(issued))}>
          <Icon name="download" />
          {busy ? 'Preparando…' : 'Descargar PDF'}
        </Button>
        <Link to={`/facturas?mes=${issued.month}`} className="inline-flex min-h-11 items-center font-semibold">
          Ver facturas
        </Link>
      </div>
    </section>
  );
}
