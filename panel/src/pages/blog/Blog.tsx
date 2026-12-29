import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { textoDe, type DatosBlog, type Entrada } from '../../../../src/blog/modelo';
import { guardar as guardarDato, guardarBlog, leer, leerBlog } from '../../../../src/blog/prueba';
import { Icon } from '../../Icon';
import { PageTitle } from '../../PageTitle';
import { Button, Card, LinkButton, Segmented, useToast } from '../../ui';
import { plantillas } from './bloques';
import { Dialogo, Estado, Menu, Volver, type Opcion } from './Controles';
import { cambios, descartar, duplicar, limpiar, publicar, retirar, type Primera } from './entradas';
import { Vista } from './Vista';
import './blog.css';

const Editor = lazy(() => import('./Editor'));
const ahora = () => new Date().toISOString();
const error = 'No se ha podido guardar';

// Hints and the original address of a withdrawn post are private to the editor.
type Notas = Record<string, { plantilla?: number; primera?: Primera }>;

function cuando(iso: string) {
  const d = new Date(iso);
  const hoy = new Date();
  const dias = Math.round((hoy.setHours(0, 0, 0, 0) - d.setHours(0, 0, 0, 0)) / 86400000);
  return dias === 0 ? 'hoy' : dias === 1 ? 'ayer' : d.toLocaleDateString('es-ES', {
    day: 'numeric', month: 'short', ...(hoy.getFullYear() !== d.getFullYear() && { year: 'numeric' }),
  });
}

function useBlog() {
  const [datos, setDatos] = useState<DatosBlog>();
  const [estado, setEstado] = useState('Se guarda solo');
  const actual = useRef<DatosBlog>(undefined);
  const notas = useRef<Notas>({});
  const pendiente = useRef(false);
  const timer = useRef<number>(undefined);
  const toast = useToast();

  const guardar = useCallback(async (avisar = false) => {
    const copia = actual.current;
    if (!copia || !pendiente.current) return true;
    clearTimeout(timer.current);
    pendiente.current = false;
    try {
      await guardarBlog(copia, avisar);
      if (copia === actual.current) setEstado('Guardado');
      return true;
    } catch {
      if (copia === actual.current) {
        pendiente.current = true;
        setEstado(error);
        toast(error);
      }
      return false;
    }
  }, [toast]);

  useEffect(() => {
    let activo = true;
    Promise.all([leerBlog(), leer<Notas>('blog-notas')]).then(([data, guardadas]) => {
      if (!activo) return;
      notas.current = guardadas ?? {};
      actual.current = data;
      setDatos(data);
    }, () => setEstado(error));
    const flush = () => void guardar();
    window.addEventListener('blur', flush, true);
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', flush);
    return () => {
      activo = false;
      window.removeEventListener('blur', flush, true);
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', flush);
      flush();
    };
  }, [guardar]);

  function anotar(id: string, nota: Notas[string]) {
    notas.current[id] = { ...notas.current[id], ...nota };
    void guardarDato('blog-notas', notas.current).catch(() => toast(error));
  }

  async function cambiar(e: Entrada, modo: 'editar' | 'avisar' | 'borrar' = 'editar') {
    const data = actual.current!;
    const entradas = data.entradas.filter((x) => x.id !== e.id);
    if (modo !== 'borrar') entradas.unshift(e);
    const temas = e.tema && !data.temas.includes(e.tema) ? [...data.temas, e.tema] : data.temas;
    const siguiente = { entradas, temas };
    actual.current = siguiente;
    setDatos(siguiente);
    setEstado('Guardando…');
    pendiente.current = true;
    clearTimeout(timer.current);
    if (modo !== 'editar') {
      const ok = await guardar(true);
      if (!ok && actual.current === siguiente) {
        actual.current = data;
        setDatos(data);
      }
      return ok;
    }
    timer.current = window.setTimeout(() => void guardar(), 300);
    return true;
  }
  const ultima = (id: string) => actual.current?.entradas.find((e) => e.id === id);
  return { datos, estado, cambiar, ultima, guardar, notas: notas.current, anotar };
}

