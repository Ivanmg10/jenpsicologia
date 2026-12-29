import { useMemo, useRef, useState } from 'react';
import { useEditor, type Editor as Tiptap } from '@tiptap/react';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import StarterKit from '@tiptap/starter-kit';
import { enlaceSeguro, textoDe, type DatosBlog, type Entrada } from '../../../../src/blog/modelo';
import { Button, Card, Field } from '../../ui';
import { Icon } from '../../Icon';
import { plantillas, tipos } from './bloques';
import { Accion, Dialogo, Estado, Volver } from './Controles';
import { Cuerpo, tipoDe } from './Cuerpo';
import { cambios, limpiar, requisitos } from './entradas';
import { extensiones, Galeria, galeria, Portada } from './Fotos';
import { Vista } from './Vista';

function Lista({ items, ir }: { items: ReturnType<typeof requisitos>; ir: (id: string) => void }) {
  return <div className="grid gap-0.5">
    {items.map(({ id, label, ok }) => <button key={id} onClick={() => ir(id)}
      className="flex min-h-11 items-center gap-2.5 rounded-lg px-2 text-left text-sm hover:bg-surface-2">
      <span className={`grid size-[22px] shrink-0 place-items-center rounded-full border-2 ${ok ? 'border-ok-fg bg-ok-fg text-surface' : 'border-field'}`}>
        {ok && <Icon name="check" size={14} />}
      </span>
      {label}<span className="sr-only">{ok ? ', hecho' : ', falta'}</span>
    </button>)}
  </div>;
}

interface Props {
  entrada: Entrada;
  datos: DatosBlog;
  plantilla: (typeof plantillas)[number];
  estado: string;
  tip: boolean;
  entendido: () => void;
  cambiar: (entrada: Entrada) => void;
  publicar: () => Promise<void>;
}

