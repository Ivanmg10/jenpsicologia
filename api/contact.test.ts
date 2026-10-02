import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import handler from "./contact"

function mockRes() {
  return {
    statusCode: null as number | null,
    body: null as unknown,
    headers: {} as Record<string, string>,
    status(code: number) {
      this.statusCode = code
      return this
    },
    setHeader(name: string, value: string) {
      this.headers[name.toLowerCase()] = value
    },
    json(body: unknown) {
      this.body = body
    },
  }
}

describe("api/contact", () => {
  const originalEnv = { ...process.env }

  beforeEach(() => {
    process.env.RESEND_API_KEY = "test_key"
    process.env.CONTACT_TO_EMAIL = "jenmarquezpsicologia@gmail.com"
  })

  afterEach(() => {
    process.env = { ...originalEnv }
    vi.unstubAllGlobals()
  })

  it("rejects non-POST methods", async () => {
    const res = mockRes()
    await handler({ method: "GET" }, res)
    expect(res.statusCode).toBe(405)
    expect(res.headers.allow).toBe("POST")
    expect(res.body).toMatchObject({ ok: false, error: { code: "METHOD_NOT_ALLOWED" } })
  })

  it("rejects non-JSON requests with a stable error shape", async () => {
    const res = mockRes()
    await handler({ method: "POST", headers: { "content-type": "text/plain" }, body: "hello" }, res)
    expect(res.statusCode).toBe(415)
    expect(res.body).toMatchObject({ ok: false, error: { code: "UNSUPPORTED_MEDIA_TYPE" } })
  })

  it("rejects oversized request bodies before sending email", async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal("fetch", fetchMock)
    const res = mockRes()
    await handler(
      { method: "POST", headers: { "content-length": "33000" }, body: {} },
      res,
    )
    expect(res.statusCode).toBe(413)
    expect(res.body).toMatchObject({ ok: false, error: { code: "PAYLOAD_TOO_LARGE" } })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("rejects missing fields", async () => {
    const res = mockRes()
    await handler({ method: "POST", body: { name: "", email: "", message: "" } }, res)
    expect(res.statusCode).toBe(400)
  })

  it("rejects non-string fields", async () => {
    const res = mockRes()
    await handler({ method: "POST", body: { name: 123, email: "a@b.com", message: "Hola, quería pedir cita" } }, res)
    expect(res.statusCode).toBe(400)
  })

  it("rejects whitespace-only fields", async () => {
    const res = mockRes()
    await handler(
      { method: "POST", body: { name: "   ", email: "a@b.com", message: "Hola, quería pedir cita" } },
      res,
    )
    expect(res.statusCode).toBe(400)
  })

  it("rejects a malformed email address", async () => {
    const res = mockRes()
    await handler(
      { method: "POST", body: { name: "Ana", email: "not-an-email", message: "Hola, quería pedir cita" } },
      res,
    )
    expect(res.statusCode).toBe(400)
  })

  it("rejects fields longer than the allowed limits", async () => {
    const res = mockRes()
    await handler(
      {
        method: "POST",
        body: { name: "A".repeat(201), email: "ana@test.com", message: "Hola, quería pedir cita" },
      },
      res,
    )
    expect(res.statusCode).toBe(400)
  })

  it("rejects a message longer than 5000 characters", async () => {
    const res = mockRes()
    await handler(
      {
        method: "POST",
        body: { name: "Ana", email: "ana@test.com", message: "x".repeat(5001) },
      },
      res,
    )
    expect(res.statusCode).toBe(400)
  })

  it("honeypot: silently accepts (without emailing) when the hidden field is filled", async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal("fetch", fetchMock)

    const res = mockRes()
    await handler(
      {
        method: "POST",
        body: { name: "Bot", email: "bot@test.com", message: "spam", company: "Acme Corp" },
      },
      res,
    )

    expect(res.statusCode).toBe(200)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("strips newlines from name/phone before sending (header-injection defense)", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true })
    vi.stubGlobal("fetch", fetchMock)

    const res = mockRes()
    await handler(
      {
        method: "POST",
        body: {
          name: "Ana\r\nMaría",
          email: "ana@test.com",
          phone: "600\n123456",
          message: "Hola, quería pedir cita",
        },
      },
      res,
    )

    const body = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(body.subject).not.toMatch(/[\r\n]/)
    expect(res.statusCode).toBe(200)
  })

  it("rejects a name that tries to smuggle extra email headers", async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal("fetch", fetchMock)

    const res = mockRes()
    await handler(
      {
        method: "POST",
        body: {
          name: "Ana\r\nBcc: evil@attacker.com",
          email: "ana@test.com",
          message: "Hola, quería pedir cita",
        },
      },
      res,
    )

    expect(res.statusCode).toBe(400)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("rejects a malformed phone number", async () => {
    const res = mockRes()
    await handler(
      {
        method: "POST",
        body: { name: "Ana", email: "ana@test.com", phone: "12ab", message: "Hola, quería pedir cita" },
      },
      res,
    )
    expect(res.statusCode).toBe(400)
  })

  it("rejects a message that is too short", async () => {
    const res = mockRes()
    await handler(
      { method: "POST", body: { name: "Ana", email: "ana@test.com", message: "Hola" } },
      res,
    )
    expect(res.statusCode).toBe(400)
  })

  it("returns the per-field errors so the client can show them", async () => {
    const res = mockRes()
    await handler(
      { method: "POST", body: { name: "Ana", email: "ana@", message: "Hola, quería pedir cita" } },
      res,
    )
    expect(res.statusCode).toBe(400)
    expect(res.body).toMatchObject({
      ok: false,
      error: { code: "VALIDATION_ERROR", fields: { email: expect.any(String) } },
    })
  })

  it("keeps the contact form working in production when Turnstile is not configured", async () => {
    process.env.NODE_ENV = "production"
    delete process.env.TURNSTILE_SECRET_KEY
    const fetchMock = vi.fn().mockResolvedValue({ ok: true })
    vi.stubGlobal("fetch", fetchMock)

    const res = mockRes()
    await handler(
      { method: "POST", body: { name: "Ana", email: "ana@test.com", message: "Hola, quería pedir cita" } },
      res,
    )

    expect(res.statusCode).toBe(200)
    expect(fetchMock).toHaveBeenCalledWith("https://api.resend.com/emails", expect.any(Object))
  })

  it("requires a Turnstile token when server-side verification is configured", async () => {
    process.env.TURNSTILE_SECRET_KEY = "test-turnstile-secret"
    const fetchMock = vi.fn()
    vi.stubGlobal("fetch", fetchMock)

    const res = mockRes()
    await handler(
      { method: "POST", body: { name: "Ana", email: "ana@test.com", message: "Hola, quería pedir cita" } },
      res,
    )

    expect(res.statusCode).toBe(400)
    expect(res.body).toMatchObject({ ok: false, error: { code: "BOT_CHECK_REQUIRED" } })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("verifies Turnstile before sending the contact email", async () => {
    process.env.TURNSTILE_SECRET_KEY = "test-turnstile-secret"
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ success: true }) })
      .mockResolvedValueOnce({ ok: true })
    vi.stubGlobal("fetch", fetchMock)

    const res = mockRes()
    await handler({
      method: "POST",
      body: {
        name: "Ana",
        email: "ana@test.com",
        message: "Hola, quería pedir cita",
        "cf-turnstile-response": "valid-token",
      },
    }, res)

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      expect.objectContaining({ method: "POST" }),
    )
    expect(fetchMock).toHaveBeenNthCalledWith(2, "https://api.resend.com/emails", expect.any(Object))
    expect(res.statusCode).toBe(200)
  })

  it("does not send email when Turnstile rejects the token", async () => {
    process.env.TURNSTILE_SECRET_KEY = "test-turnstile-secret"
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ success: false }) })
    vi.stubGlobal("fetch", fetchMock)

    const res = mockRes()
    await handler({
      method: "POST",
      body: {
        name: "Ana",
        email: "ana@test.com",
        message: "Hola, quería pedir cita",
        "cf-turnstile-response": "invalid-token",
      },
    }, res)

    expect(res.statusCode).toBe(400)
    expect(res.body).toMatchObject({ ok: false, error: { code: "BOT_CHECK_FAILED" } })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it("rejects Turnstile tokens solved on another hostname in production", async () => {
    process.env.TURNSTILE_SECRET_KEY = "test-turnstile-secret"
    process.env.VERCEL_ENV = "production"
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ success: true, hostname: "evil.example" }),
    })
    vi.stubGlobal("fetch", fetchMock)

    const res = mockRes()
    await handler({
      method: "POST",
      body: {
        name: "Ana",
        email: "ana@test.com",
        message: "Hola, quería pedir cita",
        "cf-turnstile-response": "foreign-token",
      },
    }, res)

    expect(res.statusCode).toBe(400)
    expect(res.body).toMatchObject({ ok: false, error: { code: "BOT_CHECK_FAILED" } })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it("accepts Turnstile tokens from the production domain in production", async () => {
    process.env.TURNSTILE_SECRET_KEY = "test-turnstile-secret"
    process.env.VERCEL_ENV = "production"
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ success: true, hostname: "edenpsicologia.com" }) })
      .mockResolvedValueOnce({ ok: true })
    vi.stubGlobal("fetch", fetchMock)

    const res = mockRes()
    await handler({
      method: "POST",
      body: {
        name: "Ana",
        email: "ana@test.com",
        message: "Hola, quería pedir cita",
        "cf-turnstile-response": "valid-token",
      },
    }, res)

    expect(res.statusCode).toBe(200)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it("keeps the phone out of the subject but in the body", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true })
    vi.stubGlobal("fetch", fetchMock)

    const res = mockRes()
    await handler(
      {
        method: "POST",
        body: { name: "Ana", email: "ana@test.com", phone: "600 123 456", message: "Hola, quería pedir cita" },
      },
      res,
    )

    const body = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(body.subject).toBe("Nuevo mensaje en Eden Psicología: Ana")
    expect(body.text).toContain("Teléfono: 600 123 456")
  })

  it("uses only the name in the subject when no phone was provided", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true })
    vi.stubGlobal("fetch", fetchMock)

    const res = mockRes()
    await handler(
      { method: "POST", body: { name: "Ana", email: "ana@test.com", message: "Hola, quería pedir cita" } },
      res,
    )

    const body = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(body.subject).toBe("Nuevo mensaje en Eden Psicología: Ana")
  })

  it("returns 500 when env vars are missing", async () => {
    delete process.env.RESEND_API_KEY
    delete process.env.CONTACT_TO_EMAIL

    const res = mockRes()
    await handler(
      { method: "POST", body: { name: "Ana", email: "ana@test.com", message: "Hola, quería pedir cita" } },
      res,
    )
    expect(res.statusCode).toBe(500)
  })

  it("sends the email via Resend and returns 200 on success", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true })
    vi.stubGlobal("fetch", fetchMock)

    const res = mockRes()
    await handler(
      { method: "POST", body: { name: "Ana", email: "ana@test.com", message: "Hola, quería pedir cita" } },
      res,
    )

    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.resend.com/emails",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({ Authorization: "Bearer test_key" }),
      }),
    )
    const body = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(body.reply_to).toBe("ana@test.com")
    expect(body.to).toEqual(["jenmarquezpsicologia@gmail.com"])
    expect(res.statusCode).toBe(200)
  })

  it("includes the phone in the email body when provided", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true })
    vi.stubGlobal("fetch", fetchMock)

    const res = mockRes()
    await handler(
      {
        method: "POST",
        body: { name: "Ana", email: "ana@test.com", phone: "600123456", message: "Hola, quería pedir cita" },
      },
      res,
    )

    const body = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(body.text).toContain("Teléfono: 600123456")
    expect(res.statusCode).toBe(200)
  })

  it("sends the email fine when phone is omitted", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true })
    vi.stubGlobal("fetch", fetchMock)

    const res = mockRes()
    await handler(
      { method: "POST", body: { name: "Ana", email: "ana@test.com", message: "Hola, quería pedir cita" } },
      res,
    )

    const body = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(body.text).not.toContain("Teléfono")
    expect(res.statusCode).toBe(200)
  })

  it("rejects a phone longer than the allowed limit", async () => {
    const res = mockRes()
    await handler(
      {
        method: "POST",
        body: { name: "Ana", email: "ana@test.com", phone: "6".repeat(31), message: "Hola, quería pedir cita" },
      },
      res,
    )
    expect(res.statusCode).toBe(400)
  })

  it("returns 502 when Resend responds with an error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: false, status: 401, text: async () => "invalid key" }),
    )

    const res = mockRes()
    await handler(
      { method: "POST", body: { name: "Ana", email: "ana@test.com", message: "Hola, quería pedir cita" } },
      res,
    )
    expect(res.statusCode).toBe(502)
  })

  it("returns 502 when the fetch call throws", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network down")))

    const res = mockRes()
    await handler(
      { method: "POST", body: { name: "Ana", email: "ana@test.com", message: "Hola, quería pedir cita" } },
      res,
    )
    expect(res.statusCode).toBe(502)
  })

  it("does not leak the Resend API key in any response body", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: false, status: 401, text: async () => "invalid key" }),
    )

    const res = mockRes()
    await handler(
      { method: "POST", body: { name: "Ana", email: "ana@test.com", message: "Hola, quería pedir cita" } },
      res,
    )
    expect(JSON.stringify(res.body)).not.toContain("test_key")
  })
})
