import { useState } from 'react';
import type { IsoDate, Task } from '../../domain/types';
import { dateShort } from '../../format';
import { Icon } from '../../Icon';
import { actions, newId, useData } from '../../store';
import { Button, Card, Chip, useToast } from '../../ui';
import { inputClass } from '../sesiones/parts';
import { doneTasks, newTask, openTasks } from './tasks';

/** When a task is due: today, already past (in red), or ahead. */
function DueChip({ due, today }: { due: IsoDate; today: IsoDate }) {
  if (due === today) return <Chip tone="warn">Hoy</Chip>;
  // dd/mm this year; another year shows it (05/12/27), so two tasks a year apart never look alike.
  const shown = due.slice(0, 4) === today.slice(0, 4) ? dateShort(due).slice(0, 5) : `${dateShort(due).slice(0, 6)}${due.slice(2, 4)}`;
  return <Chip tone={due < today ? 'miss' : 'neutral'}>{shown}</Chip>;
}

/** One task: tick it done (or open again) and delete it, each with Deshacer. */
export function TaskRow({ task, today }: { task: Task; today: IsoDate }) {
  const toast = useToast();
  const toggle = () => {
    actions.saveTask({ ...task, done: !task.done });
    toast(task.done ? `Pendiente: ${task.text}` : `Hecha: ${task.text}`, () => actions.saveTask(task));
  };
  const remove = () => {
    actions.deleteTask(task.id);
    toast(`Tarea eliminada: ${task.text}`, () => actions.saveTask(task));
  };
  return (
    <li className="flex min-h-11 items-center gap-1 rounded-control hover:bg-surface-2">
      <button type="button" role="checkbox" aria-checked={task.done} aria-label={`Hecha: ${task.text}`} onClick={toggle} className="grid size-11 flex-none place-items-center sm:size-9">
        <span aria-hidden="true" className={`grid size-5 place-items-center rounded-md border ${task.done ? 'border-accent bg-accent text-on-accent' : 'border-field bg-surface'}`}>
          {task.done && <Icon name="check" size={14} />}
        </span>
      </button>
      <span className={`min-w-0 flex-1 py-1.5 break-words ${task.done ? 'text-muted line-through' : 'text-ink'}`}>{task.text}</span>
      {task.due && !task.done && <DueChip due={task.due} today={today} />}
      <button type="button" aria-label={`Eliminar: ${task.text}`} title="Eliminar" onClick={remove} className="grid size-11 flex-none place-items-center rounded-control text-muted hover:bg-surface-2 hover:text-ink sm:size-9">
        <Icon name="x" size={16} />
      </button>
    </li>
  );
}

/** Hoy > Mis tareas: her own list. Add in one line with an optional day; done ones fold under Hechas. */
export function MyTasks({ today, className = '' }: { today: IsoDate; className?: string }) {
  const tasks = useData((d) => d.tasks);
  const [text, setText] = useState('');
  const [due, setDue] = useState('');
  const open = openTasks(tasks);
  const done = doneTasks(tasks);
  const add = () => {
    const task = newTask(newId('t'), text, due, new Date());
    if (!task) return;
    actions.saveTask(task);
    setText('');
    setDue('');
  };
  return (
    <Card title="Mis tareas" className={className}>
      <form
        className="flex flex-wrap items-center gap-2 px-6 pb-3"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <input aria-label="Nueva tarea" placeholder="Nueva tarea" maxLength={300} value={text} onChange={(e) => setText(e.target.value)} className={`${inputClass} min-w-0 basis-full`} />
        <input
          type="date"
          aria-label="Para el día (opcional)"
          value={due}
          onChange={(e) => setDue(e.target.value)}
          className="min-h-11 min-w-0 flex-1 rounded-control border border-field bg-surface px-2 text-sm text-ink tabular-nums"
        />
        <Button type="submit" aria-label="Añadir tarea" title="Añadir" disabled={!text.trim()} className="px-3">
          <Icon name="plus" />
        </Button>
      </form>
      <div className="px-3 pb-4">
        {open.length === 0 ? (
          <p className="px-3 py-2 text-ink-2">Nada pendiente.</p>
        ) : (
          <ul aria-label="Tareas pendientes" className="flex flex-col">
            {open.map((t) => (
              <TaskRow key={t.id} task={t} today={today} />
            ))}
          </ul>
        )}
        {done.length > 0 && (
          <details className="group mt-1">
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-control px-3 text-sm font-semibold text-ink-2 hover:bg-surface-2 [&::-webkit-details-marker]:hidden">
              <span className="transition-transform group-open:rotate-90">
                <Icon name="chevron" size={16} />
              </span>
              Hechas ({done.length})
            </summary>
            <ul aria-label="Tareas hechas" className="flex flex-col">
              {done.map((t) => (
                <TaskRow key={t.id} task={t} today={today} />
              ))}
            </ul>
          </details>
        )}
      </div>
    </Card>
  );
}
