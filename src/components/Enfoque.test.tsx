import { fireEvent, render, screen, within } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { enfoque } from "../data/site"
import Enfoque from "./Enfoque"

describe("Enfoque", () => {
  it("does not render the old section intro", () => {
    render(<Enfoque />)
    expect(screen.queryByText(/en qué ramas estoy especializada/)).not.toBeInTheDocument()
  })

  it("renders every enfoque entry with its title and description", () => {
    render(<Enfoque />)
    for (const item of enfoque) {
      expect(screen.getByText(item.title)).toBeInTheDocument()
      expect(screen.getByText(item.description)).toBeInTheDocument()
    }
  })

  it("unfolds an entry's description on mobile when its title is tapped", () => {
    render(<Enfoque />)
    const toggle = screen.getByRole("button", { name: enfoque[0].title })
    expect(toggle).toHaveAttribute("aria-expanded", "false")
    expect(toggle).toHaveClass("min-h-11")
    const panel = document.getElementById(toggle.getAttribute("aria-controls")!)!
    expect(panel).toHaveAttribute("aria-hidden", "true")
    expect(panel).toHaveClass("transition-[grid-template-rows]")

    fireEvent.click(toggle)

    expect(toggle).toHaveAttribute("aria-expanded", "true")
    expect(panel).toHaveAttribute("aria-hidden", "false")
  })

  it("lists each topic once and uses static headings and descriptions on desktop", () => {
    vi.stubGlobal("matchMedia", () => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))
    try {
      render(<Enfoque />)
      const list = within(screen.getByRole("list"))
      expect(list.getAllByRole("listitem")).toHaveLength(enfoque.length)
      for (const item of enfoque) {
        expect(list.getByRole("heading", { name: item.title, level: 3 })).toBeVisible()
        expect(list.getByText(item.description)).toBeVisible()
        expect(list.queryByRole("button", { name: item.title })).not.toBeInTheDocument()
        expect(screen.getAllByText(item.title)).toHaveLength(1)
      }
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
