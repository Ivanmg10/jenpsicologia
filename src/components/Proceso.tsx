import { proceso, procesoIntro } from "../data/site"
import Reveal from "./Reveal"

export default function Proceso() {
  return (
    <section id="proceso">
      <Reveal direction="right" className="mx-auto w-full max-w-6xl px-6 py-16">
        <div className="mx-auto mb-10 max-w-2xl text-center">
          <p className="mb-3 font-medium text-[var(--accent)]">Proceso</p>
          <h2 className="mb-3 font-serif text-3xl text-[var(--text)] md:text-4xl lg:text-5xl">
            Fases de la terapia
          </h2>
          <p className="text-[var(--text-muted)]">{procesoIntro}</p>
        </div>

        <div className="mx-auto grid max-w-4xl gap-8 md:grid-cols-3">
          {proceso.map((item, i) => (
            <div
              key={item.title}
              className="flex flex-col rounded-[var(--radius-card)] border border-[var(--border)] border-t-4 border-t-[var(--brand-red)] bg-[var(--surface)] p-8 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-xl"
            >
              <span className="mb-4 flex h-11 w-11 items-center justify-center rounded-full bg-[var(--brand-red)] font-serif text-lg font-semibold text-white">
                {i + 1}
              </span>
              <h3 className="mb-3 font-serif text-xl text-[var(--text)]">{item.title}</h3>
              <p className="text-sm text-[var(--text-muted)]">{item.description}</p>
            </div>
          ))}
        </div>
      </Reveal>
    </section>
  )
}
