import { type CSSProperties, useEffect, useState } from "react"
import referenceLeftVine from "../assets/enredadera-referencia-izquierda.png"
import referenceRightVine from "../assets/enredadera-referencia-derecha.png"
import { useScrollProgress } from "../hooks/useScrollProgress"

const WIDE_SCREEN_QUERY = "(min-width: 1700px)"

type Point = [number, number]

function cubicPoint(p0: Point, p1: Point, p2: Point, p3: Point, t: number): Point {
  const mt = 1 - t
  const a = mt * mt * mt
  const b = 3 * mt * mt * t
  const c = 3 * mt * t * t
  const d = t * t * t
  return [a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]]
}

/** Longitud real de una curva cúbica, aproximada muestreando puntos a lo
 * largo de ella (suficiente para sincronizar visualmente con el navegador). */
function cubicLength(p0: Point, p1: Point, p2: Point, p3: Point, samples = 32): number {
  let length = 0
  let prev = p0
  for (let i = 1; i <= samples; i++) {
    const pt = cubicPoint(p0, p1, p2, p3, i / samples)
    length += Math.hypot(pt[0] - prev[0], pt[1] - prev[1])
    prev = pt
  }
  return length
}

/** Un giro en "S": sale del centro, se abre hacia un lado y vuelve al
 * centro. `amp` controla qué tan ancha es la ese. */
interface TurnElement {
  kind: "turn"
  height: number
  amp: number
}

/** Un bucle/espiral real (zarcillo enroscándose), no una simple onda: el
 * trazo gira sobre sí mismo `turns` vueltas alrededor de un círculo de
 * `radius`, descendiendo un poco en cada vuelta, y vuelve al centro x=50
 * al terminar (con `turns` múltiplo de 0.5 eso queda garantizado). */
interface LoopElement {
  kind: "loop"
  radius: number
  turns: number
  descentPerTurn: number
  direction: 1 | -1
}

type StemElement = TurnElement | LoopElement

interface StemBoundary {
  y: number
  length: number
}

interface StemResult {
  path: string
  /** Fin de cada giro en S (para anclar hojas ahí) */
  turnBoundaries: StemBoundary[]
  /** Fin de cada elemento, giro o bucle (para la altura total / la flor) */
  allBoundaries: StemBoundary[]
  totalLength: number
}

/** Arma el tallo elemento a elemento y devuelve, para el final de cada uno,
 * la longitud de trazo ya recorrida hasta ahí. El tallo se "dibuja" con
 * stroke-dashoffset en función de esa misma longitud (pathLength=1 normaliza
 * el navegador al largo real de la curva), así que anclar cada hoja a esa
 * fracción exacta garantiza que nunca aparezca antes de que el tallo la
 * haya alcanzado — sin importar que el trazo haga eses o bucles. */
function buildStem(elements: StemElement[]): StemResult {
  let d = "M50,0"
  let x = 50
  let y = 0
  let cumLength = 0
  const turnBoundaries: StemBoundary[] = []
  const allBoundaries: StemBoundary[] = []

  for (const el of elements) {
    if (el.kind === "turn") {
      const y0 = y
      const y1 = y + el.height
      const mid = y0 + el.height / 2
      const ampA = 50 + el.amp
      const ampB = 50 - el.amp
      const p0: Point = [x, y0]
      const p1: Point = [ampA, mid]
      const p2: Point = [ampB, mid]
      const p3: Point = [50, y1]

      d += ` C${ampA.toFixed(2)},${mid.toFixed(2)} ${ampB.toFixed(2)},${mid.toFixed(2)} 50,${y1.toFixed(2)}`
      cumLength += cubicLength(p0, p1, p2, p3)
      y = y1
      x = 50
      turnBoundaries.push({ y, length: cumLength })
      allBoundaries.push({ y, length: cumLength })
    } else {
      const samplesPerTurn = 22
      const totalSamples = Math.max(1, Math.round(el.turns * samplesPerTurn))
      let prev: Point = [x, y]
      const startX = x
      const startY = y
      for (let i = 1; i <= totalSamples; i++) {
        const t = (i / samplesPerTurn) * 2 * Math.PI * el.direction
        const drift = (i / samplesPerTurn) * el.descentPerTurn
        const px = startX + el.radius * Math.sin(t)
        const py = startY + drift + el.radius * (1 - Math.cos(t))
        d += ` L${px.toFixed(2)},${py.toFixed(2)}`
        cumLength += Math.hypot(px - prev[0], py - prev[1])
        prev = [px, py]
      }
      x = prev[0]
      y = prev[1]
      allBoundaries.push({ y, length: cumLength })
    }
  }

  return { path: d, turnBoundaries, allBoundaries, totalLength: cumLength }
}

