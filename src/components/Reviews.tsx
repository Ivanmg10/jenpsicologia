import { useState } from "react"
import { doctoraliaStats, reviews } from "../data/site"

function ReviewCard({
  review,
  onHoverChange,
}: {
  review: (typeof reviews)[number]
  onHoverChange: (hovered: boolean) => void
}) {
  return (
    <div
      onMouseEnter={() => onHoverChange(true)}
      onMouseLeave={() => onHoverChange(false)}
      className="w-[300px] shrink-0 rounded-[var(--radius-card)] max-md:snap-start border border-[var(--border)] bg-[var(--surface)] p-6 text-left shadow-sm sm:w-[320px]"
    >
      <div className="mb-3 text-lg text-[var(--brand-red)]" aria-hidden="true">
        ★★★★★
      </div>
      <p className="mb-4 line-clamp-6 text-sm text-[var(--text)] italic">"{review.quote}"</p>
      <p className="text-sm font-medium text-[var(--accent-2)]">{review.author}</p>
      <p className="text-xs text-[var(--text-muted)]">{review.date}</p>
    </div>
  )
}

// La más reciente va destacada en grande; el resto sigue en el carrusel.
const [featured, ...carousel] = reviews

export default function Reviews() {
  const [hoverPaused, setHoverPaused] = useState(false)
  const [manualPaused, setManualPaused] = useState(false)
  const paused = hoverPaused || manualPaused

  return (
    <section id="reviews" className="bg-[var(--bg-alt)]">
      <div className="mx-auto w-full max-w-6xl px-6 py-14 text-center max-md:py-10">
        <h2 className="mb-2 font-serif text-3xl text-[var(--text)] md:text-4xl">
          Lo que dicen mis pacientes
        </h2>
        <p className="mb-8 text-sm text-[var(--text-muted)] max-md:mb-5">
          {doctoraliaStats.count} reseñas · {doctoraliaStats.average.toFixed(1)} en Doctoralia
        </p>

        <figure className="mx-auto mb-12 max-w-3xl max-md:mb-8">
          <div className="mb-4 text-xl tracking-widest text-[var(--brand-red)]" aria-hidden="true">
            ★★★★★
          </div>
          <blockquote className="font-serif text-2xl leading-snug text-[var(--text)] italic text-balance md:text-4xl">
            «{featured.quote}»
          </blockquote>
          <figcaption className="mt-5 text-sm text-[var(--text-muted)]">
            <span className="font-medium text-[var(--accent-2)]">{featured.author}</span> · {featured.date}
          </figcaption>
        </figure>

        <button
          type="button"
          aria-pressed={manualPaused}
          onClick={() => setManualPaused((value) => !value)}
          className="marquee-toggle mb-4 rounded-full max-md:hidden border border-[var(--border)] px-4 py-2 text-sm text-[var(--text)] transition-colors hover:bg-[var(--surface)] focus-visible:outline-offset-4"
        >
          {manualPaused ? "Reanudar reseñas" : "Pausar reseñas"}
        </button>

        <div className="relative max-md:-mx-6 max-md:snap-x max-md:snap-mandatory max-md:scroll-px-6 max-md:overflow-x-auto max-md:px-6 max-md:pb-2 md:overflow-hidden md:[mask-image:linear-gradient(to_right,transparent,black_5%,black_95%,transparent)]">
          <div
            className="animate-marquee flex w-max gap-6 max-md:gap-4"
            style={{ animationPlayState: paused ? "paused" : "running" }}
          >
            {carousel.map((review, i) => (
              <ReviewCard key={`review-${i}`} review={review} onHoverChange={setHoverPaused} />
            ))}
            <div data-role="marquee-copy" aria-hidden="true" className="contents max-md:hidden">
              {carousel.map((review, i) => (
                <ReviewCard key={`copy-${i}`} review={review} onHoverChange={setHoverPaused} />
              ))}
            </div>
          </div>
        </div>

      </div>
    </section>
  )
}
