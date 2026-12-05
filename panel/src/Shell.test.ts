import { describe, expect, it } from 'vitest';
import { syncText } from './Shell';

// The header's word on her changes: offline, it says so and how many wait.

describe('the sync state in the header', () => {
  it('says how many changes wait while offline, and the short form on a phone', () => {
    expect(syncText('offline', 0)).toBe('Sin conexión: lo que cambies se guardará al volver');
    expect(syncText('offline', 1)).toBe('Sin conexión: 1 cambio se guardará al volver');
    expect(syncText('offline', 3)).toBe('Sin conexión: 3 cambios se guardarán al volver');
    expect(syncText('offline', 3, true)).toBe('Sin conexión');
  });

  it('says Guardado and Guardando… otherwise', () => {
    expect(syncText('saved', 0)).toBe('Guardado');
    expect(syncText('saving', 2)).toBe('Guardando…');
  });
});
