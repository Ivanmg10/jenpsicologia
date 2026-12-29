import { useState } from "react"
import { faq, horario, textos } from "../data/site"

export function Horario() {
  return <ul>{horario.map(h => <li key={h.dia}>{h.dia}: {h.horas}</li>)}</ul>
}

function Pregunta({ item, indice }: { item: typeof faq[number], indice: number }) {
  const [abierta, abrir] = useState(indice === 0)
  const id = "r" + indice
  const { question, answer, bold, schedule } = item
  const [antes, despues] = bold ? answer.split(bold) : [answer]
  return (
    <div className="fi">
      <h3>
        <button type="button" aria-expanded={abierta} aria-controls={id} onClick={() => abrir(!abierta)}>
          {question}
          <span>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M6 9l6 6 6-6" />
            </svg>
          </span>
        </button>
      </h3>
      <div className="pn" id={id} data-c={abierta ? undefined : "1"} aria-hidden={!abierta}>
        <div><div className="tt">
          <p>{antes}{bold && <strong>{bold}</strong>}{despues}</p>
          {schedule && <Horario />}
        </div></div>
      </div>
    </div>
  )
}

export default function Faq() {
  return (
    <section className="dq" id="faq">
      <h2>{textos.faq}</h2>
      <div className="q">{faq.map((item, i) => <Pregunta key={item.question} item={item} indice={i} />)}</div>
    </section>
  )
}
