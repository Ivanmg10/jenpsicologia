import { proceso, procesoIntro } from "../data/site"
import Reveal from "./Reveal"

export default function Proceso() {
  return (
    <section id="proceso">
      <Reveal direction="right" className="mx-auto w-full max-w-6xl px-6 py-16">
        <div className="mx-auto mb-12 max-w-2xl text-center">
          <p className="mb-3 font-medium text-[var(--accent)]">Proceso</p>
          <h2 className="mb-3 font-serif text-3xl text-[var(--text)] md:text-4xl lg:text-5xl">
            Fases de la terapia
          </h2>
          <p className="text-[var(--text-muted)]">{procesoIntro}</p>
        </div>

        <div className="relative mx-auto grid max-w-4xl gap-10 md:grid-cols-3">
          <div
            className="absolute top-6 right-[16.666%] left-[16.666%] hidden h-px bg-[var(--border)] md:block"
            aria-hidden="true"
          />

          {proceso.map((item, i) => (
            <div key={item.title} className="relative flex flex-col items-center text-center">
              <span className="relative z-10 mb-4 flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[var(--brand-red)] font-serif text-lg font-semibold text-white">
                {i + 1}
              </span>
              <h3 className="mb-2 font-serif text-xl text-[var(--text)]">{item.title}</h3>
              <p className="text-sm text-[var(--text-muted)]">{item.description}</p>
            </div>
          ))}
        </div>
      </Reveal>
    </section>
  )
}
