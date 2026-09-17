import { type FormEvent, useState } from "react"
import { bio, horario, siteInfo } from "../data/site"
import Reveal from "./Reveal"

type Status = "idle" | "sending" | "sent" | "error"

export default function Contact() {
  const [status, setStatus] = useState<Status>("idle")

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const data = Object.fromEntries(new FormData(form).entries())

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
    }
  }

  return (
    <section id="contacto" className="bg-[var(--bg-alt)]">
      <Reveal
        direction="right"
        className="mx-auto grid w-full max-w-6xl items-center gap-12 px-6 py-16 md:grid-cols-2"
      >
        <div>
          <p className="mb-2 font-medium text-[var(--accent)]">Contacto</p>
          <h2 className="mb-4 font-serif text-3xl text-[var(--text)] md:text-4xl">
            Escríbeme para agendar tu consulta
          </h2>
          <p className="mb-6 max-w-md text-lg text-[var(--text-muted)]">{bio.closing}</p>

          <a
            href={siteInfo.doctoralia}
            target="_blank"
            rel="noreferrer"
            className="mb-6 inline-block w-fit rounded-full bg-[var(--brand-red)] px-6 py-3 font-medium text-white transition-colors hover:bg-[var(--brand-red-hover)]"
          >
            Reservar cita en Doctoralia
          </a>

          <div className="grid gap-6 border-t border-[var(--border)] pt-6 sm:grid-cols-2">
            <div>
              <p className="mb-1 text-sm font-semibold text-[var(--accent-2)]">Email</p>
              <a
                href={`mailto:${siteInfo.email}`}
                className="text-[var(--text-muted)] hover:text-[var(--accent)]"
              >
                {siteInfo.email}
              </a>
            </div>
            <div>
              <p className="mb-1 text-sm font-semibold text-[var(--accent-2)]">Modalidad</p>
              <p className="text-[var(--text-muted)]">Online y presencial — 60€ / 55 min</p>
            </div>
            <div className="sm:col-span-2">
              <p className="mb-1 text-sm font-semibold text-[var(--accent-2)]">Horario</p>
              <ul className="text-[var(--text-muted)]">
                {horario.map((item) => (
                  <li key={item.dia}>
                    {item.dia}: {item.horas}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="mb-1 text-sm font-semibold text-[var(--accent-2)]">Ubicación</p>
              <p className="text-[var(--text-muted)]">{siteInfo.direccionPresencial}</p>
            </div>
            <div>
              <p className="mb-1 text-sm font-semibold text-[var(--accent-2)]">Colegiada</p>
              <p className="text-[var(--text-muted)]">
                {siteInfo.colegiado} — {siteInfo.colegio}
              </p>
            </div>
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-sm"
        >
          <div>
            <label htmlFor="name" className="mb-1 block text-sm font-medium text-[var(--text)]">
              Nombre
            </label>
            <input
              id="name"
              name="name"
              type="text"
              required
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-[var(--text)] focus:ring-2 focus:ring-[var(--accent)] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="email" className="mb-1 block text-sm font-medium text-[var(--text)]">
              Email
            </label>
            <input
              id="email"
              name="email"
              type="email"
              required
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-[var(--text)] focus:ring-2 focus:ring-[var(--accent)] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="phone" className="mb-1 block text-sm font-medium text-[var(--text)]">
              Teléfono móvil
            </label>
            <input
              id="phone"
              name="phone"
              type="tel"
              autoComplete="tel"
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-[var(--text)] focus:ring-2 focus:ring-[var(--accent)] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="message"
              className="mb-1 block text-sm font-medium text-[var(--text)]"
            >
              Mensaje
            </label>
            <textarea
              id="message"
              name="message"
              rows={4}
              required
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-[var(--text)] focus:ring-2 focus:ring-[var(--accent)] focus:outline-none"
            />
          </div>

          {/* Honeypot anti-spam: invisible para personas, los bots de formularios
              suelen completarlo igual. Si llega con contenido, el backend
              descarta el envío sin decírselo al bot. */}
          <div className="sr-only" aria-hidden="true">
            <label htmlFor="company">No completar este campo</label>
            <input id="company" name="company" type="text" tabIndex={-1} autoComplete="off" />
          </div>

          <button
            type="submit"
            disabled={status === "sending"}
            className="w-full rounded-full bg-[var(--brand-green)] px-6 py-3 font-medium text-white transition-colors hover:bg-[var(--brand-green-hover)] disabled:opacity-60"
          >
            {status === "sending" ? "Enviando…" : "Enviar mensaje"}
          </button>

          {status === "sent" && (
            <p className="text-sm text-[var(--accent-2)]">
              ¡Gracias! Tu mensaje fue enviado, te responderé a la brevedad.
            </p>
          )}
          {status === "error" && (
            <p className="text-sm text-[var(--brand-red)]">
              Hubo un problema al enviar el mensaje. Prueba de nuevo o escríbeme directamente a{" "}
              {siteInfo.email}.
            </p>
          )}
        </form>
      </Reveal>
    </section>
  )
}
