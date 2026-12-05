import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

// The bar for documents storage refused to remove: shown while the store lists any, with a way to try again.

const store = vi.hoisted(() => ({ unremovedFiles: [] as string[] }));
vi.mock('./store', () => ({ useStatus: () => ({ phase: 'ready', sync: 'saved', notice: null, unremovedFiles: store.unremovedFiles }), useData: () => null, actions: {}, clearNotice: () => {}, reload: async () => {} }));

const { UnremovedFilesBar } = await import('./Shell');
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

describe('documents storage refused to remove', () => {
  it('shows nothing while there are none', () => {
    store.unremovedFiles = [];
    expect(renderToStaticMarkup(<UnremovedFilesBar />)).toBe('');
  });

  it('says whose they are and offers Reintentar', () => {
    store.unremovedFiles = ['p1'];
    expect(text(renderToStaticMarkup(<UnremovedFilesBar />))).toBe('No se han podido eliminar los documentos de un paciente borrado · Reintentar');
    store.unremovedFiles = ['p1', 'p2'];
    expect(text(renderToStaticMarkup(<UnremovedFilesBar />))).toBe('No se han podido eliminar los documentos de 2 pacientes borrados · Reintentar');
  });
});
