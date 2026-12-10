import type { ReactNode } from "react"
import { useInView } from "../hooks/useInView"

interface RevealProps {
  children: ReactNode
  className?: string
}

// Entrada corta y sin desplazamiento lateral: acompaña la lectura en vez de
// competir con el único momento animado de verdad (la línea de sesiones).
export default function Reveal({ children, className = "" }: RevealProps) {
  const { ref, inView } = useInView<HTMLDivElement>()

  return (
    <div
      ref={ref}
      className={`transition-[opacity,translate] duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] ${
        inView ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"
      } ${className}`}
    >
      {children}
    </div>
  )
}
