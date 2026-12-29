import { useEffect, useRef, useState } from "react"
import { siteInfo } from "../data/site"
import { WhatsAppIcon } from "./WhatsAppButton"
import { whatsAppUrl } from "./whatsAppUrl"

const iconPaths = {
  calendar: "M4 6h16v14H4z M8 4v4m8-4v4M4 10h16",
  arrow: "M4.5 12h14m-5-5 5 5-5 5",
  mail: "M4 6h16v12H4z M4 7l8 6 8-6",
  copy: "M8 8h11v12H8z M5 16V4h10",
}

function ChannelIcon({ name }: { name: keyof typeof iconPaths }) {
  return (
    <svg
      width="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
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
    reset.current = window.setTimeout(() => setStatus(""), 2200)
  }

  return (
    <>
      <button
        type="button"
        aria-label={label}
        onClick={handleCopy}
        className={status === announcement ? "cp1 si" : "cp1"}
      >
        <ChannelIcon name="copy" />
        <span>{status ? status === announcement ? "Copiado" : "No se pudo" : "Copiar"}</span>
      </button>
      <span className="sr-only" aria-live="polite">{status}</span>
    </>
  )
}

export default function ContactChannels() {
  return (
    <ul className="ch2">
      <li className="do">
        <a href={siteInfo.doctoralia} target="_blank" rel="noreferrer">
          <ChannelIcon name="calendar" />
          <span><b>Reservar cita en Doctoralia</b> <i>doctoralia.es</i></span>
          <ChannelIcon name="arrow" />
        </a>
      </li>
      <li>
        <a href={whatsAppUrl(siteInfo.telefono)} target="_blank" rel="noreferrer">
          <WhatsAppIcon />
          <span><b>WhatsApp</b> <i>{siteInfo.telefono}</i></span>
          <ChannelIcon name="arrow" />
        </a>
        <CopyButton label="Copiar teléfono" value={siteInfo.telefono} announcement="Teléfono copiado" />
      </li>
      <li>
        <a href={"mailto:" + siteInfo.email}>
          <ChannelIcon name="mail" />
          <span><b>Email</b> <i>{siteInfo.email}</i></span>
          <ChannelIcon name="arrow" />
        </a>
        <CopyButton label="Copiar email" value={siteInfo.email} announcement="Email copiado" />
      </li>
    </ul>
  )
}
