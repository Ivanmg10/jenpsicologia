import { describe, expect, it } from 'vitest';
import { guessPatient } from '../connectors/inbox';
import { todo } from '../pages/hoy/todo';
import { recentFirst } from '../pages/sesiones/schedule';
import { samplePatients, sampleSessions } from '../sample';
import { isCurrent, patientStatuses, statusLabel } from './patientStatus';
import type { Patient } from './types';

// Seguimiento is still a current patient: everywhere Activo means "her patients now", a patient in follow-up counts too.
const inFollowUp = (id: string): Patient[] => samplePatients.map((p) => (p.id === id ? { ...p, status: 'followUp' } : p));

describe('patient status', () => {
  it('has three states with her words', () => {
    expect(patientStatuses.map((s) => statusLabel[s])).toEqual(['Activo', 'Seguimiento', 'Fin de tratamiento']);
  });

  it('counts Activo and Seguimiento as current, not Fin de tratamiento nor an archived file', () => {
    expect([isCurrent({ status: 'active' }), isCurrent({ status: 'followUp' }), isCurrent({ status: 'ended' }), isCurrent({ status: 'followUp', archived: true })]).toEqual([true, true, false, false]);
  });

  it('asks for the DNI of a patient in follow-up', () => {
    expect(todo(inFollowUp('clara'), sampleSessions, [], '2026-11-23').missingDni.map((p) => p.id).sort()).toEqual(['clara', 'raul']);
  });

  it('suggests a patient in follow-up for a calendar event, and offers them first in a new session', () => {
    expect(guessPatient('Sesión con Pablo', inFollowUp('pablo'))?.id).toBe('pablo');
    expect(recentFirst(inFollowUp('pablo'), sampleSessions, '2026-11-20').map((p) => p.id)).toContain('pablo');
    expect(recentFirst(samplePatients, sampleSessions, '2026-11-20').some((p) => p.status === 'ended')).toBe(false);
  });
});
