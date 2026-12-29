import { type FormEvent, type ReactNode, useCallback, useState } from "react"
import {
  type ContactErrors,
  type ContactFields,
  LIMITS,
  validateContact,
} from "../../api/_validation.js"
import { bio, siteInfo, textos } from "../data/site"
import Enredadera from "./Enredadera"
import Footer from "./Footer"
import { Horario } from "./Faq"
import ContactChannels from "./ContactChannels"
import TurnstileWidget from "./TurnstileWidget"

type Status = "idle" | "sending" | "sent" | "error"
const TURNSTILE_SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY

const FIELD_ORDER: (keyof ContactFields)[] = ["name", "email", "phone", "message"]
function readFields(form: HTMLFormElement): ContactFields {
  const data = new FormData(form)
  const get = (key: string) => String(data.get(key) ?? "")
  return {
    name: get("name"),
    email: get("email"),
    phone: get("phone"),
    message: get("message"),
  }
}

function isContactField(name: string): name is keyof ContactFields {
  return (FIELD_ORDER as string[]).includes(name)
}

interface FieldProps {
  id: keyof ContactFields
  label: string
  error?: string
  children: ReactNode
}

function Field({ id, label, error, children }: FieldProps) {
  return (
    <div className={id === "name" || id === "email" ? "ca me" : "ca"}>
      <label htmlFor={id}>
        {label}
      </label>
      {children}
      {error && (
        <p id={`${id}-error`} className="er">
          {error}
        </p>
      )}
    </div>
  )
}

