import { useEffect } from "react"
import { Analytics } from "@vercel/analytics/react"
import Contact from "./components/Contact"
import Cuotas from "./components/Cuotas"
import Enfoque from "./components/Enfoque"
import Faq from "./components/Faq"
import Footer from "./components/Footer"
import Hero from "./components/Hero"
import Navbar from "./components/Navbar"
import Proceso from "./components/Proceso"
import Reviews from "./components/Reviews"
import ScrollVines from "./components/ScrollVines"

function App() {
  useEffect(() => {
    if (!window.location.hash) return

    const id = decodeURIComponent(window.location.hash.slice(1))
    const frame = window.requestAnimationFrame(() => {
      const target = document.getElementById(id)
      if (!target) return

      const navbarHeight = document.querySelector("header")?.getBoundingClientRect().height ?? 0
      const top = window.scrollY + target.getBoundingClientRect().top - navbarHeight
      window.scrollTo({ top, behavior: "auto" })
    })

    return () => window.cancelAnimationFrame(frame)
  }, [])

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
      <Analytics />
    </div>
  )
}

export default App
