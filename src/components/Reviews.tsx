import { type CSSProperties, useState } from "react"
import { doctoraliaStats, reviews, textos } from "../data/site"
import { MOBILE_QUERY, useMediaQuery } from "../hooks/useMediaQuery"
import { Stars } from "./Icons"

export default function Reviews() {
  const [pausa, parar] = useState(false)
  const columnas = useMediaQuery(MOBILE_QUERY) ? 2 : 3
  return (
    <section id="reviews" className={pausa ? "op quieto" : "op"}>
      <div className="ti">
        <h2>{textos.opiniones}</h2>
        <p className="es"><Stars />{doctoraliaStats.count} reseñas · {doctoraliaStats.average.toFixed(1).replace(".", ",")} en Doctoralia</p>
        <button className="pa" type="button" aria-pressed={pausa} onClick={() => parar(!pausa)}>
          {pausa ? "Reanudar movimiento" : "Parar movimiento"}
        </button>
      </div>
      <div className="cols">
        {[42, 32, 38].slice(0, columnas).map((segundos, i) => {
          const tarjetas = reviews.filter((_, n) => n % columnas === i).map(r => (
            <figure key={r.author}>
              <blockquote>«{r.quote}»</blockquote>
              <figcaption><strong>{r.author}</strong><span>{r.date}</span></figcaption>
            </figure>
          ))
          return (
            <div className="col" key={i} role="region" aria-label={`Columna de reseñas ${i + 1}`} tabIndex={0}>
              <div className="tr" style={{ "--v": segundos + "s" } as CSSProperties}>
                <div>{tarjetas}</div><div aria-hidden="true">{tarjetas}</div>
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}
