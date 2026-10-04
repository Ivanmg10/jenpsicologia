// Hoja de la enredadera de marca: nace en (0,0) y mide 28 de largo.
export const LEAF_PATH = "M0,0 C8,-11 20,-11 28,0 C20,11 8,11 0,0 Z"
export const LEAF_VEIN = "M3,0 Q15,-1.5 25,0"

const dot = (cx: number, cy: number, r: number) =>
  `M${cx + r},${cy} a${r},${r} 0 1,0 ${-2 * r},0 a${r},${r} 0 1,0 ${2 * r},0 Z`

// Hoja acorazonada de la ilustración de marca (ver public/jenn enredadera.png):
// lóbulos en la base (0,0), punta en (30,0) y calados en gota y en punto. Los
// calados son subtrazados: con fillRule="evenodd" quedan huecos de verdad,
// así que se ve el fondo de cualquier sección.
export const HEART_LEAF_PATH = [
  "M5,0 C1,-3 -1,-9 3,-12 C7,-15 13,-12 15,-8 C20,-6 26,-3 31,0 C26,3 20,6 15,8 C13,12 7,15 3,12 C-1,9 1,3 5,0 Z",
  "M4.5,-8 C7.5,-11 11.5,-10.5 13,-7.5 C10,-6.5 7,-6.5 4.5,-8 Z",
  "M6.5,7 C9.5,6 13,7 15,9.5 C12,10.5 8.5,9.5 6.5,7 Z",
  "M14,-1.5 C18,-2 22,-1 25,0 C22,1 18,2 14,1.5 Z",
  dot(21, -3.6, 1),
  dot(20.5, 3.8, 0.9),
].join(" ")

/** Estilo para "dibujar" un trazo con pathLength={1}: va de oculto a completo. */
export const drawnStroke = (grown: boolean, delay: number, duration = 700) => ({
  strokeDasharray: 1,
  strokeDashoffset: grown ? 0 : 1,
  transition: `stroke-dashoffset ${duration}ms ease-out ${delay}ms`,
})
