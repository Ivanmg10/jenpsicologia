import { useState } from "react"
import { doctoraliaStats, reviews } from "../data/site"
import { Stars } from "./Icons"

const columns = ["Primera columna de reseñas", "Segunda columna de reseñas"].map((label, parity) => ({
  label,
  reviews: reviews.filter((_, index) => index % 2 === parity),
}))

function ReviewCard({ review }: { review: (typeof reviews)[number] }) {
  return (
    <figure className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--review-card-bg)] p-[clamp(10px,2vw,22px)] wrap-anywhere">
      <blockquote className="font-serif text-[clamp(0.82rem,1.65vw,1.08rem)] leading-[1.43] italic">
        «{review.quote}»
      </blockquote>
      <figcaption className="mt-[11px] grid gap-0.5 text-[0.79rem] leading-[1.35] text-[var(--text-muted)]">
        <strong className="font-bold text-[var(--accent-2)]">{review.author}</strong>
        <span>{review.date}</span>
      </figcaption>
    </figure>
  )
}

export default function Reviews() {
  const [paused, setPaused] = useState(false)

  return (
    <section id="reviews" className="bg-[var(--bg-alt)]">
      <div className="mx-auto grid w-full max-w-6xl items-center gap-2 px-6 py-10 md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.7fr)] md:gap-[clamp(20px,4vw,50px)] md:py-14">
        <div>
          <h2 className="font-serif text-3xl leading-tight text-[var(--text)] md:max-w-[8.5em] md:text-5xl">
            Lo que dicen mis pacientes
          </h2>
          <p className="mt-2.5 mb-3 flex flex-wrap items-center gap-x-[11px] gap-y-1.5 text-sm text-[var(--text-muted)] md:mt-4 md:mb-[22px]">
            <Stars size={15} className="shrink-0" />
            <span>{doctoraliaStats.count} reseñas · {doctoraliaStats.average.toFixed(1).replace(".", ",")} en Doctoralia</span>
          </p>
          <button
            type="button"
            aria-pressed={paused}
            onClick={() => setPaused((value) => !value)}
            className="inline-grid min-h-11 min-w-11 place-items-center rounded-[var(--radius-control)] border border-[var(--border-strong)] px-3 text-sm leading-none font-semibold hover:bg-[var(--surface)] motion-reduce:hidden"
          >
            {paused ? "Reanudar reseñas" : "Pausar reseñas"}
          </button>
        </div>

        <div className="reviews-streams grid h-[292px] grid-cols-2 gap-2 [mask-image:linear-gradient(transparent,black_10%,black_90%,transparent)] motion-reduce:[mask-image:none] md:h-[clamp(294px,42vw,434px)] md:gap-3">
          {columns.map(({ label, reviews: columnReviews }) => {
            const cards = columnReviews.map((review) => <ReviewCard key={review.author} review={review} />)

            return (
              <div
                key={label}
                role="region"
                aria-label={label}
                tabIndex={0}
                className="reviews-window min-h-0 overflow-clip focus-visible:-outline-offset-2 motion-reduce:overflow-y-auto"
              >
                <div className="reviews-track" style={{ animationPlayState: paused ? "paused" : undefined }}>
                  <div className="grid gap-2 pb-2 md:gap-3 md:pb-3">{cards}</div>
                  <div aria-hidden="true" className="grid gap-2 pb-2 motion-reduce:hidden md:gap-3 md:pb-3">
                    {cards}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
