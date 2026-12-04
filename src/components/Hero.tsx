import jenniferPhoto from "../assets/jennifer-hero.jpg"
import { bio, doctoraliaStats, highlights, siteInfo } from "../data/site"
import { useTypewriter } from "../hooks/useTypewriter"
import { Stars } from "./Icons"
import Reveal from "./Reveal"

const rating = doctoraliaStats.average.toFixed(1).replace(".", ",")

export default function Hero() {
  const typedTagline = useTypewriter(siteInfo.tagline, 35)
  const typing = typedTagline !== siteInfo.tagline

  return (
    <section id="inicio">
      <Reveal className="mx-auto grid w-full max-w-6xl items-center gap-6 px-6 pt-6 pb-10 md:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] md:gap-12 md:py-16 lg:gap-20">
        <div>
          <h1
            aria-label={siteInfo.tagline}
            className="mb-5 min-h-[112px] font-serif text-[2rem] leading-[1.12] tracking-[-0.01em] text-[var(--text)] md:mb-7 md:min-h-[186px] md:text-[3.5rem] lg:text-6xl"
          >
            <span aria-hidden="true" className={typing ? "typing-cursor" : undefined}>
              {typedTagline}
            </span>
          </h1>

          <p className="mb-7 max-w-[34rem] text-[var(--text-muted)] md:text-lg md:leading-relaxed">
            {bio.intro}
            <span className="hidden md:inline"> {bio.story}</span>
          </p>

          <div className="mb-8 flex flex-wrap items-center gap-x-6 gap-y-2 max-md:mb-6">
            <a
              href="#contacto"
              className="inline-flex min-h-12 items-center rounded-full bg-[var(--brand-red)] px-7 font-medium text-white transition-[background-color,scale] hover:bg-[var(--brand-red-hover)] active:scale-[0.98]"
            >
              Agendar una consulta
            </a>
            <a
              href="#reviews"
              className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-[var(--text)] underline decoration-[var(--border-strong)] underline-offset-4 transition-colors hover:decoration-[var(--brand-red)]"
            >
              <Stars size={13} />
              {rating} en Doctoralia ({doctoraliaStats.count} reseñas)
            </a>
          </div>

          <ul className="flex flex-wrap gap-x-5 gap-y-1.5 border-t border-[var(--border)] pt-5 text-sm text-[var(--text-muted)]">
            {highlights.map((item) => (
              <li key={item.label} className="flex items-center gap-2">
                <span className="h-1 w-1 rounded-full bg-[var(--brand-green)]" aria-hidden="true" />
                {item.label}
              </li>
            ))}
          </ul>
        </div>

        <figure className="max-md:order-first">
          <img
            src={jenniferPhoto}
            alt={`${siteInfo.fullName}, ${siteInfo.title.toLowerCase()} en Murcia`}
            width={720}
            height={1280}
            fetchPriority="high"
            className="aspect-[3/2] w-full rounded-[var(--radius-feature)] object-cover object-[50%_45%] md:aspect-[4/5] md:object-center"
          />
          <figcaption className="mt-3 flex flex-wrap items-baseline justify-between gap-x-3 text-sm max-md:mt-2">
            <span className="font-serif text-base text-[var(--text)]">{siteInfo.fullName}</span>
            <span className="text-[var(--accent)]">{siteInfo.title}</span>
          </figcaption>
        </figure>
      </Reveal>
    </section>
  )
}
