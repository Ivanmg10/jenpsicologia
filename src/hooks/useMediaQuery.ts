import { useEffect, useState } from "react"

/** `fallback` se usa donde no hay matchMedia (jsdom, navegadores muy viejos). */
export function useMediaQuery(query: string, fallback = false) {
  const [matches, setMatches] = useState(() => window.matchMedia?.(query).matches ?? fallback)

  useEffect(() => {
    const mediaQuery = window.matchMedia?.(query)
    if (!mediaQuery) return

    const update = (event: MediaQueryListEvent) => setMatches(event.matches)
    mediaQuery.addEventListener("change", update)
    return () => mediaQuery.removeEventListener("change", update)
  }, [query])

  return matches
}

export const MOBILE_QUERY = "(max-width: 767px)"
export const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)"
