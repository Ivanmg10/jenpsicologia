import { type FormEvent, type ReactNode, useCallback, useEffect, useRef, useState } from "react"
import {
  type ContactErrors,
  type ContactFields,
  LIMITS,
  validateContact,
} from "../../api/_validation.js"
import { bio, horario, siteInfo } from "../data/site"
import guirnalda from "../assets/enredadera-guirnalda-transparente.png"
import { MOBILE_QUERY, useMediaQuery } from "../hooks/useMediaQuery"
import ContactChannels from "./ContactChannels"
import TurnstileWidget from "./TurnstileWidget"

type Status = "idle" | "sending" | "sent" | "error"
const TURNSTILE_SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY

const FIELD_ORDER: (keyof ContactFields)[] = ["name", "email", "phone", "message"]
const inputBase =
  "w-full rounded-[var(--radius-control)] border bg-[var(--bg)] px-4 py-3 text-[var(--text)]"
const factRow =
  "min-w-0 [overflow-wrap:anywhere] max-md:grid max-md:grid-cols-[4.3rem_minmax(0,1fr)] max-md:items-baseline max-md:gap-1.5 max-md:py-2"
const factSeparator = "border-[var(--border)] max-md:border-t md:border-l md:pl-[1.125rem]"
const factLabel = "font-semibold text-[var(--accent-2)] md:mb-1"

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
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-[var(--text)]">
        {label}
      </label>
      {children}
      {error && (
        <p id={`${id}-error`} className="mt-1 text-sm text-[var(--brand-red)]">
          {error}
        </p>
      )}
    </div>
  )
}

export default function Contact() {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const mobileViewport = useMediaQuery(MOBILE_QUERY)
  const [mobileDialogOpen, setMobileDialogOpen] = useState(false)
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

  useEffect(() => {
    const dialog = dialogRef.current
    if (mobileViewport || !mobileDialogOpen || !dialog) return

    if (dialog.open) dialog.close()
    dialog.setAttribute("open", "")
    setMobileDialogOpen(false)
  }, [mobileDialogOpen, mobileViewport])

  function openContactDialog() {
    if (!mobileViewport) return
    dialogRef.current?.showModal()
    setMobileDialogOpen(true)
    closeButtonRef.current?.focus()
  }

  // Props comunes de accesibilidad y estilo para cada campo según su error.
  function fieldProps(id: keyof ContactFields) {
    const error = errors[id]
    return {
      id,
      name: id,
      "aria-invalid": error ? true : undefined,
      "aria-describedby": error ? `${id}-error` : undefined,
      className: `${inputBase} ${error ? "border-[var(--brand-red)]" : "border-[var(--border)]"}`,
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
    <section id="contacto" className="bg-[var(--bg-alt)]">
      <div
        className="mx-auto grid w-full max-w-6xl items-start gap-x-12 gap-y-8 px-6 py-12 md:grid-cols-2 md:py-24"
      >
        <div className="min-w-0">
          <img
            src={guirnalda}
            alt=""
            width={342}
            height={89}
            loading="lazy"
            className="mb-4 w-full md:hidden"
          />
          <h2 className="mb-4 text-balance font-serif text-3xl leading-tight text-[var(--text)] md:text-4xl lg:text-[2.5rem]">
            Escríbeme para agendar tu consulta
          </h2>
          <p className="mb-6 max-w-md text-lg text-[var(--text-muted)] max-md:text-base">{bio.closing}</p>

          <ContactChannels openContactDialog={openContactDialog} />
        </div>

        <dialog
          ref={dialogRef}
          open={!mobileViewport}
          aria-label="Formulario de contacto"
          onClose={() => setMobileDialogOpen(false)}
          onClick={(event) => {
            if (event.target === event.currentTarget) dialogRef.current?.close()
          }}
          className="contact-form-dialog fixed left-1/2 top-1/2 m-0 max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto border-0 bg-transparent p-0 text-[var(--text)] md:static md:col-start-2 md:row-start-1 md:max-h-none md:w-full md:max-w-none md:translate-x-0 md:translate-y-0 md:overflow-visible"
        >
          <form
            noValidate
            onSubmit={handleSubmit}
            onInput={handleInput}
            onBlur={handleBlur}
            aria-describedby="contact-privacy-note"
            aria-busy={status === "sending"}
            className="space-y-4 rounded-[var(--radius-feature)] border border-[var(--border)] bg-[var(--surface)] p-6 shadow-sm"
          >
            <div className="mb-2 flex items-center justify-between gap-4 md:hidden">
              <h2 className="font-serif text-xl text-[var(--text)]">Envíame un mensaje</h2>
              <button
                ref={closeButtonRef}
                type="button"
                onClick={() => dialogRef.current?.close()}
                className="shrink-0 rounded-full px-3 py-2 text-sm font-medium text-[var(--accent-2)] hover:bg-[var(--bg-alt)]"
              >
                <span aria-hidden="true">Cerrar</span>
                <span className="sr-only">Cerrar formulario</span>
              </button>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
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
            </div>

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

            <details id="contact-privacy-note" className="text-sm text-[var(--text-muted)]">
              <summary className="cursor-pointer font-medium text-[var(--text)]">Privacidad y uso del formulario</summary>
              <p className="mt-2">
                Jennifer Márquez García usará tu nombre, email, teléfono opcional y mensaje para responder a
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
                <p className="text-sm font-medium text-[var(--text)]">Verificación antispam</p>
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
              <p role="alert" className="text-sm text-[var(--brand-red)]">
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
              className="min-h-12 w-full rounded-full bg-[var(--brand-green)] px-6 font-medium text-white transition-[background-color,scale] hover:bg-[var(--brand-green-hover)] active:scale-[0.98] disabled:bg-[var(--border-strong)] disabled:active:scale-100 md:bg-[var(--brand-red)] md:hover:bg-[var(--brand-red-hover)] md:disabled:bg-[var(--border-strong)]"
            >
              {status === "sending" ? "Enviando…" : "Enviar mensaje"}
            </button>

            {status === "sent" && (
              <p role="status" aria-live="polite" className="text-sm text-[var(--accent-2)]">
                ¡Gracias! Tu mensaje fue enviado, te responderé a la brevedad.
              </p>
            )}
            {status === "error" && (
              <p role="alert" className="text-sm text-[var(--brand-red)]">
                Hubo un problema al enviar el mensaje. Prueba de nuevo o escríbeme directamente a{" "}
                {siteInfo.email}.
              </p>
            )}
          </form>
        </dialog>

        <dl className="grid rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] px-3.5 py-0.5 text-sm text-[var(--text-muted)] md:col-span-2 md:grid-cols-[1.35fr_1fr_0.7fr] md:gap-x-7 md:px-5 md:py-4">
          <div className={factRow}>
            <dt className={factLabel}>Horario</dt>
            <dd>
              <ul className="tabular-nums">
                {horario.map((item) => (
                  <li key={item.dia}>{item.dia}: {item.horas}</li>
                ))}
              </ul>
            </dd>
          </div>
          <div className={`${factRow} ${factSeparator}`}>
            <dt className={factLabel}>Ubicación</dt>
            <dd>
              <a
                href={siteInfo.mapsUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-block min-h-11 content-center underline underline-offset-4 hover:text-[var(--accent)]"
              >
                {siteInfo.direccionPresencial}
              </a>
            </dd>
          </div>
          <div className={`${factRow} ${factSeparator}`}>
            <dt className={factLabel}>Colegiada</dt>
            <dd>{siteInfo.colegiado}, {siteInfo.colegio}</dd>
          </div>
        </dl>
      </div>
    </section>
  )
}
