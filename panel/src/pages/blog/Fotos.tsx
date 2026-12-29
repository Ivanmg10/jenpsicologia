import { createContext, useContext, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Node, NodeViewWrapper, NodeViewContent, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import type { DatosBlog, Foto } from '../../../../src/blog/modelo';
import { fotosDeEjemplo } from '../../../../src/blog/prueba';
import { Icon } from '../../Icon';
import { Button, useToast } from '../../ui';
import { Dialogo } from './Controles';
import { fotos } from './entradas';

type Imagen = Pick<Foto, 'src' | 'alt'>;
type Elegir = (imagen: Imagen) => void;
export const Galeria = createContext<Imagen[]>([]);

async function procesar(file: File): Promise<Imagen> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error('Esa foto no se puede usar. Elige una en JPG, PNG o WebP.');
  if (file.size > 10 * 1024 * 1024) throw new Error('La foto pesa más de 10 MB. Elige una más ligera.');
  try {
    const bitmap = await createImageBitmap(file);
    const escala = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * escala));
    canvas.height = Math.max(1, Math.round(bitmap.height * escala));
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const src = canvas.toDataURL('image/webp', 0.82);
    if (!src.startsWith('data:image/webp;base64,')) throw new Error();
    return { src, alt: '' };
  } catch {
    throw new Error('Esa foto no se puede abrir. Prueba con otra.');
  }
}

export function galeria(datos: DatosBlog) {
  const todas = new Map(fotosDeEjemplo.map(({ src, alt }) => [src, { src, alt }]));
  for (const e of datos.entradas) {
    for (const foto of [e.foto, ...fotos(e.cuerpo)]) if (foto) todas.set(foto.src, foto);
  }
  return [...todas.values()];
}

export function Selector({ elegir, cerrar }: { elegir: Elegir; cerrar: () => void }) {
  const imagenes = useContext(Galeria);
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  function usar(foto: Imagen) {
    cerrar();
    elegir(foto);
  }
  return <Dialogo titulo="Elegir foto" cerrar={cerrar}>
    <input ref={input} hidden type="file" accept="image/jpeg,image/png,image/webp" aria-label="Subir desde este dispositivo"
      onChange={(e) => {
        const f = e.target.files?.[0];
        if (f) void procesar(f).then(usar, (err: Error) => setError(err.message));
        e.target.value = '';
      }} />
    <Button className="w-full" variant="primary" onClick={() => input.current?.click()}><Icon name="upload" />Subir desde este dispositivo</Button>
    {error && <p role="alert" className="blog-error">{error}</p>}
    <p className="mt-5 mb-2">O una que ya has usado</p>
    <div className="flex flex-wrap gap-2">
      {imagenes.map((f) => <button key={f.src} onClick={() => usar(f)} className="rounded-lg border-2 border-transparent hover:border-accent-ink">
        <img src={f.src} alt={f.alt || 'Foto subida'} className="h-[66px] w-[92px] rounded-md object-cover" />
      </button>)}
    </div>
    <div className="blog-actions"><Button onClick={cerrar}>Cancelar</Button></div>
  </Dialogo>;
}

function Zona({ portada, elegir, children }: { portada?: boolean; elegir: Elegir; children?: ReactNode }) {
  const [abierto, abrir] = useState(false);
  const [encima, marcar] = useState(false);
  const toast = useToast();
  return <div className={portada ? 'blog-portada' : 'blog-foto'}
    onDragOver={(e) => { e.preventDefault(); marcar(true); }} onDragLeave={() => marcar(false)}
    onDrop={(e) => {
      e.preventDefault();
      e.stopPropagation();
      marcar(false);
      const f = e.dataTransfer.files[0];
      if (f) void procesar(f).then(elegir, (err: Error) => toast(err.message));
    }}>
    {children || <div className={`blog-drop ${encima ? 'over' : ''}`}>
      <Icon name="image" size={portada ? 22 : 28} />
      <b>{portada ? 'Foto de portada (opcional)' : 'Añade una foto'}</b>
      <Button onClick={() => abrir(true)}>Elegir foto</Button>
      <span>o arrástrala hasta aquí</span>
    </div>}
    {portada && children && <Button className="change" onClick={() => abrir(true)}>Cambiar foto</Button>}
    {abierto && <Selector elegir={elegir} cerrar={() => abrir(false)} />}
  </div>;
}