/** Secuencia de giros en S de tamaño variable (moduladas con senos, no
 * idénticas entre sí) con bucles/espirales intercalados cada `loopEvery`
 * giros, alternando el sentido del enroscado — así la enredadera hace
 * vueltas en círculo además de eses más o menos grandes, en vez de ser una
 * sola onda repetitiva. */
function organicStemElements(
  turnCount: number,
  avgHeight: number,
  baseAmp: number,
  ampSwing: number,
  heightSwing: number,
  phase: number,
  loopEvery: number,
  loopRadius: number,
  loopRadiusSwing: number,
): StemElement[] {
  const elements: StemElement[] = []
  for (let i = 0; i < turnCount; i++) {
    elements.push({
      kind: "turn",
      height: avgHeight * (1 + heightSwing * Math.sin(i * 1.7 + phase)),
      amp: baseAmp + ampSwing * Math.sin(i * 1.1 + phase * 1.3),
    })
    if ((i + 1) % loopEvery === 0) {
      const loopIndex = (i + 1) / loopEvery
      elements.push({
        kind: "loop",
        radius: loopRadius + loopRadiusSwing * Math.sin(i * 0.9 + phase),
        turns: loopIndex % 2 === 0 ? 2 : 1.5,
        descentPerTurn: loopRadius * 0.35,
        direction: loopIndex % 2 === 0 ? -1 : 1,
      })
    }
  }
  return elements
}

// Patrones distintos por lado: la izquierda es un rosal tupido de giros
// cortos, bucles chicos y hojas en pares; la derecha una enredadera de
// giros más grandes, bucles más anchos y hojas sueltas, más grandes.
const LEFT_STEM = buildStem(organicStemElements(13, 58, 28, 14, 0.28, 0.4, 4, 15, 4))
const RIGHT_STEM = buildStem(organicStemElements(11, 62, 34, 17, 0.32, 2.1, 3, 19, 5))

const SAFETY_MARGIN = 0.012

function leafNodesFromStem(stem: StemResult, yBuffer: number) {
  return stem.turnBoundaries.slice(0, -1).map((b) => ({
    y: b.y - yBuffer,
    threshold: Math.min(1, b.length / stem.totalLength + SAFETY_MARGIN),
  }))
}

/** Una ramita secundaria que sale del tallo principal en un punto dado y se
 * estira hacia un costado, con su propia hoja en la punta — así la planta
 * ocupa el ancho real del margen en vez de ser una sola línea central. */
interface Branch {
  path: string
  toX: number
  toY: number
  leafRotate: number
  /** Progreso de scroll del tallo principal en el punto donde nace la rama:
   * no puede empezar a crecer antes de que el tallo la haya alcanzado. */
  attachThreshold: number
}

function makeBranch(stem: StemResult, turnIndex: number, toX: number, dy: number, bend: number): Branch {
  const b = stem.turnBoundaries[turnIndex]
  const fromY = b.y
  const toY = fromY + dy
  const ctrlX = 50 + (toX - 50) * 0.6 + bend
  const ctrlY = fromY + dy * 0.3
  return {
    path: `M50,${fromY.toFixed(2)} Q${ctrlX.toFixed(2)},${ctrlY.toFixed(2)} ${toX.toFixed(2)},${toY.toFixed(2)}`,
    toX,
    toY,
    leafRotate: toX > 50 ? -28 : 208,
    attachThreshold: Math.min(0.94, b.length / stem.totalLength + SAFETY_MARGIN),
  }
}

// La izquierda vive en el margen entre el borde de la página y el
// contenido, así que "hacia adentro" es x alto; en la derecha es al revés.
// Dos ramas hacia el contenido y una hacia afuera por planta, para que no
// sea simétrico ni repetitivo.
// El punto de llegada se aleja bastante del borde real del viewBox (0/100):
// la hoja de la punta puede extenderse ~30 unidades desde donde se ancla, así
// que si la rama llega hasta el borde mismo, esa hoja queda recortada.
const LEFT_BRANCHES = [
  makeBranch(LEFT_STEM, 2, 68, 50, 4),
  makeBranch(LEFT_STEM, 5, 32, 36, -6),
  makeBranch(LEFT_STEM, 8, 65, 58, 6),
]

