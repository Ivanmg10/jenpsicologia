import { useEffect, useState } from "react"

function prefersReducedMotion() {
  return typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
}

export function useTypewriter(text: string, speed = 35) {
  const [progress, setProgress] = useState({ text, displayed: "" })
  const reducedMotion = prefersReducedMotion()

  useEffect(() => {
    if (reducedMotion) return

    let i = 0
    const id = setInterval(() => {
      i += 1
      setProgress({ text, displayed: text.slice(0, i) })
      if (i >= text.length) clearInterval(id)
    }, speed)

    return () => clearInterval(id)
  }, [text, speed, reducedMotion])

  if (reducedMotion) return text
  return progress.text === text ? progress.displayed : ""
}
