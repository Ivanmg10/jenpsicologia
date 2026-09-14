import { services } from "../data/site"

export default function Services() {
  return (
    <section id="servicios" className="py-20">
      <div className="mx-auto max-w-6xl px-6">
        <div className="mb-12 text-center">
          <p className="text-sage-600 font-medium mb-3">Servicios</p>
          <h2 className="font-serif text-3xl md:text-4xl text-brand-900">
            Cómo puedo ayudarte
          </h2>
        </div>

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {services.map((service) => (
            <div
              key={service.title}
              className="rounded-2xl border border-brand-200 bg-white p-6 shadow-sm hover:shadow-md transition-shadow"
            >
              <h3 className="font-serif text-lg text-brand-900 mb-2">{service.title}</h3>
              <p className="text-sm text-brand-700">{service.description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
