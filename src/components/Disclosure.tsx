import { useEffect, useId, useState, type ReactNode } from "react"
import { useMediaQuery } from "../hooks/useMediaQuery"

interface DisclosureProps {
  title: string
  children: ReactNode
  className?: string
}

const MOBILE_QUERY = "(max-width: 767px)"

function isMobileViewport() {
  return window.matchMedia?.(MOBILE_QUERY).matches ?? true
}

// En móvil solo se ve el título y el texto se despliega al tocarlo; desde md
// el texto está siempre visible y el botón queda inerte (sin flecha).
// ponytail: en escritorio aria-expanded no refleja que el texto ya se ve;
// si importa, decidir con matchMedia en vez de solo con clases md:.
//
// className va en el panel (el contenedor desplegable), que es el elemento
// que se coloca dentro de la card: aplicado al <p> de dentro no posicionaba
// nada, porque el <p> no es un ítem del grid de la card.
export default function Disclosure({ title, children, className = "" }: DisclosureProps) {
  const [mobileViewport, setMobileViewport] = useState(isMobileViewport)
  const [open, setOpen] = useState(() => !isMobileViewport())
  const panelId = useId()

  useEffect(() => {
    const mediaQuery = window.matchMedia?.(MOBILE_QUERY)
    if (!mediaQuery) return

    const updateViewport = (event: MediaQueryListEvent) => {
      setMobileViewport(event.matches)
      setOpen(!event.matches)
    }
    mediaQuery.addEventListener("change", updateViewport)
    return () => mediaQuery.removeEventListener("change", updateViewport)
  }, [])

  return (
    <>
      <h3 className="font-serif text-xl text-[var(--text)]">
        <button
          type="button"
          aria-expanded={!mobileViewport || open}
          aria-controls={panelId}
          onClick={() => {
            if (mobileViewport) setOpen((v) => !v)
          }}
          className="flex w-full cursor-pointer items-center justify-between gap-4 text-left max-md:-my-5 max-md:-mr-5 max-md:py-5 max-md:pr-5 md:pointer-events-none"
        >
          {title}
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            className={`shrink-0 text-[var(--accent)] transition-transform duration-300 md:hidden ${
              open ? "rotate-180" : ""
            }`}
            aria-hidden="true"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 9l6 6 6-6" />
          </svg>
        </button>
      </h3>
      <div
        id={panelId}
        aria-hidden={mobileViewport && !open}
        inert={mobileViewport && !open}
        data-expanded={open}
        className={`grid overflow-hidden transition-[grid-template-rows] duration-300 ease-in-out ${className}`}
        style={{ gridTemplateRows: open ? "1fr" : "0fr" }}
      >
        <div className="overflow-hidden">
          <p
            className={`mt-3 text-sm text-[var(--text-muted)] transition-[opacity,translate] duration-200 ease-out ${
              open ? "translate-y-0 opacity-100" : "-translate-y-1 opacity-0"
            } md:translate-y-0 md:opacity-100`}
          >
            {children}
          </p>
        </div>
      </div>
    </>
  )
}

// Fases de la terapia sigue usando Disclosure con su cuadrícula y controles originales.
const titleClass = "font-serif text-xl text-[var(--text)] md:text-2xl"
const textClass = "text-sm leading-relaxed text-[var(--text-muted)] md:text-base"

// En móvil el texto se despliega al tocar el título; desde md se lee siempre,
// así que ahí no hay botón (un botón que no hace nada confunde al teclado).
export function EditorialDisclosure({ title, children, className = "" }: DisclosureProps) {
  const mobile = useMediaQuery(MOBILE_QUERY, true)
  const [open, setOpen] = useState(false)
  const panelId = useId()

  if (!mobile) {
    return (
      <>
        <h3 className={titleClass}>{title}</h3>
        <p className={`mt-3 ${textClass} ${className}`}>{children}</p>
      </>
    )
  }

  return (
    <>
      <h3 className={titleClass}>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((v) => !v)}
          className="flex min-h-11 w-full items-center justify-between gap-4 py-2 text-left"
        >
          {title}
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            className={`shrink-0 text-[var(--accent)] transition-transform duration-300 ${open ? "rotate-180" : ""}`}
            aria-hidden="true"
            focusable="false"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 9l6 6 6-6" />
          </svg>
        </button>
      </h3>
      <div
        id={panelId}
        aria-hidden={!open}
        inert={!open}
        data-expanded={open}
        className={`grid overflow-hidden transition-[grid-template-rows] duration-300 ease-in-out ${className}`}
        style={{ gridTemplateRows: open ? "1fr" : "0fr" }}
      >
        <div className="overflow-hidden">
          <p
            className={`pt-1 pb-3 ${textClass} transition-[opacity,translate] duration-200 ease-out ${
              open ? "translate-y-0 opacity-100" : "-translate-y-1 opacity-0"
            }`}
          >
            {children}
          </p>
        </div>
      </div>
    </>
  )
}
