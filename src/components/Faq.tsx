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
      <Reveal className="mx-auto w-full max-w-3xl px-6 py-12 md:py-24">
        <h2 className="mb-6 text-center font-serif text-3xl leading-tight text-[var(--text)] md:mb-12 md:text-5xl">
          ¿Tienes dudas?
        </h2>

        <div className="divide-y divide-[var(--border)] rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)]">
          {faq.map((item, i) => {
            const isOpen = openIndexes.has(i)
            const panelId = `faq-panel-${i}`

            return (
              <div key={item.question}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => toggle(i)}
                  className="flex min-h-14 w-full items-center justify-between gap-4 px-5 py-4 text-left font-medium text-[var(--text)] transition-colors hover:text-[var(--accent)] md:px-8 md:py-6"
                >
                  {item.question}
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    focusable="false"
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
                      className={`px-5 pb-5 text-sm leading-relaxed text-[var(--text-muted)] transition-[opacity,translate] duration-200 ease-out md:px-8 md:pb-7 md:text-base ${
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
                              <span className="tabular-nums">{h.horas}</span>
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
