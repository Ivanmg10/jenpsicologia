import { useEffect, useRef, useState } from "react"
import rotulo from "../assets/eden-rotulo-transparente.png"
import { navLinks, siteInfo } from "../data/site"

// El último enlace (#contacto) se pinta como botón: es la acción principal.
const sectionLinks = navLinks.slice(0, -1)
const ctaLink = navLinks[navLinks.length - 1]

const linkUnderline =
  "relative py-1 text-[var(--text)] transition-colors after:absolute after:inset-x-0 after:-bottom-0.5 after:h-0.5 after:origin-left after:scale-x-0 after:rounded-full after:bg-[var(--accent)] after:transition-transform hover:text-[var(--accent)] hover:after:scale-x-100 aria-[current]:text-[var(--accent)] aria-[current]:after:scale-x-100"

const ctaClasses =
  "rounded-full bg-[var(--brand-red)] px-5 py-2.5 font-medium text-white transition-colors hover:bg-[var(--brand-red-hover)]"

export default function Navbar() {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState("")
  const headerRef = useRef<HTMLElement>(null)

  useEffect(() => {
    const header = headerRef.current
    if (!header) return

    const updateHeight = () => {
      document.documentElement.style.setProperty("--navbar-height", `${header.offsetHeight}px`)
    }

    updateHeight()
    const observer = new ResizeObserver(updateHeight)
    observer.observe(header)
    return () => observer.disconnect()
  }, [])

  // Marca la sección que cruza la mitad de la pantalla.
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive(`#${entry.target.id}`)
        }
      },
      { rootMargin: "-50% 0px -50% 0px" },
    )
    for (const link of navLinks) {
      const section = document.getElementById(link.href.slice(1))
      if (section) observer.observe(section)
    }
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!open) return

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false)
    }

    window.addEventListener("keydown", closeOnEscape)
    return () => window.removeEventListener("keydown", closeOnEscape)
  }, [open])

  return (
    <header
      ref={headerRef}
      className="sticky top-0 z-50 border-b border-[var(--border)] bg-[var(--bg)]/90 backdrop-blur-md"
    >
      <nav className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
        <a
          href="#inicio"
          aria-label={siteInfo.brandName}
          className="relative z-10 flex h-8 w-[104px] items-center md:w-[120px]"
        >
          {/* El rótulo va centrado dentro de la barra, no colgando por debajo.
              La caja del PNG es 900x419 (proporción 2,15), así que a 48px de
              alto ocupa 104 y a 56px ocupa 120: de ahí los anchos del enlace. */}
          <img
            src={rotulo}
            alt=""
            width={900}
            height={419}
            className="absolute left-0 top-1/2 h-12 w-auto max-w-none -translate-y-1/2 object-contain object-left md:h-14"
          />
        </a>

        <button
          type="button"
          className="-m-2 flex h-11 w-11 items-center justify-center text-[var(--text)] md:hidden"
          onClick={() => setOpen((v) => !v)}
          aria-label={open ? "Cerrar menú" : "Abrir menú"}
          aria-expanded={open}
          aria-controls="mobile-navigation"
        >
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true" focusable="false">
            <path
              strokeLinecap="round"
              strokeWidth="2"
              d={open ? "M6 6l12 12M18 6 6 18" : "M4 6h16M4 12h16M4 18h16"}
            />
          </svg>
        </button>

        <ul className="hidden items-center gap-7 text-sm font-medium md:flex">
          {sectionLinks.map((link) => (
            <li key={link.href}>
              <a
                href={link.href}
                aria-current={active === link.href ? "location" : undefined}
                className={linkUnderline}
              >
                {link.label}
              </a>
            </li>
          ))}
          <li className="ml-2">
            <a href={ctaLink.href} className={ctaClasses}>
              {ctaLink.label}
            </a>
          </li>
        </ul>
      </nav>

      <ul
        id="mobile-navigation"
        hidden={!open}
        className="flex flex-col px-6 pb-6 font-medium text-[var(--text)] md:hidden"
      >
        {sectionLinks.map((link) => (
          <li key={link.href} className="border-b border-[var(--border)]">
            <a
              href={link.href}
              aria-current={active === link.href ? "location" : undefined}
              className="flex min-h-11 items-center py-3 hover:text-[var(--accent)] aria-[current]:text-[var(--accent)]"
              onClick={() => setOpen(false)}
            >
              {link.label}
            </a>
          </li>
        ))}
        <li className="pt-5">
          <a
            href={ctaLink.href}
            className={`flex min-h-11 items-center justify-center ${ctaClasses}`}
            onClick={() => setOpen(false)}
          >
            {ctaLink.label}
          </a>
        </li>
      </ul>
    </header>
  )
}