const RIGHT_BRANCHES = [
  makeBranch(RIGHT_STEM, 1, 32, 46, -4),
  makeBranch(RIGHT_STEM, 4, 68, 38, 6),
  makeBranch(RIGHT_STEM, 7, 34, 56, -6),
]

/** Un punto rojo a lo largo del tallo (no solo al final): se apoya justo al
 *  lado del punto donde termina un giro, con un pequeño desvío para no quedar
 *  tapado por la línea del tallo. Es un disco llano, como las bayas redondas de
 *  la ilustración de referencia, no una flor de pétalos. */
function makeBerryNode(stem: StemResult, turnIndex: number, xOffset: number, scale: number) {
  const b = stem.turnBoundaries[turnIndex]
  return {
    x: 50 + xOffset,
    y: b.y - 6,
    scale,
    threshold: Math.min(1, b.length / stem.totalLength + SAFETY_MARGIN),
  }
}

const LEFT_BERRIES = [
  makeBerryNode(LEFT_STEM, 3, 10, 0.75),
  makeBerryNode(LEFT_STEM, 7, -10, 0.85),
  makeBerryNode(LEFT_STEM, 10, 10, 0.75),
  // sube un poco respecto del final real del tallo: si quedara justo en el
  // borde, el viewBox del SVG recortaría la mitad de la baya
  { x: 50, y: LEFT_STEM.allBoundaries.at(-1)!.y - 15, scale: 1.1, threshold: 1 },
]

const RIGHT_BERRIES = [
  makeBerryNode(RIGHT_STEM, 2, -10, 0.8),
  makeBerryNode(RIGHT_STEM, 6, 10, 0.75),
  makeBerryNode(RIGHT_STEM, 9, -10, 0.85),
  { x: 50, y: RIGHT_STEM.allBoundaries.at(-1)!.y - 15, scale: 1.1, threshold: 1 },
]

/** Hoja ancha y puntiaguda (almendrada), como las de la guirnalda de
 *  referencia: 28 de largo por 22 de alto, con la vena central marcada en el
 *  verde profundo. */
const LEAF_PATH = "M0,0 C8,-11 20,-11 28,0 C20,11 8,11 0,0 Z"
const LEAF_VEIN = "M3,0 Q15,-1.5 25,0"

const LEFT_PATTERN = {
  viewBoxHeight: LEFT_STEM.allBoundaries.at(-1)!.y,
  stemPath: LEFT_STEM.path,
  nodes: leafNodesFromStem(LEFT_STEM, 12),
  leafArrangement: "paired" as const,
  leafScale: 1,
  branches: LEFT_BRANCHES,
  berries: LEFT_BERRIES,
}

const RIGHT_PATTERN = {
  viewBoxHeight: RIGHT_STEM.allBoundaries.at(-1)!.y,
  stemPath: RIGHT_STEM.path,
  nodes: leafNodesFromStem(RIGHT_STEM, 10),
  leafArrangement: "alternating" as const,
  leafScale: 1.1,
  branches: RIGHT_BRANCHES,
  berries: RIGHT_BERRIES,
}

function Leaf({
  x,
  y,
  rotate,
  grown,
  scale = 1,
}: {
  x: number
  y: number
  rotate: number
  grown: boolean
  scale?: number
}) {
  // Two nested <g>: the outer one holds the static SVG `transform` attribute
  // (position/rotation), the inner one the CSS `transform` (grow animation).
  // Mixing both on the same element makes the CSS transform replace the SVG
  // attribute instead of composing with it, so they must stay on separate nodes.
  return (
    <g transform={`translate(${x}, ${y}) rotate(${rotate})`}>
      <g
        style={{
          opacity: grown ? 1 : 0,
          transform: grown ? `scale(${scale})` : `scale(${scale * 0.35})`,
          transformOrigin: "0px 0px",
          transformBox: "fill-box",
          transition: "opacity 650ms ease-out, transform 650ms cubic-bezier(0.34, 1.56, 0.64, 1)",
        }}
      >
        <path
          d={LEAF_PATH}
          fill="var(--brand-green)"
          stroke="var(--brand-green-deep)"
          strokeWidth={1}
          strokeLinejoin="round"
        />
        <path d={LEAF_VEIN} fill="none" stroke="var(--brand-green-deep)" strokeWidth={1} strokeLinecap="round" />
      </g>
    </g>
  )
}

