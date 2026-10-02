import { validateContact } from "./_validation.js"

interface ApiRequest {
  method?: string
  body?: unknown
  headers?: Record<string, string | string[] | undefined>
}

interface ApiResponse {
  status(code: number): ApiResponse
  json(body: unknown): void
  setHeader?(name: string, value: string): void
}

interface ContactApiError {
  ok: false
  error: {
    code: string
    message: string
    fields?: Record<string, string>
  }
}

const MAX_REQUEST_BYTES = 32 * 1024
const TURNSTILE_VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify"
// En producción el token debe venir de nuestro dominio: evita reutilizar tokens
// resueltos en otra web con la misma site key. Previews y local usan otros hosts.
const PRODUCTION_HOSTNAMES = ["edenpsicologia.com", "www.edenpsicologia.com"]

function sendError(
  res: ApiResponse,
  status: number,
  code: string,
  message: string,
  fields?: Record<string, string>,
) {
  const body: ContactApiError = {
    ok: false,
    error: { code, message, ...(fields ? { fields } : {}) },
  }
  res.status(status).json(body)
}

function requestSize(body: unknown) {
  try {
    return Buffer.byteLength(typeof body === "string" ? body : JSON.stringify(body) ?? "", "utf8")
  } catch {
    return Number.POSITIVE_INFINITY
  }
}

function readHeader(req: ApiRequest, name: string) {
  const value = req.headers?.[name.toLowerCase()] ?? req.headers?.[name]
  return Array.isArray(value) ? value[0] : value
}

async function verifyTurnstile(token: string, secret: string) {
  const body = new URLSearchParams({ secret, response: token })
  const response = await fetch(TURNSTILE_VERIFY_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
    signal: AbortSignal.timeout(5_000),
  })
  if (!response.ok) return false

  const result = (await response.json()) as { success?: unknown; hostname?: unknown }
  if (result.success !== true) return false
  if (process.env.VERCEL_ENV !== "production") return true
  return typeof result.hostname === "string" && PRODUCTION_HOSTNAMES.includes(result.hostname)
}

// Quita saltos de línea y caracteres de control para evitar cualquier intento
// de inyectar cabeceras extra en el email (defensa en profundidad — Resend ya
// debería sanitizar esto por su cuenta).
function sanitizeSingleLine(value: string) {
  return value.replace(/[\r\n\t\0]/g, " ").trim()
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== "POST") {
    res.setHeader?.("Allow", "POST")
    sendError(res, 405, "METHOD_NOT_ALLOWED", "Método no permitido")
    return
  }

  const contentType = readHeader(req, "content-type")
  if (contentType && !/^application\/json(?:\s*;|$)/i.test(contentType)) {
    sendError(res, 415, "UNSUPPORTED_MEDIA_TYPE", "El contenido debe enviarse como JSON")
    return
  }

  const contentLength = Number(readHeader(req, "content-length"))
  const requestBody = req.body ?? {}
  if (
    (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BYTES) ||
    requestSize(requestBody) > MAX_REQUEST_BYTES
  ) {
    sendError(res, 413, "PAYLOAD_TOO_LARGE", "El formulario supera el tamaño permitido")
    return
  }

  if (typeof requestBody !== "object" || requestBody === null || Array.isArray(requestBody)) {
    sendError(res, 400, "INVALID_REQUEST", "El cuerpo debe ser un objeto JSON")
    return
  }

  const body = requestBody as Record<string, unknown>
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
    (phone !== undefined && typeof phone !== "string")
  ) {
    sendError(res, 400, "INVALID_REQUEST", "Faltan campos obligatorios")
    return
  }

  const cleanName = sanitizeSingleLine(name)
  const cleanEmail = sanitizeSingleLine(email)
  const cleanPhone = typeof phone === "string" ? sanitizeSingleLine(phone) : ""
  const cleanMessage = message.replace(/\0/g, "").trim()

  // Mismas reglas que el formulario: el navegador ya avisa, pero aquí no nos
  // fiamos de lo que llegue (alguien puede llamar a la API directamente).
  const errors = validateContact({
    name: cleanName,
    email: cleanEmail,
    phone: cleanPhone,
    message: cleanMessage,
  })
  const firstError = Object.values(errors)[0]
  if (firstError) {
    sendError(res, 400, "VALIDATION_ERROR", firstError, errors)
    return
  }

  const apiKey = process.env.RESEND_API_KEY
  const toEmail = process.env.CONTACT_TO_EMAIL

  if (!apiKey || !toEmail) {
    console.error("Faltan RESEND_API_KEY o CONTACT_TO_EMAIL en las variables de entorno")
    sendError(res, 500, "SERVICE_MISCONFIGURED", "El servidor no está configurado correctamente")
    return
  }

  const turnstileSecret = process.env.TURNSTILE_SECRET_KEY
  if (turnstileSecret) {
    const token = body["cf-turnstile-response"]
    if (typeof token !== "string" || !token) {
      sendError(res, 400, "BOT_CHECK_REQUIRED", "Completa la verificación antispam")
      return
    }

    try {
      if (!(await verifyTurnstile(token, turnstileSecret))) {
        sendError(res, 400, "BOT_CHECK_FAILED", "No se pudo verificar la solicitud")
        return
      }
    } catch {
      sendError(res, 503, "BOT_CHECK_UNAVAILABLE", "La verificación no está disponible; inténtalo de nuevo")
      return
    }
  }

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: "Eden Psicología <contacto@edenpsicologia.com>",
        to: [toEmail],
        reply_to: cleanEmail,
        // El teléfono va solo en el cuerpo: el asunto se ve en notificaciones y vistas previas.
        subject: `Nuevo mensaje en Eden Psicología: ${cleanName}`,
        text: `Nombre: ${cleanName}\nEmail: ${cleanEmail}${cleanPhone ? `\nTeléfono: ${cleanPhone}` : ""}\n\nMensaje:\n${cleanMessage}`,
      }),
      signal: AbortSignal.timeout(10_000),
    })

    if (!response.ok) {
      const errorBody = await response.text()
      console.error("Resend error:", response.status, errorBody)
      sendError(res, 502, "EMAIL_PROVIDER_FAILED", "No se pudo enviar el mensaje")
      return
    }

    res.status(200).json({ ok: true })
  } catch (error) {
    console.error("Error enviando el mensaje de contacto:", error)
    sendError(res, 502, "EMAIL_PROVIDER_UNAVAILABLE", "No se pudo enviar el mensaje; inténtalo de nuevo")
  }
}
