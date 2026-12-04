import { doctoraliaStats, reviews } from "../data/site"
import { MOBILE_QUERY, useMediaQuery } from "../hooks/useMediaQuery"
import { Stars } from "./Icons"
import Reveal from "./Reveal"

const rating = doctoraliaStats.average.toFixed(1).replace(".", ",")
const [featured, ...rest] = reviews

// Todas las reseñas son de 5 estrellas: se dice una vez arriba, no en cada cita.
// Una cita grande marca el tono y el resto se lee en columnas, quieta, sin
// carrusel que obligue a perseguir el texto.
export default function Reviews() {
  const mobile = useMediaQuery(MOBILE_QUERY)

  return (
    <section id="reviews" className="bg-[var(--bg-alt)]">
      <Reveal className="mx-auto w-full max-w-6xl px-6 py-12 md:py-24">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-x-10 gap-y-3 md:mb-14">
          <h2 className="font-serif text-3xl leading-tight text-[var(--text)] md:text-5xl">
            Lo que dicen mis pacientes
          </h2>
          <p className="flex items-center gap-2.5 text-sm text-[var(--text-muted)]">
            <Stars />
            <span>
              {doctoraliaStats.count} reseñas · {rating} en Doctoralia
            </span>
          </p>
        </div>

        <figure className="mb-10 max-w-4xl md:mb-16">
          <blockquote className="font-serif text-2xl leading-snug text-[var(--text)] md:text-[2.5rem] md:leading-[1.2]">
            <p>«{featured.quote}»</p>
          </blockquote>
          <figcaption className="mt-4 text-sm md:mt-6">
            <span className="font-medium text-[var(--accent-2)]">{featured.author}</span>
            <span className="text-[var(--text-muted)]"> · {featured.date}</span>
          </figcaption>
        </figure>

        <ul
          tabIndex={mobile ? 0 : undefined}
          aria-label={mobile ? "Más reseñas, desliza para verlas" : undefined}
          className="max-md:-mx-6 max-md:flex max-md:snap-x max-md:snap-mandatory max-md:scroll-px-6 max-md:gap-4 max-md:overflow-x-auto max-md:px-6 max-md:pb-3 md:columns-2 md:gap-12 lg:columns-3"
        >
          {rest.map((review) => (
            <li
              key={`${review.author}-${review.date}`}
              className="max-md:w-[82%] max-md:shrink-0 max-md:snap-start max-md:rounded-[var(--radius-card)] max-md:bg-[var(--surface)] max-md:p-5 md:mb-10 md:break-inside-avoid md:border-t md:border-[var(--border-strong)]/40 md:pt-5"
            >
              <figure>
                <blockquote className="font-serif text-[1.05rem] leading-relaxed text-[var(--text)] italic">
                  <p>«{review.quote}»</p>
                </blockquote>
                <figcaption className="mt-3 text-sm">
                  <span className="block font-medium text-[var(--accent-2)]">{review.author}</span>
                  <span className="text-xs text-[var(--text-muted)]">{review.date}</span>
                </figcaption>
              </figure>
            </li>
          ))}
        </ul>
      </Reveal>
    </section>
  )
}
