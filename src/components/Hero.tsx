import jenniferPhoto from "../assets/jennifer-hero.jpg"
import { bio, highlights, siteInfo } from "../data/site"
import { useTypewriter } from "../hooks/useTypewriter"
import Reveal from "./Reveal"

export default function Hero() {
  const typedTagline = useTypewriter(siteInfo.tagline, 35)

  return (
    <section id="inicio">
      <Reveal
        direction="left"
        className="mx-auto grid w-full max-w-6xl items-center gap-10 px-6 py-14 md:grid-cols-2 lg:gap-16"
      >
        <div>
          <p className="mb-2 font-medium text-[var(--accent)]">{siteInfo.title}</p>
          <h1
            aria-label={siteInfo.tagline}
            className="mb-4 min-h-[112px] font-serif text-3xl leading-tight text-[var(--text)] md:min-h-[130px] md:text-5xl"
          >
            <span aria-hidden="true" className="typing-cursor">
              {typedTagline}
            </span>
          </h1>

          <p className="mb-1 text-sm font-semibold tracking-wide text-[var(--accent-2)] uppercase">
            Quién soy
          </p>
          <p className="mb-6 max-w-lg text-[var(--text-muted)]">{bio.intro}</p>

          <a
            href="#contacto"
            className="mb-6 inline-block w-fit rounded-full bg-[var(--brand-red)] px-6 py-3 font-medium text-white transition-colors hover:bg-[var(--brand-red-hover)]"
          >
            Agendar una consulta
          </a>

          <div className="grid gap-3 border-t border-[var(--border)] pt-5 sm:grid-cols-3">
            {highlights.map((item) => (
              <p key={item.label} className="text-sm text-[var(--text-muted)]">
                {item.label}
              </p>
            ))}
          </div>
        </div>

        <img
          src={jenniferPhoto}
          alt={`${siteInfo.fullName}, ${siteInfo.title.toLowerCase()} en Murcia`}
          className="aspect-[3/4] w-full rounded-[var(--radius-feature)] object-cover"
        />
      </Reveal>
    </section>
  )
}
