import { enfoque, enfoqueIntro } from "../data/site"
import Disclosure from "./Disclosure"
import { LeafIcon } from "./Icons"
import ParaMi from "./ParaMi"
import Reveal from "./Reveal"

// Frase sacada tal cual del primer bloque: resume la postura de la consulta
// y da a la columna izquierda algo que leer mientras la derecha avanza.
const pullQuote = "Nunca hay procesos terapéuticos buenos o malos; simplemente diferentes."

export default function Enfoque() {
  return (
    <section id="enfoque" className="bg-[var(--bg-alt)]">
      <Reveal className="mx-auto w-full max-w-6xl px-6 py-12 md:py-24">
        <div className="grid gap-8 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:gap-16">
          <div className="self-start md:sticky md:top-[calc(var(--navbar-height,4.5rem)+2rem)]">
            <h2 className="font-serif text-3xl leading-tight text-[var(--text)] md:text-5xl">
              Formación y enfoque terapéutico
            </h2>
            <p className="mt-4 text-[var(--text-muted)] max-md:hidden">{enfoqueIntro}</p>
            <p
              aria-hidden="true"
              className="mt-12 max-w-sm font-serif text-2xl leading-snug text-[var(--accent-2)] italic max-md:hidden"
            >
              <LeafIcon size={22} className="mb-4 text-[var(--brand-green)]" />
              {pullQuote}
            </p>
          </div>

          <ul className="divide-y divide-[var(--border-strong)]/40 max-md:rounded-[var(--radius-card)] max-md:border max-md:border-[var(--border)] max-md:bg-[var(--surface)] max-md:px-5 md:border-t md:border-[var(--border-strong)]/40">
            {enfoque.map((item) => (
              <li key={item.title} className="max-md:py-2 md:py-10">
                <Disclosure title={item.title}>{item.description}</Disclosure>
              </li>
            ))}
          </ul>
        </div>

        <ParaMi />
      </Reveal>
    </section>
  )
}
