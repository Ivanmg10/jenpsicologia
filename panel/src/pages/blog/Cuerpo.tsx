import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { EditorContent, type Editor, type JSONContent } from '@tiptap/react';
import { NodeSelection, Selection } from '@tiptap/pm/state';
import type { Node as PMNode } from '@tiptap/pm/model';
import { enlaceSeguro, type Nodo } from '../../../../src/blog/modelo';
import { Icon } from '../../Icon';
import { Button, Field, useToast } from '../../ui';
import { bloque, esTexto, tipos, type Tipo } from './bloques';
import { Accion, Dialogo, Menu, type Opcion } from './Controles';
import { Selector } from './Fotos';

export const tipoDe = (node: PMNode): Tipo => node.type.name === 'heading' && node.attrs.level === 3 ? 'subtitulo' : node.type.name as Tipo;

function lineas(node: PMNode): Nodo[] {
  const partes: Nodo[] = [];
  node.descendants((hijo) => {
    if (!hijo.isTextblock) return true;
    if (partes.length) partes.push({ type: 'hardBreak' });
    partes.push(...(hijo.content.toJSON() ?? []));
    return false;
  });
  return node.isTextblock ? node.content.toJSON() ?? [] : partes;
}

function palabra(editor: Editor) {
  const { empty, $from } = editor.state.selection;
  if (!empty || !$from.parent.isTextblock) return;
  const texto = $from.parent.textBetween(0, $from.parent.content.size, '', ' ');
  const antes = texto.slice(0, $from.parentOffset).match(/\S+$/)?.[0] ?? '';
  const despues = texto.slice($from.parentOffset).match(/^\S+/)?.[0] ?? '';
  if (antes || despues) editor.commands.setTextSelection({ from: $from.pos - antes.length, to: $from.pos + despues.length });
}

function Enlace({ editor, cerrar }: { editor: Editor; cerrar: () => void }) {
  const url = editor.getAttributes('link').href;
  const { from, to } = editor.state.selection;
  const seleccionado = editor.state.doc.textBetween(from, to, ' ');
  const [texto, escribir] = useState(seleccionado);
  const [direccion, poner] = useState(url ?? '');
  const [error, marcar] = useState(false);
  return <Dialogo titulo={url ? 'Cambiar el enlace' : 'Poner un enlace'} cerrar={cerrar}>
    <form className="grid gap-3.5" onSubmit={(e) => {
      e.preventDefault();
      const href = enlaceSeguro(direccion);
      if (!href) {
        marcar(true);
        document.getElementById('direccion')?.focus();
        return;
      }
      const label = texto.trim() || direccion.trim();
      const cmd = editor.chain().focus();
      if (label === seleccionado) cmd.setLink({ href });
      else cmd.insertContent({ type: 'text', text: label, marks: [{ type: 'link', attrs: { href } }] });
      cmd.run();
      cerrar();
    }}>
      <Field id="texto" label="Texto que se pulsa" value={texto} onChange={(e) => escribir(e.target.value)} />
      <Field id="direccion" label="Dirección" data-focus={seleccionado ? '' : undefined} value={direccion} inputMode="url"
        placeholder="www.ejemplo.com" aria-invalid={error} onChange={(e) => poner(e.target.value)} />
      {error && <p role="alert" className="blog-error">Escribe una dirección válida, por ejemplo www.ejemplo.com.</p>}
      <div className="blog-actions">
        {url && <Button onClick={() => { editor.chain().focus().unsetLink().run(); cerrar(); }}>Quitar enlace</Button>}
        <Button onClick={cerrar}>Cancelar</Button>
        <Button variant="primary" type="submit">{url ? 'Guardar enlace' : 'Poner enlace'}</Button>
      </div>
    </form>
  </Dialogo>;
}

