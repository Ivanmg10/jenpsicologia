import { describe, expect, it } from 'vitest';
import { returnPath } from './returnPath';

describe('returnPath', () => {
  it.each([
    ['/facturas', '/facturas'],
    ['/sesiones?vista=semana', '/sesiones?vista=semana'],
    ['/pacientes/lucia', '/pacientes/lucia'],
    ['/accesorios', '/accesorios'],
  ])('goes back to %s', (volver, expected) => expect(returnPath(volver)).toBe(expected));

  it.each([null, '', 'facturas', '//evil.example', '/\\evil.example', 'https://evil.example', '/acceso', '/acceso?volver=/hoy'])(
    'lands on Hoy for %s',
    (volver) => expect(returnPath(volver)).toBe('/hoy'),
  );
});
