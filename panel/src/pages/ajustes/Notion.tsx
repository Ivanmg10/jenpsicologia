import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import {
  type ImportResult,
  type NotionConfig,
  type NotionDataSource,
  type NotionMapping,
  type PatientField,
  type PatientStatus,
  patientColumnTypes,
  requiredPatientFields,
  requiredSessionFields,
  type SessionField,
  sessionColumnTypes,
} from '../../../supabase/functions/_shared/contract';
import { callFunction } from '../../connectors/client';
import { importLine, problem, reviewReason } from '../../connectors/messages';
import { columnsFor, methodFor, missingFields, paymentOptions, pickSources, proposeMapping, withNewMethods } from '../../connectors/notionMapping';
import { ConnectButton, ConnectionState, Disconnect, SyncStatus } from '../../connectors/parts';
import { refreshConnectors, useConnectReturn, useConnectors } from '../../connectors/status';
import { paymentMethodsOf } from '../../domain/labels';
import { patientStatuses, statusLabel } from '../../domain/patientStatus';
import { Icon } from '../../Icon';
import { PageTitle } from '../../PageTitle';
import { useData } from '../../store';
import { Button, useToast } from '../../ui';
import { BackToWizard } from '../bienvenida/Bienvenida';
import { BackLink, Group, SectionCard, SelectField, Warn } from './form';

/** Ajustes > Cobros with her Pagado option ready to add as a payment method. */
const addMethodLink = (option: string) => `/ajustes/cobros?nueva=${encodeURIComponent(option)}`;
const linkClass = 'inline-flex min-h-11 items-center text-sm font-semibold';

const patientLabels: Record<PatientField, string> = {
  name: 'Nombre',
  status: 'Estado',
  number: 'Número',
  since: 'Primera sesión',
  price: 'Precio',
  dni: 'DNI',
  phone: 'Teléfono',
  address: 'Dirección',
};
const sessionLabels: Record<SessionField, string> = {
  modality: 'Online o presencial',
  date: 'Fecha',
  patient: 'Paciente',
  price: 'Precio',
  payment: 'Forma de pago',
  note: 'Nota',
  noShow: 'No acude',
};

/** Ajustes > Conexiones > Notion: connect, choose her two databases and their columns, import once, then Panel → Notion. */
export function Notion() {
  useConnectReturn('notion');
  const { available, notion } = useConnectors();
  const connected = !!notion && !notion.broken;
  const imported = !!notion?.config.importedAt;
  return (
    <>
      <div className="flex flex-col gap-1">
        <BackToWizard step="pacientes">
          <BackLink to="/ajustes/conexiones">Ajustes · Conexiones</BackLink>
        </BackToWizard>
        <PageTitle title="Notion" />
      </div>

      <SectionCard id="notion-conexion" title="Conexión">
        <div className="-mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
          <ConnectionState status={notion} available={available} />
          {notion?.account && <span className="text-sm text-ink-2">{notion.account}</span>}
        </div>
        {!notion && <p className="text-ink-2">En Notion marcas tus bases Pacientes y Sesiones Mensuales.</p>}
        {imported && notion && (
          <div className="flex flex-col gap-1">
            <span className="font-semibold text-ink">Panel → Notion</span>
            <span className="text-sm text-ink-2">Cada cambio en el panel se copia en Notion.</span>
            <SyncStatus status={notion} />
          </div>
        )}
        <div className="flex flex-wrap items-center gap-3 border-t border-line-soft pt-5">
          {connected ? <Disconnect provider="notion" name="Notion" /> : <ConnectButton provider="notion" again={!!notion?.broken} disabled={!available} />}
        </div>
      </SectionCard>

      {connected && notion && <ImportCard config={notion.config} />}
    </>
  );
}

