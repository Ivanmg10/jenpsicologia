import { siteInfo } from "../data/site"

export default function Hero() {
  return (
    <section id="inicio" className="mx-auto max-w-6xl px-6 py-20 md:py-28">
      <div className="grid items-center gap-12 md:grid-cols-2">
        <div>
          <p className="mb-3 font-medium text-sage-600">{siteInfo.title}</p>
          <h1 className="mb-6 font-serif text-4xl leading-tight text-brand-900 md:text-5xl">
            {siteInfo.tagline}
          </h1>
          <p className="mb-8 max-w-md text-brand-700">
            Texto de presentación de ejemplo — se reemplaza con el contenido real más
            adelante.
          </p>
          <a
            href="#cuotas"
            className="inline-block rounded-full bg-sage-600 px-6 py-3 font-medium text-white transition-colors hover:bg-sage-700"
          >
            Agendar una consulta
          </a>
        </div>

        <div className="flex aspect-4/5 w-full items-center justify-center rounded-3xl bg-brand-200 text-brand-500">
          Foto / imagen de portada
        </div>
      </div>
    </section>
  )
}