export function Portada({ foto, cambiar }: { foto: Foto | null; cambiar: (foto: Foto | null) => void }) {
  const toast = useToast();
  const alt = useRef<HTMLInputElement>(null);
  const anterior = useRef(foto?.src);
  useLayoutEffect(() => {
    if (foto && foto.src !== anterior.current && !foto.alt) alt.current?.focus();
    anterior.current = foto?.src;
  }, [foto]);
  return <Zona portada elegir={({ src, alt }) => cambiar({ src, alt, y: 50 })}>
    {foto && <>
      <img className="blog-cover" src={foto.src} alt="" style={{ objectPosition: `50% ${foto.y}%` }} />
      <Button className="remove" onClick={() => { cambiar(null); toast('Foto quitada', () => cambiar(foto)); }}>Quitar foto</Button>
      <label className="mt-2.5 flex items-center gap-2.5 text-sm">Subir o bajar la imagen
        <input type="range" min="0" max="100" value={foto.y} className="min-h-11 min-w-20 flex-1 accent-accent" onChange={(e) => cambiar({ ...foto, y: +e.target.value })} />
      </label>
      <label className="blog-alt">Qué se ve en la foto (para quien no puede verla)
        <input ref={alt} id="portada" value={foto.alt} onChange={(e) => cambiar({ ...foto, alt: e.target.value })} />
      </label>
    </>}
  </Zona>;
}

function Atomo({ editor, node, getPos, updateAttributes }: NodeViewProps) {
  const { src, alt, pie, ancha, texto } = node.attrs;
  const ref = useRef<HTMLInputElement>(null);
  function seleccionar() {
    const pos = getPos();
    if (pos !== undefined && editor.state.selection.from !== pos) editor.commands.setNodeSelection(pos);
  }
  return <NodeViewWrapper contentEditable={false} onFocus={seleccionar} onClick={seleccionar}>
    {node.type.name === 'cita' ?
      <input className="blog-cta" aria-label="Botón de cita" placeholder="Pedir cita" value={texto} onChange={(e) => updateAttributes({ texto: e.target.value })} /> :
      <Zona elegir={({ src, alt }) => {
        updateAttributes({ src, alt });
        if (!alt) requestAnimationFrame(() => ref.current?.focus());
      }}>
        {src && <figure>
          <img src={src} alt="" className={ancha ? 'wide' : ''} />
          <div className="grid gap-2.5 sm:grid-cols-2">
            <label className="blog-alt">Qué se ve en la foto<input ref={ref} data-alt="" value={alt} onChange={(e) => updateAttributes({ alt: e.target.value })} /></label>
            <label className="blog-alt">Pie de foto (opcional)<input value={pie} onChange={(e) => updateAttributes({ pie: e.target.value })} /></label>
          </div>
        </figure>}
      </Zona>}
  </NodeViewWrapper>;
}

function Recuadro() {
  return <NodeViewWrapper className="blog-box"><NodeViewContent /></NodeViewWrapper>;
}

export const extensiones = [
  Node.create({
    name: 'recuadro', group: 'block', content: 'paragraph+',
    renderHTML: () => ['div', { class: 'blog-box' }, 0],
    addNodeView: () => ReactNodeViewRenderer(Recuadro),
  }),
  Node.create({
    name: 'foto', group: 'block', atom: true,
    addAttributes: () => ({ src: { default: '' }, alt: { default: '' }, pie: { default: '' }, ancha: { default: false } }),
    renderHTML: ({ node }) => ['img', { src: node.attrs.src, alt: node.attrs.alt }],
    addNodeView: () => ReactNodeViewRenderer(Atomo),
  }),
  Node.create({
    name: 'cita', group: 'block', atom: true,
    addAttributes: () => ({ texto: { default: 'Pedir cita' } }),
    renderHTML: ({ node }) => ['span', {}, node.attrs.texto],
    addNodeView: () => ReactNodeViewRenderer(Atomo),
  }),
];