// Pequeño jitter determinístico (seno, no random) por índice de hoja, para
// que el tamaño/ángulo varíe ligeramente en vez de repetirse idéntico.
function LeafPair({ y, index, grown, scale }: { y: number; index: number; grown: boolean; scale: number }) {
  const jitterRotate = 6 * Math.sin(index * 2.3)
  const jitterScale = scale * (1 + 0.1 * Math.sin(index * 1.7 + 1))
  return (
    <>
      <Leaf x={50} y={y - 4} rotate={-24 + jitterRotate} grown={grown} scale={jitterScale} />
      <Leaf x={50} y={y - 16} rotate={204 - jitterRotate} grown={grown} scale={jitterScale} />
    </>
  )
}

function AlternatingLeaf({
  y,
  index,
  grown,
  scale,
}: {
  y: number
  index: number
  grown: boolean
  scale: number
}) {
  const toRight = index % 2 === 0
  const jitterRotate = 5 * Math.sin(index * 1.9)
  const jitterScale = scale * (1 + 0.12 * Math.sin(index * 1.3 + 0.6))
  return <Leaf x={50} y={y} rotate={(toRight ? -22 : 202) + jitterRotate} grown={grown} scale={jitterScale} />
}

/** Baya: un disco rojo llano, como las bayas redondas de la ilustración de
 *  referencia (unos 12 puntos de ancho de enredadera, pegadas a la planta).
 *  Se dibuja en HTML y no dentro del SVG a propósito: el viewBox del tallo se
 *  estira en vertical (preserveAspectRatio="none"), así que un círculo SVG se
 *  vería como un óvalo (medido: 29×54 px). Como div con `aspect-square` el
 *  punto sale redondo a cualquier tamaño de ventana. */
const BERRY_SIZE = "12%"

function BerryLayer({
  pattern,
  progress,
}: {
  pattern: typeof LEFT_PATTERN | typeof RIGHT_PATTERN
  progress: number
}) {
  return (
    <>
      {pattern.berries.map((berry, i) => {
        const grown = progress >= berry.threshold
        return (
          <span
            key={i}
            data-role="berry"
            className="absolute aspect-square rounded-full"
            style={{
              left: `${berry.x}%`,
              top: `${(berry.y / pattern.viewBoxHeight) * 100}%`,
              width: BERRY_SIZE,
              backgroundColor: "var(--brand-red)",
              opacity: grown ? 1 : 0,
              transform: `translate(-50%, -50%) scale(${grown ? berry.scale : berry.scale * 0.3})`,
              transition: "opacity 650ms ease-out, transform 650ms cubic-bezier(0.34, 1.56, 0.64, 1)",
            }}
          />
        )
      })}
    </>
  )
}

/** El tramo grueso de una rama crece rápido justo cuando el tallo principal
 * la alcanza (no gradualmente a lo largo de todo el resto del scroll), como
 * un brote que se despliega de golpe. */
const BRANCH_GROW_WINDOW = 0.07

function BranchPath({ branch, progress }: { branch: Branch; progress: number }) {
  const branchProgress = Math.min(1, Math.max(0, (progress - branch.attachThreshold) / BRANCH_GROW_WINDOW))
  return (
    <>
      <path
        d={branch.path}
        fill="none"
        stroke="var(--brand-green-deep)"
        strokeWidth={2.2}
        strokeLinecap="round"
        pathLength={1}
        style={{
          strokeDasharray: 1,
          strokeDashoffset: 1 - branchProgress,
          transition: "stroke-dashoffset 200ms linear",
        }}
      />
      <Leaf x={branch.toX} y={branch.toY} rotate={branch.leafRotate} grown={branchProgress >= 0.85} scale={0.85} />
    </>
  )
}

