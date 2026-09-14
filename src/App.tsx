import Cuotas from "./components/Cuotas"
import Estudios from "./components/Estudios"
import Footer from "./components/Footer"
import Hero from "./components/Hero"
import Navbar from "./components/Navbar"
import QuienSoy from "./components/QuienSoy"
import Reviews from "./components/Reviews"

function App() {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="flex-1">
        <Hero />
        <QuienSoy />
        <Estudios />
        <Cuotas />
        <Reviews />
      </main>
      <Footer />
    </div>
  )
}

export default App
