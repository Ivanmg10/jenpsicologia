import { useEffect, type ReactNode } from "react"
import Blog from "./blog/Blog"
import Barra from "./components/Barra"
import Contact from "./components/Contact"
import GoogleAnalyticsConsent from "./components/GoogleAnalyticsConsent"
import LegalPage from "./components/Legal"
import { Desconocida, Inicio, Presentacion, Terapias } from "./components/Paginas"
import WhatsAppButton from "./components/WhatsAppButton"
import { legalPathOf, siteInfo } from "./data/site"
import { useMovimiento } from "./hooks/useMovimiento"

function Marco({ children }: { children: ReactNode }) {
  const marco = useMovimiento()
  return <div className="a" {...marco}>{children}</div>
}

function Publica({ ruta }: { ruta: string }) {
  const slug = /^\/blog\/([^/]+)$/.exec(ruta)?.[1]
  function pagina() {
    if (ruta === "/") return <Inicio />
    if (ruta === "/presentacion") return <Presentacion />
    if (ruta === "/terapias") return <Terapias />
    if (ruta === "/blog" || slug) return <Blog slug={slug} />
    return <Desconocida />
  }
  return (
    <Marco>
      <Barra ruta={slug ? "/blog" : ruta} />
      <main>
        {pagina()}
        <Contact />
      </main>
      <WhatsAppButton phone={siteInfo.telefono} />
    </Marco>
  )
}

export default function App() {
  const ruta = window.location.pathname.replace(/\/+$/, "") || "/"
  const legal = legalPathOf(ruta)
  useEffect(() => {
    const id = window.location.hash.slice(1)
    if (!id) {
      window.scrollTo({ top: 0, behavior: "auto" })
      return
    }
    const frame = requestAnimationFrame(() => {
      const destino = document.getElementById(id)
      if (!destino) return
      const altura = parseFloat(getComputedStyle(destino).scrollMarginTop) || 0
      window.scrollTo({ top: Math.max(0, window.scrollY + destino.getBoundingClientRect().top - altura), behavior: "auto" })
    })
    return () => cancelAnimationFrame(frame)
  }, [])

  return (
    <>
      {legal ? <LegalPage path={legal} /> : <Publica ruta={ruta} />}
      <GoogleAnalyticsConsent />
    </>
  )
}
