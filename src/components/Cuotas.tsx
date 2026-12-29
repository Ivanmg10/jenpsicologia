import type { CSSProperties } from "react"
import { cuotas, cuotasIntro, siteInfo, textos } from "../data/site"

export default function Cuotas() {
  const { price, duration } = cuotas[0]
  const comun = cuotas.every(q => q.price === price && q.duration === duration)
  return (
    <section className="vs" id="cuotas">
      <div className="iz">
        <h2>{textos.cuotas}</h2>
        {comun && <>
          <p className="eu" aria-label={price.replace("€", " euros")}>
            {[...price].map((n, i) => <span className="ln" key={i}><span style={{ "--i": i } as CSSProperties}>{n}</span></span>)}
          </p>
          <p className="mi">{textos.duracion}</p>
        </>}
      </div>
      <div className="de">
        <p>{cuotasIntro}</p>
        <ul>{cuotas.map(q => (
          <li key={q.mode}>
            <span className="ii">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d={q.mode === "online" ? "M3 7h12v10H3z M15 11l6-3v8l-6-3" : "M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z M12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z"} />
              </svg>
            </span>
            <div>
              <h3>{q.title}</h3>
              {!comun && <p><b>{q.price}</b> / {q.duration} por sesión</p>}
              <p>{q.mode === "presencial" ? <a href={siteInfo.mapsUrl}>{q.description}</a> : q.description}</p>
            </div>
            <a className={q.highlighted ? "bt on" : "bt"} href="#contacto">Reservar {q.title.toLowerCase()}</a>
          </li>
        ))}</ul>
      </div>
    </section>
  )
}
