// La hoja es el motivo de la marca (enredaderas, guirnalda): se repite en
// pequeño como separador y marca de cita para que la página tenga una sola voz.
export function LeafIcon({ size = 16, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <path d="M5 21c8 0 14-6 14-14V5h-2C9 5 5 11 5 19v2Z" />
      <path d="M5 21c4-6 8-9 14-11" />
    </svg>
  )
}

export function Stars({ size = 14, className = "" }: { size?: number; className?: string }) {
  return (
    <span className={`inline-flex gap-0.5 text-[var(--brand-red)] ${className}`} aria-hidden="true">
      {Array.from({ length: 5 }, (_, i) => (
        <svg key={i} width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
          <path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8L12 2.8Z" />
        </svg>
      ))}
    </span>
  )
}
