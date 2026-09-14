import type { ReactNode } from "react"
import { useInView } from "../hooks/useInView"

interface RevealProps {
  children: ReactNode
  direction?: "left" | "right"
  className?: string
}

export default function Reveal({ children, direction = "left", className = "" }: RevealProps) {
  const { ref, inView } = useInView<HTMLDivElement>()
  const hiddenOffset = direction === "left" ? "-translate-x-12" : "translate-x-12"

  return (
    <div
      ref={ref}
      className={`transition-all duration-700 ease-out ${
        inView ? "translate-x-0 opacity-100" : `${hiddenOffset} opacity-0`
      } ${className}`}
    >
      {children}
    </div>
  )
}
