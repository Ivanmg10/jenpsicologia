import { describe, expect, it } from 'vitest';
import { ejemplos } from '../../../../src/blog/prueba';
import { cambios, descartar, duplicar, limpiar, publicar, requisitos, retirar } from './entradas';

const fecha = '2026-10-10T12:00:00Z';
const [ejemplo] = ejemplos(new Date(fecha)).entradas;
const borrador = { ...ejemplo, foto: null, publicada: null };
const faltas = (e: Parameters<typeof requisitos>[0]) => requisitos(e).filter((r) => !r.ok).map((r) => r.id);

describe('limpiar', () => {
  it('only keeps known nodes, attributes, formatting and safe URLs', () => {
    const doc = limpiar({ type: 'doc', content: [
      { type: 'script' }, { type: 'codeBlock' }, { type: 'heading', attrs: { level: 1, style: 'x' }, content: [
        { type: 'text', text: 'Hola', marks: [
          { type: 'strike' }, { type: 'bold', attrs: { color: 'x' } }, { type: 'italic' },
          { type: 'link', attrs: { href: 'javascript:alert(1)' } }, { type: 'link', attrs: { href: 'ejemplo.com', target: '_blank' } },
        ] },
      ] },
      { type: 'foto', attrs: { src: 'https://ejemplo.com/foto', onclick: 'x' } },
      { type: 'cita', attrs: { texto: 'Pedir cita', href: 'x' } },
    ] });
    expect(doc.content).toEqual([
      { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Hola', marks: [
        { type: 'bold' }, { type: 'italic' }, { type: 'link', attrs: { href: 'https://ejemplo.com/' } },
      ] }] },
      { type: 'foto', attrs: { src: '', alt: '', pie: '', ancha: false } },
      { type: 'cita', attrs: { texto: 'Pedir cita' } },
    ]);
    expect(limpiar(doc)).toEqual(doc);
  });
});

it('requires a title, 20 characters, a topic and a summary, but no photo', () => {
  expect(faltas(borrador)).toEqual([]);
  const corto = { ...borrador, titulo: ' ', tema: '', resumen: '', cuerpo: limpiar({ content: [
    { type: 'paragraph', content: [{ type: 'text', text: 'x'.repeat(19) }] },
  ] }) };
  expect(faltas(corto)).toEqual(['titulo', 'cuerpo', 'tema', 'resumen']);
  expect(() => publicar(corto, [], fecha)).toThrow();
  corto.cuerpo.content![0].content![0].text += 'x';
  expect(faltas(corto)).not.toContain('cuerpo');
});

it('requires every real photo to be described, and omits empty ones on the web', () => {
  const e = structuredClone(borrador);
  e.cuerpo.content!.push({ type: 'foto' });
  expect(publicar(e, [], fecha).publicada?.cuerpo).toEqual(borrador.cuerpo);
  e.cuerpo.content!.push({ type: 'foto', attrs: { src: '/foto.jpg', alt: ' ' } });
  expect(faltas({ ...e, foto: { src: '/foto.jpg', y: 50, alt: '' } })).toEqual(['portada', 'foto']);
  e.cuerpo.content!.at(-1)!.attrs!.alt = 'Foto';
  expect(faltas(e)).toEqual([]);
});

it('publishes a snapshot, keeps the slug and date, discards, duplicates and withdraws', () => {
  const e = publicar(borrador, ['las-tres-fases-de-la-terapia'], fecha);
  expect(e.publicada?.slug).toBe('las-tres-fases-de-la-terapia-2');
  expect(cambios(e)).toBe(false);
  const editada = { ...e, titulo: 'Otro' };
  expect(cambios(editada)).toBe(true);
  expect(descartar(editada)).toEqual(e);
  expect(publicar(editada, [], '2027-01-01').publicada).toMatchObject({ titulo: 'Otro', fecha, slug: e.publicada!.slug });
  expect(duplicar(editada, 'dos', fecha)).toMatchObject({ id: 'dos', titulo: 'Otro (copia)', publicada: null });
  expect(retirar(editada, fecha)).toEqual({ ...editada, publicada: null });
  expect(publicar(retirar(editada, fecha), [], '2027-01-01', e.publicada!).publicada).toMatchObject({ fecha, slug: e.publicada!.slug });
});
