import { Fragment, type ReactNode } from "react"
import { enlaceSeguro, fotoSegura, type Nodo } from "./modelo"

function pintar(nodo: Nodo, primero = false): ReactNode {
  const { type, attrs = {}, content = [] } = nodo
  const hijos = () => content.map((hijo, i) => <Fragment key={i}>{pintar(hijo)}</Fragment>)
  const idioma = content[0]?.text?.startsWith("Lorem ipsum") ? "la" : undefined
  switch (type) {
    case "text": {
      let texto: ReactNode = nodo.text
      for (const marca of nodo.marks ?? []) {
        if (marca.type === "bold") texto = <strong>{texto}</strong>
        if (marca.type === "italic") texto = <em>{texto}</em>
        if (marca.type === "link") {
          const href = enlaceSeguro(marca.attrs?.href)
          if (href) texto = <a href={href} rel={href.startsWith("http") ? "noopener" : undefined}>{texto}</a>
        }
      }
      return texto
    }
    case "paragraph": return <p className={primero ? "ent0" : undefined} lang={idioma}>{hijos()}</p>
    case "heading":
      if (attrs.level === 2) return <h2 lang={idioma}>{hijos()}</h2>
      if (attrs.level === 3) return <h3 lang={idioma}>{hijos()}</h3>
      return null
    case "hardBreak": return <br />
    case "horizontalRule": return <hr />
    case "blockquote": return <blockquote>{hijos()}</blockquote>
    case "bulletList": return <ul>{hijos()}</ul>
    case "orderedList": return <ol>{hijos()}</ol>
    case "listItem": return <li>{hijos()}</li>
    case "recuadro": return <div className="rc">{hijos()}</div>
    case "foto": {
      const src = fotoSegura(attrs.src)
      if (!src) return null
      return (
        <figure className={attrs.ancha ? "w" : undefined}>
          <img src={src} alt={String(attrs.alt ?? "")} loading="lazy" width="1024" height="768" />
          {attrs.pie ? <figcaption>{String(attrs.pie)}</figcaption> : null}
        </figure>
      )
    }
    case "cita": return attrs.texto ? <p><a className="bt on" href="#contacto">{String(attrs.texto)}</a></p> : null
    default: return null
  }
}

export default function Cuerpo({ nodo }: { nodo: Nodo }) {
  if (nodo.type !== "doc") return null
  const bloques = nodo.content ?? []
  const primero = bloques.findIndex(b => b.type === "paragraph")
  return <div className="cp">{bloques.map((b, i) => <Fragment key={i}>{pintar(b, i === primero)}</Fragment>)}</div>
}
