import { proceso, procesoIntro } from "../data/site"
import { useInView } from "../hooks/useInView"
import Disclosure from "./Disclosure"
import { LEAF_PATH, LEAF_VEIN } from "./leafShape"

// Cada fase "brota" un poco después de la anterior: es la única animación
// de la sección y se dispara una sola vez al entrar en pantalla.
const STAGE_DELAY_MS = 900

const drawn = (grown: boolean, delay: number) => ({
  strokeDasharray: 1,
  strokeDashoffset: grown ? 0 : 1,
  transition: `stroke-dashoffset 700ms ease-out ${delay}ms`,
})

function Leaf({ x, y, rotate, grown, delay }: { x: number; y: number; rotate: number; grown: boolean; delay: number }) {
  // Igual que en ScrollVines: la posición va en el atributo SVG y el
  // crecimiento en el transform CSS del <g> interior, para que no se pisen.
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(0.45)`}>
      <g
        style={{
          opacity: grown ? 1 : 0,
          transform: grown ? "scale(1)" : "scale(0.3)",
          transformBox: "fill-box",
          transformOrigin: "left center",
          transition: `opacity 500ms ease-out ${delay}ms, transform 500ms cubic-bezier(0.34, 1.56, 0.64, 1) ${delay}ms`,
        }}
      >
        <path d={LEAF_PATH} fill="var(--brand-green)" stroke="var(--brand-green-deep)" strokeWidth={1.5} />
        <path d={LEAF_VEIN} fill="none" stroke="var(--brand-green-deep)" strokeWidth={1.5} strokeLinecap="round" />
      </g>
    </g>
  )
}

/** Semilla, brote y planta con fruto: el proceso terapéutico como algo que crece. */
function GrowthStage({ stage, grown }: { stage: number; grown: boolean }) {
  const delay = stage * STAGE_DELAY_MS
  const stem = "var(--brand-green-deep)"

  return (
    <svg width="64" height="75" viewBox="0 0 48 56" aria-hidden="true" className="overflow-visible">
      <path d="M10,52 Q24,49 38,52" fill="none" stroke="var(--border)" strokeWidth={2} strokeLinecap="round" />
      {stage === 0 && (
        <>
          <ellipse
            cx={24}
            cy={48}
            rx={5}
            ry={3.5}
            fill="var(--pill-terracotta)"
            style={{ opacity: grown ? 1 : 0, transition: `opacity 500ms ease-out ${delay}ms` }}
          />
          <path
            d="M24,45 C24,42 25,40 28,38"
            pathLength={1}
            fill="none"
            stroke={stem}
            strokeWidth={2}
            strokeLinecap="round"
            style={drawn(grown, delay + 300)}
          />
        </>
      )}
      {stage === 1 && (
        <>
          <path
            d="M24,52 C24,44 23,36 24,28"
            pathLength={1}
            fill="none"
            stroke={stem}
            strokeWidth={2}
            strokeLinecap="round"
            style={drawn(grown, delay)}
          />
          <Leaf x={24} y={31} rotate={-35} grown={grown} delay={delay + 500} />
          <Leaf x={24} y={33} rotate={215} grown={grown} delay={delay + 600} />
        </>
      )}
      {stage === 2 && (
        <>
          <path
            d="M24,52 C22,40 26,26 24,12"
            pathLength={1}
            fill="none"
            stroke={stem}
            strokeWidth={2}
            strokeLinecap="round"
            style={drawn(grown, delay)}
          />
          <Leaf x={24} y={40} rotate={-30} grown={grown} delay={delay + 400} />
          <Leaf x={24} y={42} rotate={210} grown={grown} delay={delay + 500} />
          <Leaf x={24} y={26} rotate={-38} grown={grown} delay={delay + 600} />
          <Leaf x={24} y={28} rotate={218} grown={grown} delay={delay + 700} />
          <circle
            cx={24}
            cy={10}
            r={4.5}
            fill="var(--brand-red)"
            style={{
              opacity: grown ? 1 : 0,
              transition: `opacity 500ms ease-out ${delay + 900}ms`,
            }}
          />
        </>
      )}
    </svg>
  )
}

export default function Proceso() {
  const { ref, inView } = useInView<HTMLOListElement>()

  return (
    <section id="proceso">
      <div className="mx-auto w-full max-w-6xl px-6 py-10 md:py-16">
        <div className="mx-auto mb-6 max-w-2xl text-center md:mb-10">
          <h2 className="mb-3 font-serif text-3xl text-[var(--text)] md:text-4xl lg:text-5xl">
            Fases de la terapia
          </h2>
          <p className="text-[var(--text-muted)] max-md:hidden">{procesoIntro}</p>
        </div>

        {/* Línea de tiempo: en móvil vertical (línea en ::after) y en escritorio
            horizontal, con un tallo que se dibuja entre fase y fase. */}
        <ol ref={ref} className="mx-auto grid max-w-5xl md:grid-cols-3 md:gap-10">
          {proceso.map((item, i) => {
            const isLast = i === proceso.length - 1
            return (
              <li
                key={item.title}
                className="relative grid grid-cols-[auto_1fr] items-center gap-x-4 pb-8 last:pb-0 md:block md:pb-0 md:text-center md:[&_h3_button]:justify-center max-md:[&:not(:last-child)]:after:absolute max-md:[&:not(:last-child)]:after:top-12 max-md:[&:not(:last-child)]:after:bottom-1 max-md:[&:not(:last-child)]:after:left-[1.375rem] max-md:[&:not(:last-child)]:after:w-0.5 max-md:[&:not(:last-child)]:after:bg-[var(--brand-green)]/40"
              >
                <div className="mx-auto mb-2 hidden w-fit md:block">
                  <GrowthStage stage={i} grown={inView} />
                </div>
                <div className="relative md:mb-6">
                  <span className="relative z-10 flex h-11 w-11 items-center justify-center rounded-full bg-[var(--brand-red)] font-serif text-lg font-semibold text-white ring-8 ring-[var(--bg)] md:mx-auto">
                    {i + 1}
                  </span>
                  {!isLast && (
                    <svg
                      viewBox="0 0 100 12"
                      preserveAspectRatio="none"
                      aria-hidden="true"
                      className="absolute top-1/2 left-[calc(50%+2.25rem)] hidden h-3 w-[calc(100%-2rem)] -translate-y-1/2 md:block"
                    >
                      <path
                        d="M0,6 C12,0 25,12 37,6 S62,0 75,6 S95,10 100,6"
                        pathLength={1}
                        fill="none"
                        stroke="var(--brand-green)"
                        strokeWidth={2}
                        strokeLinecap="round"
                        style={drawn(inView, i * STAGE_DELAY_MS + 400)}
                      />
                    </svg>
                  )}
                </div>
                <Disclosure title={item.title} className="col-start-2 md:mx-auto md:max-w-xs">
                  {item.description}
                </Disclosure>
              </li>
            )
          })}
        </ol>
      </div>
    </section>
  )
}
