import { describe, expect, it } from 'vitest';
import { movedTo } from './address';

const at = (url: string) => new URL(url);

describe('movedTo', () => {
  it('stays when no address is set', () => {
    expect(movedTo(at('https://panel-eden.vercel.app/panel/facturas'), undefined)).toBeNull();
    expect(movedTo(at('https://panel-eden.vercel.app/panel/facturas'), '')).toBeNull();
  });

  it('stays at its own address', () => {
    expect(movedTo(at('https://edenpsicologia.com/panel/hoy?x=1'), 'https://edenpsicologia.com/panel/')).toBeNull();
  });

  it('moves another address to the same page there, query and hash included', () => {
    expect(movedTo(at('https://panel-eden.vercel.app/panel/acceso?volver=%2F#type=recovery'), 'https://edenpsicologia.com/panel')).toBe(
      'https://edenpsicologia.com/panel/acceso?volver=%2F#type=recovery',
    );
  });
});
