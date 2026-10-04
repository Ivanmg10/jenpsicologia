import { HEART_LEAF_PATH, drawnStroke } from "./leafShape"

const popIn = (grown: boolean, delay: number, from: number) => ({
  opacity: grown ? 1 : 0,
  transform: grown ? "scale(1)" : `scale(${from})`,
  transition: `opacity 500ms ease-out ${delay}ms, transform 500ms cubic-bezier(0.34, 1.56, 0.64, 1) ${delay}ms`,
})

/** Hoja acorazonada de marca que brota (escala + opacidad) a partir de `delay`. */
export function BrandLeaf({
  x,
  y,
  rotate,
  grown,
  delay,
  scale = 0.5,
}: {
  x: number
  y: number
  rotate: number
  grown: boolean
  delay: number
  scale?: number
}) {
  // Igual que en ScrollVines: la posición va en el atributo SVG y el
  // crecimiento en el transform CSS del <g> interior, para que no se pisen.
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`}>
      <g style={{ ...popIn(grown, delay, 0.3), transformBox: "fill-box", transformOrigin: "left center" }}>
        <path d={HEART_LEAF_PATH} fill="var(--brand-green)" fillRule="evenodd" />
      </g>
    </g>
  )
}

/** Zarcillo en espiral: un trazo fino que se dibuja solo. */
export function Tendril({ d, grown, delay }: { d: string; grown: boolean; delay: number }) {
  return (
    <path
      d={d}
      pathLength={1}
      fill="none"
      stroke="var(--brand-green)"
      strokeWidth={1.2}
      strokeLinecap="round"
      style={drawnStroke(grown, delay, 500)}
    />
  )
}

/** Baya roja suelta, como las de la ilustración. */
export function Berry({ cx, cy, r, grown, delay }: { cx: number; cy: number; r: number; grown: boolean; delay: number }) {
  return (
    <circle
      cx={cx}
      cy={cy}
      r={r}
      fill="var(--brand-red)"
      style={{ ...popIn(grown, delay, 0.2), transformBox: "fill-box", transformOrigin: "center" }}
    />
  )
}
