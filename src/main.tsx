import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

if ('scrollRestoration' in window.history) {
  window.history.scrollRestoration = 'manual'
}

// Siempre abrir en Inicio: se quita cualquier #ancla residual (de una
// navegación previa por el navbar) y se fuerza el scroll arriba, incluso
// después de que carguen las imágenes (el navegador puede re-saltar al
// ancla recién ahí).
if (window.location.hash) {
  window.history.replaceState(null, '', window.location.pathname + window.location.search)
}
window.scrollTo(0, 0)
window.addEventListener('load', () => window.scrollTo(0, 0))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
