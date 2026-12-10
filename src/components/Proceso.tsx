import { proceso, procesoIntro } from "../data/site"
import { useInView } from "../hooks/useInView"
import Disclosure from "./Disclosure"
import { Berry, BrandLeaf as Leaf, Tendril } from "./BrandLeaf"
import { drawnStroke as drawn } from "./leafShape"

// Cada fase "brota" un poco después de la anterior: es la única animación
// de la sección y se dispara una sola vez al entrar en pantalla.
const STAGE_DELAY_MS = 900

/** Semilla, brote y planta con bayas: el proceso terapéutico como algo que
 * crece, dibujado con las hojas, zarcillos y bayas de la ilustración de marca. */
function GrowthStage({ stage, grown }: { stage: number; grown: boolean }) {
  const delay = stage * STAGE_DELAY_MS
  const stem = { fill: "none", stroke: "var(--brand-green)", strokeWidth: 1.8, strokeLinecap: "round" as const }

  return (
    <svg width="96" height="112" viewBox="0 0 48 56" aria-hidden="true" className="overflow-visible">
      <path d="M12,52 Q24,50 36,52" fill="none" stroke="var(--border)" strokeWidth={1.5} strokeLinecap="round" />
      {stage === 0 && (
        <>
          <Berry cx={24} cy={47.5} r={4} grown={grown} delay={delay} />
          <Tendril d="M24,43.5 C24,39 28,36 30,38.5 C31.5,40.5 28.5,41.5 28,40" grown={grown} delay={delay + 300} />
        </>
      )}
      {stage === 1 && (
        <>
          <path d="M24,52 C24,45 21,38 25,30" pathLength={1} {...stem} style={drawn(grown, delay)} />
          <Leaf x={24} y={41} rotate={200} scale={0.42} grown={grown} delay={delay + 400} />
          <Leaf x={25} y={31} rotate={-55} scale={0.55} grown={grown} delay={delay + 600} />
          <Tendril d="M25,30 C25,24 20,22 18.5,24.5 C17.5,26.5 20,27 20.5,25.5" grown={grown} delay={delay + 700} />
        </>
      )}
      {stage === 2 && (
        <>
          <path d="M24,52 C19,42 29,30 24,14" pathLength={1} {...stem} style={drawn(grown, delay)} />
          <Leaf x={22.5} y={44} rotate={160} scale={0.5} grown={grown} delay={delay + 300} />
          <Leaf x={26.5} y={33} rotate={25} scale={0.55} grown={grown} delay={delay + 450} />
          <Leaf x={24} y={20} rotate={-130} scale={0.55} grown={grown} delay={delay + 600} />
          <Tendril d="M24,14 C25,8 31,7 32,10.5 C32.5,13 29.5,13 29.5,11.5" grown={grown} delay={delay + 700} />
          <Tendril d="M25,38 C30,38 34,42 32,44.5 C30.5,46 29,44 30.5,43.5" grown={grown} delay={delay + 500} />
          <Berry cx={36} cy={24} r={3.2} grown={grown} delay={delay + 800} />
          <Berry cx={12} cy={32} r={3.8} grown={grown} delay={delay + 900} />
          <Berry cx={37} cy={47} r={2.6} grown={grown} delay={delay + 1000} />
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
          <h2 className="mb-3 font-serif text-3xl text-[var(--text)] md:text-4xl lg:text-[2.5rem]">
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
                className="relative grid grid-cols-[auto_1fr] items-center gap-x-4 pb-12 last:pb-0 md:block md:pb-0 md:text-center md:[&_h3_button]:justify-center"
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
                        strokeWidth={1.5}
                        strokeLinecap="round"
                        style={drawn(inView, i * STAGE_DELAY_MS + 400)}
                      />
                    </svg>
                  )}
                </div>
                {!isLast && (
                  <span aria-hidden="true" className="absolute top-12 bottom-1 left-[1.375rem] w-4 -translate-x-1/2 md:hidden">
                    <svg viewBox="0 0 16 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
                      <path
                        d="M8,0 C3,25 13,50 8,75 S7,95 8,100"
                        pathLength={1}
                        fill="none"
                        stroke="var(--brand-green)"
                        strokeWidth={1.5}
                        style={drawn(inView, i * STAGE_DELAY_MS + 400)}
                      />
                    </svg>
                    <svg viewBox="0 0 24 24" className="absolute top-1/2 left-1/2 h-6 w-6 -translate-x-1/2 -translate-y-1/2 overflow-visible">
                      <Leaf x={12} y={12} rotate={i % 2 ? 200 : -20} scale={0.5} grown={inView} delay={i * STAGE_DELAY_MS + 900} />
                    </svg>
                  </span>
                )}
                <Disclosure title={item.title} className="col-start-2 md:mx-auto md:max-w-xs md:text-left">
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
