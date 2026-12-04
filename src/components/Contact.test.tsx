import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import indexCss from "../index.css?raw"
import { bio, horario, siteInfo } from "../data/site"
import Contact from "./Contact"

describe("Contact", () => {
  // No usamos vi.unstubAllGlobals() en el afterEach: borraría también el mock
  // global de IntersectionObserver que setup.ts deja stubbeado para todo el
  // archivo (Reveal lo necesita en el hero).
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn())
  })

  it("renders the closing bio text and the Doctoralia booking link", () => {
    render(<Contact />)
    expect(screen.getByText(bio.closing)).toBeInTheDocument()
    const link = screen.getByRole("link", { name: "Reservar cita en Doctoralia doctoralia.es" })
    expect(link).toHaveAttribute("href", siteInfo.doctoralia)
    expect(link).toHaveAttribute("target", "_blank")
  })

  it("shows a WhatsApp link with the clinic phone next to the booking link", () => {
    render(<Contact />)
    const link = screen.getByRole("link", { name: `WhatsApp ${siteInfo.telefono}` })
    expect(link).toHaveAttribute("href", "https://wa.me/34692989129")
    expect(link).toHaveAttribute("target", "_blank")
  })

  it.each([
    ["Copiar teléfono", siteInfo.telefono, "Teléfono copiado"],
    ["Copiar email", siteInfo.email, "Email copiado"],
  ])("copies and announces the result from %s", async (label, value, announcement) => {
    const user = userEvent.setup()
    const writeText = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue(undefined)
    try {
      render(<Contact />)
      const button = screen.getByRole("button", { name: label })
      expect(button.closest("a")).toBeNull()
      await user.click(button)
      expect(writeText).toHaveBeenCalledWith(value)
      expect(await screen.findByText(announcement)).toHaveAttribute("aria-live", "polite")
    } finally {
      writeText.mockRestore()
    }
  })

  it("falls back to copying the selected text and announces a failed copy", async () => {
    const user = userEvent.setup()
    const writeText = vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error())
    const originalExecCommand = Object.getOwnPropertyDescriptor(document, "execCommand")
    let selectedText: string | undefined
    const execCommand = vi.fn(() => {
      const buffer = document.activeElement as HTMLTextAreaElement
      selectedText = buffer.value.slice(buffer.selectionStart, buffer.selectionEnd)
      return false
    })
    Object.defineProperty(document, "execCommand", { configurable: true, value: execCommand })
    try {
      render(<Contact />)
      const button = screen.getByRole("button", { name: "Copiar email" })
      await user.click(button)
      expect(await screen.findByText("No se pudo copiar")).toHaveAttribute("aria-live", "polite")
      expect(execCommand).toHaveBeenCalledWith("copy")
      expect(selectedText).toBe(siteInfo.email)
      expect(button).toHaveFocus()
    } finally {
      writeText.mockRestore()
      if (originalExecCommand) Object.defineProperty(document, "execCommand", originalExecCommand)
      else Reflect.deleteProperty(document, "execCommand")
    }
  })

  it("opens the contact form from the mobile email row", async () => {
    const user = userEvent.setup()
    const originalMatchMedia = window.matchMedia
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: vi.fn().mockReturnValue({
        matches: true,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }),
    })

    try {
      const { container } = render(<Contact />)
      const dialog = container.querySelector("dialog")!
      Object.defineProperty(dialog, "showModal", {
        configurable: true,
        value: vi.fn(function (this: HTMLDialogElement) {
          this.setAttribute("open", "")
        }),
      })
      Object.defineProperty(dialog, "close", {
        configurable: true,
        value: vi.fn(function (this: HTMLDialogElement) {
          this.removeAttribute("open")
          this.dispatchEvent(new Event("close"))
        }),
      })

      const emailButton = screen.getByRole("button", { name: "Contáctame por correo" })
      expect(emailButton.closest("li")).toHaveClass("md:hidden")
      for (const fact of ["Horario", "Ubicación", "Colegiada"]) {
        expect(screen.getByText(fact, { selector: "dt" })).toBeVisible()
      }

      await user.click(emailButton)

      expect(dialog.showModal).toHaveBeenCalledOnce()
      expect(screen.getByRole("dialog", { name: "Formulario de contacto" })).toBeInTheDocument()
      expect(screen.getByLabelText("Email")).toBeInTheDocument()

      await user.click(screen.getByRole("button", { name: "Cerrar formulario" }))
      expect(dialog.close).toHaveBeenCalledOnce()
    } finally {
      if (originalMatchMedia) {
        Object.defineProperty(window, "matchMedia", { configurable: true, value: originalMatchMedia })
      } else {
        Reflect.deleteProperty(window, "matchMedia")
      }
    }
  })

  it("shows the email as plain text and keeps only the schedule, location and registration facts", () => {
    render(<Contact />)
    expect(screen.getByText(siteInfo.email).closest("a")).toBeNull()
    expect(screen.queryByText("Modalidad")).not.toBeInTheDocument()
    for (const fact of ["Horario", "Ubicación", "Colegiada"]) {
      expect(screen.getByText(fact, { selector: "dt" })).toBeInTheDocument()
    }
    expect(screen.queryByText("Email", { selector: "dt" })).not.toBeInTheDocument()
    expect(screen.getByText(`${siteInfo.colegiado}, ${siteInfo.colegio}`)).toBeInTheDocument()
    expect(screen.getByRole("link", { name: siteInfo.direccionPresencial })).toHaveAttribute(
      "href",
      siteInfo.mapsUrl,
    )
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

  it("keeps the send button green on mobile and switches it to red on desktop", () => {
    render(<Contact />)
    expect(screen.getByRole("button", { name: "Enviar mensaje" })).toHaveClass(
      "bg-[var(--brand-green)]",
      "md:bg-[var(--brand-red)]",
      "md:hover:bg-[var(--brand-red-hover)]",
    )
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
    expect(screen.getByRole("status")).toHaveTextContent("¡Gracias!")
    await user.type(screen.getByLabelText("Nombre"), "Ana")
    expect(screen.queryByRole("status")).not.toBeInTheDocument()
  })

  it("shows an error message when the request fails", async () => {
    const user = userEvent.setup()
    vi.mocked(fetch).mockResolvedValueOnce({ ok: false } as Response)

    render(<Contact />)
    await user.type(screen.getByLabelText("Nombre"), "Ana")
    await user.type(screen.getByLabelText("Email"), "ana@test.com")
    await user.type(screen.getByLabelText("Mensaje"), "Hola, quería pedir cita")
    await user.click(screen.getByRole("button", { name: "Enviar mensaje" }))

    await waitFor(() =>
      expect(screen.getByText(/Hubo un problema al enviar el mensaje/)).toBeInTheDocument(),
    )
    expect(screen.getByRole("alert")).toHaveTextContent("Hubo un problema")
    await user.type(screen.getByLabelText("Mensaje"), " de terapia")
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })

  it("shows an error message when the request throws (network failure)", async () => {
    const user = userEvent.setup()
    vi.mocked(fetch).mockRejectedValueOnce(new Error("network down"))

    render(<Contact />)
    await user.type(screen.getByLabelText("Nombre"), "Ana")
    await user.type(screen.getByLabelText("Email"), "ana@test.com")
    await user.type(screen.getByLabelText("Mensaje"), "Hola, quería pedir cita")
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
    await user.type(screen.getByLabelText("Mensaje"), "Hola, quería pedir cita")
    await user.click(screen.getByRole("button", { name: "Enviar mensaje" }))

    expect(screen.getByRole("button", { name: "Enviando…" })).toBeDisabled()

    resolveFetch!({ ok: true } as Response)
    await waitFor(() => expect(screen.getByRole("button", { name: "Enviar mensaje" })).toBeEnabled())
  })

  it("animates the mobile dialog in and out instead of popping it", () => {
    // jsdom no resuelve transiciones ni @starting-style, así que se comprueba el
    // CSS: allow-discrete en display/overlay es lo que mantiene el diálogo y su
    // fondo en pantalla durante el cierre, y el estado inicial es lo que hace que
    // la apertura se vea (si no, el diálogo aparece ya en su sitio final).
    const desdeDialogo = indexCss.slice(indexCss.indexOf(".contact-form-dialog {"))
    const cerrado = desdeDialogo.slice(0, desdeDialogo.indexOf("}"))
    expect(cerrado).toMatch(/transform:\s*translateY\(/)
    expect(cerrado.match(/allow-discrete/g)).toHaveLength(2)

    const abierto = desdeDialogo.slice(desdeDialogo.indexOf("[open]"))
    expect(abierto.slice(0, abierto.indexOf("}"))).toMatch(/opacity:\s*1/)

    const arranque = desdeDialogo.slice(desdeDialogo.indexOf("@starting-style"))
    expect(arranque.slice(0, 200)).toMatch(/\.contact-form-dialog:modal[\s\S]*opacity:\s*0/)
  })

  describe("validation", () => {
    it("does not submit an empty form and marks every required field", async () => {
      const user = userEvent.setup()
      render(<Contact />)
      await user.click(screen.getByRole("button", { name: "Enviar mensaje" }))

      expect(fetch).not.toHaveBeenCalled()
      expect(screen.getByLabelText("Nombre")).toHaveAccessibleDescription("Escribe tu nombre.")
      expect(screen.getByLabelText("Email")).toHaveAccessibleDescription("Escribe tu email.")
      expect(screen.getByLabelText("Mensaje")).toHaveAccessibleDescription("Escribe tu mensaje.")
      expect(screen.getByLabelText("Nombre")).toBeInvalid()
      expect(screen.getByLabelText("Teléfono móvil")).not.toBeInvalid()
      // lleva el foco al primer campo con error
      expect(screen.getByLabelText("Nombre")).toHaveFocus()
    })

    it("rejects a malformed email and phone without calling the API", async () => {
      const user = userEvent.setup()
      render(<Contact />)
      await user.type(screen.getByLabelText("Nombre"), "Ana")
      await user.type(screen.getByLabelText("Email"), "ana@correo")
      await user.type(screen.getByLabelText("Teléfono móvil"), "12ab")
      await user.type(screen.getByLabelText("Mensaje"), "Hola, quería pedir cita")
      await user.click(screen.getByRole("button", { name: "Enviar mensaje" }))

      expect(fetch).not.toHaveBeenCalled()
      expect(screen.getByLabelText("Email")).toHaveAccessibleDescription(/email válido/)
      expect(screen.getByLabelText("Teléfono móvil")).toHaveAccessibleDescription(/teléfono válido/)
      expect(screen.getByLabelText("Email")).toHaveFocus()
    })

    it("rejects a name with digits", async () => {
      const user = userEvent.setup()
      render(<Contact />)
      await user.type(screen.getByLabelText("Nombre"), "Ana123")
      await user.click(screen.getByRole("button", { name: "Enviar mensaje" }))

      expect(screen.getByLabelText("Nombre")).toHaveAccessibleDescription(/solo puede contener letras/)
    })

    it("validates a filled field on blur, but not an empty one", async () => {
      const user = userEvent.setup()
      render(<Contact />)
      await user.click(screen.getByLabelText("Nombre"))
      await user.tab()
      // (toBeInvalid también miraría la validez nativa: un campo required
      // vacío siempre es "invalid" para el navegador)
      expect(screen.getByLabelText("Nombre")).not.toHaveAttribute("aria-invalid")

      await user.type(screen.getByLabelText("Email"), "ana@")
      await user.tab()
      expect(screen.getByLabelText("Email")).toBeInvalid()
    })

    it("clears a field's error as soon as it is corrected", async () => {
      const user = userEvent.setup()
      render(<Contact />)
      await user.type(screen.getByLabelText("Email"), "ana@correo")
      await user.click(screen.getByRole("button", { name: "Enviar mensaje" }))
      expect(screen.getByLabelText("Email")).toBeInvalid()

      await user.type(screen.getByLabelText("Email"), ".es")
      expect(screen.getByLabelText("Email")).not.toBeInvalid()
      expect(screen.queryByText(/email válido/)).not.toBeInTheDocument()
    })

    it("submits once all fields are valid, including a formatted phone", async () => {
      const user = userEvent.setup()
      vi.mocked(fetch).mockResolvedValueOnce({ ok: true } as Response)
      render(<Contact />)
      await user.type(screen.getByLabelText("Nombre"), "José Luis")
      await user.type(screen.getByLabelText("Email"), "jose@correo.es")
      await user.type(screen.getByLabelText("Teléfono móvil"), "+34 600 123 456")
      await user.type(screen.getByLabelText("Mensaje"), "Hola, quería pedir cita")
      await user.click(screen.getByRole("button", { name: "Enviar mensaje" }))

      expect(fetch).toHaveBeenCalledTimes(1)
    })
  })
})
