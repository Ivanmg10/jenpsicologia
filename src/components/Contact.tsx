import { type FormEvent, useState } from "react"
import { siteInfo } from "../data/site"

export default function Contact() {
  const [sent, setSent] = useState(false)

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    // TODO: conectar con un servicio de envío de emails (p. ej. Resend, Formspree)
    // o una función serverless de Vercel cuando definamos el backend de contacto.
    setSent(true)
  }

  return (
    <section id="contacto" className="py-20">
      <div className="mx-auto grid max-w-6xl gap-12 px-6 md:grid-cols-2">
        <div>
          <p className="text-sage-600 font-medium mb-3">Contacto</p>
          <h2 className="font-serif text-3xl md:text-4xl text-brand-900 mb-6">
            Escribime para agendar tu consulta
          </h2>
          <ul className="space-y-3 text-brand-700">
            <li>📞 {siteInfo.phone}</li>
            <li>✉️ {siteInfo.email}</li>
            <li>📍 {siteInfo.address}</li>
          </ul>
          <a
            href={siteInfo.whatsapp}
            target="_blank"
            rel="noreferrer"
            className="mt-6 inline-block rounded-full bg-sage-600 px-6 py-3 text-white font-medium hover:bg-sage-700 transition-colors"
          >
            Escribir por WhatsApp
          </a>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="name" className="block text-sm font-medium text-brand-800 mb-1">
              Nombre
            </label>
            <input
              id="name"
              name="name"
              type="text"
              required
              className="w-full rounded-lg border border-brand-300 bg-white px-4 py-2 text-brand-900 focus:outline-none focus:ring-2 focus:ring-sage-400"
            />
          </div>

          <div>
            <label htmlFor="email" className="block text-sm font-medium text-brand-800 mb-1">
              Email
            </label>
            <input
              id="email"
              name="email"
              type="email"
              required
              className="w-full rounded-lg border border-brand-300 bg-white px-4 py-2 text-brand-900 focus:outline-none focus:ring-2 focus:ring-sage-400"
            />
          </div>

          <div>
            <label htmlFor="message" className="block text-sm font-medium text-brand-800 mb-1">
              Mensaje
            </label>
            <textarea
              id="message"
              name="message"
              rows={4}
              required
              className="w-full rounded-lg border border-brand-300 bg-white px-4 py-2 text-brand-900 focus:outline-none focus:ring-2 focus:ring-sage-400"
            />
          </div>

          <button
            type="submit"
            className="w-full rounded-full bg-brand-800 px-6 py-3 text-white font-medium hover:bg-brand-900 transition-colors"
          >
            Enviar mensaje
          </button>

          {sent && (
            <p className="text-sm text-sage-600">
              ¡Gracias! Tu mensaje fue registrado (falta conectar el envío real).
            </p>
          )}
        </form>
      </div>
    </section>
  )
}
