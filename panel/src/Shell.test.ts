import { describe, expect, it } from 'vitest';
import { moreTabs, showsNewSessionButton, syncText, tabs } from './Shell';

it('keeps Blog out of the regular panel and Más', () => {
  for (const list of [tabs, moreTabs]) expect(list.some((tab) => tab.path === 'blog')).toBe(false);
});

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

describe('the round + on a phone', () => {
  it('shows on the lists and pages, and stays off the forms it would cover', () => {
    for (const path of ['/hoy', '/sesiones', '/pacientes', '/pacientes/p1', '/facturas', '/ingresos']) expect(showsNewSessionButton(path, true), path).toBe(true);
    for (const path of ['/sesiones/nueva', '/facturas/cerrar/2026-11', '/facturas/2026-070/rectificar', '/ajustes', '/ajustes/sesiones', '/bienvenida']) expect(showsNewSessionButton(path, true), path).toBe(false);
  });
});

describe('Nueva sesión before Bienvenida is finished', () => {
  it('is offered nowhere: it would send her back to Bienvenida', () => {
    for (const path of ['/pacientes', '/ayuda']) expect(showsNewSessionButton(path, false), path).toBe(false);
  });
});
