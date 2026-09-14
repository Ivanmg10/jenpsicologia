import Contact from "./components/Contact"
import Cuotas from "./components/Cuotas"
import Enfoque from "./components/Enfoque"
import Footer from "./components/Footer"
import Hero from "./components/Hero"
import Navbar from "./components/Navbar"
import Reviews from "./components/Reviews"

function App() {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="flex-1">
        <Hero />
        <Enfoque />
        <Cuotas />
        <Reviews />
        <Contact />
      </main>
      <Footer />
    </div>
  )
}

export default App
