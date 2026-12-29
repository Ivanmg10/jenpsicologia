import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './rediseno.css'
import App from './App.tsx'

// Al recargar, el navegador restituye la posición de scroll: si refrescabas
// en el final de la página, se abría abajo del todo. Se desactiva antes de
// montar y el arranque lo decide la app: arriba siempre, salvo enlace
// profundo (#seccion), que manda a su sección.
window.history.scrollRestoration = 'manual'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
