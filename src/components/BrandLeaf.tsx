import { LEAF_PATH, LEAF_VEIN } from "./leafShape"

/** Hoja de marca que brota (escala + opacidad) a partir de `delay`. */
export function BrandLeaf({
  x,
  y,
  rotate,
  grown,
  delay,
  scale = 0.45,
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