function ImportCard({ config }: { config: NotionConfig }) {
  const toast = useToast();
  // Her payment methods, built-ins and her own, as the Pagado options map to them.
  const methods = useData((d) => paymentMethodsOf(d.settings));
  const [sources, setSources] = useState<NotionDataSource[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [draft, setDraft] = useState<NotionMapping | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const imported = !!config.importedAt;

  const load = () => {
    setLoadError(null);
    callFunction<NotionDataSource[]>('notion-databases').then(
      (found) => {
        setSources(found);
        const { patients, sessions } = pickSources(found);
        setDraft((d) => d ?? (config.mapping ? withNewMethods(config.mapping, found, methods) : proposeMapping(patients, sessions, methods, Intl.DateTimeFormat().resolvedOptions().timeZone)));
      },
      (error) => setLoadError(problem(error)),
    );
  };
  useEffect(load, []);

  if (loadError) {
    return (
      <SectionCard id="notion-importar" title="Importar">
        <Warn>{loadError}</Warn>
        <div className="self-start">
          <Button onClick={load}>Reintentar</Button>
        </div>
      </SectionCard>
    );
  }
  if (!sources || !draft) {
    return (
      <SectionCard id="notion-importar" title="Importar">
        <p className="text-ink-2">Leyendo tus bases…</p>
      </SectionCard>
    );
  }
  if (sources.length === 0) {
    return (
      <SectionCard id="notion-importar" title="Importar">
        <p className="text-ink-2">Notion no ha compartido ninguna base. Conecta otra vez y marca Pacientes y Sesiones Mensuales.</p>
        <div className="self-start">
          <ConnectButton provider="notion" again disabled={false} />
        </div>
      </SectionCard>
    );
  }

  const byId = (id: string) => sources.find((s) => s.id === id);
  const patientsSource = byId(draft.patients.dataSourceId);
  const sessionsSource = byId(draft.sessions.dataSourceId);
  const missing = missingFields(draft);
  const blocked = !patientsSource || !sessionsSource || missing.patients.length > 0 || missing.sessions.length > 0;
  const fresh = (patients: NotionDataSource | undefined, sessions: NotionDataSource | undefined) => proposeMapping(patients, sessions, methods, draft.timeZone);
  const statusOptions = patientsSource?.properties.find((p) => p.id === draft.patients.columns.status?.id)?.options ?? [];
  const pagado = paymentOptions(draft, sources);
  // Options for review that none of her methods is called: she can add them in Cobros.
  const notHers = pagado.filter((option) => !(option in draft.sessions.paymentValues) && !methodFor(option, methods));

  const run = () => {
    setBusy(true);
    callFunction<ImportResult>('notion-import', { mapping: draft })
      .then((r) => {
        setResult(r);
        toast(importLine({ ...r, review: r.review.length }));
        return refreshConnectors();
      })
      .catch((error) => toast(problem(error)))
      .finally(() => setBusy(false));
  };

  const last = result ? { ...result, review: result.review.length } : config.result;
  return (
    <SectionCard id="notion-importar" title={imported ? 'Importación' : 'Importar'}>
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField id="notion-pacientes" label="Pacientes" value={draft.patients.dataSourceId} onChange={(id) => setDraft({ ...draft, patients: fresh(byId(id), sessionsSource).patients })}>
          <option value="">Elige una base</option>
          {sources.map((s) => (
            <option key={s.id} value={s.id}>
              {s.title || 'Sin título'}
            </option>
          ))}
        </SelectField>
        <SelectField id="notion-sesiones" label="Sesiones" value={draft.sessions.dataSourceId} onChange={(id) => setDraft({ ...draft, sessions: fresh(patientsSource, byId(id)).sessions })}>
          <option value="">Elige una base</option>
          {sources.map((s) => (
            <option key={s.id} value={s.id}>
              {s.title || 'Sin título'}
            </option>
          ))}
        </SelectField>
      </div>

      <details open={!imported} className="group">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 font-semibold text-ink [&::-webkit-details-marker]:hidden">
          <span className="transition-transform group-open:rotate-90">
            <Icon name="chevron" />
          </span>
          Columnas
        </summary>
        <div className="flex flex-col gap-6 pt-4">
          <Group title="Pacientes">
            <div className="grid gap-4 sm:grid-cols-2">
              {(Object.keys(patientLabels) as PatientField[]).map((field) => (
                <ColumnSelect
                  key={field}
                  id={`np-${field}`}
                  label={patientLabels[field]}
                  source={patientsSource}
                  types={patientColumnTypes[field]}
                  required={requiredPatientFields.includes(field)}
                  value={draft.patients.columns[field]?.id ?? ''}
                  onChange={(column) => setDraft({ ...draft, patients: { ...draft.patients, columns: { ...draft.patients.columns, [field]: column } } })}
                />
              ))}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {statusOptions.map((option) => (
                <SelectField
                  key={option}
                  id={`np-estado-${option}`}
                  label={`Estado «${option}»`}
                  value={draft.patients.statusValues[option] ?? 'active'}
                  onChange={(v) => setDraft({ ...draft, patients: { ...draft.patients, statusValues: { ...draft.patients.statusValues, [option]: v as PatientStatus } } })}
                >
                  {patientStatuses.map((status) => (
                    <option key={status} value={status}>
                      {statusLabel[status]}
                    </option>
                  ))}
                </SelectField>
              ))}
            </div>
          </Group>
          <Group title="Sesiones">
            <div className="grid gap-4 sm:grid-cols-2">
              {(Object.keys(sessionLabels) as SessionField[]).map((field) => (
                <ColumnSelect
                  key={field}
                  id={`ns-${field}`}
                  label={sessionLabels[field]}
                  source={sessionsSource}
                  types={sessionColumnTypes[field]}
                  required={requiredSessionFields.includes(field)}
                  value={draft.sessions.columns[field]?.id ?? ''}
                  onChange={(column) => setDraft({ ...draft, sessions: { ...draft.sessions, columns: { ...draft.sessions.columns, [field]: column } } })}
                />
              ))}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {pagado.map((option) => (
                <SelectField
                  key={option}
                  id={`ns-pago-${option}`}
                  label={`Pagado «${option}»`}
                  value={option in draft.sessions.paymentValues ? (draft.sessions.paymentValues[option] ?? 'unpaid') : ''}
                  onChange={(v) => {
                    const values = { ...draft.sessions.paymentValues };
                    if (v === '') delete values[option];
                    else values[option] = v === 'unpaid' ? null : v;
                    setDraft({ ...draft, sessions: { ...draft.sessions, paymentValues: values } });
                  }}
                >
                  <option value="">Para revisar</option>
                  <option value="unpaid">Sin cobrar</option>
                  {methods.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.enabled ? m.label : `${m.label} (desactivada)`}
                    </option>
                  ))}
                </SelectField>
              ))}
            </div>
            {notHers.length > 0 && (
              <ul className="flex flex-col">
                {notHers.map((option) => (
                  <li key={option} className="flex flex-wrap items-center gap-x-4 text-sm text-ink-2">
                    <span>«{option}» no está en tus formas de pago: esas sesiones quedan para revisar.</span>
                    <Link to={addMethodLink(option)} className={linkClass}>
                      Añadir en Ajustes › Cobros
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Group>
        </div>
      </details>

      {(missing.patients.length > 0 || missing.sessions.length > 0) && (
        <Warn>Falta: {[...missing.patients.map((f) => patientLabels[f]), ...missing.sessions.map((f) => sessionLabels[f])].join(', ')}</Warn>
      )}

      <div className="flex flex-wrap items-center gap-3 border-t border-line-soft pt-5">
        <Button variant={imported ? 'outline' : 'primary'} disabled={blocked || busy} onClick={run}>
          {busy ? 'Importando…' : imported ? 'Importar de nuevo' : 'Importar'}
        </Button>
        {last && (
          <span aria-live="polite" className="text-sm text-ink-2 tabular-nums">
            {importLine(last)}
          </span>
        )}
      </div>

      {result && result.review.length > 0 && (
        <Group title="Para revisar">
          <ul className="-mt-1 flex flex-col">
            {result.review.map((r, i) => (
              <li key={i} className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line-soft py-2.5">
                <span className="min-w-40 flex-1 text-ink">{r.title || 'Sin título'}</span>
                <span className="text-sm text-ink-2">{r.payment ? `«${r.payment}» no está en tus formas de pago` : reviewReason[r.reason]}</span>
                {r.payment && (
                  <Link to={addMethodLink(r.payment)} className={linkClass}>
                    Añadir en Cobros
                  </Link>
                )}
                {r.url && (
                  <a href={r.url} target="_blank" rel="noreferrer" className={linkClass}>
                    Abrir en Notion
                  </a>
                )}
              </li>
            ))}
          </ul>
        </Group>
      )}
    </SectionCard>
  );
}

function ColumnSelect({ id, label, source, types, required, value, onChange }: {
  id: string;
  label: string;
  source: NotionDataSource | undefined;
  types: string[];
  required: boolean;
  value: string;
  onChange: (column: { id: string; name: string; type: string } | undefined) => void;
}) {
  const columns = columnsFor(source, types);
  return (
    <SelectField
      id={id}
      label={label}
      value={value}
      onChange={(v) => {
        const found = columns.find((c) => c.id === v);
        onChange(found && { id: found.id, name: found.name, type: found.type });
      }}
    >
      <option value="">{required ? 'Elige una columna' : 'No importar'}</option>
      {columns.map((c) => (
        <option key={c.id} value={c.id}>
          {c.name}
        </option>
      ))}
    </SelectField>
  );
}
