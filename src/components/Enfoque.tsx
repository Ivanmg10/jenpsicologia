import { enfoque, enfoqueIntro } from "../data/site"
import ParaMi from "./ParaMi"
import Reveal from "./Reveal"

export default function Enfoque() {
  return (
    <section id="enfoque" className="bg-[var(--bg-alt)]">
      <Reveal direction="left" className="mx-auto w-full max-w-6xl px-6 py-16">
        <div className="mx-auto mb-10 max-w-2xl text-center">
          <p className="mb-3 font-medium text-[var(--accent)]">Enfoque</p>
          <h2 className="mb-3 font-serif text-3xl text-[var(--text)] md:text-4xl lg:text-5xl">
            Formación y enfoque terapéutico
          </h2>
          <p className="text-[var(--text-muted)]">{enfoqueIntro}</p>
        </div>

        <div className="mx-auto grid max-w-4xl gap-8 md:grid-cols-2">
          {enfoque.map((item) => (
            <div
              key={item.title}
              className="flex flex-col rounded-[var(--radius-card)] border border-[var(--border)] border-t-4 border-t-[var(--brand-green)] bg-[var(--surface)] p-8 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-xl"
            >
              <h3 className="mb-3 font-serif text-xl text-[var(--text)]">{item.title}</h3>
              <p className="text-sm text-[var(--text-muted)]">{item.description}</p>
            </div>
          ))}
        </div>

        <ParaMi />
      </Reveal>
    </section>
  )
}
