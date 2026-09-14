import { useState } from "react"
import { doctoraliaStats, reviews, siteInfo } from "../data/site"
import Reveal from "./Reveal"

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
      className="w-[300px] shrink-0 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 text-left shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-xl sm:w-[320px]"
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

export default function Reviews() {
  const [paused, setPaused] = useState(false)

  return (
    <section id="reviews" className="bg-[var(--bg-alt)]">
      <Reveal direction="left" className="mx-auto w-full max-w-6xl px-6 py-14 text-center">
        <p className="mb-2 font-medium text-[var(--accent)]">Reviews</p>
        <h2 className="mb-2 font-serif text-3xl text-[var(--text)] md:text-4xl">
          Lo que dicen mis pacientes
        </h2>
        <p className="mb-8 text-sm text-[var(--text-muted)]">
          {doctoraliaStats.count} reseñas · {doctoraliaStats.average.toFixed(1)} en Doctoralia
        </p>

        <div className="relative overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_5%,black_95%,transparent)]">
          <div
            className="animate-marquee flex w-max gap-6"
            style={{ animationPlayState: paused ? "paused" : "running" }}
          >
            {[...reviews, ...reviews].map((review, i) => (
              <ReviewCard key={i} review={review} onHoverChange={setPaused} />
            ))}
          </div>
        </div>

        <a
          href={siteInfo.doctoralia}
          target="_blank"
          rel="noreferrer"
          className="mt-10 inline-block rounded-full bg-[var(--brand-red)] px-8 py-3 font-medium text-white transition-colors hover:bg-[var(--brand-red-hover)]"
        >
          Ver todas las reseñas en Doctoralia
        </a>
      </Reveal>
    </section>
  )
}
