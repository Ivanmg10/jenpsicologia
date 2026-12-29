import { useLayoutEffect, useRef, useState, type CSSProperties } from "react"
import { REDUCED_MOTION_QUERY, useMediaQuery } from "./useMediaQuery"

const bloques = [
  ".bio ul li,.bio .st,.bio nav a,.ef h2,.ef article,.pmc>div,.fz>h2,.fz>p,.fs .tx,.fs .nu span",
  ".vs h2,.vs .mi,.vs .de>p,.vs li,.op .ti>*,.cols,.dq h2,.fi,.cf h2,.cf .en,.ch2 li,.ca,.fm .cta,.pi>div,.pi footer>*",
  ".th h1,.th li,.te h2,.te .ld,.te dl div,.bh h1,.ds>div,.tm button,.po,.ah>p,.ah h1,.ah .by",
  ".cp>p,.cp>h2,.cp>h3,.cp>blockquote,.sg h2,.sg a,.p1 h1,.p1 p,.p2 .st,.p2 .lx p",
].join(",")

export function useMovimiento() {
  const raiz = useRef<HTMLDivElement>(null)
  const reducido = useMediaQuery(REDUCED_MOTION_QUERY, true)
  const [fotos, mover] = useState<CSSProperties>({})

  useLayoutEffect(() => {
    const sitio = raiz.current!
    const barra = sitio.querySelector<HTMLElement>(".nav")!
    const contacto = sitio.querySelector(".cf")!
    const whatsapp = sitio.querySelector(".wf")!
    const portada = sitio.querySelector(".hero")
    const manos = sitio.querySelector(".ef .fo")
    const palabras = sitio.querySelectorAll(".bio .w")
    let frame = 0
    const pendientes = new Set<HTMLElement>()

    function preparar(selector: string, ...clases: string[]) {
      sitio.querySelectorAll<HTMLElement>(selector).forEach(el => {
        if (el.matches(".in,.on,.go")) return
        el.classList.add(...clases)
        pendientes.add(el)
      })
    }

    function revisar() {
      frame = 0
      const h = innerHeight
      const fin = scrollY + h >= document.documentElement.scrollHeight - 6
      const fija = scrollY > h * .75 && h < 3000
      const y = contacto.getBoundingClientRect().top
      barra.classList.toggle("fija", fija)
      barra.classList.toggle("osc", fija && y <= barra.offsetHeight + 1)
      whatsapp.classList.toggle("no", y < h * .7 || (!!portada && scrollY < h * .4 && h < 3000))
      if (reducido) return

      const orden = new Map<Element, number>()
      for (const el of pendientes) {
        if (!el.isConnected) {
          pendientes.delete(el)
          continue
        }
        const r = el.getBoundingClientRect()
        if (!r.width || (!fin && r.top > h * .88)) continue
        if (el.matches(".fs") && (r.top >= h * .78 || r.left >= innerWidth * .72)) continue
        if (el.matches(".u") && r.left >= innerWidth) continue
        const padre = el.parentElement!
        const i = orden.get(padre) ?? 0
        orden.set(padre, i + 1)
        pendientes.delete(el)
        el.dataset.orden = String(Math.min(i, 8))
        el.classList.add(el.matches(".fs") ? "go" : el.matches(".u") ? "on" : "in")
      }
      if (!portada || !manos) return
      const avance = (h * .88 - palabras[0].parentElement!.getBoundingClientRect().top) / (h * .42)
      palabras.forEach((p, i) => { if (avance >= (i + 1) / palabras.length) p.classList.add("in") })
      const r = manos.getBoundingClientRect()
      if (scrollY < h * 1.2 || (r.bottom > 0 && r.top < h)) {
        mover({
          "--retrato": -Math.min(scrollY * .06, h * .07) + "px",
          "--manos": ((r.top + r.height / 2 - h / 2) / h * -.055 * r.height).toFixed(1) + "px",
        } as CSSProperties)
      }
    }

    function pedir() {
      if (!frame) frame = requestAnimationFrame(revisar)
    }

    // El blog llega después del montaje y puede cambiar desde otra pestaña.
    function prepararPagina() {
      if (!reducido) {
        preparar(bloques, "rv")
        preparar(".pmc li", "rv", "pop")
        preparar(".ef .fo,.ds img,.p1 .r,.th>img", "wp")
        preparar(".te .fo,.ah .im,.p2 img", "wp", "up")
        preparar(".hero,.vs .iz,.u,.fs")
        sitio.classList.add("live")
      }
      pedir()
    }

    const observer = new MutationObserver(prepararPagina)
    observer.observe(sitio, { childList: true, subtree: true })
    window.addEventListener("scroll", pedir, { passive: true })
    window.addEventListener("resize", pedir)
    frame = requestAnimationFrame(() => { frame = requestAnimationFrame(revisar) })
    prepararPagina()
    return () => {
      observer.disconnect()
      window.removeEventListener("scroll", pedir)
      window.removeEventListener("resize", pedir)
      cancelAnimationFrame(frame)
      sitio.classList.remove("live")
    }
  }, [reducido])

  return { ref: raiz, style: reducido ? undefined : fotos }
}
