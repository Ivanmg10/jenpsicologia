import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { siteInfo } from "../data/site"
import Footer from "./Footer"

describe("Footer", () => {
  it("shows the current year, brand name and colegiado info", () => {
    render(<Footer />)
    const year = new Date().getFullYear().toString()
    expect(screen.getByText(new RegExp(year))).toBeInTheDocument()
    expect(screen.getByText(new RegExp(siteInfo.brandName))).toBeInTheDocument()
    expect(screen.getByText(new RegExp(siteInfo.colegiado))).toBeInTheDocument()
  })

  it("links to the Doctoralia profile in a new tab with rel=noreferrer", () => {
    render(<Footer />)
    const link = screen.getByRole("link", { name: "Doctoralia" })
    expect(link).toHaveAttribute("href", siteInfo.doctoralia)
    expect(link).toHaveAttribute("target", "_blank")
    expect(link).toHaveAttribute("rel", "noreferrer")
  })

  it("provides a control to reopen analytics preferences", () => {
    render(<Footer />)
    expect(screen.getByRole("button", { name: "Preferencias de analítica" })).toBeInTheDocument()
  })

  it("links to the aviso legal and the privacy policy", () => {
    render(<Footer />)
    expect(screen.getByRole("link", { name: "Aviso legal" })).toHaveAttribute("href", "/aviso-legal")
    expect(screen.getByRole("link", { name: "Privacidad y cookies" })).toHaveAttribute("href", "/privacidad")
  })
})
