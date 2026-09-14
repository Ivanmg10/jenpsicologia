import { siteInfo } from "../data/site"

export default function QuienSoy() {
  return (
    <section id="quien-soy" className="bg-brand-100/60 py-20">
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-6 md:grid-cols-2">
        <div className="order-2 flex aspect-square w-full items-center justify-center rounded-3xl bg-brand-200 text-brand-500 md:order-1">
          Foto profesional
        </div>

        <div className="order-1 md:order-2">
          <p className="mb-3 font-medium text-sage-600">Quién soy</p>
          <h2 className="mb-6 font-serif text-3xl text-brand-900 md:text-4xl">
            {siteInfo.name}
          </h2>
          <p className="mb-4 text-brand-700">
            Texto de presentación personal de ejemplo — enfoque terapéutico, años de
            experiencia y filosofía de trabajo. Se reemplaza con el contenido real más
            adelante.
          </p>
          <p className="text-brand-700">
            Segundo párrafo de ejemplo con más detalle sobre la forma de trabajar y el tipo
            de espacio que se ofrece en las sesiones.
          </p>
        </div>
      </div>
    </section>
  )
}
