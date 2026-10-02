import { render, screen, within } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { isLegalPath, legal, siteInfo } from "../data/site"
import LegalPage from "./Legal"

describe("LegalPage", () => {
  it("recognises only the legal paths", () => {
    expect(isLegalPath("/aviso-legal")).toBe(true)
    expect(isLegalPath("/privacidad")).toBe(true)
    expect(isLegalPath("/")).toBe(false)
    expect(isLegalPath("/privacidad/x")).toBe(false)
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
