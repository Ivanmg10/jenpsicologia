import { estudios } from "../data/site"

export default function Estudios() {
  return (
    <section id="estudios" className="py-20">
      <div className="mx-auto max-w-6xl px-6">
        <div className="mb-12 text-center">
          <p className="mb-3 font-medium text-sage-600">Estudios</p>
          <h2 className="font-serif text-3xl text-brand-900 md:text-4xl">
            Formación académica
          </h2>
        </div>

        <ul className="mx-auto max-w-2xl space-y-6">
          {estudios.map((item) => (
            <li
              key={item.title}
              className="rounded-2xl border border-brand-200 bg-white p-6 shadow-sm"
            >
              <h3 className="font-serif text-lg text-brand-900">{item.title}</h3>
              <p className="text-sm text-brand-600">{item.place}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
