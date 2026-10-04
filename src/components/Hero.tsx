import jenniferPhoto from "../assets/jennifer-hero.jpg"
import { bio, doctoraliaStats, highlights, siteInfo } from "../data/site"
import { useEffect, useState } from "react"
import { BrandLeaf } from "./BrandLeaf"
import { drawnStroke } from "./leafShape"
import Reveal from "./Reveal"

const STEM_START_MS = 400
const STEM_DRAW_MS = 1800

// Hojas a lo largo del tallo: `at` es la fracción de tallo (desde abajo) en la
// que nace, para que brote justo cuando el trazo llega a ella.
const HERO_LEAVES = [
  { x: 14, y: 178, rotate: 200, at: 0.1 },
  { x: 26, y: 152, rotate: -20, at: 0.25 },
  { x: 14, y: 112, rotate: 205, at: 0.45 },
  { x: 26, y: 86, rotate: -25, at: 0.6 },
  { x: 15, y: 50, rotate: 200, at: 0.8 },
  { x: 24, y: 30, rotate: -32, at: 0.9 },
]

/** Rama que trepa por el borde de la foto al cargar: la única animación de la portada. */
function HeroVine() {
  const [grown, setGrown] = useState(false)

  useEffect(() => {
    const frame = requestAnimationFrame(() => setGrown(true))
    return () => cancelAnimationFrame(frame)
  }, [])

  return (
    <svg
      viewBox="0 0 40 200"
      preserveAspectRatio="xMidYMax meet"
      aria-hidden="true"
      className="pointer-events-none absolute bottom-10 -left-10 hidden h-[75%] w-20 overflow-visible md:block"
    >
      <path
        d="M20,200 C4,175 36,150 20,125 S4,75 20,50 S30,20 22,10"
        pathLength={1}
        fill="none"
        stroke="var(--brand-green-deep)"
        strokeWidth={2.5}
        strokeLinecap="round"
        style={drawnStroke(grown, STEM_START_MS, STEM_DRAW_MS)}
      />
      {HERO_LEAVES.map((leaf) => (
        <BrandLeaf
          key={leaf.y}
          {...leaf}
          scale={0.6}
          grown={grown}
          delay={STEM_START_MS + leaf.at * STEM_DRAW_MS}
        />
      ))}
      <circle
        cx={22}
        cy={8}
        r={5}
        fill="var(--brand-red)"
        style={{
          opacity: grown ? 1 : 0,
          transition: `opacity 500ms ease-out ${STEM_START_MS + STEM_DRAW_MS}ms`,
        }}
      />
    </svg>
  )
}

export default function Hero() {
  return (
    <section id="inicio">
      <Reveal
        direction="left"
        className="mx-auto grid w-full max-w-6xl items-center gap-6 px-6 py-6 md:grid-cols-2 md:gap-10 md:py-14 lg:gap-16"
      >
        <div>
          <p className="mb-2 font-medium text-[var(--accent)]">{siteInfo.title}</p>
          <h1 className="mb-4 font-serif text-3xl leading-tight text-[var(--text)] md:text-5xl">
            {siteInfo.tagline}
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

        <div className="relative max-md:order-first">
          <img
            src={jenniferPhoto}
            alt={`${siteInfo.fullName}, ${siteInfo.title.toLowerCase()} en Murcia`}
            className="aspect-[3/2] w-full rounded-[var(--radius-feature)] object-cover object-[50%_45%] md:aspect-[3/4] md:object-center"
          />
          <HeroVine />
        </div>
      </Reveal>
    </section>
  )
}