export default function Editor({ entrada, datos, plantilla, estado, tip, entendido, cambiar, publicar: confirmar }: Props) {
  const [dialogo, abrir] = useState('');
  const [error, marcar] = useState(false);
  const [ocupado, esperar] = useState(false);
  const [nombre, escribir] = useState('');
  const titulo = useRef<HTMLTextAreaElement>(null);
  const actual = useRef(entrada);
  actual.current = entrada;
  // One undo history for the whole entry, including the cover and sidebar.
  const historial = useRef({ antes: [] as Entrada[], despues: [] as Entrada[], campo: '', hora: 0 }).current;
  function editar(patch: Partial<Entrada>) {
    const campo = Object.keys(patch)[0];
    const hora = Date.now();
    if (campo !== historial.campo || hora - historial.hora > 500) {
      historial.antes.push(actual.current);
      if (historial.antes.length > 100) historial.antes.shift();
    }
    historial.campo = campo;
    historial.hora = hora;
    historial.despues.length = 0;
    actual.current = { ...actual.current, ...patch };
    cambiar(actual.current);
  }

  function viajar(editor: Tiptap, rehacer = false) {
    if (editor.isDestroyed) return;
    const paso = (rehacer ? historial.despues : historial.antes).pop();
    if (!paso) return;
    (rehacer ? historial.antes : historial.despues).push(actual.current);
    historial.campo = '';
    if (paso.cuerpo !== actual.current.cuerpo) {
      const pos = editor.state.selection.from;
      editor.commands.setContent(paso.cuerpo, { emitUpdate: false });
      editor.commands.setTextSelection(Math.min(pos, editor.state.doc.content.size));
    }
    actual.current = paso;
    cambiar(paso);
  }
  const imagenes = useMemo(() => galeria(datos), [datos]);
  const editor = useEditor({
    immediatelyRender: false,
    content: entrada.cuerpo,
    injectCSS: false,
    shouldRerenderOnTransaction: true,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] }, code: false, codeBlock: false, strike: false, underline: false, trailingNode: false, undoRedo: false,
        link: { openOnClick: false, autolink: false, linkOnPaste: false, isAllowedUri: (url) => !!enlaceSeguro(url) },
      }),
      ...extensiones,
    ],
    editorProps: {
      handleKeyDown(_, e) {
        const key = e.key.toLowerCase();
        if (!editor || !(e.ctrlKey || e.metaKey) || (key !== 'z' && key !== 'y')) return false;
        viajar(editor, key === 'y' || e.shiftKey);
        return true;
      },
      decorations({ doc }) {
        const pistas: Decoration[] = [];
        doc.descendants((node, pos) => {
          if (!node.isTextblock || node.content.size) return;
          const i = doc.resolve(pos).index(0);
          const bloque = doc.child(i);
          const pista = plantilla.bloques[i]?.type === bloque.type.name && plantilla.pistas[i];
          pistas.push(Decoration.node(pos, pos + node.nodeSize, {
            class: 'is-empty', 'data-placeholder': pista || tipos[tipoDe(bloque)][3] || '',
          }));
        });
        return DecorationSet.create(doc, pistas);
      },
      attributes: { id: 'cuerpo', role: 'textbox', 'aria-label': 'Texto de la entrada', 'aria-multiline': 'true', spellcheck: 'true' },
      handleDOMEvents: {
        // Intercept before ProseMirror parses clipboard HTML with inline styles.
        paste(view, event) {
          event.preventDefault();
          const text = event.clipboardData?.getData('text/plain');
          if (text) view.pasteText(text.replace(/\r/g, '').replace(/\n\s*\n/g, '\n'));
          return true;
        },
        drop(_, event) {
          if (!event.dataTransfer?.files.length) return false;
          event.preventDefault();
          return true;
        },
      },
    },
    onUpdate: ({ editor, transaction }) => {
      const estructura = transaction.before.childCount !== editor.state.doc.childCount || transaction.getMeta('bloque');
      if (estructura) historial.campo = '';
      editar({ cuerpo: limpiar(editor.getJSON()) });
      if (estructura) historial.campo = '';
    },
  });
  if (!editor) return <p role="status">Cargando…</p>;
  const lista = requisitos(entrada);
  const faltan = lista.filter((r) => !r.ok);
  const palabras = textoDe(entrada.cuerpo).split(/\s+/).filter(Boolean).length;
  const { foto, publicada, tema, resumen } = entrada;
  const cerrar = () => abrir('');

  function ir(id: string) {
    cerrar();
    requestAnimationFrame(() => {
      const campo = id === 'foto' ? Array.from(document.querySelectorAll<HTMLInputElement>('[data-alt]')).find((el) => !el.value.trim()) : document.getElementById(id);
      campo?.focus();
      campo?.scrollIntoView({ block: 'center' });
    });
  }

  return <Galeria.Provider value={imagenes}>
    <div className="blog-bar">
      <Volver />
      <Estado entrada={entrada} />
      <span className="blog-save" role="status">{estado}</span>
      <span className="flex-1" />
      <Accion icon="undo" label="Deshacer" disabled={!historial.antes.length} onClick={() => viajar(editor)} />
      <Accion icon="redo" label="Rehacer" disabled={!historial.despues.length} onClick={() => viajar(editor, true)} />
      <Button aria-label="Ver como quedará" onClick={() => abrir('vista')}><Icon name="eye" /><span className="max-sm:hidden">Ver</span></Button>
      <Button variant="primary" disabled={!!publicada && !cambios(entrada)} onClick={() => { marcar(false); abrir('publicar'); }}>
        Publicar{publicada && <span className="max-sm:hidden"> cambios</span>}
      </Button>
    </div>
    {tip && <div className="flex items-center justify-between gap-3 rounded-control bg-ok-bg py-2 pr-2 pl-4 text-ok-fg max-sm:items-start">
      <span>Pulsa cualquier texto para escribir y elegir qué es: título, lista, cita…</span>
      <Button variant="ghost" onClick={() => { entendido(); titulo.current?.focus(); }}>Entendido</Button>
    </div>}
    <div className="blog-grid">
      <section className="blog-paper" aria-label="Entrada, como se verá en la web">
        <textarea id="titulo" ref={titulo} className="blog-title" aria-label="Título de la entrada" rows={1}
          autoFocus={!entrada.titulo} placeholder={plantilla?.titulo || 'Título de la entrada'} value={entrada.titulo}
          onChange={(e) => editar({ titulo: e.target.value.replace(/[\r\n]+/g, ' ') })}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); editor.commands.focus('start'); } }} />
        <Portada foto={foto} cambiar={(foto) => editar({ foto })} />
        <Cuerpo editor={editor} />
      </section>
      <Card className="blog-side">
        <label className="grid gap-1.5 text-sm text-ink-2">Tema
          <select id="tema" className="blog-input" value={tema} onChange={(e) => {
            if (e.target.selectedIndex === datos.temas.length + 1) { escribir(''); abrir('tema'); }
            else editar({ tema: e.target.value });
          }}>
            <option value="">Elige un tema</option>
            {datos.temas.map((t) => <option key={t}>{t}</option>)}
            <option value="">Crear un tema nuevo…</option>
          </select>
        </label>
        <div className="grid gap-1.5">
          <div className="flex justify-between text-sm text-ink-2"><label htmlFor="resumen">Resumen</label><small>{resumen.length} de 160</small></div>
          <textarea id="resumen" className="blog-input resize-none" rows={4} maxLength={160} value={resumen} onChange={(e) => editar({ resumen: e.target.value })} />
          <small className="text-muted">Una o dos frases. Salen en la lista del blog y en Google.</small>
        </div>
        <div>
          <p className="mb-1.5 text-sm text-ink-2">Así saldrá en la lista</p>
          <div className="flex items-center gap-3 rounded-control bg-[#ece1d3] p-2.5 text-[#2a211b]">
            {foto && <img className="h-[66px] w-[88px] shrink-0 rounded object-cover" src={foto.src} alt="" style={{ objectPosition: `50% ${foto.y}%` }} />}
            <div className="min-w-0 wrap-anywhere"><b className="block font-serif text-base leading-tight font-medium">{entrada.titulo || 'Título'}</b><small>{tema || 'Tema'}</small></div>
          </div>
        </div>
        <div><h2 className="font-serif text-lg font-medium">Antes de publicar</h2><Lista items={lista} ir={ir} /></div>
        <small className="text-muted">{palabras} {palabras === 1 ? 'palabra' : 'palabras'}, {Math.max(1, Math.round(palabras / 200))} min de lectura</small>
      </Card>
    </div>
    {dialogo === 'vista' && <Vista entrada={entrada} cerrar={cerrar} />}
    {dialogo === 'tema' && <Dialogo titulo="Crear un tema" cerrar={cerrar}>
      <form onSubmit={(e) => {
        e.preventDefault();
        const valor = nombre.trim();
        if (!valor) return;
        editar({ tema: datos.temas.find((t) => t.toLowerCase() === valor.toLowerCase()) ?? valor });
        ir('tema');
      }}>
        <Field label="Nombre del tema" id="nombre" required maxLength={30} placeholder="Autoestima" value={nombre} onChange={(e) => escribir(e.target.value)} />
        <div className="blog-actions"><Button onClick={cerrar}>Cancelar</Button><Button type="submit" variant="primary">Crear tema</Button></div>
      </form>
    </Dialogo>}
    {dialogo === 'publicar' && (faltan.length ?
      <Dialogo titulo={faltan.length === 1 ? 'Falta una cosa' : `Faltan ${faltan.length} cosas`} cerrar={cerrar}>
        <p>Pulsa en cada una para completarla.</p>
        <Lista items={faltan} ir={ir} />
        <div className="blog-actions"><Button onClick={cerrar}>Cerrar</Button></div>
      </Dialogo> :
      <Dialogo titulo={publicada ? 'Publicar los cambios' : 'Publicar la entrada'} cerrar={cerrar}>
        <p>La podrá leer cualquiera que entre en el blog.</p>
        <form onSubmit={async (e) => {
          e.preventDefault();
          const control = e.currentTarget.querySelector('input')!;
          if (!control.checked) { marcar(true); control.focus(); return; }
          esperar(true);
          await confirmar();
          esperar(false);
          cerrar();
        }}>
          <label className="mt-3 flex cursor-pointer gap-3 rounded-control bg-warn-bg p-3.5 text-warn-fg">
            <input className="size-[22px] shrink-0 accent-accent" type="checkbox" aria-invalid={error} onChange={() => marcar(false)} />
            He comprobado que no hay nombres, fechas ni detalles que permitan reconocer a un paciente.
          </label>
          {error && <p className="blog-error" role="alert">Marca la casilla para poder publicar.</p>}
          <div className="blog-actions">
            <Button onClick={cerrar}>Seguir escribiendo</Button>
            <Button variant="primary" type="submit" disabled={ocupado}>{publicada ? 'Publicar cambios' : 'Publicar entrada'}</Button>
          </div>
        </form>
      </Dialogo>)}
  </Galeria.Provider>;
}
