import { reviews } from "../data/site"
import Reveal from "./Reveal"

export default function Reviews() {
  return (
    <section id="reviews" className="flex min-h-screen items-center bg-[var(--bg-alt)]">
      <Reveal direction="left" className="mx-auto w-full max-w-6xl px-6 py-24">
        <div className="mb-16 text-center">
          <p className="mb-3 font-medium text-[var(--accent)]">Reviews</p>
          <h2 className="font-serif text-3xl text-[var(--text)] md:text-4xl lg:text-5xl">
            Lo que dicen mis pacientes
          </h2>
        </div>

        <div className="grid gap-8 md:grid-cols-3">
          {reviews.map((review, i) => (
            <blockquote
              key={i}
              className="flex flex-col rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 shadow-sm"
            >
              <div className="mb-4 text-[var(--brand-red)]" aria-hidden="true">
                {"★".repeat(review.rating)}
                <span className="text-[var(--border)]">
                  {"★".repeat(5 - review.rating)}
                </span>
              </div>
              <p className="mb-6 flex-1 text-lg italic text-[var(--text)]">
                "{review.quote}"
              </p>
              <footer className="flex items-center gap-3 border-t border-[var(--border)] pt-4">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--placeholder-bg)] text-sm font-semibold text-[var(--placeholder-text)]">
                  {review.author.charAt(0)}
                </span>
                <span className="text-sm font-medium text-[var(--accent)]">
                  {review.author}
                </span>
              </footer>
            </blockquote>
          ))}
        </div>
      </Reveal>
    </section>
  )
}
