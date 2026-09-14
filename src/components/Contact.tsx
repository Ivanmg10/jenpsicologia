import { type FormEvent, useState } from "react"
import { bio, siteInfo } from "../data/site"
import Reveal from "./Reveal"

export default function Contact() {
  const [sent, setSent] = useState(false)

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    // TODO: conectar con un servicio de envío de emails (p. ej. Resend, Formspree)
    // o una función serverless de Vercel cuando definamos el backend de contacto.
    setSent(true)
  }

  return (
    <section id="contacto" className="flex min-h-screen items-center">
      <Reveal
        direction="right"
        className="mx-auto grid w-full max-w-6xl items-center gap-16 px-6 py-24 md:grid-cols-2"
      >
        <div className="flex flex-col justify-center">
          <p className="mb-3 font-medium text-[var(--accent)]">Contacto</p>
          <h2 className="mb-6 font-serif text-3xl text-[var(--text)] md:text-4xl lg:text-5xl">
            Escribime para agendar tu consulta
          </h2>
          <p className="mb-8 max-w-md text-lg text-[var(--text-muted)]">{bio.closing}</p>

          <a
            href={siteInfo.doctoralia}
            target="_blank"
            rel="noreferrer"
            className="mb-10 inline-block w-fit rounded-full bg-[var(--brand-red)] px-6 py-3 font-medium text-white transition-colors hover:bg-[var(--brand-red-hover)]"
          >
            Reservar cita en Doctoralia
          </a>

          <div className="grid gap-6 border-t border-[var(--border)] pt-8 sm:grid-cols-2">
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
          className="space-y-5 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-8 shadow-sm"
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
            <label
              htmlFor="message"
              className="mb-1 block text-sm font-medium text-[var(--text)]"
            >
              Mensaje
            </label>
            <textarea
              id="message"
              name="message"
              rows={6}
              required
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-[var(--text)] focus:ring-2 focus:ring-[var(--accent)] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            className="w-full rounded-full bg-[var(--brand-green)] px-6 py-3 font-medium text-white transition-colors hover:bg-[var(--brand-green-hover)]"
          >
            Enviar mensaje
          </button>

          {sent && (
            <p className="text-sm text-[var(--accent-2)]">
              ¡Gracias! Tu mensaje fue registrado (falta conectar el envío real).
            </p>
          )}
        </form>
      </Reveal>
    </section>
  )
}
