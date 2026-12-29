import { useState, type ReactNode } from 'react';
import { enlaceSeguro, fotoSegura, type Contenido, type Nodo } from '../../../../src/blog/modelo';
import { Button, Segmented } from '../../ui';
import { Dialogo } from './Controles';

function Bloque({ nodo }: { nodo: Nodo }) {
  const { type, attrs } = nodo;
  const hijos = nodo.content?.map((n, i) => <Bloque key={i} nodo={n} />);
  switch (type) {
    case 'text': {
      let texto: ReactNode = nodo.text;
      for (const marca of nodo.marks ?? []) {
        if (marca.type === 'bold') texto = <strong>{texto}</strong>;
        if (marca.type === 'italic') texto = <em>{texto}</em>;
        const href = enlaceSeguro(marca.attrs?.href);
        if (marca.type === 'link' && href) texto = <a href={href} target="_blank" rel="noopener noreferrer">{texto}</a>;
      }
      return texto;
    }
    case 'heading': return attrs?.level === 3 ? <h3>{hijos}</h3> : <h2>{hijos}</h2>;
    case 'bulletList': return <ul>{hijos}</ul>;
    case 'orderedList': return <ol>{hijos}</ol>;
    case 'listItem': return <li>{hijos}</li>;
    case 'blockquote': return <blockquote>{hijos}</blockquote>;
    case 'horizontalRule': return <hr />;
    case 'hardBreak': return <br />;
    case 'paragraph': return <p>{hijos}</p>;
    case 'recuadro': return <div className="blog-box">{hijos}</div>;
    case 'cita': return <div><span className="blog-cta">{String(attrs?.texto ?? '')}</span></div>;
    case 'foto': {
      const src = fotoSegura(attrs?.src);
      return src && <figure><img className={attrs?.ancha ? 'wide' : ''} src={src} alt={String(attrs?.alt ?? '')} />
        {!!attrs?.pie && <figcaption className="mt-2 text-sm">{String(attrs.pie)}</figcaption>}</figure>;
    }
    case 'doc': return <div>{hijos}</div>;
  }
}

export function Vista({ entrada, cerrar }: { entrada: Contenido; cerrar: () => void }) {
  const [modo, setModo] = useState('Ordenador');
  const { titulo, foto, cuerpo } = entrada;
  return <Dialogo titulo="Así se verá" cerrar={cerrar} grande>
    <div className="flex flex-wrap items-center gap-3 bg-page px-[clamp(16px,4vw,48px)] py-2.5">
      <b className="mr-auto max-sm:sr-only">Así se verá</b>
      <Segmented label="Tamaño" value={modo} onChange={setModo} options={['Ordenador', 'Móvil'].map((value) => ({ value, label: value }))} />
      <Button onClick={cerrar}>Seguir escribiendo</Button>
    </div>
    <div className="flex-1 overflow-auto p-6 max-sm:p-0" tabIndex={0}>
      <div className={`blog-paper mx-auto rounded-lg ${modo === 'Móvil' ? 'mobile' : ''}`}>
        <article className="mx-auto max-w-[720px]">
          <h1 className="blog-title">{titulo || 'Sin título'}</h1>
          {foto && <img className="blog-cover my-5" src={foto.src} alt={foto.alt} style={{ objectPosition: `50% ${foto.y}%` }} />}
          <Bloque nodo={cuerpo} />
        </article>
      </div>
    </div>
  </Dialogo>;
}
