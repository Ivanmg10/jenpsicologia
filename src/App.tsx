import { useEffect } from "react"
import Contact from "./components/Contact"
import Cuotas from "./components/Cuotas"
import Enfoque from "./components/Enfoque"
import Faq from "./components/Faq"
import Footer from "./components/Footer"
import Hero from "./components/Hero"
import LegalPage from "./components/Legal"
import Navbar from "./components/Navbar"
import Proceso from "./components/Proceso"
import Reviews from "./components/Reviews"
import ScrollVines from "./components/ScrollVines"
import GoogleAnalyticsConsent from "./components/GoogleAnalyticsConsent"
import WhatsAppButton from "./components/WhatsAppButton"
import { legalPathOf, siteInfo } from "./data/site"

function App() {
  useEffect(() => {
    const hash = window.location.hash

    // Al recargar, el navegador restituye la posición de scroll: si refrescabas
    // en el final de la página, la página se abría abajo del todo. Sin enlace
    // profundo (#seccion) siempre se entra por arriba; con hash manda la
    // sección, que es lo que el usuario pidió.
    if (!hash) {
      window.scrollTo({ top: 0, behavior: "auto" })
      return
    }

    const id = decodeURIComponent(hash.slice(1))
    const frame = window.requestAnimationFrame(() => {
      const target = document.getElementById(id)
      if (!target) return

      const navbarHeight = document.querySelector("header")?.getBoundingClientRect().height ?? 0
      const top = window.scrollY + target.getBoundingClientRect().top - navbarHeight
      window.scrollTo({ top, behavior: "auto" })
    })

    return () => window.cancelAnimationFrame(frame)
  }, [])

  // Vercel reescribe cualquier ruta a index.html; las legales tienen su propia vista.
  const legalPath = legalPathOf(window.location.pathname)
  if (legalPath) {
    return (
      <>
        <LegalPage path={legalPath} />
        <GoogleAnalyticsConsent />
      </>
    )
  }

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <div className="relative flex-1">
        <ScrollVines />
        <main>
          <Hero />
          <Enfoque />
          <Proceso />
          <Cuotas />
          <Reviews />
          <Faq />
          <Contact />
        </main>
      </div>
      <Footer />
      <WhatsAppButton phone={siteInfo.telefono} floating />
      <GoogleAnalyticsConsent />
    </div>
  )
}

export default App
