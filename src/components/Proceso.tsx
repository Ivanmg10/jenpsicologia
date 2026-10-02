import { proceso, procesoIntro } from "../data/site"
import Disclosure from "./Disclosure"
import Reveal from "./Reveal"

export default function Proceso() {
  return (
    <section id="proceso">
      <Reveal direction="right" className="mx-auto w-full max-w-6xl px-6 py-10 md:py-16">
        <div className="mx-auto mb-6 max-w-2xl text-center md:mb-10">
          <p className="mb-3 font-medium text-[var(--accent)] max-md:hidden">Proceso</p>
          <h2 className="mb-3 font-serif text-3xl text-[var(--text)] md:text-4xl lg:text-5xl">
            Fases de la terapia
          </h2>
          <p className="text-[var(--text-muted)] max-md:hidden">{procesoIntro}</p>
        </div>

        <div className="mx-auto grid max-w-4xl gap-4 md:grid-cols-3 md:gap-8">
          {proceso.map((item, i) => (
            <div
              key={item.title}
              className="grid grid-cols-[auto_1fr] items-center gap-x-4 rounded-[var(--radius-card)] border border-[var(--border)] border-t-4 border-t-[var(--brand-red)] bg-[var(--surface)] p-5 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-xl md:flex md:flex-col md:items-stretch md:p-8"
            >
              <span className="flex h-11 w-11 md:mb-4 items-center justify-center rounded-full bg-[var(--brand-red)] font-serif text-lg font-semibold text-white">
                {i + 1}
              </span>
              <Disclosure title={item.title} className="col-span-2">
                {item.description}
              </Disclosure>
            </div>
          ))}
        </div>
      </Reveal>
    </section>
  )
}
