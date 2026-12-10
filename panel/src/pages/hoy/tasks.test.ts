import { describe, expect, it } from 'vitest';
import { samplePatients, sampleSessions } from '../../sample';
import type { Task } from '../../domain/types';
import { doneTasks, dueTasks, newTask, openTasks } from './tasks';
import { todo, todoCount } from './todo';

const task = (id: string, over: Partial<Task> = {}): Task => ({ id, text: `Tarea ${id}`, done: false, createdAt: `2026-11-2${id}T09:00:00.000Z`, ...over });
const tasks = [task('1'), task('2', { due: '2026-12-03' }), task('3', { due: '2026-11-29' }), task('4', { done: true, due: '2026-11-20' }), task('5', { due: '2026-11-30' }), task('6', { done: true })];

describe('Mis tareas', () => {
  it('lists open tasks with a day first, soonest first, then the rest as she added them', () => {
    expect(openTasks(tasks).map((t) => t.id)).toEqual(['3', '5', '2', '1']);
    expect(doneTasks(tasks).map((t) => t.id)).toEqual(['6', '4']);
  });

  it('puts in Por hacer the open ones due today or earlier, never a done one or one ahead', () => {
    expect(dueTasks(tasks, '2026-11-30').map((t) => t.id)).toEqual(['3', '5']);
    const withTasks = todo(samplePatients, sampleSessions, [], '2026-11-30', [], {}, tasks);
    expect(withTasks.tasks.map((t) => t.id)).toEqual(['3', '5']);
    expect(todoCount(withTasks)).toBe(todoCount(todo(samplePatients, sampleSessions, [], '2026-11-30')) + 2);
  });

  it('adds what she typed, tidied, with a day only when she gave one', () => {
    const now = new Date('2026-11-30T09:15:00.000Z');
    expect(newTask('t1', '  Llamar   al colegio ', '', now)).toEqual({ id: 't1', text: 'Llamar al colegio', done: false, createdAt: '2026-11-30T09:15:00.000Z' });
    expect(newTask('t2', 'Renovar el seguro', '2026-12-05', now)?.due).toBe('2026-12-05');
    expect(newTask('t3', '   ', '2026-12-05', now)).toBeNull();
  });
});
