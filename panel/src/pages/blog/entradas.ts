import type { JSONContent } from '@tiptap/react';
import { contenidoDe, enlaceSeguro, fotoSegura, slugDe, textoDe, type Contenido, type Entrada, type Nodo } from '../../../../src/blog/modelo';

const cadena = (valor: unknown) => typeof valor === 'string' ? valor : '';

// Rebuild from the shared vocabulary. Editor decorations and pasted attributes stay out.
export function limpiar(doc: JSONContent, publicar = false): Nodo {
  function nodo({ type, attrs, content, marks, text }: JSONContent): Nodo[] {
    switch (type) {
      case 'text': {
        if (typeof text !== 'string' || !text) return [];
        const estilo: Nodo['marks'] = [];
        for (const marca of marks ?? []) {
          if (marca.type === 'bold' || marca.type === 'italic') estilo.push({ type: marca.type });
          if (marca.type === 'link') {
            const href = enlaceSeguro(marca.attrs?.href);
            if (href) estilo.push({ type: 'link', attrs: { href } });
          }
        }
        return [{ type, text, ...(estilo.length && { marks: estilo }) }];
      }
      case 'horizontalRule':
      case 'hardBreak':
        return [{ type }];
      case 'cita':
        return [{ type, attrs: { texto: cadena(attrs?.texto) } }];
      case 'foto': {
        const src = fotoSegura(attrs?.src) ?? '';
        if (!src && publicar) return [];
        return [{ type, attrs: { src, alt: cadena(attrs?.alt), pie: cadena(attrs?.pie), ancha: attrs?.ancha === true } }];
      }
      case 'heading':
        return [{ type, attrs: { level: attrs?.level === 3 ? 3 : 2 }, content: (content ?? []).flatMap(nodo) }];
      case 'paragraph':
      case 'bulletList':
      case 'orderedList':
      case 'listItem':
      case 'blockquote':
      case 'recuadro':
        return [{ type, content: (content ?? []).flatMap(nodo) }];
      default:
        return [];
    }
  }
  return { type: 'doc', content: (doc.content ?? []).flatMap(nodo) };
}

export function fotos(nodo: Nodo): { src: string; alt: string }[] {
  if (nodo.type === 'foto' && nodo.attrs?.src) return [{ src: cadena(nodo.attrs.src), alt: cadena(nodo.attrs.alt) }];
  return nodo.content?.flatMap(fotos) ?? [];
}

export function requisitos({ titulo, tema, resumen, foto, cuerpo }: Contenido) {
  const imagenes = fotos(cuerpo);
  return [
    { id: 'titulo', label: 'Título', ok: !!titulo.trim() },
    ...(foto ? [{ id: 'portada', label: 'Decir qué se ve en la portada', ok: !!foto.alt.trim() }] : []),
    { id: 'cuerpo', label: 'Texto de la entrada', ok: textoDe(cuerpo).trim().replace(/\s+/g, ' ').length >= 20 },
    { id: 'tema', label: 'Tema', ok: !!tema.trim() },
    { id: 'resumen', label: 'Resumen', ok: !!resumen.trim() },
    ...(imagenes.length ? [{ id: 'foto', label: 'Decir qué se ve en cada foto', ok: imagenes.every((f) => f.alt.trim()) }] : []),
  ];
}

const paraWeb = (e: Entrada) => ({ ...contenidoDe(e), cuerpo: limpiar(e.cuerpo, true) });
export const cambios = (e: Entrada) => !!e.publicada && JSON.stringify(paraWeb(e)) !== JSON.stringify(contenidoDe(e.publicada));

export type Primera = { slug: string; fecha: string };

export function publicar(e: Entrada, usados: string[], ahora: string, primera?: Primera): Entrada {
  if (requisitos(e).some((r) => !r.ok)) throw new Error('Antes de publicar');
  const slug = e.publicada?.slug ?? primera?.slug ?? slugDe(e.titulo, usados);
  const fecha = e.publicada?.fecha ?? primera?.fecha ?? ahora;
  return { ...e, editada: ahora, publicada: { ...structuredClone(paraWeb(e)), slug, fecha } };
}

export const retirar = (e: Entrada, editada: string): Entrada => ({ ...e, editada, publicada: null });
export const descartar = (e: Entrada): Entrada => e.publicada ? { ...e, ...structuredClone(contenidoDe(e.publicada)) } : e;
export const duplicar = (e: Entrada, id: string, editada: string): Entrada =>
  ({ ...structuredClone(contenidoDe(e)), id, editada, publicada: null, titulo: e.titulo && e.titulo + ' (copia)' });
