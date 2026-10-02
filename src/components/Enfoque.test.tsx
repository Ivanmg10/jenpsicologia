import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { enfoque, enfoqueIntro } from "../data/site"
import Enfoque from "./Enfoque"

describe("Enfoque", () => {
  it("renders the section intro", () => {
    render(<Enfoque />)
    expect(screen.getByText(enfoqueIntro)).toBeInTheDocument()
  })

  it("renders every enfoque card with its title and description", () => {
    render(<Enfoque />)
    for (const item of enfoque) {
      expect(screen.getByText(item.title)).toBeInTheDocument()
      expect(screen.getByText(item.description)).toBeInTheDocument()
    }
  })

  it("unfolds a card's description when its title is tapped", () => {
    render(<Enfoque />)
    const toggle = screen.getByRole("button", { name: enfoque[0].title })
    expect(toggle).toHaveAttribute("aria-expanded", "false")
    const panel = document.getElementById(toggle.getAttribute("aria-controls")!)!
    expect(panel).toHaveAttribute("aria-hidden", "true")
    expect(panel).toHaveClass("transition-[grid-template-rows]")

    fireEvent.click(toggle)

    expect(toggle).toHaveAttribute("aria-expanded", "true")
    expect(panel).toHaveAttribute("aria-hidden", "false")
  })

  it("has exactly the number of cards defined in the data", () => {
    render(<Enfoque />)
    for (const item of enfoque) {
      expect(screen.getAllByText(item.title)).toHaveLength(1)
    }
  })
})
