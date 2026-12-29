import { useEffect, useRef, useState } from "react"
import claro from "../assets/eden-rotulo-claro.png"
import oscuro from "../assets/eden-rotulo-transparente.png"
import { navLinks, siteInfo } from "../data/site"

export default function Barra({ ruta }: { ruta: string }) {
  const [abierto, abrir] = useState(false)
  const boton = useRef<HTMLButtonElement>(null)
  const tinta = ruta !== "/" && ruta !== "/terapias"
  useEffect(() => {
    if (!abierto) return
    function cerrar(e: KeyboardEvent) {
      if (e.key === "Escape") {
        abrir(false)
        boton.current?.focus()
      }
    }
    window.addEventListener("keydown", cerrar)
    return () => window.removeEventListener("keydown", cerrar)
  }, [abierto])

  return (
    <nav className={tinta ? "nav ink" : "nav"} aria-label="Principal" data-abierta={abierto || undefined}
      onClick={e => { if ((e.target as Element).closest("a")) abrir(false) }}>
      <a className="lo" href="/" aria-label={siteInfo.brandName}>
        {[tinta ? oscuro : claro, oscuro, claro].map((src, i) =>
          <img key={i} className={"l" + (i + 1)} src={src} width="900" height="419" loading="lazy" alt="" />
        )}
      </a>
      <button ref={boton} className="mn" type="button" aria-expanded={abierto}
        aria-label={abierto ? "Cerrar menú" : "Abrir menú"} onClick={() => abrir(!abierto)}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <path d="M4 6h16M4 12h16M4 18h16" />
        </svg>
      </button>
      {navLinks.map(({ label, href }) => {
        const cita = href === "#contacto"
        const destino = ruta !== "/" && !cita && href.startsWith("#") ? "/" + href : href
        return <a key={href} href={destino} className={cita ? "cta" : undefined}
          aria-current={ruta === href ? "page" : undefined}>{label}</a>
      })}
    </nav>
  )
}
