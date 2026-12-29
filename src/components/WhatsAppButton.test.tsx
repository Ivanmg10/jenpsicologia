import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import WhatsAppButton from "./WhatsAppButton"

const PHONE = "+34 692 98 91 29"

describe("WhatsAppButton", () => {
  it("builds a wa.me link with only the digits, whatever the formatting", () => {
    render(<WhatsAppButton phone="(+34) 692-98-91-29" />)
    expect(screen.getByRole("link")).toHaveAttribute("href", "https://wa.me/34692989129")
  })

  it("links to the WhatsApp chat in a new tab", () => {
    render(<WhatsAppButton phone={PHONE} />)
    const link = screen.getByRole("link", { name: `Escribir por WhatsApp al ${PHONE}` })
    expect(link).toHaveAttribute("href", "https://wa.me/34692989129")
    expect(link).toHaveAttribute("target", "_blank")
    expect(link).toHaveAttribute("rel", "noreferrer")
  })

  it("shows the floating link with a decorative icon", () => {
    render(<WhatsAppButton phone={PHONE} />)
    const link = screen.getByRole("link")
    expect(link).toHaveClass("wf")
    expect(link).toHaveTextContent("WhatsApp")
    expect(link.querySelector("svg")).toHaveAttribute("aria-hidden", "true")
  })
})
