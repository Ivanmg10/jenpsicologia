import { type FormEvent, useState } from "react"
import { siteInfo } from "../data/site"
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
        className="mx-auto grid w-full max-w-6xl gap-12 px-6 py-20 md:grid-cols-2"
      >
        <div>
          <p className="mb-3 font-medium text-[var(--accent)]">Contacto</p>
          <h2 className="mb-6 font-serif text-3xl text-[var(--text)] md:text-4xl">
            Escribime para agendar tu consulta
          </h2>
          <ul className="space-y-3 text-[var(--text-muted)]">
            <li>✉️ {siteInfo.email}</li>
          </ul>
          <a
            href={siteInfo.whatsapp}
            target="_blank"
            rel="noreferrer"
            className="mt-6 inline-block rounded-full bg-[var(--brand-red)] px-6 py-3 font-medium text-white transition-colors hover:bg-[var(--brand-red-hover)]"
          >
            Escribir por WhatsApp
          </a>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="name" className="mb-1 block text-sm font-medium text-[var(--text)]">
              Nombre
            </label>
            <input
              id="name"
              name="name"
              type="text"
              required
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-[var(--text)] focus:ring-2 focus:ring-[var(--accent)] focus:outline-none"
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
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-[var(--text)] focus:ring-2 focus:ring-[var(--accent)] focus:outline-none"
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
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-[var(--text)] focus:ring-2 focus:ring-[var(--accent)] focus:outline-none"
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
