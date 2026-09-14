import { faq } from "../data/site"
import Reveal from "./Reveal"

export default function Faq() {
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
          {faq.map((item) => (
            <details
              key={item.question}
              className="group rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 open:shadow-sm"
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium text-[var(--text)] marker:content-none">
                {item.question}
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  className="shrink-0 text-[var(--accent)] transition-transform duration-200 group-open:rotate-180"
                  aria-hidden="true"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 9l6 6 6-6" />
                </svg>
              </summary>
              <p className="mt-3 text-sm text-[var(--text-muted)]">{item.answer}</p>
            </details>
          ))}
        </div>
      </Reveal>
    </section>
  )
}
