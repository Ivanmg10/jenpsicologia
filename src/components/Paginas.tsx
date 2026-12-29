import { Fragment, type CSSProperties } from "react"
import foto from "../assets/foto.jpg"
import cara from "../assets/foto-cara.jpg"
import planta from "../assets/foto-planta.jpg"
import manos from "../assets/foto-manos.jpg"
import { bio, enfoque, fotos, highlights, navLinks, pendientes, siteInfo, terapias, textos } from "../data/site"
import { usePagina } from "../hooks/usePagina"
import Cuotas from "./Cuotas"
import Enredadera from "./Enredadera"
import Faq from "./Faq"
import Proceso from "./Proceso"
import Reviews from "./Reviews"

export function Inicio() {
  usePagina(`${siteInfo.brandName} | ${siteInfo.fullName} – Psicóloga en Murcia`, textos.descripcion, true)
  return (
    <>
      <header className="hero" id="inicio">
        <div className="foto"><img src={foto} alt={fotos.retrato} width="1024" height="1536" fetchPriority="high" /></div>
        <div className="tx">
          <p className="h0">{siteInfo.title}</p>
          <h1>{siteInfo.tagline.map((linea, i) => (
            <Fragment key={linea}>
              {i > 0 && " "}<span className="ln"><span style={{ "--i": i } as CSSProperties}>{linea}</span></span>
            </Fragment>
          ))}</h1>
          <a className="cta h0" href="#contacto">{textos.agendar}</a>
        </div>
        <a className="baja" href="#presentacion">
          {textos.bajar}
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 5v14m-6-6 6 6 6-6" />
          </svg>
        </a>
      </header>
      <section className="bio" id="presentacion">
        <p className="lead">{bio.intro.split(" ").map((palabra, i) =>
          <Fragment key={i}>{i > 0 && " "}<span className="w">{palabra}</span></Fragment>
        )}</p>
        <ul>{highlights.map(h => <li key={h.label}>{h.label}</li>)}</ul>
        <p className="st">{bio.story}</p>
        <nav aria-label="Páginas">{navLinks.slice(1, 4).map(n => <a key={n.href} href={n.href}>{n.label}</a>)}</nav>
      </section>
      <section className="ef" id="enfoque">
        <div className="fo"><img src={manos} alt={fotos.manos} width="1020" height="900" loading="lazy" /></div>
        <div className="v"><Enredadera cantidad={3} /></div>
        <div className="bd">
          <h2>{textos.enfoque}</h2>
          <div className="dos">{enfoque.map(e => <article key={e.title}><h3>{e.title}</h3><p>{e.description}</p></article>)}</div>
        </div>
      </section>
      <Proceso />
      <Cuotas />
      <Reviews />
      <Faq />
    </>
  )
}

export function Presentacion() {
  usePagina(navLinks[1].label, bio.intro)
  return (
    <>
      <section className="p1">
        <h1>{siteInfo.fullName}</h1>
        <img className="r" src={foto} alt={fotos.retrato} width="1024" height="1536" loading="lazy" />
        <p>{bio.intro}</p>
      </section>
      <section className="p2">
        <img className="i1" src={planta} alt={fotos.planta} width="696" height="1320" loading="lazy" />
        <p className="st">{bio.story}</p>
        <div className="lx" lang="la">{pendientes.map(([titulo, texto]) => <p key={titulo}>{texto}</p>)}</div>
        <img className="i2" src={cara} alt={fotos.cara} width="840" height="1060" loading="lazy" />
      </section>
    </>
  )
}

export function Terapias() {
  usePagina(navLinks[2].label, enfoque.map(e => e.title).join(". "))
  return (
    <>
      <header className="th">
        <h1>{navLinks[2].label}</h1>
        <img src={planta} alt={fotos.planta + " de la consulta"} width="696" height="1320" loading="lazy" />
        <ul>{terapias.map(t => <li key={t.id}><a href={"#" + t.id} lang={t.id === "otra" ? "la" : undefined}>{t.title}</a></li>)}</ul>
      </header>
      {terapias.map(t => {
        const otra = t.id === "otra"
        const idioma = otra ? "la" : undefined
        const retrato = t.id === "adolescentes"
        return (
          <section className={retrato ? "te iz" : "te"} id={t.id} key={t.id}>
            {!retrato && <div className="pt"><Enredadera cantidad={otra ? 2 : 3} invertida={otra} /></div>}
            <div className="bd">
              <h2 lang={idioma}>{t.title}</h2>
              <p className="ld" lang={idioma}>{t.description}</p>
              <dl>{pendientes.map(([titulo, texto]) => <div key={titulo}><dt>{titulo}</dt><dd lang="la">{texto}</dd></div>)}</dl>
            </div>
            {retrato && <img className="fo" src={cara} alt={fotos.cara} width="840" height="1060" loading="lazy" />}
          </section>
        )
      })}
      <Proceso />
    </>
  )
}

export function Desconocida() {
  usePagina(textos.error, textos.error)
  return <header className="ah"><h1>{textos.error}</h1><p><a href="/">{navLinks[0].label}</a></p></header>
}
