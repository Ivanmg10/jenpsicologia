import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { paraMi } from "../data/site"
import ParaMi from "./ParaMi"

describe("ParaMi", () => {
  it("renders the eyebrow, heading and description", () => {
    render(<ParaMi />)
    expect(screen.getByText(paraMi.eyebrow)).toBeInTheDocument()
    expect(screen.getByText(paraMi.heading)).toBeInTheDocument()
    expect(screen.getByText(paraMi.description)).toBeInTheDocument()
  })

  it("renders every tag exactly once", () => {
    render(<ParaMi />)
    for (const tag of paraMi.tags) {
      expect(screen.getAllByText(tag)).toHaveLength(1)
    }
  })

  it("shows a few tags on mobile and reveals the rest on request", async () => {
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
      render(<ParaMi />)
      const toggle = screen.getByRole("button", { name: "Ver más" })
      const hiddenTags = document.getElementById("para-mi-extra-tags")!

      expect(toggle).toHaveAttribute("aria-expanded", "false")
      expect(hiddenTags).toHaveAttribute("aria-hidden", "true")
      expect(paraMi.tags.slice(0, 4).every((tag) => screen.getByText(tag))).toBe(true)

      await user.click(toggle)
      expect(screen.getByRole("button", { name: "Ver menos" })).toHaveAttribute("aria-expanded", "true")
      expect(hiddenTags).toHaveAttribute("aria-hidden", "false")

      await user.click(screen.getByRole("button", { name: "Ver menos" }))
      expect(screen.getByRole("button", { name: "Ver más" })).toHaveAttribute("aria-expanded", "false")
      expect(hiddenTags).toHaveAttribute("aria-hidden", "true")
    } finally {
      if (originalMatchMedia) {
        Object.defineProperty(window, "matchMedia", { configurable: true, value: originalMatchMedia })
      } else {
        Reflect.deleteProperty(window, "matchMedia")
      }
    }
  })
})
