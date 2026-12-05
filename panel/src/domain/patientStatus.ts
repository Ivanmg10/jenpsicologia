import type { Patient, PatientStatus } from './types';

// A patient's three states. Seguimiento (occasional check-ins after the treatment) is still a current patient: wherever
// the panel means "her patients now" (Hoy, the calendar's suggestions, a new session's list) it counts with Activo.

export const patientStatuses: readonly PatientStatus[] = ['active', 'followUp', 'ended'];

export const statusLabel: Record<PatientStatus, string> = { active: 'Activo', followUp: 'Seguimiento', ended: 'Fin de tratamiento' };

/** In treatment or in follow-up, and not archived. */
export const isCurrent = (p: Pick<Patient, 'status' | 'archived'>): boolean => p.status !== 'ended' && !p.archived;
