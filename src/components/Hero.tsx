import { siteInfo } from "../data/site"

export default function Hero() {
  return (
    <section id="inicio" className="mx-auto max-w-6xl px-6 py-20 md:py-28">
      <div className="grid items-center gap-12 md:grid-cols-2">
        <div>
          <p className="text-sage-600 font-medium mb-3">{siteInfo.title}</p>
          <h1 className="font-serif text-4xl md:text-5xl leading-tight text-brand-900 mb-6">
            {siteInfo.tagline}
          </h1>
          <p className="text-brand-700 mb-8 max-w-md">
            Acompañamiento psicológico profesional, presencial y online, para ayudarte a
            encontrar claridad, herramientas y bienestar en tu día a día.
          </p>
          <div className="flex flex-wrap gap-4">
            <a
              href="#contacto"
              className="rounded-full bg-sage-600 px-6 py-3 text-white font-medium hover:bg-sage-700 transition-colors"
            >
              Agendar una consulta
            </a>
            <a
              href="#sobre-mi"
              className="rounded-full border border-brand-300 px-6 py-3 text-brand-800 font-medium hover:bg-brand-100 transition-colors"
            >
              Conocer más
            </a>
          </div>
        </div>

        <div className="aspect-4/5 w-full rounded-3xl bg-brand-200 flex items-center justify-center text-brand-500">
          Foto / imagen de portada
        </div>
      </div>
    </section>
  )
}
