import { useState } from "react"
import cara from "../assets/foto-cara.jpg"
import Enredadera from "../components/Enredadera"
import { navLinks, siteInfo, textos } from "../data/site"
import { usePagina } from "../hooks/usePagina"
import Cuerpo from "./Cuerpo"
import { fotoSegura, textoDe, type Publicada } from "./modelo"
import { useBlog } from "./publico"

const fecha = new Intl.DateTimeFormat("es-ES", { dateStyle: "long" })
const nombre = navLinks[3].label

// La enredadera acompaña al texto: alto aproximado del cuerpo entre lo que mide cada pieza.
function piezas({ cuerpo }: Publicada) {
  const alto = (cuerpo.content?.length ?? 0) * 75 + textoDe(cuerpo).length / 2
  return Math.max(1, Math.min(5, Math.round((alto - 140) / 260)))
}

function portada({ foto }: Publicada, clase?: string) {
  const src = fotoSegura(foto?.src)
  return foto && src ? (
    <img className={clase} src={src} alt={foto.alt} width="1024" height="768" loading="lazy"
      style={{ objectPosition: `50% ${foto.y}%` }} />
  ) : null
}

function Listado({ entradas }: { entradas: Publicada[] }) {
  const [filtro, filtrar] = useState<string | null>(null)
  const temas = [null, ...new Set(entradas.map(e => e.tema))]
  const actual = temas.includes(filtro) ? filtro : null
  const filas = actual === null ? entradas.slice(1) : entradas.filter(e => e.tema === actual)
  const primera = entradas[0]
  const foto = primera && portada(primera)
  return (
    <>
      <header className="bh">
        <h1>{nombre}</h1>
        <div className="g0"><div className="gar ltr"><Enredadera cantidad={9} /></div></div>
        {primera ? (
          <a className={foto ? "ds" : "ds sf"} href={"/blog/" + primera.slug}>
            {foto}
            <div>
              <p>{primera.tema}, {fecha.format(new Date(primera.fecha))}</p>
              <h2>{primera.titulo}</h2>
              <p>{primera.resumen}</p>
            </div>
          </a>
        ) : <p className="nh">{textos.vacio}</p>}
      </header>
      <div className="tm" role="group" aria-label="Filtrar por tema">
        {entradas.length > 1 && temas.map(tema => (
          <button key={tema === null ? "todas" : "tema-" + tema} type="button" aria-pressed={tema === actual} onClick={() => filtrar(tema)}>
            {tema ?? "Todas"}
          </button>
        ))}
      </div>
      <section className="ls" aria-label="Entradas">
        {filas.map(e => {
          const imagen = portada(e)
          return (
            <a key={e.slug} className={imagen ? "po" : "po sf"} href={"/blog/" + e.slug}>
              <p className="mt">{e.tema}<br />{fecha.format(new Date(e.fecha))}</p>
              <div><h2>{e.titulo}</h2><p>{e.resumen}</p></div>
              {imagen}
            </a>
          )
        })}
      </section>
    </>
  )
}

export default function Blog({ slug }: { slug?: string }) {
  const { estado, entradas } = useBlog()
  const entrada = entradas.find(e => e.slug === slug)
  const titulo = slug && estado === "listo" ? entrada?.titulo ?? textos.entrada : nombre
  usePagina(titulo, entrada?.resumen ?? titulo + " | " + siteInfo.brandName)
  if (estado === "cargando") return <header className="bh" aria-busy="true" />
  if (!slug) return <Listado entradas={entradas} />
  if (!entrada) return <header className="ah sf"><h1>{textos.entrada}</h1><p><a href="/blog">{textos.verBlog}</a></p></header>

  const imagen = portada(entrada, "im")
  const otras = entradas.filter(e => e !== entrada).slice(0, 2)
  return (
    <>
      <article>
        <header className={imagen ? "ah" : "ah sf"}>
          <p><a href="/blog">{nombre}</a>, {entrada.tema}</p>
          <h1>{entrada.titulo}</h1>
          <div className="by">
            <img src={cara} alt="" width="840" height="1060" loading="lazy" />
            <p>{siteInfo.fullName}<br />{fecha.format(new Date(entrada.fecha))}</p>
          </div>
          {imagen}
        </header>
        <div className={imagen ? "ar" : "ar sf"}>
          <div className="pt"><Enredadera cantidad={piezas(entrada)} /></div>
          <Cuerpo nodo={entrada.cuerpo} />
        </div>
      </article>
      {otras.length > 0 && (
        <section className="sg">
          <h2>{textos.seguir}</h2>
          {otras.map(e => <a key={e.slug} href={"/blog/" + e.slug}>{portada(e)}<h3>{e.titulo}</h3></a>)}
        </section>
      )}
    </>
  )
}
