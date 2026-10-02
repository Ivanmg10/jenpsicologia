import jenniferPhoto from "../assets/jennifer-hero.jpg"
import { bio, doctoraliaStats, highlights, siteInfo } from "../data/site"
import { useTypewriter } from "../hooks/useTypewriter"
import Reveal from "./Reveal"

export default function Hero() {
  const typedTagline = useTypewriter(siteInfo.tagline, 35)

  return (
    <section id="inicio">
      <Reveal
        direction="left"
        className="mx-auto grid w-full max-w-6xl items-center gap-6 px-6 py-6 md:grid-cols-2 md:gap-10 md:py-14 lg:gap-16"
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

          <p className="mb-1 text-sm font-semibold tracking-wide text-[var(--accent-2)] uppercase max-md:hidden">
            Quién soy
          </p>
          <p className="mb-6 max-w-lg text-[var(--text-muted)]">
            {bio.intro}
            <span className="hidden md:inline"> {bio.story}</span>
          </p>

          <a
            href="#contacto"
            className="mb-6 inline-block w-fit rounded-full bg-[var(--brand-red)] max-md:mb-3 px-6 py-3 font-medium text-white transition-colors hover:bg-[var(--brand-red-hover)]"
          >
            Agendar una consulta
          </a>

          <a
            href="#reviews"
            className="mb-5 block w-fit py-1 text-sm font-medium text-[var(--text)] underline underline-offset-4 md:hidden"
          >
            <span aria-hidden="true" className="text-[var(--brand-red)]">
              ★
            </span>{" "}
            {doctoraliaStats.average.toFixed(1).replace(".", ",")} en Doctoralia ({doctoraliaStats.count} reseñas)
          </a>

          <div className="grid gap-3 max-md:gap-1.5 border-t border-[var(--border)] pt-5 sm:grid-cols-3">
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
          className="aspect-[3/2] w-full max-md:order-first rounded-[var(--radius-feature)] object-cover object-[50%_45%] md:aspect-[3/4] md:object-center"
        />
      </Reveal>
    </section>
  )
}
