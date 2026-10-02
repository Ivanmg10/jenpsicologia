import { enfoque, enfoqueIntro } from "../data/site"
import Disclosure from "./Disclosure"
import ParaMi from "./ParaMi"
import Reveal from "./Reveal"

export default function Enfoque() {
  return (
    <section id="enfoque" className="bg-[var(--bg-alt)]">
      <Reveal direction="left" className="mx-auto w-full max-w-6xl px-6 py-10 md:py-16">
        <div className="mx-auto mb-6 max-w-2xl text-center md:mb-10">
          <p className="mb-3 font-medium text-[var(--accent)] max-md:hidden">Enfoque</p>
          <h2 className="mb-3 font-serif text-3xl text-[var(--text)] md:text-4xl lg:text-5xl">
            Formación y enfoque terapéutico
          </h2>
          <p className="text-[var(--text-muted)] max-md:hidden">{enfoqueIntro}</p>
        </div>

        <div className="mx-auto grid max-w-4xl gap-4 md:grid-cols-2 md:gap-8">
          {enfoque.map((item) => (
            <div
              key={item.title}
              className="flex flex-col rounded-[var(--radius-card)] border border-[var(--border)] border-t-4 border-t-[var(--brand-green)] bg-[var(--surface)] p-5 shadow-sm md:p-8 transition-all duration-300 hover:-translate-y-1 hover:shadow-xl"
            >
              <Disclosure title={item.title}>{item.description}</Disclosure>
            </div>
          ))}
        </div>

        <ParaMi />
      </Reveal>
    </section>
  )
}
