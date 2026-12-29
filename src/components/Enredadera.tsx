const piezas = import.meta.glob<string>("../assets/enredadera/*.svg", { eager: true, import: "default" })
const porcentaje = (n: number, total: number) => (100 * n / total).toFixed(2) + "%"

export default function Enredadera({ cantidad, clara, invertida = false }: {
  cantidad: number
  clara?: boolean
  invertida?: boolean
}) {
  const alto = cantidad * 921 + 500
  return (
    <div className="vine" style={{ aspectRatio: "851/" + alto }} aria-hidden="true">
      {Array.from({ length: cantidad + 1 }, (_, i) => {
        const fin = i === cantidad
        const h = fin ? 560 : 975
        const reflejo = (fin ? i % 2 === 0 : i % 2 === 1) !== invertida
        function caja(x: number, y: number, ancho: number, altura: number) {
          return { left: porcentaje(x, 851), top: porcentaje(y, h), width: porcentaje(ancho, 851), height: porcentaje(altura, h) }
        }
        function hoja(tipo: string, x: number, y: number, ancho: number, altura: number) {
          const src = piezas[`../assets/enredadera/${tipo}${clara ? "-l" : ""}.svg`]
          return <img className={"p " + tipo} src={src} alt="" loading="lazy" width={ancho} height={altura} style={caja(x, y, ancho, altura)} />
        }
        function baya(tipo: string, x: number, y: number, d: number) {
          return <span className={"p berry " + tipo} style={caja(x - d / 2, y - d / 2, d, d)} />
        }
        return (
          <div key={i} className={reflejo ? "u m" : "u"} style={{ top: porcentaje(i * 921, alto), height: porcentaje(h, alto) }}>
            {fin ? <>
              {hoja("tail", 357, 30, 196, 539)}
              {baya("b1", 544, 467, 88)}
            </> : <>
              {hoja("stem", 186, 229, 665, 641)}
              {hoja("heart", 410, 25, 246, 420)}
              {hoja("side", 597, 191, 198, 408)}
              {hoja("lower", 255, 657, 344, 329)}
              {baya("b1", 720, 124, 88)}
              {baya("b2", 196, 358, 81)}
              {baya("b3", 598, 722, 116)}
            </>}
          </div>
        )
      })}
    </div>
  )
}
