import type { CSSProperties } from "react"
import { proceso, procesoIntro } from "../data/site"
import { useInView } from "../hooks/useInView"
import Disclosure from "./Disclosure"
import Reveal from "./Reveal"

// Ritmo de sesiones de cada fase, en % del ancho de su columna. Es una imagen
// del texto (primeras sesiones juntas, tratamiento constante, seguimiento cada
// vez más separado), no un número de sesiones: por eso no lleva leyenda.
const SESSION_RHYTHM = [
  [0, 12, 24, 36],
  [0, 11, 22, 33, 44, 55, 66, 77, 88],
  [0, 18, 45, 85],
]

const DOT_OFFSETS = SESSION_RHYTHM.map((_, phase) =>
  SESSION_RHYTHM.slice(0, phase).reduce((total, dots) => total + dots.length, 0),
)

const TRACK_IN_VIEW = { threshold: 0.4 }

function SessionTrack({ phase }: { phase: number }) {
  const last = phase === SESSION_RHYTHM.length - 1

  return (
    <div className="relative mb-6 h-4" aria-hidden="true">
      <span
        className={`absolute top-1/2 left-0 h-px -translate-y-1/2 md:-right-10 ${
          last
            ? "right-0 bg-gradient-to-r from-[var(--border-strong)] to-transparent md:right-0"
            : "right-0 bg-[var(--border-strong)]"
        }`}
      />
      {SESSION_RHYTHM[phase].map((left, i) => (
        <span
          key={left}
          className={`session-dot absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--brand-red)] ${
            i === 0 ? "h-4 w-4 ring-4 ring-[var(--bg)]" : "h-2 w-2"
          }`}
          style={{ left: `calc(${left}% + 0.5rem)`, "--i": DOT_OFFSETS[phase] + i } as CSSProperties}
        />
      ))}
    </div>
  )
}

export default function Proceso() {
  const { ref, inView } = useInView<HTMLOListElement>(TRACK_IN_VIEW)

  return (
    <section id="proceso">
      <Reveal className="mx-auto w-full max-w-6xl px-6 py-12 md:py-24">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-x-12 gap-y-3 md:mb-14">
          <h2 className="font-serif text-3xl leading-tight text-[var(--text)] md:text-5xl">Fases de la terapia</h2>
          <p className="max-w-sm text-[var(--text-muted)] max-md:hidden">{procesoIntro}</p>
        </div>

        <ol ref={ref} data-inview={inView} className="grid gap-8 md:grid-cols-3 md:gap-0">
          {proceso.map((item, i) => (
            <li key={item.title} className="md:pr-10">
              <SessionTrack phase={i} />
              <Disclosure title={item.title}>{item.description}</Disclosure>
            </li>
          ))}
        </ol>
      </Reveal>
    </section>
  )
}
