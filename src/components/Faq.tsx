import { useState } from "react"
import { faq } from "../data/site"
import Reveal from "./Reveal"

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
      <Reveal direction="right" className="mx-auto w-full max-w-3xl px-6 py-16">
        <div className="mb-10 text-center">
          <p className="mb-3 font-medium text-[var(--accent)]">Preguntas frecuentes</p>
          <h2 className="font-serif text-3xl text-[var(--text)] md:text-4xl">
            ¿Tienes dudas?
          </h2>
        </div>

        <div className="space-y-4">
          {faq.map((item, i) => {
            const isOpen = openIndexes.has(i)
            const panelId = `faq-panel-${i}`

            return (
              <div
                key={item.question}
                className={`rounded-2xl border border-[var(--border)] bg-[var(--surface)] transition-shadow duration-300 ${
                  isOpen ? "shadow-sm" : ""
                }`}
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => toggle(i)}
                  className="flex w-full cursor-pointer items-center justify-between gap-4 p-6 text-left font-medium text-[var(--text)]"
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
                  className="grid transition-[grid-template-rows] duration-300 ease-in-out"
                  style={{ gridTemplateRows: isOpen ? "1fr" : "0fr" }}
                >
                  <div className="overflow-hidden">
                    <p className="px-6 pb-6 text-sm text-[var(--text-muted)]">{item.answer}</p>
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
