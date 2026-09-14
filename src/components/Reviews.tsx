import { reviews } from "../data/site"

export default function Reviews() {
  return (
    <section id="reviews" className="py-20">
      <div className="mx-auto max-w-6xl px-6">
        <div className="mb-12 text-center">
          <p className="mb-3 font-medium text-sage-600">Reviews</p>
          <h2 className="font-serif text-3xl text-brand-900 md:text-4xl">
            Lo que dicen mis pacientes
          </h2>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          {reviews.map((review, i) => (
            <blockquote
              key={i}
              className="rounded-2xl border border-brand-200 bg-white p-8 shadow-sm"
            >
              <p className="mb-4 italic text-brand-800">"{review.quote}"</p>
              <footer className="text-sm font-medium text-sage-600">
                — {review.author}
              </footer>
            </blockquote>
          ))}
        </div>
      </div>
    </section>
  )
}
