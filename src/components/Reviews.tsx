import { useEffect, useRef, useState } from "react"
import { doctoraliaStats, reviews, siteInfo } from "../data/site"
import Reveal from "./Reveal"

export default function Reviews() {
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const count = reviews.length

  const goTo = (i: number) => setIndex(((i % count) + count) % count)
  const next = () => goTo(index + 1)
  const prev = () => goTo(index - 1)

  const timeoutRef = useRef<ReturnType<typeof setInterval> | null>(null)
  useEffect(() => {
    if (paused) return
    timeoutRef.current = setInterval(() => {
      setIndex((i) => (i + 1) % count)
    }, 6000)
    return () => {
      if (timeoutRef.current) clearInterval(timeoutRef.current)
    }
  }, [paused, count])

  const current = reviews[index]

  return (
    <section id="reviews" className="bg-[var(--bg-alt)]">
      <Reveal
        direction="left"
        className="mx-auto flex w-full max-w-3xl flex-col items-center px-6 py-14 text-center"
      >
        <p className="mb-2 font-medium text-[var(--accent)]">Reviews</p>
        <h2 className="mb-2 font-serif text-3xl text-[var(--text)] md:text-4xl">
          Lo que dicen mis pacientes
        </h2>
        <p className="mb-6 text-sm text-[var(--text-muted)]">
          {doctoraliaStats.count} reseñas · {doctoraliaStats.average.toFixed(1)} en Doctoralia
        </p>

        <div
          className="relative w-full"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
        >
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-8 py-10 shadow-sm sm:px-14">
            <div className="mb-4 text-2xl text-[var(--brand-red)]" aria-hidden="true">
              ★★★★★
            </div>
            <p className="mb-6 min-h-[96px] text-lg text-[var(--text)] italic">
              "{current.quote}"
            </p>
            <p className="text-sm font-medium text-[var(--accent-2)]">{current.author}</p>
            <p className="text-xs text-[var(--text-muted)]">{current.date}</p>
          </div>

          <button
            type="button"
            onClick={prev}
            aria-label="Reseña anterior"
            className="absolute top-1/2 -left-3 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] shadow-sm transition-colors hover:border-[var(--accent)] sm:-left-5"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 18l-6-6 6-6" />
            </svg>
          </button>
          <button
            type="button"
            onClick={next}
            aria-label="Siguiente reseña"
            className="absolute top-1/2 -right-3 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] shadow-sm transition-colors hover:border-[var(--accent)] sm:-right-5"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 18l6-6-6-6" />
            </svg>
          </button>
        </div>

        <div className="mt-6 flex items-center justify-center gap-2">
          {reviews.map((r, i) => (
            <button
              key={r.author + r.date}
              type="button"
              onClick={() => goTo(i)}
              aria-label={`Ir a la reseña de ${r.author}`}
              className={`h-2 rounded-full transition-all ${
                i === index ? "w-6 bg-[var(--brand-red)]" : "w-2 bg-[var(--border)]"
              }`}
            />
          ))}
        </div>

        <a
          href={siteInfo.doctoralia}
          target="_blank"
          rel="noreferrer"
          className="mt-8 inline-block rounded-full bg-[var(--brand-red)] px-8 py-3 font-medium text-white transition-colors hover:bg-[var(--brand-red-hover)]"
        >
          Ver todas las reseñas en Doctoralia
        </a>
      </Reveal>
    </section>
  )
}
