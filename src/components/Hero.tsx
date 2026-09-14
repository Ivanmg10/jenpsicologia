import { siteInfo } from "../data/site"
import { useTypewriter } from "../hooks/useTypewriter"
import Reveal from "./Reveal"

export default function Hero() {
  const typedTagline = useTypewriter(siteInfo.tagline, 35)

  return (
    <section id="inicio" className="flex min-h-screen items-center">
      <Reveal
        direction="left"
        className="mx-auto grid w-full max-w-6xl items-center gap-12 px-6 py-20 md:grid-cols-2 md:py-28"
      >
        <div>
          <p className="mb-3 font-medium text-[var(--accent)]">{siteInfo.title}</p>
          <h1
            aria-label={siteInfo.tagline}
            className="mb-6 min-h-[120px] font-serif text-4xl leading-tight text-[var(--text)] md:min-h-[160px] md:text-5xl"
          >
            <span aria-hidden="true" className="typing-cursor">
              {typedTagline}
            </span>
          </h1>
          <p className="mb-8 max-w-md text-[var(--text-muted)]">
            Texto de presentación de ejemplo — se reemplaza con el contenido real más
            adelante.
          </p>
          <a
            href="#cuotas"
            className="inline-block rounded-full bg-[var(--brand-red)] px-6 py-3 font-medium text-white transition-colors hover:bg-[var(--brand-red-hover)]"
          >
            Agendar una consulta
          </a>
        </div>

        <div className="flex aspect-4/5 w-full items-center justify-center rounded-3xl bg-[var(--placeholder-bg)] text-[var(--placeholder-text)]">
          Foto / imagen de portada
        </div>
      </Reveal>
    </section>
  )
}
