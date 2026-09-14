import { siteInfo } from "../data/site"

export default function Hero() {
  return (
    <section id="inicio" className="mx-auto max-w-6xl px-6 py-20 md:py-28">
      <div className="grid items-center gap-12 md:grid-cols-2">
        <div>
          <p className="mb-3 font-medium text-[var(--accent)]">{siteInfo.title}</p>
          <h1 className="mb-6 font-serif text-4xl leading-tight text-[var(--text)] md:text-5xl">
            {siteInfo.tagline}
          </h1>
          <p className="mb-8 max-w-md text-[var(--text-muted)]">
            Texto de presentación de ejemplo — se reemplaza con el contenido real más
            adelante.
          </p>
          <a
            href="#cuotas"
            className="inline-block rounded-full bg-[var(--brand-green)] px-6 py-3 font-medium text-white transition-colors hover:bg-[var(--brand-green-hover)]"
          >
            Agendar una consulta
          </a>
        </div>

        <div className="flex aspect-4/5 w-full items-center justify-center rounded-3xl bg-[var(--placeholder-bg)] text-[var(--placeholder-text)]">
          Foto / imagen de portada
        </div>
      </div>
    </section>
  )
}
