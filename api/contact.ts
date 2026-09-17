interface ApiRequest {
  method?: string
  body?: unknown
}

interface ApiResponse {
  status(code: number): ApiResponse
  json(body: unknown): void
}

const MAX_NAME_LENGTH = 200
const MAX_EMAIL_LENGTH = 254 // límite práctico estándar para direcciones de email
const MAX_PHONE_LENGTH = 30
const MAX_MESSAGE_LENGTH = 5000

// Validación simple de forma (no exhaustiva RFC 5322 a propósito): alcanza para
// rechazar basura obvia sin bloquear direcciones reales.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// Quita saltos de línea y caracteres de control para evitar cualquier intento
// de inyectar cabeceras extra en el email (defensa en profundidad — Resend ya
// debería sanitizar esto por su cuenta).
function sanitizeSingleLine(value: string) {
  return value.replace(/[\r\n\t\0]/g, " ").trim()
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Método no permitido" })
    return
  }

  const body = (req.body ?? {}) as Record<string, unknown>
  const { name, email, phone, message, company } = body

  // Honeypot: campo oculto que un usuario real nunca completa, pero que los
  // bots de formularios sí suelen rellenar. Si viene con contenido,
  // respondemos como si todo hubiera salido bien y no mandamos nada.
  if (typeof company === "string" && company.trim() !== "") {
    res.status(200).json({ ok: true })
    return
  }

  if (
    typeof name !== "string" ||
    typeof email !== "string" ||
    typeof message !== "string" ||
    (phone !== undefined && typeof phone !== "string") ||
    !name.trim() ||
    !email.trim() ||
    !message.trim()
  ) {
    res.status(400).json({ error: "Faltan campos obligatorios" })
    return
  }

  if (
    name.length > MAX_NAME_LENGTH ||
    email.length > MAX_EMAIL_LENGTH ||
    message.length > MAX_MESSAGE_LENGTH ||
    (typeof phone === "string" && phone.length > MAX_PHONE_LENGTH)
  ) {
    res.status(400).json({ error: "Alguno de los campos supera el largo permitido" })
    return
  }

  const cleanName = sanitizeSingleLine(name)
  const cleanEmail = sanitizeSingleLine(email)
  const cleanPhone = typeof phone === "string" ? sanitizeSingleLine(phone) : ""
  const cleanMessage = message.replace(/\0/g, "").trim()

  if (!EMAIL_PATTERN.test(cleanEmail)) {
    res.status(400).json({ error: "El email no tiene un formato válido" })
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
        from: "Eden Psicología <onboarding@resend.dev>",
        to: [toEmail],
        reply_to: cleanEmail,
        subject: `Nuevo mensaje de ${cleanName} desde la web`,
        text: `Nombre: ${cleanName}\nEmail: ${cleanEmail}${cleanPhone ? `\nTeléfono: ${cleanPhone}` : ""}\n\nMensaje:\n${cleanMessage}`,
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