// Positions refer to top-level blocks, even when the cursor is inside a list item.
export function Cuerpo({ editor }: { editor: Editor }) {
  const [activo, activar] = useState(false);
  const [link, enlace] = useState(false);
  const [foto, elegir] = useState<number>();
  const [menu, abrir] = useState<{ anchor: HTMLElement; options: Opcion[] }>();
  const cerrar = useCallback(() => abrir(undefined), []);
  const [alturas, medir] = useState<number[]>([]);
  const ref = useRef<HTMLDivElement>(null);
  const toast = useToast();
  const { doc, selection } = editor.state;
  const index = Math.min(selection.$from.index(0), doc.childCount - 1);
  const node = doc.child(index);
  const pos = selection.$from.posAtIndex(index, 0);
  const fin = pos + node.nodeSize;
  const tipo = tipoDe(node);
  const primero = index === 0;
  const ultimo = index === doc.childCount - 1;

  useLayoutEffect(() => {
    const dom = editor.view.dom;
    const resize = new ResizeObserver(() => {
      if (!ref.current) return;
      const top = ref.current.getBoundingClientRect().top;
      medir([...Array.from(dom.children, (el) => el.getBoundingClientRect().top - top), dom.getBoundingClientRect().bottom - top]);
    });
    resize.observe(dom);
    for (const el of dom.children) resize.observe(el);
    const fuera = (e: Event) => {
      if (!(e.target as Element).closest('.blog-body, .blog-menu, dialog')) activar(false);
    };
    document.addEventListener('pointerdown', fuera);
    document.addEventListener('focusin', fuera);
    return () => {
      resize.disconnect();
      document.removeEventListener('pointerdown', fuera);
      document.removeEventListener('focusin', fuera);
    };
  }, [editor, doc]);

  function reemplazar(desde: number, hasta: number, nodos: JSONContent[], foco = desde) {
    const { state, view } = editor;
    const tr = state.tr.replaceWith(desde, hasta, nodos.map((n) => state.schema.nodeFromJSON(n)));
    const punto = Math.min(foco, tr.doc.content.size);
    const destino = tr.doc.nodeAt(punto);
    tr.setSelection(destino?.isAtom ? NodeSelection.create(tr.doc, punto) : Selection.near(tr.doc.resolve(Math.min(punto + 1, tr.doc.content.size))));
    view.dispatch(tr.setMeta('bloque', true).scrollIntoView());
    view.focus();
    activar(true);
  }

  function insertar(anchor: HTMLElement, desde: number, hasta = desde, convertir = false) {
    const opciones = (Object.keys(tipos) as Tipo[]).filter((t) => !convertir || esTexto(t)).map((t) => {
      const [label, detail, icon] = tipos[t];
      return { label, detail, icon, checked: convertir ? t === tipo : undefined, action: () => {
        if (convertir && t === tipo) return;
        reemplazar(desde, hasta, [bloque(t, convertir ? lineas(node) : [])]);
        if (t === 'foto') elegir(desde);
      } };
    });
    abrir({ anchor, options: opciones });
  }

  function mover(delta: number) {
    const otro = doc.child(index + delta);
    if (delta < 0) reemplazar(pos - otro.nodeSize, fin, [node.toJSON(), otro.toJSON()]);
    else reemplazar(pos, fin + otro.nodeSize, [otro.toJSON(), node.toJSON()], pos + otro.nodeSize);
  }

  function quitar() {
    reemplazar(pos, fin, primero && ultimo ? [bloque('paragraph')] : []);
    // Puts the block back without undoing what was written since.
    toast('Quitado', () => {
      if (editor.isDestroyed) return;
      const { doc: ahora } = editor.state;
      const vacio = ahora.childCount === 1 && ahora.child(0).type.name === 'paragraph' && !ahora.child(0).content.size;
      let desde = 0;
      for (let i = 0; !vacio && i < Math.min(index, ahora.childCount); i++) desde += ahora.child(i).nodeSize;
      reemplazar(desde, vacio ? ahora.content.size : desde, [node.toJSON()]);
    });
  }

  function ponerEnlace() {
    if (editor.isActive('link')) editor.commands.extendMarkRange('link');
    else palabra(editor);
    enlace(true);
  }

  const mas: Opcion[] = [
    { label: 'Subir', action: () => mover(-1), disabled: primero },
    { label: 'Bajar', action: () => mover(1), disabled: ultimo },
    { label: 'Duplicar', action: () => reemplazar(fin, fin, [node.toJSON()]) },
    { label: 'Añadir texto debajo', action: () => reemplazar(fin, fin, [bloque('paragraph')]) },
    { label: 'Quitar', action: quitar },
  ];

  return <div className="blog-body" ref={ref} onFocus={() => activar(true)} onPointerDown={() => activar(true)}
    onKeyDownCapture={(e) => {
      if (e.target !== editor.view.dom) return;
      if (e.key === '/' && tipo === 'paragraph' && !node.content.size) {
        e.preventDefault();
        insertar(editor.view.nodeDOM(pos) as HTMLElement, pos, fin);
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && esTexto(tipo)) {
        e.preventDefault();
        ponerEnlace();
      }
    }}>
    <EditorContent editor={editor} />
    {activo && <div className="blog-toolbar-wrap" style={{ top: (alturas[index] ?? 0) - 56, height: (alturas[index + 1] ?? 0) - (alturas[index] ?? 0) + 56 }}>
      <div className="blog-toolbar" role="group" aria-label={'Opciones de: ' + tipos[tipo][0]} onMouseDown={(e) => e.preventDefault()}>
        {esTexto(tipo) ? <>
          <button aria-haspopup="menu" aria-label={'Qué es este texto: ' + tipos[tipo][0]} onClick={(e) => insertar(e.currentTarget, pos, fin, true)}>
            <span className="truncate">{tipos[tipo][0]}</span><Icon name="down" size={16} />
          </button>
          <button aria-label="Negrita" title="Negrita (Ctrl+B)" aria-pressed={editor.isActive('bold')}
            onClick={() => { palabra(editor); editor.chain().focus().toggleBold().run(); }}><b>N</b></button>
          <button aria-label="Cursiva" title="Cursiva (Ctrl+I)" aria-pressed={editor.isActive('italic')}
            onClick={() => { palabra(editor); editor.chain().focus().toggleItalic().run(); }}><i className="font-serif text-lg">C</i></button>
          <Accion icon="link" label="Enlace" pressed={editor.isActive('link')} onClick={ponerEnlace} />
        </> : tipo === 'foto' && node.attrs.src ? <>
          <button onClick={() => elegir(pos)}>Cambiar foto</button>
          <button aria-pressed={!!node.attrs.ancha} onClick={() => editor.commands.updateAttributes('foto', { ancha: !node.attrs.ancha })}>Más ancha</button>
        </> : <span className="px-3">{tipos[tipo][0]}</span>}
        <Accion icon="up" label="Subir" disabled={primero} className="desktop" onClick={() => mover(-1)} />
        <Accion icon="down" label="Bajar" disabled={ultimo} className="desktop" onClick={() => mover(1)} />
        <Accion icon="trash" label="Quitar" className="desktop" onClick={quitar} />
        <button className="phone" aria-label="Añadir debajo" onClick={(e) => insertar(e.currentTarget, fin)}><Icon name="plus" /></button>
        <button aria-label="Más opciones" aria-haspopup="menu" onClick={(e) => abrir({ anchor: e.currentTarget, options: mas })}><Icon name="ellipsis" /></button>
      </div>
    </div>}
    {alturas.slice(0, doc.childCount).map((top, i) => <div key={i} style={{ top: top - 7 }} className="blog-insert">
      <button aria-label="Añadir aquí" title="Añadir aquí" onClick={(e) => insertar(e.currentTarget, selection.$from.posAtIndex(i, 0))}><Icon name="plus" size={18} /></button>
    </div>)}
    <div className="mt-8 border-t border-[#c9b79d] pt-5 text-[15px]">
      <Button aria-haspopup="menu" onClick={(e) => insertar(e.currentTarget, doc.content.size)}><Icon name="plus" />Añadir algo más</Button>
    </div>
    {menu && <Menu {...menu} close={cerrar} />}
    {link && <Enlace editor={editor} cerrar={() => enlace(false)} />}
    {foto !== undefined && <Selector cerrar={() => elegir(undefined)} elegir={({ src, alt }) => {
      editor.chain().setNodeSelection(foto).updateAttributes('foto', { src, alt }).run();
      if (!alt) requestAnimationFrame(() => (editor.view.nodeDOM(foto) as HTMLElement)?.querySelector<HTMLInputElement>('[data-alt]')?.focus());
    }} />}
  </div>;
}
