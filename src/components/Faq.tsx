import { useState } from "react"
import { faq, horario } from "../data/site"
import Reveal from "./Reveal"

function renderAnswer(answer: string, bold?: string) {
  if (!bold) return answer
  const index = answer.indexOf(bold)
  if (index === -1) return answer
  return (
    <>
      {answer.slice(0, index)}
      <strong className="font-semibold text-[var(--text)]">{bold}</strong>
      {answer.slice(index + bold.length)}
    </>
  )
}

export default function Faq() {
  const [openIndexes, setOpenIndexes] = useState<Set<number>>(new Set())

  function toggle(i: number) {
    setOpenIndexes((prev) => {
      const next = new Set(prev)
      if (next.has(i)) {
        next.delete(i)
      } else {
        next.add(i)
      }
      return next
    })
  }

  return (
    <section id="faq">
      <Reveal direction="right" className="mx-auto w-full max-w-3xl px-6 py-16 max-md:py-10">
        <div className="mb-10 text-center max-md:mb-6">
          <p className="mb-3 font-medium text-[var(--accent)] max-md:hidden">Preguntas frecuentes</p>
          <h2 className="font-serif text-3xl text-[var(--text)] md:text-4xl">
            ¿Tienes dudas?
          </h2>
        </div>

        <div className="max-md:divide-y max-md:divide-[var(--border)] max-md:rounded-[var(--radius-card)] max-md:border max-md:border-[var(--border)] max-md:bg-[var(--surface)] md:space-y-4">
          {faq.map((item, i) => {
            const isOpen = openIndexes.has(i)
            const panelId = `faq-panel-${i}`

            return (
              <div
                key={item.question}
                className={`transition-shadow duration-300 md:rounded-[var(--radius-card)] md:border md:border-[var(--border)] md:bg-[var(--surface)] ${
                  isOpen ? "md:shadow-sm" : ""
                }`}
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => toggle(i)}
                  className="flex w-full cursor-pointer items-center justify-between gap-4 p-6 text-left max-md:px-5 max-md:py-4 font-medium text-[var(--text)]"
                >
                  {item.question}
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    className={`shrink-0 text-[var(--accent)] transition-transform duration-300 ease-in-out ${
                      isOpen ? "rotate-180" : ""
                    }`}
                    aria-hidden="true"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 9l6 6 6-6" />
                  </svg>
                </button>

                <div
                  id={panelId}
                  aria-hidden={!isOpen}
                  inert={!isOpen}
                  className="grid transition-[grid-template-rows] duration-300 ease-in-out"
                  style={{ gridTemplateRows: isOpen ? "1fr" : "0fr" }}
                >
                  <div className="overflow-hidden">
                    <div
                      className={`px-6 pb-6 text-sm text-[var(--text-muted)] transition-[opacity,translate] duration-200 ease-out max-md:px-5 max-md:pb-4 ${
                        isOpen ? "translate-y-0 opacity-100" : "-translate-y-1 opacity-0"
                      }`}
                    >
                      <p>{renderAnswer(item.answer, item.bold)}</p>
                      {item.schedule && (
                        <ul className="mt-3">
                          {horario.map((h) => (
                            <li
                              key={h.dia}
                              className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-[var(--border)] py-2 last:border-b-0"
                            >
                              <span className="font-medium text-[var(--text)]">{h.dia}</span>
                              <span>{h.horas}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </Reveal>
    </section>
  )
}
