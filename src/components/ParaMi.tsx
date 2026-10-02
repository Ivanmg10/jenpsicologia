import { useEffect, useState } from "react"
import { paraMi } from "../data/site"

const MOBILE_QUERY = "(max-width: 767px)"
const MOBILE_TAG_LIMIT = 4

function isMobileViewport() {
  return window.matchMedia?.(MOBILE_QUERY).matches ?? true
}

function LeafIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 21c8 0 14-6 14-14V5h-2C9 5 5 11 5 19v2Z" />
      <path d="M5 21c4-6 8-9 14-11" />
    </svg>
  )
}

export default function ParaMi() {
  const [mobileViewport, setMobileViewport] = useState(isMobileViewport)
  const [expanded, setExpanded] = useState(false)

  useEffect(() => {
    const mediaQuery = window.matchMedia?.(MOBILE_QUERY)
    if (!mediaQuery) return

    const updateViewport = (event: MediaQueryListEvent) => {
      setMobileViewport(event.matches)
      if (!event.matches) setExpanded(false)
    }
    mediaQuery.addEventListener("change", updateViewport)
    return () => mediaQuery.removeEventListener("change", updateViewport)
  }, [])

  const showAllTags = !mobileViewport || expanded

  function renderTag(tag: string, index: number) {
    return (
      <span
        key={tag}
        className="rounded-full px-3.5 py-1.5 text-sm font-semibold text-white shadow-sm transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-md md:px-5 md:py-3"
        style={{ backgroundColor: index % 2 === 0 ? "var(--pill-terracotta)" : "var(--brand-green)" }}
      >
        {tag}
      </span>
    )
  }

  return (
    <div
      id="para-mi"
      className="relative mx-auto mt-8 w-full max-w-4xl overflow-hidden rounded-[var(--radius-feature)] bg-gradient-to-br from-[var(--dark-surface)] to-[#1c140f] px-5 py-6 shadow-xl ring-1 ring-black/5 md:mt-12 md:px-14 md:py-16"
    >
      <div
        className="pointer-events-none absolute -top-20 -right-20 h-64 w-64 rounded-full opacity-25 blur-3xl"
        style={{ background: "var(--brand-green)" }}
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -bottom-24 -left-16 h-56 w-56 rounded-full opacity-20 blur-3xl"
        style={{ background: "var(--pill-terracotta)" }}
        aria-hidden="true"
      />

      <div className="relative grid gap-4 md:grid-cols-2 md:items-center md:gap-10">
        <div>
          <p className="mb-3 flex items-center gap-2 text-sm font-semibold tracking-[0.08em] text-[var(--dark-eyebrow)] uppercase max-md:text-xs max-md:normal-case max-md:tracking-normal">
            <LeafIcon />
            {paraMi.eyebrow}
          </p>
          <h3 className="mb-3 text-balance font-serif text-lg leading-snug text-[var(--dark-heading)] md:mb-5 md:text-4xl">
            {paraMi.heading}
          </h3>
          <p className="max-w-md leading-relaxed text-[var(--dark-muted)]">{paraMi.description}</p>
        </div>

        <div className="flex flex-wrap gap-2 md:justify-end md:gap-3">
          {paraMi.tags.slice(0, MOBILE_TAG_LIMIT).map(renderTag)}
          <div
            id="para-mi-extra-tags"
            aria-hidden={!showAllTags}
            inert={!showAllTags}
            data-expanded={showAllTags}
            className="para-mi-extra-tags"
          >
            {paraMi.tags.slice(MOBILE_TAG_LIMIT).map((tag, index) => renderTag(tag, index + MOBILE_TAG_LIMIT))}
          </div>
        </div>

        <button
          type="button"
          aria-expanded={expanded}
          aria-controls="para-mi-extra-tags"
          onClick={() => setExpanded((value) => !value)}
          className="inline-flex items-center gap-1 text-sm font-semibold text-[var(--dark-heading)] underline decoration-white/50 underline-offset-4 transition-colors hover:decoration-white focus-visible:outline-white md:hidden"
        >
          {expanded ? "Ver menos" : "Ver más"}
        </button>
      </div>
    </div>
  )
}
