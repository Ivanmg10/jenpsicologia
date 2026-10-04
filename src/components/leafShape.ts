// Hoja de la enredadera de marca: nace en (0,0) y mide 28 de largo.
export const LEAF_PATH = "M0,0 C8,-11 20,-11 28,0 C20,11 8,11 0,0 Z"
export const LEAF_VEIN = "M3,0 Q15,-1.5 25,0"

/** Estilo para "dibujar" un trazo con pathLength={1}: va de oculto a completo. */
export const drawnStroke = (grown: boolean, delay: number, duration = 700) => ({
  strokeDasharray: 1,
  strokeDashoffset: grown ? 0 : 1,
  transition: `stroke-dashoffset ${duration}ms ease-out ${delay}ms`,
})
