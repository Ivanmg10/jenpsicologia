import jenniferPhoto from "../assets/jennifer-hero.jpg"
import { bio, doctoraliaStats, highlights, siteInfo } from "../data/site"
import { useEffect, useState } from "react"
import { Berry, BrandLeaf, Tendril } from "./BrandLeaf"
import { drawnStroke } from "./leafShape"
import Reveal from "./Reveal"

const STEM_START_MS = 400
const STEM_DRAW_MS = 1800

// Elementos a lo largo del tallo: `at` es la fracción de tallo (desde abajo)
// a la que nace cada uno, para que brote justo cuando el trazo llega ahí.
const HERO_LEAVES = [
  { x: 15, y: 180, rotate: 150, scale: 0.75, at: 0.08 },
  { x: 27, y: 148, rotate: 25, scale: 0.85, at: 0.25 },
  { x: 13, y: 110, rotate: 165, scale: 0.8, at: 0.45 },
  { x: 26, y: 84, rotate: -35, scale: 0.85, at: 0.6 },
  { x: 16, y: 50, rotate: -150, scale: 0.75, at: 0.8 },
  { x: 24, y: 26, rotate: -60, scale: 0.65, at: 0.92 },
]

const HERO_TENDRILS = [
  { d: "M24,138 C32,134 37,127 34,123 C32,120.5 29,122.5 31,124.5", at: 0.32 },
  { d: "M15,96 C8,93 3,86 6.5,83 C9,81 11.5,83.5 9.5,85", at: 0.52 },
  { d: "M22,12 C24,5 31,3 32.5,7 C33.5,10 30,10.5 30,8.5", at: 0.98 },
]

const HERO_BERRIES = [
  { cx: 36, cy: 168, r: 4.5, at: 0.18 },
  { cx: 2, cy: 128, r: 3.5, at: 0.38 },
  { cx: 38, cy: 66, r: 3, at: 0.7 },
  { cx: 4, cy: 30, r: 4, at: 0.88 },
  { cx: 14, cy: 4, r: 2.8, at: 1 },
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
        stroke="var(--brand-green)"
        strokeWidth={1.8}
        strokeLinecap="round"
        style={drawnStroke(grown, STEM_START_MS, STEM_DRAW_MS)}
      />
      {HERO_TENDRILS.map((t) => (
        <Tendril key={t.d} d={t.d} grown={grown} delay={STEM_START_MS + t.at * STEM_DRAW_MS} />
      ))}
      {HERO_LEAVES.map(({ at, ...leaf }) => (
        <BrandLeaf key={leaf.y} {...leaf} grown={grown} delay={STEM_START_MS + at * STEM_DRAW_MS} />
      ))}
      {HERO_BERRIES.map(({ at, ...berry }) => (
        <Berry key={berry.cy} {...berry} grown={grown} delay={STEM_START_MS + at * STEM_DRAW_MS + 200} />
      ))}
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
