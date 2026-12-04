import { paraMi } from "../data/site"
import { LeafIcon } from "./Icons"

// La pregunta es lo que la persona se está haciendo: va como titular. Las
// especialidades se leen como texto corrido separado por hojas, no como
// botones, porque no se pueden pulsar.
export default function ParaMi() {
  return (
    <div
      id="para-mi"
      className="mt-10 rounded-[var(--radius-feature)] bg-[var(--dark-surface)] px-6 py-8 md:mt-20 md:px-14 md:py-16"
    >
      <div className="grid gap-8 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:gap-16">
        <div>
          <h3 className="font-serif text-2xl leading-snug text-[var(--dark-heading)] md:text-4xl">
            {paraMi.eyebrow}
          </h3>
          <p className="mt-4 leading-relaxed text-[var(--dark-muted)] md:mt-6 md:text-lg">{paraMi.heading}</p>
        </div>

        <div>
          <p className="mb-4 text-sm font-medium text-[var(--dark-eyebrow)] md:mb-6">{paraMi.description}</p>
          <ul className="flex flex-wrap items-center gap-x-4 gap-y-1.5 font-serif text-lg leading-snug text-[var(--dark-heading)] md:gap-x-6 md:gap-y-3 md:text-[1.7rem]">
            {paraMi.tags.map((tag) => (
              <li key={tag} className="inline-flex items-center gap-2 md:gap-3">
                <LeafIcon size={14} className="shrink-0 text-[var(--dark-eyebrow)] opacity-80" />
                {tag}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  )
}
