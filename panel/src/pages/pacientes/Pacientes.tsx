import { Fragment, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { isCurrent, patientStatuses, statusLabel } from '../../domain/patientStatus';
import type { Patient } from '../../domain/types';
import { displayName, euros, todayIso } from '../../format';
import { Icon } from '../../Icon';
import { PageTitle } from '../../PageTitle';
import { actions, newId, useData } from '../../store';
import { Button, Chip, LinkButton, useToast } from '../../ui';
import { BackToWizard } from '../bienvenida/Bienvenida';
import { Choices, inputClass, ModalityChip, Sheet, SheetHeader } from '../sesiones/parts';
import { PatientFields } from './PatientFields';
import { applyDraft, documentName, draftErrors, isArchived, matchesPatient, missingDni, newPatientDraft, nextPatientNumber, sortPatients, statsByPatient, type PatientOrder } from './patients';
import { RemovePatient } from './RemovePatient';

type Filter = 'activos' | 'seguimiento' | 'fin' | 'todos' | 'archivados' | 'sindocumento';
const filters: Filter[] = ['activos', 'seguimiento', 'fin', 'todos', 'archivados', 'sindocumento'];
const orders: PatientOrder[] = ['nombre', 'recientes', 'antiguos'];
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const nobody: Record<Filter, string> = {
  activos: 'Ningún paciente activo',
  seguimiento: 'Ningún paciente en Seguimiento',
  fin: 'Ningún paciente en Fin de tratamiento',
  todos: 'Ningún paciente',
  archivados: 'Ningún paciente archivado',
  sindocumento: 'Todos tienen su documento',
};
/** What an empty list says: which list is empty, and what she searched for. */
const noneText = (filter: Filter, query: string) => (query.trim() ? `${nobody[filter]} coincide con «${query.trim()}»` : nobody[filter]);

export function Pacientes() {
  const patients = useData((d) => d.patients);
  const sessions = useData((d) => d.sessions);
  const discreet = useData((d) => d.ui.discreet);
  const [params, setParams] = useSearchParams();
  const filter = filters.find((f) => f === params.get('filtro')) ?? 'activos';
  const order = orders.find((o) => o === params.get('orden')) ?? 'nombre';
  // Each control writes its own key and keeps the others.
  const setParam = (key: 'filtro' | 'orden', value: string) => {
    const next = new URLSearchParams(params);
    next.set(key, value);
    setParams(next, { replace: true });
  };
  const [query, setQuery] = useState('');
  // Bienvenida's Añadir pacientes opens the form at once (?nuevo).
  const [adding, setAdding] = useState(() => params.has('nuevo'));
  const closeNew = () => {
    setAdding(false);
    if (!params.has('nuevo')) return;
    const next = new URLSearchParams(params);
    next.delete('nuevo');
    setParams(next, { replace: true });
  };
  // The row whose menu (estado, eliminar, archivar or recuperar) is open.
  const [menu, setMenu] = useState<string | null>(null);

  const stats = useMemo(() => statsByPatient(sessions, todayIso().slice(0, 7)), [sessions]);
  // Archived patients leave every list but their own.
  const listed = patients.filter((p) => !isArchived(p));
  const archived = patients.filter(isArchived);
  const active = listed.filter((p) => p.status === 'active');
  const followUp = listed.filter((p) => p.status === 'followUp');
  const ended = listed.filter((p) => p.status === 'ended');
  // Current patients whose invoice would lack the payer's document: the ones Hoy counts.
  const withoutDocument = patients.filter((p) => isCurrent(p) && missingDni(p));
  const byFilter: Record<Filter, Patient[]> = { activos: active, seguimiento: followUp, fin: ended, todos: listed, archivados: archived, sindocumento: withoutDocument };
  const shown = sortPatients(byFilter[filter].filter((p) => matchesPatient(p, query)), order, sessions);

  const flags = (p: Patient) => (
    <>
      {missingDni(p) && <Chip tone="warn">Falta {documentName([p])}</Chip>}
      {p.tutor && <Chip>Menor</Chip>}
      {p.status !== 'active' && <Chip>{statusLabel[p.status]}</Chip>}
    </>
  );

  if (patients.length === 0) {
    return (
      <>
        <BackToWizard step="pacientes" />
        <PageTitle title="Pacientes" />
        <section aria-labelledby="pac-vacio" className="flex flex-col items-center gap-4 rounded-card border border-line bg-surface px-6 py-12 text-center shadow-card">
          <h2 id="pac-vacio" className="font-serif text-[22px] leading-tight font-medium text-ink">
            Aún no tienes pacientes
          </h2>
          <p className="max-w-md text-ink-2">Añade el primero, o tráelos de Notion si ya los tienes allí.</p>
          <div className="flex flex-wrap justify-center gap-3">
            <Button variant="primary" onClick={() => setAdding(true)}>
              <Icon name="plus" />
              Nuevo paciente
            </Button>
            <LinkButton to="/ajustes/conexiones/notion">Importar de Notion</LinkButton>
          </div>
        </section>
        {adding && <NewPatient onClose={closeNew} />}
      </>
    );
  }

  return (
    <>
      <BackToWizard step="pacientes" />
      <PageTitle title="Pacientes" />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <label className="relative w-full sm:w-72">
            <span className="sr-only">Buscar paciente</span>
            <span className="absolute top-1/2 left-3 -translate-y-1/2 text-muted">
              <Icon name="search" />
            </span>
            <input type="search" placeholder="Buscar" value={query} onChange={(e) => setQuery(e.target.value)} className={`${inputClass} pl-10`} />
          </label>
          <Choices
            label="Filtro"
            value={filter}
            onChange={(filtro) => setParam('filtro', filtro)}
            options={[
              { value: 'activos', label: `Activos · ${active.length}` },
              { value: 'seguimiento', label: `Seguimiento · ${followUp.length}` },
              { value: 'fin', label: `Fin de tratamiento · ${ended.length}` },
              { value: 'todos', label: `Todos · ${listed.length}` },
              ...(archived.length || filter === 'archivados' ? [{ value: 'archivados' as const, label: `Archivados · ${archived.length}` }] : []),
              ...(withoutDocument.length || filter === 'sindocumento' ? [{ value: 'sindocumento' as const, label: `Sin documento · ${withoutDocument.length}` }] : []),
            ]}
          />
        </div>
        <Button onClick={() => setAdding(true)}>
          <Icon name="plus" />
          Nuevo paciente
        </Button>
      </div>
      <div className="-mt-2 flex flex-wrap items-center gap-2">
        <span aria-hidden="true" className="text-sm text-ink-2">Ordenar por</span>
        <Choices
          label="Ordenar por"
          value={order === 'nombre' ? 'nombre' : 'llegada'}
          onChange={(by) => setParam('orden', by === 'nombre' ? 'nombre' : 'recientes')}
          options={[
            { value: 'nombre', label: 'Nombre' },
            { value: 'llegada', label: 'Llegada' },
          ]}
        />
        {order !== 'nombre' && (
          <button
            type="button"
            aria-label={order === 'recientes' ? 'Más recientes primero: cambiar a más antiguos' : 'Más antiguos primero: cambiar a más recientes'}
            onClick={() => setParam('orden', order === 'recientes' ? 'antiguos' : 'recientes')}
            className="inline-flex min-h-11 items-center gap-1 rounded-full px-3 text-sm font-semibold text-ink-2 hover:bg-surface-2 hover:text-ink sm:min-h-9"
          >
            <Icon name={order === 'recientes' ? 'down' : 'up'} size={16} />
            {order === 'recientes' ? 'Más recientes' : 'Más antiguos'}
          </button>
        )}
      </div>

      <section aria-label="Lista de pacientes" className="overflow-hidden rounded-card border border-line bg-surface shadow-card">
        {shown.length === 0 ? (
          <p className="px-6 py-8 text-center text-ink-2">{noneText(filter, query)}</p>
        ) : (
          <>
          <div className="hidden overflow-x-auto sm:block">
            <table className="w-full min-w-[760px] border-collapse text-left">
              <thead className="text-xs font-semibold tracking-wider text-muted uppercase">
                <tr className="border-b border-line">
                  <th scope="col" className="py-3 pr-3 pl-6 font-semibold">Nombre</th>
                  <th scope="col" className="px-3 font-semibold">Modalidad</th>
                  <th scope="col" className="px-3 text-right font-semibold">Precio</th>
                  <th scope="col" className="px-3 font-semibold">Este mes</th>
                  <th scope="col" className="px-3 text-right font-semibold">Pendiente</th>
                  <th scope="col" className="py-3 pr-6 pl-3 font-semibold"><span className="sr-only">Ficha</span></th>
                </tr>
              </thead>
              <tbody>
                {shown.map((p) => {
                  const st = stats.get(p.id);
                  const name = displayName(p, discreet);
                  return (
                    <Fragment key={p.id}>
                    <tr className="border-b border-line-soft last:border-b-0 hover:bg-surface-2">
                      <td className="py-2.5 pr-3 pl-6">
                        <span className="flex flex-wrap items-center gap-2">
                          <Link to={`/pacientes/${p.id}`} title={name} className="max-w-[18rem] truncate font-semibold text-ink hover:underline">{name}</Link>
                          {flags(p)}
                        </span>
                      </td>
                      <td className="px-3"><ModalityChip modality={p.modality} /></td>
                      <td className="px-3 text-right tabular-nums">{euros(p.priceCents)}</td>
                      <td className={`px-3 tabular-nums ${st?.month ? '' : 'text-muted'}`}>{st?.month ? plural(st.month, 'sesión', 'sesiones') : '-'}</td>
                      <td className={`px-3 text-right tabular-nums ${st?.pendingCents ? 'font-semibold text-warn-fg' : 'text-muted'}`}>{st?.pendingCents ? euros(st.pendingCents) : '-'}</td>
                      <td className="py-1.5 pr-6 pl-3 text-right whitespace-nowrap">
                        <RowMenuButton name={name} open={menu === p.id} onToggle={() => setMenu(menu === p.id ? null : p.id)} />
                        <Link to={`/pacientes/${p.id}`} aria-label={`Abrir ficha de ${name}`} className="inline-grid size-9 place-items-center rounded-control text-ink-2 hover:bg-surface-2 hover:text-ink">
                          <Icon name="chevron" />
                        </Link>
                      </td>
                    </tr>
                    {menu === p.id && (
                      <tr className="border-b border-line-soft bg-surface-2">
                        <td colSpan={6} className="px-6 py-2">
                          <RowMenu patient={p} name={name} onDone={() => setMenu(null)} />
                        </td>
                      </tr>
                    )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="flex flex-col sm:hidden">
            {shown.map((p) => {
              const st = stats.get(p.id);
              const name = displayName(p, discreet);
              return (
                <div key={p.id} className="border-b border-line-soft last:border-b-0">
                <div className="flex items-center">
                <Link to={`/pacientes/${p.id}`} className="flex min-h-16 min-w-0 flex-1 items-center gap-3 py-3 pl-4 text-ink hover:bg-surface-2">
                  <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <span className="font-semibold">{name}</span>
                    <span className="flex flex-wrap items-center gap-1.5 text-[13px] text-ink-2">
                      <ModalityChip modality={p.modality} />
                      <span className="tabular-nums">{euros(p.priceCents)}</span>
                      {!!st?.month && <span>{plural(st.month, 'sesión', 'sesiones')}</span>}
                      {!!st?.pendingCents && <span className="font-semibold text-warn-fg">{euros(st.pendingCents)} pendiente</span>}
                      {flags(p)}
                    </span>
                  </span>
                  <span className="text-muted"><Icon name="chevron" /></span>
                </Link>
                <span className="px-2">
                  <RowMenuButton name={name} open={menu === p.id} onToggle={() => setMenu(menu === p.id ? null : p.id)} />
                </span>
                </div>
                {menu === p.id && (
                  <div className="bg-surface-2 px-4 py-2">
                    <RowMenu patient={p} name={name} onDone={() => setMenu(null)} />
                  </div>
                )}
                </div>
              );
            })}
          </div>
          </>
        )}
      </section>
      {adding && <NewPatient onClose={closeNew} />}
    </>
  );
}

/** A row's actions: its Estado in one tap (Deshacer puts it back), then eliminar, archivar or recuperar. */
function RowMenu({ patient, name, onDone }: { patient: Patient; name: string; onDone: () => void }) {
  const toast = useToast();
  const setStatus = (status: Patient['status']) => {
    if (status === patient.status) return;
    actions.savePatient({ ...patient, status });
    toast(`${name}: ${statusLabel[status].toLowerCase()}`, () => actions.savePatient(patient));
    onDone();
  };
  return (
    <span className="flex flex-wrap items-center gap-x-6 gap-y-2">
      <Choices label={`Estado de ${name}`} value={patient.status} onChange={setStatus} options={patientStatuses.map((value) => ({ value, label: statusLabel[value] }))} />
      <RemovePatient patient={patient} onDone={(outcome) => outcome !== 'cancelled' && onDone()} />
    </span>
  );
}

/** Opens the row's actions: estado, eliminar, archivar or recuperar. */
function RowMenuButton({ name, open, onToggle }: { name: string; open: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-label={`Más acciones: ${name}`}
      title="Estado, eliminar o archivar"
      onClick={onToggle}
      className="inline-grid size-11 place-items-center rounded-control text-ink-2 hover:bg-surface-2 hover:text-ink sm:size-9"
    >
      <Icon name="ellipsis" />
    </button>
  );
}

function NewPatient({ onClose }: { onClose: () => void }) {
  const patients = useData((d) => d.patients);
  const prices = useData((d) => d.settings.prices);
  const defaultPayment = useData((d) => d.settings.defaultPayment);
  const toast = useToast();
  const [draft, setDraft] = useState(() => newPatientDraft(prices, defaultPayment ?? null));
  const [tried, setTried] = useState(false);
  const number = nextPatientNumber(patients);
  const errors = draftErrors(draft);

  const save = () => {
    setTried(true);
    if (Object.keys(errors).length) return;
    const base: Patient = { id: newId('p'), number, name: '', status: 'active', dni: null, modality: 'online', priceCents: 0, defaultPayment: null, since: null };
    const patient = applyDraft(draft, base);
    actions.savePatient(patient);
    toast(`Paciente guardado: ${patient.name}`);
    onClose();
  };

  return (
    <Sheet labelledBy="np-t" onClose={onClose} side>
      <SheetHeader id="np-t" title="Nuevo paciente" subtitle={`Nº ${number}`} onClose={onClose} />
      <form
        className="flex flex-col gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <PatientFields idPrefix="np" draft={draft} onChange={setDraft} errors={tried ? errors : {}} prices={prices} />
        <Button type="submit" variant="primary">
          Guardar
        </Button>
      </form>
    </Sheet>
  );
}
