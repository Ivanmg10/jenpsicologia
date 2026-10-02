import { useEffect, useRef, useState } from "react"
import {
  ANALYTICS_CONSENT_STORAGE_KEY,
  disableGoogleAnalytics,
  enableGoogleAnalytics,
  OPEN_ANALYTICS_PREFERENCES_EVENT,
} from "../analytics/googleAnalytics"

type ConsentChoice = "accepted" | "rejected" | null

function readConsent(): ConsentChoice {
  try {
    const choice = window.localStorage.getItem(ANALYTICS_CONSENT_STORAGE_KEY)
    return choice === "accepted" || choice === "rejected" ? choice : null
  } catch {
    return null
  }
}

function saveConsent(choice: Exclude<ConsentChoice, null>) {
  try {
    window.localStorage.setItem(ANALYTICS_CONSENT_STORAGE_KEY, choice)
  } catch {
    // Keep the current-page choice if storage is unavailable.
  }
}

export default function GoogleAnalyticsConsent() {
  const [choice, setChoice] = useState<ConsentChoice>(readConsent)
  const [open, setOpen] = useState(() => readConsent() === null)

  useEffect(() => {
    if (choice === "accepted") enableGoogleAnalytics()
    if (choice === "rejected") disableGoogleAnalytics()
  }, [choice])

  useEffect(() => {
    const openPreferences = () => setOpen(true)
    window.addEventListener(OPEN_ANALYTICS_PREFERENCES_EVENT, openPreferences)
    return () => window.removeEventListener(OPEN_ANALYTICS_PREFERENCES_EVENT, openPreferences)
  }, [])

  // Publica el alto del aviso para que el botón flotante de WhatsApp se
  // coloque encima en vez de quedar tapado (mismo patrón que --navbar-height).
  const bannerRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const banner = bannerRef.current
    if (!banner) return

    const root = document.documentElement
    const updateOffset = () => root.style.setProperty("--consent-offset", `${banner.offsetHeight + 16}px`)

    updateOffset()
    const observer = new ResizeObserver(updateOffset)
    observer.observe(banner)
    return () => {
      observer.disconnect()
      root.style.removeProperty("--consent-offset")
    }
  }, [open])

  function selectChoice(nextChoice: Exclude<ConsentChoice, null>) {
    saveConsent(nextChoice)
    setChoice(nextChoice)
    setOpen(false)
  }

  if (!open) return null

  return (
    <div
      ref={bannerRef}
      role="region"
      aria-label="Preferencias de analítica"
      className="fixed inset-x-4 bottom-4 z-[60] mx-auto max-w-3xl rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xl"
    >
      <h2 className="mb-2 font-serif text-xl text-[var(--text)]">Preferencias de analítica</h2>
      <p className="mb-4 text-sm text-[var(--text-muted)]">
        Google Analytics ayuda a medir el uso de esta web. Solo cargaremos la etiqueta de Google si aceptas;
        Google puede recibir datos de navegación y utilizar cookies de analítica. Puedes cambiar tu elección
        desde «Preferencias de analítica» en el pie. Más detalles en nuestra{" "}
        <a href="/privacidad" className="underline underline-offset-2">
          política de cookies
        </a>{" "}
        y en la{" "}
        <a
          href="https://policies.google.com/privacy?hl=es"
          target="_blank"
          rel="noreferrer"
          className="underline underline-offset-2"
        >
          política de privacidad de Google
        </a>
        .
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => selectChoice("rejected")}
          className="rounded-full border border-[var(--border)] px-5 py-3 font-medium text-[var(--text)] transition-colors hover:bg-[var(--bg-alt)]"
        >
          Rechazar analítica
        </button>
        <button
          type="button"
          onClick={() => selectChoice("accepted")}
          className="rounded-full bg-[var(--brand-green)] px-5 py-3 font-medium text-white transition-colors hover:bg-[var(--brand-green-hover)]"
        >
          Aceptar analítica
        </button>
      </div>
    </div>
  )
}
