import { useEffect, useRef, useState } from "react"
import { siteInfo } from "../data/site"
import { WhatsAppIcon } from "./WhatsAppButton"
import { whatsAppUrl } from "./whatsAppUrl"

const row = "flex min-h-14 items-stretch border-b border-[var(--border-strong)]"
const rowMain =
  "flex min-w-0 flex-1 items-center gap-3 px-3 py-1 text-left text-[var(--accent-2)]"
const action = "hover:bg-[var(--bg)] focus-visible:outline-offset-[-3px]"
const label = "grid min-w-0 flex-1 leading-[1.35]"
const detail = "text-sm text-[var(--text-muted)] [overflow-wrap:anywhere]"

const iconPaths = {
  calendar: "M4 6h16v14H4z M8 4v4m8-4v4M4 10h16",
  arrow: "M4.5 12h14m-5-5 5 5-5 5",
  mail: "M4 6h16v12H4z M4 7l8 6 8-6",
  copy: "M8 8h11v12H8z M5 16V4h10",
  check: "m5 12 4 4L19 6",
}

function ChannelIcon({ name, className = "" }: { name: keyof typeof iconPaths; className?: string }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={`shrink-0 ${className}`}
    >
      <path d={iconPaths[name]} />
    </svg>
  )
}

async function copyText(value: string) {
  try {
    await navigator.clipboard.writeText(value)
    return true
  } catch {
    const previousFocus = document.activeElement
    const buffer = document.createElement("textarea")
    buffer.className = "sr-only fixed"
    buffer.value = value
    buffer.readOnly = true
    buffer.tabIndex = -1
    buffer.setAttribute("aria-hidden", "true")
    try {
      document.body.append(buffer)
      buffer.focus({ preventScroll: true })
      buffer.select()
      return document.execCommand("copy")
    } catch {
      return false
    } finally {
      buffer.remove()
      if (previousFocus instanceof HTMLElement) previousFocus.focus({ preventScroll: true })
    }
  }
}

function CopyButton({ label, value, announcement }: { label: string; value: string; announcement: string }) {
  const [status, setStatus] = useState("")
  const reset = useRef<number | undefined>(undefined)

  useEffect(() => () => window.clearTimeout(reset.current), [])

  async function handleCopy() {
    const copied = await copyText(value)
    window.clearTimeout(reset.current)
    setStatus(copied ? announcement : "No se pudo copiar")
    reset.current = window.setTimeout(() => setStatus(""), 2000)
  }

  return (
    <>
      <button
        type="button"
        aria-label={label}
        onClick={handleCopy}
        className={`grid size-11 shrink-0 place-items-center self-center rounded-[var(--radius-control)] text-[var(--accent-2)] ${action}`}
      >
        <ChannelIcon name={status === announcement ? "check" : "copy"} />
      </button>
      <span className="sr-only" aria-live="polite">{status}</span>
    </>
  )
}

export default function ContactChannels({ openContactDialog }: { openContactDialog: () => void }) {
  return (
    <ul className="max-w-md" role="list">
      <li className="flex min-h-16 rounded-t-[var(--radius-control)] border-b border-[color-mix(in_srgb,var(--brand-teal)_45%,transparent)] bg-[color-mix(in_srgb,var(--brand-teal)_6%,transparent)]">
        <a
          href={siteInfo.doctoralia}
          target="_blank"
          rel="noreferrer"
          className="group flex min-w-0 flex-1 items-center gap-3 rounded-t-[var(--radius-control)] px-3 py-1 text-[color-mix(in_srgb,var(--brand-teal-hover)_80%,black)] md:text-[var(--brand-teal-hover)] hover:bg-[color-mix(in_srgb,var(--brand-teal)_12%,transparent)] focus-visible:outline-offset-[-3px]"
        >
          <ChannelIcon name="calendar" />
          <span className={label}>
            <strong className="font-serif text-[1.0625rem] md:text-xl leading-tight font-semibold">Reservar cita en Doctoralia</strong>{" "}
            <span className={detail}>doctoralia.es</span>
          </span>
          <ChannelIcon name="arrow" className="motion-safe:transition-transform motion-safe:group-hover:translate-x-[3px]" />
        </a>
      </li>
      <li className={row}>
        <a href={whatsAppUrl(siteInfo.telefono)} target="_blank" rel="noreferrer" className={`${rowMain} ${action}`}>
          <WhatsAppIcon />
          <span className={label}>
            <strong className="font-semibold">WhatsApp</strong>{" "}
            <span className={detail}>{siteInfo.telefono}</span>
          </span>
          <ChannelIcon name="arrow" />
        </a>
        <CopyButton label="Copiar teléfono" value={siteInfo.telefono} announcement="Teléfono copiado" />
      </li>
      <li className={row}>
        <div className={rowMain}>
          <ChannelIcon name="mail" />
          <span className={label}>
            <strong className="font-semibold">Email</strong>{" "}
            <span className={detail}>{siteInfo.email}</span>
          </span>
        </div>
        <CopyButton label="Copiar email" value={siteInfo.email} announcement="Email copiado" />
      </li>
      <li className={`${row} md:hidden`}>
        <button type="button" onClick={openContactDialog} className={`${rowMain} ${action}`}>
          <ChannelIcon name="mail" />
          <span className={`${label} font-semibold`}>Contáctame por correo</span>
          <ChannelIcon name="arrow" />
        </button>
      </li>
    </ul>
  )
}
