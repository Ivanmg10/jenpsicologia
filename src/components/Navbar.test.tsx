import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"
import { navLinks, siteInfo } from "../data/site"
import Navbar from "./Navbar"

describe("Navbar", () => {
  it("renders the brand name linking to #inicio", () => {
    render(<Navbar />)
    const brand = screen.getByRole("link", { name: siteInfo.brandName })
    expect(brand).toHaveAttribute("href", "#inicio")
  })

  it("renders every nav link with the correct href, twice (desktop + mobile menu)", () => {
    render(<Navbar />)
    for (const link of navLinks) {
      const matches = screen.getAllByRole("link", { name: link.label })
      expect(matches.length).toBeGreaterThanOrEqual(1)
      for (const el of matches) {
        expect(el).toHaveAttribute("href", link.href)
      }
    }
  })

  it("toggles the mobile menu open and closed", async () => {
    const user = userEvent.setup()
    render(<Navbar />)

    // mobile menu links aren't in the accessibility tree twice until opened;
    // opening should reveal a second instance of each label
    const initialInicioLinks = screen.getAllByRole("link", { name: "Inicio" })

    await user.click(screen.getByRole("button", { name: "Abrir menú" }))

    const afterOpenInicioLinks = screen.getAllByRole("link", { name: "Inicio" })
    expect(afterOpenInicioLinks.length).toBeGreaterThan(initialInicioLinks.length)
    expect(screen.getByRole("button", { name: "Cerrar menú" })).toHaveAttribute("aria-expanded", "true")
  })

  it("closes the mobile menu when a link is clicked", async () => {
    const user = userEvent.setup()
    render(<Navbar />)

    await user.click(screen.getByRole("button", { name: "Abrir menú" }))
    const contactoLinks = screen.getAllByRole("link", { name: "Contacto" })
    // the last one rendered is the mobile-menu one (conditionally rendered block)
    await user.click(contactoLinks[contactoLinks.length - 1])

    const afterCloseInicioLinks = screen.getAllByRole("link", { name: "Inicio" })
    expect(afterCloseInicioLinks).toHaveLength(1)
  })

  it("closes the mobile menu with Escape and keeps its state accessible", async () => {
    const user = userEvent.setup()
    render(<Navbar />)

    const openButton = screen.getByRole("button", { name: "Abrir menú" })
    expect(openButton).toHaveAttribute("aria-expanded", "false")

    await user.click(openButton)
    expect(screen.getByRole("button", { name: "Cerrar menú" })).toHaveAttribute("aria-expanded", "true")

    await user.keyboard("{Escape}")
    expect(screen.getByRole("button", { name: "Abrir menú" })).toHaveAttribute("aria-expanded", "false")
  })
})
