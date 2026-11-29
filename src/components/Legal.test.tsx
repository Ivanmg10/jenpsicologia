import { render, screen, within } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { legal, legalPathOf, siteInfo } from "../data/site"
import LegalPage from "./Legal"

describe("LegalPage", () => {
  afterEach(() => vi.unstubAllEnvs())

  it("recognises only the legal paths, with or without a trailing slash", () => {
    expect(legalPathOf("/aviso-legal")).toBe("/aviso-legal")
    expect(legalPathOf("/privacidad")).toBe("/privacidad")
    expect(legalPathOf("/privacidad/")).toBe("/privacidad")
    expect(legalPathOf("/aviso-legal/")).toBe("/aviso-legal")
    expect(legalPathOf("/")).toBeNull()
    expect(legalPathOf("/privacidad/x")).toBeNull()
  })

  it("links the code of ethics to the Consejo General de la Psicología", () => {
    render(<LegalPage path="/aviso-legal" />)
    expect(screen.getByRole("link", { name: "cop.es" })).toHaveAttribute("href", "https://www.cop.es/index.php?page=CodigoDeontologico")
  })

  it("mentions Cloudflare Turnstile only when the site is built with its key", () => {
    vi.stubEnv("VITE_TURNSTILE_SITE_KEY", "")
    const { unmount } = render(<LegalPage path="/privacidad" />)
    expect(screen.queryByText(/Turnstile/)).toBeNull()
    expect(screen.queryByText(/Cloudflare/)).toBeNull()
    unmount()
    vi.stubEnv("VITE_TURNSTILE_SITE_KEY", "public-site-key")
    render(<LegalPage path="/privacidad" />)
    expect(screen.getByText(/Turnstile analiza/)).toBeInTheDocument()
    expect(screen.getByText("Cloudflare, Inc.: verificación antispam.")).toBeInTheDocument()
  })

  it("shows the LSSI identification data in the aviso legal", () => {
    render(<LegalPage path="/aviso-legal" />)
    expect(screen.getByRole("heading", { level: 1, name: "Aviso legal" })).toBeInTheDocument()
    expect(screen.getByText(`NIF: ${legal.nif}`)).toBeInTheDocument()
    expect(within(screen.getByRole("main")).getByText(new RegExp(siteInfo.colegiado))).toBeInTheDocument()
    expect(document.title).toBe(`Aviso legal | ${siteInfo.brandName}`)
  })

  it("explains rights, retention and the AEPD in the privacy policy", () => {
    render(<LegalPage path="/privacidad" />)
    expect(screen.getByRole("heading", { level: 2, name: "Tus derechos" })).toBeInTheDocument()
    expect(screen.getByText(new RegExp(legal.retencionContacto))).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "aepd.es" })).toHaveAttribute("rel", "noreferrer")
  })

  it("links back to the home page", () => {
    render(<LegalPage path="/privacidad" />)
    expect(screen.getByRole("link", { name: /Volver al inicio/ })).toHaveAttribute("href", "/")
  })
})