function Vine({ pattern, progress }: { pattern: typeof LEFT_PATTERN | typeof RIGHT_PATTERN; progress: number }) {
  return (
    <svg
      viewBox={`0 0 100 ${pattern.viewBoxHeight.toFixed(2)}`}
      preserveAspectRatio="none"
      className="h-full w-full"
    >
      <path
        d={pattern.stemPath}
        fill="none"
        stroke="var(--brand-green-deep)"
        strokeWidth={3.2}
        strokeLinecap="round"
        pathLength={1}
        data-role="main-stem"
        style={{
          strokeDasharray: 1,
          strokeDashoffset: 1 - progress,
          transition: "stroke-dashoffset 200ms linear",
        }}
      />
      {pattern.branches.map((branch, i) => (
        <BranchPath key={i} branch={branch} progress={progress} />
      ))}
      {pattern.nodes.map((node, i) =>
        pattern.leafArrangement === "paired" ? (
          <LeafPair key={i} y={node.y} index={i} grown={progress >= node.threshold} scale={pattern.leafScale} />
        ) : (
          <AlternatingLeaf
            key={i}
            y={node.y}
            index={i}
            grown={progress >= node.threshold}
            scale={pattern.leafScale}
          />
        ),
      )}
    </svg>
  )
}

/** Enredaderas decorativas en los márgenes laterales que "crecen" a medida
 * que se scrollea la página. Cada lado usa un patrón distinto (no un espejo
 * del otro) para que se lean como dos plantas reales. Las hojas están
 * ancladas a la longitud real del tallo (no a su altura en Y), así nunca
 * aparecen antes de que el trazo las alcance. Es un gimmick pensado solo
 * para pantalla completa: por debajo de ~1700px el hueco lateral es
 * demasiado angosto y las ramas/flores pierden la proporción con la que
 * fueron ajustadas, así que se ocultan por completo hasta ese ancho. */
export default function ScrollVines() {
  const [isWideScreen, setIsWideScreen] = useState(
    () => typeof window.matchMedia === "function" && window.matchMedia(WIDE_SCREEN_QUERY).matches,
  )

  useEffect(() => {
    if (typeof window.matchMedia !== "function") return
    const wideScreenQuery = window.matchMedia(WIDE_SCREEN_QUERY)
    const updateWideScreen = (event: MediaQueryListEvent) => setIsWideScreen(event.matches)
    wideScreenQuery.addEventListener("change", updateWideScreen)
    return () => wideScreenQuery.removeEventListener("change", updateWideScreen)
  }, [])

  if (!isWideScreen) return null

  return <GrowingVines />
}

function GrowingVines() {
  const progress = useScrollProgress()
  return <VineCanvas progress={progress} />
}

function VineCanvas({ progress }: { progress: number }) {
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden="true">
      <div className="absolute top-0 left-0 h-full w-[18vw] max-w-[440px] min-w-32">
        <ReferenceVineLayer side="left" src={referenceLeftVine} progress={progress} />
        <div className="absolute inset-0 opacity-10">
          <Vine pattern={LEFT_PATTERN} progress={progress} />
          <BerryLayer pattern={LEFT_PATTERN} progress={progress} />
        </div>
      </div>
      <div className="absolute top-0 right-0 h-full w-[18vw] max-w-[440px] min-w-32">
        <ReferenceVineLayer side="right" src={referenceRightVine} progress={progress} />
        <div className="absolute inset-0 opacity-10">
          <Vine pattern={RIGHT_PATTERN} progress={progress} />
          <BerryLayer pattern={RIGHT_PATTERN} progress={progress} />
        </div>
      </div>
    </div>
  )
}

function ReferenceVineLayer({
  side,
  src,
  progress,
}: {
  side: "left" | "right"
  src: string
  progress: number
}) {
  // La ilustración de referencia es un PNG, así que no se puede "dibujar"
  // trazo a trazo como el SVG. Lo que sí se puede es revelarla con una
  // máscara de borde degradado (--vine-front): el frente va subiendo con el
  // scroll y la enredadera entra de forma continua, sin el corte seco que
  // dejaba el clip-path. El degradado vive en index.css (.reference-vine).
  const front = `${Math.round(progress * 1000) / 10}%`

  return (
    <div
      data-role={`reference-vine-${side}`}
      data-progress={progress}
      data-front={front}
      className="reference-vine absolute inset-0"
      style={
        {
          "--vine-front": front,
          backgroundImage: `url(${src})`,
          backgroundPosition: "top center",
          backgroundRepeat: "repeat-y",
          backgroundSize: "100% 2200px",
        } as CSSProperties
      }
    />
  )
}