export default function Blog() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { datos, estado, cambiar, ultima, guardar, notas, anotar } = useBlog();
  const toast = useToast();
  const [filtro, filtrar] = useState('Todas');
  const [tema, elegir] = useState('');
  const [busca, buscar] = useState('');
  const [menu, setMenu] = useState<{ anchor: HTMLElement; options: Opcion[] }>();
  const cerrar = useCallback(() => setMenu(undefined), []);
  const [ver, setVer] = useState<Entrada>();
  const [borrar, setBorrar] = useState<Entrada>();
  const [slug, setSlug] = useState('');
  const [tip, setTip] = useState(true);
  useEffect(() => {
    window.scrollTo(0, 0);
    return () => { void guardar(); };
  }, [id, guardar]);
  useEffect(() => {
    if (!slug) return;
    const t = setTimeout(() => setSlug(''), 6000);
    return () => clearTimeout(t);
  }, [slug]);
  if (!datos) return <p role="status">{estado === error ? error : 'Cargando…'}</p>;

  function crear(i: number) {
    const id = crypto.randomUUID();
    anotar(id, { plantilla: i });
    void cambiar({ id, editada: ahora(), titulo: '', tema: '', foto: null, resumen: '', publicada: null,
      cuerpo: limpiar({ type: 'doc', content: plantillas[i].bloques }) });
    navigate('/blog/' + id);
  }

  if (id === 'nueva') return <>
    <Volver />
    <PageTitle title="¿Qué quieres escribir?" showDiscreet={false} />
    <p className="-mt-3.5 text-ink-2">La plantilla te deja los apartados puestos. Luego puedes cambiarlo todo.</p>
    <div className="grid gap-3.5 sm:grid-cols-2">
      {plantillas.map(({ nombre, detalle }, i) => <button key={nombre} onClick={() => crear(i)}
        className="grid content-start gap-1.5 rounded-card border border-line bg-surface p-[22px] text-left hover:border-accent-ink hover:bg-surface-2">
        <b className="font-serif text-[21px] font-medium">{nombre}</b><span className="text-ink-2">{detalle}</span>
      </button>)}
    </div>
  </>;

  if (id) {
    const entrada = datos.entradas.find((e) => e.id === id);
    if (!entrada) return <Navigate to="/blog" replace />;
    return <Suspense fallback={<p role="status">Cargando…</p>}>
      <Editor key={id} entrada={entrada} datos={datos} plantilla={plantillas[notas[id]?.plantilla ?? 3]} estado={estado} tip={tip} entendido={() => setTip(false)}
        cambiar={(e) => void cambiar({ ...e, editada: ahora() })}
        publicar={async () => {
          const usados = datos.entradas.map((x) => x.publicada?.slug ?? notas[x.id]?.primera?.slug ?? '');
          const e = publicar(entrada, usados, ahora(), notas[id]?.primera);
          if (await cambiar(e, 'avisar')) {
            setSlug(e.publicada!.slug);
            navigate('/blog');
          }
        }} />
    </Suspense>;
  }

  async function quitar(e: Entrada) {
    setBorrar(undefined);
    if (await cambiar(e, 'borrar')) toast('Entrada borrada', () => void cambiar(e, 'avisar'));
  }

  function acciones(e: Entrada): Opcion[] {
    const undo = () => void cambiar(e, 'avisar');
    const opciones: Opcion[] = [e.publicada
      ? { label: 'Ver en la web', action: () => window.open('/blog/' + e.publicada!.slug, '_blank', 'noopener') }
      : { label: 'Ver cómo quedará', action: () => setVer(e) }];
    if (cambios(e)) opciones.push({ label: 'Descartar cambios', action: async () => {
      if (await cambiar(descartar(e), 'avisar')) toast('Cambios descartados. La web sigue igual.', undo);
    } });
    opciones.push({ label: 'Duplicar', action: () => {
      void cambiar(duplicar(e, crypto.randomUUID(), ahora()));
      toast('Entrada duplicada como borrador');
    } });
    if (e.publicada) opciones.push({ label: 'Retirar de la web', action: async () => {
      const { slug, fecha } = e.publicada!;
      anotar(e.id, { primera: { slug, fecha } });
      if (await cambiar(retirar(e, ahora()), 'avisar')) toast('Retirada de la web. Sigue en borradores.', () => {
        // Keeps anything written since.
        const reciente = ultima(e.id);
        if (reciente) void cambiar({ ...reciente, publicada: e.publicada }, 'avisar');
      });
    } });
    opciones.push({ label: 'Borrar', action: () => e.publicada ? setBorrar(e) : quitar(e) });
    return opciones;
  }

  const lista = datos.entradas.filter((e) =>
    (filtro === 'Todas' || (filtro === 'Publicadas') === !!e.publicada) && (!tema || e.tema === tema) &&
    (!busca || [e.titulo, e.resumen, textoDe(e.cuerpo)].join(' ').toLowerCase().includes(busca.toLowerCase()))
  ).sort((a, b) => b.editada.localeCompare(a.editada));

  return <>
    <PageTitle title="Blog" showDiscreet={false}>
      <label className="flex min-h-11 items-center gap-2 rounded-control border border-field bg-surface px-3 focus-within:outline-2 focus-within:outline-accent-ink max-sm:w-full">
        <Icon name="search" size={18} />
        <input type="search" aria-label="Buscar en el blog" placeholder="Buscar" value={busca} onChange={(e) => buscar(e.target.value)}
          className="min-h-11 min-w-0 flex-1 focus-visible:outline-none sm:w-[190px]" />
      </label>
      <LinkButton to="/blog/nueva" variant="primary"><Icon name="plus" />Escribir entrada</LinkButton>
    </PageTitle>
    <div className="blog-filters flex flex-wrap items-center gap-3">
      <Segmented label="Filtrar por estado" options={['Todas', 'Borradores', 'Publicadas'].map((value) => ({ value, label: value }))} value={filtro} onChange={filtrar} />
      <select aria-label="Filtrar por tema" className="blog-input" value={tema} onChange={(e) => elegir(e.target.value)}>
        <option value="">Todos los temas</option>
        {datos.temas.map((t) => <option key={t}>{t}</option>)}
      </select>
    </div>
    <Card className="overflow-hidden">
      {lista.map((e) => <article key={e.id} className="blog-row">
        {e.foto ? <img src={e.foto.src} alt="" style={{ objectPosition: `50% ${e.foto.y}%` }} /> :
          <span aria-hidden="true">{e.titulo.replace(/^¿/, '')[0]?.toUpperCase()}</span>}
        <div className="min-w-0 wrap-anywhere">
          <h2 className="font-serif text-[19px] leading-[1.3] font-medium">
            <Link to={'/blog/' + e.id} className="text-ink after:absolute after:inset-0">{e.titulo || 'Sin título'}</Link>
          </h2>
          <p className="text-sm text-ink-2">{e.tema || 'Sin tema'}</p>
        </div>
        <Estado entrada={e} />
        <time className="text-sm text-ink-2">{e.publicada ? 'Publicada: ' + cuando(e.publicada.fecha) : 'Editada: ' + cuando(e.editada)}</time>
        <button type="button" className="relative grid size-11 place-items-center rounded-control hover:bg-page" aria-haspopup="menu"
          aria-label={'Más acciones para ' + (e.titulo || 'la entrada sin título')} onClick={(event) => setMenu({ anchor: event.currentTarget, options: acciones(e) })}>
          <Icon name="ellipsis" />
        </button>
      </article>)}
      {!lista.length && <div className="grid justify-items-center gap-2.5 px-5 py-11 text-center">
        <h2 className="font-serif text-[22px] font-medium">{datos.entradas.length ? 'No hay entradas que coincidan' : 'Aún no hay entradas'}</h2>
        {datos.entradas.length ? <Button onClick={() => { filtrar('Todas'); elegir(''); buscar(''); }}>Quitar los filtros</Button> : <>
          <p>Escribe la primera. Nadie la ve hasta que la publiques.</p>
          <LinkButton to="/blog/nueva" variant="primary">Escribir entrada</LinkButton>
        </>}
      </div>}
    </Card>
    {menu && <Menu {...menu} close={cerrar} />}
    {ver && <Vista entrada={ver} cerrar={() => setVer(undefined)} />}
    {borrar && <Dialogo titulo={`Borrar «${borrar.titulo}»`} cerrar={() => setBorrar(undefined)}>
      <p>Dejará de verse en la web. Si solo quieres ocultarla, elige «Retirar de la web».</p>
      <div className="blog-actions">
        <Button onClick={() => setBorrar(undefined)}>Cancelar</Button>
        <Button variant="primary" onClick={() => quitar(borrar)}>Borrar entrada</Button>
      </div>
    </Dialogo>}
    {slug && <div role="status" className="fixed bottom-24 left-1/2 z-10 flex -translate-x-1/2 items-center gap-4 rounded-control bg-invert-bg px-4 py-1 text-sm whitespace-nowrap text-invert-fg sm:bottom-6">
      Entrada publicada
      <a className="inline-flex min-h-11 items-center font-semibold text-inherit underline" href={'/blog/' + slug} target="_blank" rel="noopener">Ver en la web</a>
    </div>}
  </>;
}
