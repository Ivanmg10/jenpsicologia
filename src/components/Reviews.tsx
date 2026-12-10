import { useEffect, useRef, type ReactNode } from "react"
import { doctoraliaStats, reviews } from "../data/site"
import { MOBILE_QUERY, useMediaQuery } from "../hooks/useMediaQuery"
import { Stars } from "./Icons"

const columnLabels = ["Primera columna de reseñas", "Segunda columna de reseñas", "Tercera columna de reseñas"]
const columnSpeeds = [16, 24, 19]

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

function ReviewColumn({ label, speed, children }: { label: string; speed: number; children: ReactNode }) {
  const trackRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const track = trackRef.current
    const firstCopy = track?.firstElementChild
    if (!track || !firstCopy || typeof ResizeObserver === "undefined") return

    let lastHeight = 0
    const observer = new ResizeObserver(([entry]) => {
      const height = entry.borderBoxSize[0].blockSize
      if (height <= 0 || Math.abs(height - lastHeight) <= 1) return

      lastHeight = height
      track.style.setProperty("--reviews-duration", `${height / speed}s`)
    })
    observer.observe(firstCopy, { box: "border-box" })
    return () => observer.disconnect()
  }, [speed])

  return (
    <div
      role="region"
      aria-label={label}
      tabIndex={0}
      className="reviews-window min-h-0 overflow-clip focus-visible:-outline-offset-2 motion-reduce:overflow-y-auto"
    >
      <div ref={trackRef} className="reviews-track">
        <div className="grid gap-2 pb-2 md:gap-3 md:pb-3">{children}</div>
        <div aria-hidden="true" className="grid gap-2 pb-2 motion-reduce:hidden md:gap-3 md:pb-3">
          {children}
        </div>
      </div>
    </div>
  )
}

export default function Reviews() {
  const isMobile = useMediaQuery(MOBILE_QUERY)
  const columnCount = isMobile ? 2 : 3

  return (
    <section id="reviews" className="bg-[var(--bg-alt)]">
      <div className="mx-auto grid w-full max-w-6xl items-center gap-2 px-6 py-10 md:grid-cols-[minmax(0,0.7fr)_minmax(0,2fr)] md:gap-[clamp(20px,4vw,50px)] md:py-14">
        <div>
          <h2 className="font-serif text-3xl leading-tight text-[var(--text)] md:max-w-[8.5em] md:text-5xl">
            Lo que dicen mis pacientes
          </h2>
          <p className="mt-2.5 mb-3 flex flex-wrap items-center gap-x-[11px] gap-y-1.5 text-sm text-[var(--text-muted)] md:mt-4 md:mb-[22px]">
            <Stars size={15} className="shrink-0" />
            <span>{doctoraliaStats.count} reseñas · {doctoraliaStats.average.toFixed(1).replace(".", ",")} en Doctoralia</span>
          </p>
        </div>

        <div className={`grid h-[292px] gap-2 [mask-image:linear-gradient(transparent,black_10%,black_90%,transparent)] motion-reduce:[mask-image:none] md:h-[clamp(294px,42vw,434px)] md:gap-3 ${isMobile ? "grid-cols-2" : "grid-cols-3"}`}>
          {columnLabels.slice(0, columnCount).map((label, columnIndex) => {
            const cards = reviews
              .filter((_, index) => index % columnCount === columnIndex)
              .map((review) => <ReviewCard key={review.author} review={review} />)

            return (
              <ReviewColumn key={label} label={label} speed={columnSpeeds[columnIndex]}>
                {cards}
              </ReviewColumn>
            )
          })}
        </div>
      </div>
    </section>
  )
}
