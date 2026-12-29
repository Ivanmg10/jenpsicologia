import type { CSSProperties } from "react"
import { paraMi, proceso, procesoIntro, textos } from "../data/site"
import { HEART_LEAF_PATH } from "./leafShape"
import { LeafIcon } from "./Icons"

const tiempo = (ms: number) => ({ "--d": ms + "ms" } as CSSProperties)

function Berry({ cx, cy, r, delay }: { cx: number, cy: number, r: number, delay: number }) {
  return <circle className="pp" cx={cx} cy={cy} r={r} fill="var(--red)" style={tiempo(delay)} />
}

function Tendril({ d, delay, width = 1.2 }: { d: string, delay: number, width?: number }) {
  return <path className="st" d={d} pathLength={1} stroke="var(--green)" fill="none" strokeWidth={width} strokeLinecap="round" style={tiempo(delay)} />
}

function Leaf({ x, y, rotate, scale, delay }: { x: number, y: number, rotate: number, scale: number, delay: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`}>
      <g className="pp lf" style={tiempo(delay)}>
        <path d={HEART_LEAF_PATH} fill="var(--green)" fillRule="evenodd" />
      </g>
    </g>
  )
}

// Cada fase "brota" un poco después de la anterior: es la única animación
// de la sección y se dispara una sola vez al entrar en pantalla.
const STAGE_DELAY_MS = 900

/** Semilla, brote y planta con bayas: el proceso terapéutico como algo que
 * crece, dibujado con las hojas, zarcillos y bayas de la ilustración de marca. */
function GrowthStage({ stage }: { stage: number }) {
  const delay = stage * STAGE_DELAY_MS

  return (
    <svg width="96" height="112" viewBox="0 0 48 56" aria-hidden="true" className="pl">
      <path d="M12,52 Q24,50 36,52" fill="none" stroke="var(--line)" strokeWidth={1.5} strokeLinecap="round" />
      {stage === 0 && (
        <>
          <Berry cx={24} cy={47.5} r={4} delay={delay} />
          <Tendril d="M24,43.5 C24,39 28,36 30,38.5 C31.5,40.5 28.5,41.5 28,40" delay={delay + 300} />
        </>
      )}
      {stage === 1 && (
        <>
          <Tendril d="M24,52 C24,45 21,38 25,30" width={1.8} delay={delay} />
          <Leaf x={24} y={41} rotate={200} scale={0.42} delay={delay + 400} />
          <Leaf x={25} y={31} rotate={-55} scale={0.55} delay={delay + 600} />
          <Tendril d="M25,30 C25,24 20,22 18.5,24.5 C17.5,26.5 20,27 20.5,25.5" delay={delay + 700} />
        </>
      )}
      {stage === 2 && (
        <>
          <Tendril d="M24,52 C19,42 29,30 24,14" width={1.8} delay={delay} />
          <Leaf x={22.5} y={44} rotate={160} scale={0.5} delay={delay + 300} />
          <Leaf x={26.5} y={33} rotate={25} scale={0.55} delay={delay + 450} />
          <Leaf x={24} y={20} rotate={-130} scale={0.55} delay={delay + 600} />
          <Tendril d="M24,14 C25,8 31,7 32,10.5 C32.5,13 29.5,13 29.5,11.5" delay={delay + 700} />
          <Tendril d="M25,38 C30,38 34,42 32,44.5 C30.5,46 29,44 30.5,43.5" delay={delay + 500} />
          <Berry cx={36} cy={24} r={3.2} delay={delay + 800} />
          <Berry cx={12} cy={32} r={3.8} delay={delay + 900} />
          <Berry cx={37} cy={47} r={2.6} delay={delay + 1000} />
        </>
      )}
    </svg>
  )
}

export default function Proceso() {
  return (
    <>
      <section className="gn" id="para-mi">
        <div className="cq">
          <div className="pmc">
            <div>
              <p className="ey"><LeafIcon />{paraMi.eyebrow}</p>
              <h2>{paraMi.heading}</h2>
              <p>{paraMi.description}</p>
            </div>
            <ul>{paraMi.tags.map(t => <li key={t}>{t}</li>)}</ul>
          </div>
        </div>
      </section>
      <section className="fz" id="proceso">
        <h2>{textos.fases}</h2>
        <p>{procesoIntro}</p>
        <div className="cq">
          <ol className="fs">
            {proceso.map((item, i) => (
              <li key={item.title}>
                <div className="pw"><GrowthStage stage={i} /></div>
                <div className="nu">
                  <span>{i + 1}</span>
                  {i < proceso.length - 1 && <>
                    <svg className="hz" viewBox="0 0 100 12" preserveAspectRatio="none" aria-hidden="true">
                      <Tendril d="M0,6 C12,0 25,12 37,6 S62,0 75,6 S95,10 100,6" width={1.5} delay={i * STAGE_DELAY_MS + 400} />
                    </svg>
                    <svg className="vt" viewBox="0 0 16 100" preserveAspectRatio="none" aria-hidden="true">
                      <Tendril d="M8,0 C3,25 13,50 8,75 S7,95 8,100" width={1.5} delay={i * STAGE_DELAY_MS + 400} />
                    </svg>
                  </>}
                </div>
                <div className="tx"><h3>{item.title}</h3><p>{item.description}</p></div>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </>
  )
}
