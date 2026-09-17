import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { bio, horario, siteInfo } from "../data/site"
import Contact from "./Contact"

describe("Contact", () => {
  // No usamos vi.unstubAllGlobals() en el afterEach: borraría también el mock
  // global de IntersectionObserver que setup.ts deja stubbeado para todo el
  // archivo (Reveal lo necesita en cada sección).
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn())
  })

  it("renders the closing bio text and the Doctoralia booking link", () => {
    render(<Contact />)
    expect(screen.getByText(bio.closing)).toBeInTheDocument()
    const link = screen.getByRole("link", { name: "Reservar cita en Doctoralia" })
    expect(link).toHaveAttribute("href", siteInfo.doctoralia)
  })

  it("shows contact info fields", () => {
    render(<Contact />)
    expect(screen.getByRole("link", { name: siteInfo.email })).toHaveAttribute(
      "href",
      `mailto:${siteInfo.email}`,
    )
    expect(screen.getByText(siteInfo.direccionPresencial)).toBeInTheDocument()
  })

  it("shows the real weekly schedule", () => {
    render(<Contact />)
    for (const item of horario) {
      expect(screen.getByText(`${item.dia}: ${item.horas}`)).toBeInTheDocument()
    }
  })

  it("requires name, email and message before submitting, but not phone", () => {
    render(<Contact />)
    expect(screen.getByLabelText("Nombre")).toBeRequired()
    expect(screen.getByLabelText("Email")).toBeRequired()
    expect(screen.getByLabelText("Mensaje")).toBeRequired()
    expect(screen.getByLabelText("Teléfono móvil")).not.toBeRequired()
  })

  it("submits the form to /api/contact and shows a success message", async () => {
    const user = userEvent.setup()
    vi.mocked(fetch).mockResolvedValueOnce({ ok: true } as Response)

    render(<Contact />)
    await user.type(screen.getByLabelText("Nombre"), "Ana")
    await user.type(screen.getByLabelText("Email"), "ana@test.com")
    await user.type(screen.getByLabelText("Mensaje"), "Hola, quería consultar algo")
    await user.click(screen.getByRole("button", { name: "Enviar mensaje" }))

    expect(fetch).toHaveBeenCalledWith(
      "/api/contact",
      expect.objectContaining({
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Ana",
          email: "ana@test.com",
          phone: "",
          message: "Hola, quería consultar algo",
          company: "",
        }),
      }),
    )

    await waitFor(() =>
      expect(
        screen.getByText("¡Gracias! Tu mensaje fue enviado, te responderé a la brevedad."),
      ).toBeInTheDocument(),
    )
  })

  it("shows an error message when the request fails", async () => {
    const user = userEvent.setup()
    vi.mocked(fetch).mockResolvedValueOnce({ ok: false } as Response)

    render(<Contact />)
    await user.type(screen.getByLabelText("Nombre"), "Ana")
    await user.type(screen.getByLabelText("Email"), "ana@test.com")
    await user.type(screen.getByLabelText("Mensaje"), "Hola")
    await user.click(screen.getByRole("button", { name: "Enviar mensaje" }))

    await waitFor(() =>
      expect(screen.getByText(/Hubo un problema al enviar el mensaje/)).toBeInTheDocument(),
    )
  })

  it("shows an error message when the request throws (network failure)", async () => {
    const user = userEvent.setup()
    vi.mocked(fetch).mockRejectedValueOnce(new Error("network down"))

    render(<Contact />)
    await user.type(screen.getByLabelText("Nombre"), "Ana")
    await user.type(screen.getByLabelText("Email"), "ana@test.com")
    await user.type(screen.getByLabelText("Mensaje"), "Hola")
    await user.click(screen.getByRole("button", { name: "Enviar mensaje" }))

    await waitFor(() =>
      expect(screen.getByText(/Hubo un problema al enviar el mensaje/)).toBeInTheDocument(),
    )
  })

  it("includes a hidden honeypot field that real users won't see or tab into", () => {
    render(<Contact />)
    const honeypot = document.getElementById("company") as HTMLInputElement
    expect(honeypot).not.toBeNull()
    expect(honeypot).toHaveAttribute("tabIndex", "-1")
    expect(honeypot).toHaveAttribute("autoComplete", "off")
    expect(honeypot.value).toBe("")
    // visually hidden off-screen rather than display:none, so bots that skip
    // display:none fields still tend to fill it in
    expect(honeypot.closest("[aria-hidden='true']")).not.toBeNull()
  })

  it("disables the submit button while sending", async () => {
    const user = userEvent.setup()
    let resolveFetch: (value: Response) => void
    vi.mocked(fetch).mockReturnValueOnce(
      new Promise((resolve) => {
        resolveFetch = resolve
      }),
    )

    render(<Contact />)
    await user.type(screen.getByLabelText("Nombre"), "Ana")
    await user.type(screen.getByLabelText("Email"), "ana@test.com")
    await user.type(screen.getByLabelText("Mensaje"), "Hola")
    await user.click(screen.getByRole("button", { name: "Enviar mensaje" }))

    expect(screen.getByRole("button", { name: "Enviando…" })).toBeDisabled()

    resolveFetch!({ ok: true } as Response)
    await waitFor(() => expect(screen.getByRole("button", { name: "Enviar mensaje" })).toBeEnabled())
  })
})
