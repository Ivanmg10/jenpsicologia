import { useEffect, useRef, useState } from "react"
import rotulo from "../assets/eden-rotulo-transparente.png"
import { navLinks, siteInfo } from "../data/site"

export default function Navbar() {
  const [open, setOpen] = useState(false)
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
      className="sticky top-0 z-50 border-b border-[var(--border)] bg-[var(--surface)]"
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

        <ul className="hidden items-center gap-8 text-sm font-medium text-[var(--text-muted)] md:flex">
          {navLinks.map((link) => (
            <li key={link.href}>
              <a href={link.href} className="py-2 transition-colors hover:text-[var(--accent)]">
                {link.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <ul
        id="mobile-navigation"
        hidden={!open}
        className="flex flex-col px-6 pb-4 text-[var(--text-muted)] md:hidden"
      >
        {navLinks.map((link) => (
          <li key={link.href}>
            <a
              href={link.href}
              className="flex min-h-11 items-center hover:text-[var(--accent)]"
              onClick={() => setOpen(false)}
            >
              {link.label}
            </a>
          </li>
        ))}
      </ul>
    </header>
  )
}
