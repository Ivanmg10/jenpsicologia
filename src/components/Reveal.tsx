import type { ReactNode } from "react"
import { useInView } from "../hooks/useInView"

interface RevealProps {
  children: ReactNode
  direction?: "left" | "right"
  className?: string
}

export default function Reveal({ children, direction = "left", className = "" }: RevealProps) {
  const { ref, inView } = useInView<HTMLDivElement>()
  const hiddenOffset =
    direction === "left" ? "translate-y-6 xl:-translate-x-12" : "translate-y-6 xl:translate-x-12"
  const visibleOffset = "translate-x-0 translate-y-0 xl:translate-x-0 xl:translate-y-0"

  return (
    <div
      ref={ref}
      className={`transition-all duration-700 ease-out ${
        inView ? `${visibleOffset} opacity-100` : `${hiddenOffset} opacity-0`
      } ${className}`}
    >
      {children}
    </div>
  )
}
