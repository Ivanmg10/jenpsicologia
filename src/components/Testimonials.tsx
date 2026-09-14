import { testimonials } from "../data/site"

export default function Testimonials() {
  return (
    <section id="testimonios" className="bg-brand-100/60 py-20">
      <div className="mx-auto max-w-6xl px-6">
        <div className="mb-12 text-center">
          <p className="text-sage-600 font-medium mb-3">Testimonios</p>
          <h2 className="font-serif text-3xl md:text-4xl text-brand-900">
            Lo que dicen mis pacientes
          </h2>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          {testimonials.map((t) => (
            <blockquote
              key={t.quote}
              className="rounded-2xl bg-white p-8 shadow-sm border border-brand-200"
            >
              <p className="text-brand-800 italic mb-4">“{t.quote}”</p>
              <footer className="text-sm text-sage-600 font-medium">— {t.author}</footer>
            </blockquote>
          ))}
        </div>
      </div>
    </section>
  )
}