export default function Contact() {
  const [status, setStatus] = useState<Status>("idle")
  const [errors, setErrors] = useState<ContactErrors>({})
  const [turnstileToken, setTurnstileToken] = useState("")
  const [turnstileGeneration, setTurnstileGeneration] = useState(0)
  const [turnstileError, setTurnstileError] = useState(false)

  const handleTurnstileError = useCallback(() => setTurnstileError(true), [])
  const handleTurnstileToken = useCallback((token: string) => {
    setTurnstileToken(token)
    if (token) setTurnstileError(false)
  }, [])

  function fieldProps(id: keyof ContactFields) {
    const error = errors[id]
    return {
      id,
      name: id,
      "aria-invalid": error ? true : undefined,
      "aria-describedby": error ? `${id}-error` : undefined,
    }
  }

  function updateFieldError(form: HTMLFormElement, field: keyof ContactFields) {
    const fieldError = validateContact(readFields(form))[field]
    setErrors((prev) => ({ ...prev, [field]: fieldError }))
  }

  // Mientras un campo ya marcado con error se corrige, el aviso se actualiza
  // (y desaparece) en cada pulsación.
  function handleInput(e: FormEvent<HTMLFormElement>) {
    const target = e.target as HTMLInputElement
    // Un "enviado" o "error" de antes no describe el mensaje nuevo que se escribe.
    if (status === "sent" || status === "error") setStatus("idle")
    if (isContactField(target.name) && errors[target.name]) {
      updateFieldError(e.currentTarget, target.name)
    }
  }

  // Al salir de un campo con contenido se valida, sin molestar a quien solo
  // recorre el formulario con el tabulador.
  function handleBlur(e: FormEvent<HTMLFormElement>) {
    const target = e.target as HTMLInputElement
    if (isContactField(target.name) && target.value.trim()) {
      updateFieldError(e.currentTarget, target.name)
    }
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget

    const found = validateContact(readFields(form))
    setErrors(found)
    const firstInvalid = FIELD_ORDER.find((field) => found[field])
    if (firstInvalid) {
      setStatus("idle")
      form.querySelector<HTMLElement>(`#${firstInvalid}`)?.focus()
      return
    }

    const data = Object.fromEntries(new FormData(form).entries())
    if (TURNSTILE_SITE_KEY) data["cf-turnstile-response"] = turnstileToken

    setStatus("sending")
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      })
      if (!res.ok) throw new Error("request failed")
      setStatus("sent")
      form.reset()
    } catch {
      setStatus("error")
    } finally {
      if (TURNSTILE_SITE_KEY) {
        setTurnstileToken("")
        setTurnstileGeneration((generation) => generation + 1)
        setTurnstileError(false)
      }
    }
  }

  return (
    <section id="contacto" className="cf">
      <div className="v"><Enredadera cantidad={1} clara /></div>
      <div className="cu2">
        <div className="iz">
          <h2>{textos.contacto}</h2>
          <p className="en">{bio.closing}</p>
          <ContactChannels />
        </div>
        <form
          aria-label="Formulario de contacto"
          noValidate
          onSubmit={handleSubmit}
          onInput={handleInput}
          onBlur={handleBlur}
          aria-describedby="contact-privacy-note"
          aria-busy={status === "sending"}
          className="fm"
        >
          <Field id="name" label="Nombre" error={errors.name}>
            <input
              {...fieldProps("name")}
              type="text"
              autoComplete="name"
              required
              maxLength={LIMITS.nameMax}
            />
          </Field>

          <Field id="email" label="Email" error={errors.email}>
            <input
              {...fieldProps("email")}
              type="email"
              autoComplete="email"
              required
              maxLength={LIMITS.emailMax}
            />
          </Field>
          <Field id="phone" label="Teléfono móvil" error={errors.phone}>
            <input
              {...fieldProps("phone")}
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              maxLength={LIMITS.phoneMax}
            />
          </Field>

          <Field id="message" label="Mensaje" error={errors.message}>
            <textarea
              {...fieldProps("message")}
              rows={4}
              required
              maxLength={LIMITS.messageMax}
            />
          </Field>

          <details id="contact-privacy-note" className="text-sm">
            <summary className="cursor-pointer font-medium">Privacidad y uso del formulario</summary>
            <p className="mt-2">
              {siteInfo.fullName} usará tu nombre, email, teléfono opcional y mensaje para responder a
              esta consulta. El formulario se aloja en Vercel y el email se entrega mediante Resend. Evita
              incluir información clínica o de salud{TURNSTILE_SITE_KEY ? "; la verificación antispam la presta Cloudflare Turnstile" : ""}.
              No es un canal de urgencias. Más información, incluidos tus derechos, en la{" "}
              <a href="/privacidad" className="underline underline-offset-2">
                política de privacidad
              </a>
              .
            </p>
          </details>

          {TURNSTILE_SITE_KEY && (
            <div className="space-y-2">
              <p className="text-sm font-medium">Verificación antispam</p>
              <TurnstileWidget
                key={turnstileGeneration}
                siteKey={TURNSTILE_SITE_KEY}
                resetKey={turnstileGeneration}
                onToken={handleTurnstileToken}
                onError={handleTurnstileError}
              />
            </div>
          )}

          {turnstileError && (
            <p role="alert" className="er">
              No se pudo cargar la verificación antispam. Recarga la página o escribe a {siteInfo.email}.
            </p>
          )}

          {/* Honeypot anti-spam: invisible para personas, los bots de formularios
            suelen completarlo igual. Si llega con contenido, el backend
            descarta el envío sin decírselo al bot. */}
          <div className="sr-only" aria-hidden="true">
            <label htmlFor="company">No completar este campo</label>
            <input id="company" name="company" type="text" tabIndex={-1} autoComplete="off" />
          </div>

          <button
            type="submit"
            disabled={status === "sending" || (!!TURNSTILE_SITE_KEY && !turnstileToken)}
            className="cta"
          >
            {status === "sending" ? "Enviando…" : "Enviar mensaje"}
          </button>

          {status === "sent" && (
            <p role="status" aria-live="polite" className="ok">
              ¡Gracias! Tu mensaje fue enviado, te responderé a la brevedad.
            </p>
          )}
          {status === "error" && (
            <p role="alert" className="er">
              Hubo un problema al enviar el mensaje. Prueba de nuevo o escríbeme directamente a{" "}
              {siteInfo.email}.
            </p>
          )}
        </form>
      </div>
      <div className="pi">
        <div><b>Horario</b><Horario /></div>
        <div><b>Ubicación</b><a href={siteInfo.mapsUrl} target="_blank" rel="noreferrer">{siteInfo.direccionPresencial}</a></div>
        <div><b>Colegiada</b><span>{siteInfo.colegiado}, {siteInfo.colegio}</span></div>
        <Footer compacto />
      </div>
    </section>
  )
}
