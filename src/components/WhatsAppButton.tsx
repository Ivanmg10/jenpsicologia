import { useEffect, useState } from "react"

interface WhatsAppButtonProps {
  phone: string
  className?: string
  floating?: boolean
}

// wa.me espera el número en formato internacional, solo dígitos y sin "+".
function whatsAppUrl(phone: string) {
  return `https://wa.me/${phone.replace(/\D/g, "")}`
}

function WhatsAppIcon({ size = 20 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true" focusable="false">
      <path d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.8.37-.27.3-1.04 1.02-1.04 2.49s1.07 2.89 1.22 3.09c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35zM12.05 21.5h-.01a9.43 9.43 0 0 1-4.8-1.32l-.35-.2-3.57.94.95-3.48-.22-.36a9.4 9.4 0 0 1-1.44-5.02c0-5.21 4.24-9.45 9.45-9.45 2.52 0 4.9.99 6.68 2.77a9.38 9.38 0 0 1 2.76 6.69c0 5.21-4.24 9.44-9.45 9.44zm8.04-17.48A11.3 11.3 0 0 0 12.05.7C5.78.7.68 5.8.68 12.06c0 2 .52 3.96 1.52 5.68L.58 23.7l6.1-1.6a11.33 11.33 0 0 0 5.37 1.37h.01c6.26 0 11.36-5.1 11.36-11.37 0-3.03-1.18-5.89-3.33-8.03z" />
    </svg>
  )
}

// El atajo flotante sobra cuando ya se ve Contacto (que tiene su propio botón
// de WhatsApp) y, además, ahí taparía la dirección y el pie.
function useContactReached(enabled: boolean) {
  const [reached, setReached] = useState(false)

  useEffect(() => {
    const contact = document.getElementById("contacto")
    if (!enabled || !contact || typeof IntersectionObserver === "undefined") return

    const observer = new IntersectionObserver(([entry]) => {
      if (!entry) return
      setReached(entry.isIntersecting || entry.boundingClientRect.top < 0)
    })
    observer.observe(contact)
    return () => observer.disconnect()
  }, [enabled])

  return reached
}

export default function WhatsAppButton({ phone, className = "", floating = false }: WhatsAppButtonProps) {
  const hidden = useContactReached(floating) && floating
  const layoutClass = floating
    ? `fixed right-4 bottom-[calc(var(--consent-offset,0px)+1rem)] z-40 flex h-14 w-14 items-center justify-center rounded-full p-0 shadow-lg md:right-6 md:h-16 md:w-16 lg:bottom-6 ${
        hidden ? "pointer-events-none translate-y-6 opacity-0" : ""
      }`
    : "inline-flex min-h-12 w-fit items-center gap-2 rounded-full px-6 active:scale-[0.98]"

  return (
    <a
      href={whatsAppUrl(phone)}
      target="_blank"
      rel="noreferrer"
      aria-hidden={hidden || undefined}
      tabIndex={hidden ? -1 : undefined}
      className={`${layoutClass} bg-[var(--brand-green)] font-medium text-white transition-[translate,opacity,background-color,scale] duration-300 hover:bg-[var(--brand-green-hover)] ${className}`}
    >
      <WhatsAppIcon size={floating ? 30 : 20} />
      <span className={floating ? "sr-only" : ""}>
        <span className="sr-only">Escribir por WhatsApp al</span> {phone}
      </span>
    </a>
  )
}
