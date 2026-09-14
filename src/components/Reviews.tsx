import { reviews } from "../data/site"
import Reveal from "./Reveal"

export default function Reviews() {
  return (
    <section id="reviews" className="flex min-h-screen items-center bg-[var(--bg-alt)]">
      <Reveal direction="left" className="mx-auto w-full max-w-6xl px-6 py-20">
        <div className="mb-12 text-center">
          <p className="mb-3 font-medium text-[var(--accent)]">Reviews</p>
          <h2 className="font-serif text-3xl text-[var(--text)] md:text-4xl">
            Lo que dicen mis pacientes
          </h2>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          {reviews.map((review, i) => (
            <blockquote
              key={i}
              className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 shadow-sm"
            >
              <p className="mb-4 italic text-[var(--text)]">"{review.quote}"</p>
              <footer className="text-sm font-medium text-[var(--accent)]">
                — {review.author}
              </footer>
            </blockquote>
          ))}
        </div>
      </Reveal>
    </section>
  )
}
