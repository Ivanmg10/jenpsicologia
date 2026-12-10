import type { IsoDate, Task } from '../../domain/types';

// Her to-do list (Hoy > Mis tareas): what is open, in the order she needs it, and what reaches Por hacer.

/** Open tasks: those with a day first, soonest first, then the rest in the order she added them. */
export const openTasks = (tasks: Task[]): Task[] =>
  tasks.filter((t) => !t.done).sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999') || a.createdAt.localeCompare(b.createdAt));

/** Done tasks, the latest added first. */
export const doneTasks = (tasks: Task[]): Task[] => tasks.filter((t) => t.done).sort((a, b) => b.createdAt.localeCompare(a.createdAt));

/** Open tasks due today or earlier: Por hacer lists them too. */
export const dueTasks = (tasks: Task[], today: IsoDate): Task[] => openTasks(tasks).filter((t) => t.due !== undefined && t.due <= today);

/** A task from what she typed, or null for an empty line; `due` '' is none. */
export function newTask(id: string, text: string, due: string, now: Date): Task | null {
  const clean = text.trim().replace(/\s+/g, ' ');
  if (!clean) return null;
  return { id, text: clean, done: false, ...(/^\d{4}-\d{2}-\d{2}$/.test(due) ? { due } : {}), createdAt: now.toISOString() };
}
