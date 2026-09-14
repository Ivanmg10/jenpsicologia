interface ApiRequest {
  method?: string
  body?: unknown
}

interface ApiResponse {
  status(code: number): ApiResponse
  json(body: unknown): void
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Método no permitido" })
    return
  }

  const { name, email, message } = (req.body ?? {}) as Record<string, unknown>

  if (
    typeof name !== "string" ||
    typeof email !== "string" ||
    typeof message !== "string" ||
    !name.trim() ||
    !email.trim() ||
    !message.trim()
  ) {
    res.status(400).json({ error: "Faltan campos obligatorios" })
    return
  }

  const apiKey = process.env.RESEND_API_KEY
  const toEmail = process.env.CONTACT_TO_EMAIL

  if (!apiKey || !toEmail) {
    console.error("Faltan RESEND_API_KEY o CONTACT_TO_EMAIL en las variables de entorno")
    res.status(500).json({ error: "El servidor no está configurado correctamente" })
    return
  }

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: "Edén Psicología <onboarding@resend.dev>",
        to: [toEmail],
        reply_to: email,
        subject: `Nuevo mensaje de ${name} desde la web`,
        text: `Nombre: ${name}\nEmail: ${email}\n\nMensaje:\n${message}`,
      }),
    })

    if (!response.ok) {
      const errorBody = await response.text()
      console.error("Resend error:", response.status, errorBody)
      res.status(502).json({ error: "No se pudo enviar el mensaje" })
      return
    }

    res.status(200).json({ ok: true })
  } catch (error) {
    console.error("Error enviando el mensaje de contacto:", error)
    res.status(500).json({ error: "Error inesperado" })
  }
}
