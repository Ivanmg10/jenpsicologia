import { render, screen, within } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { doctoraliaStats, reviews } from "../data/site"
import Reviews from "./Reviews"

describe("Reviews", () => {
  it("shows the Doctoralia stats", () => {
    render(<Reviews />)
    expect(
      screen.getByText(`${doctoraliaStats.count} reseñas · ${doctoraliaStats.average.toFixed(1)} en Doctoralia`),
    ).toBeInTheDocument()
  })

  it("uses Spanish for the section heading", () => {
    render(<Reviews />)
    expect(screen.getByRole("heading", { name: "Lo que dicen mis pacientes" })).toBeInTheDocument()
  })

  it("renders each remaining review exactly once in an accessible list", () => {
    render(<Reviews />)
    const list = screen.getByRole("list")
    expect(within(list).getAllByRole("listitem")).toHaveLength(reviews.length - 1)
    for (const review of reviews.slice(1)) {
      const quote = within(list).getByText(`«${review.quote}»`)
      expect(quote.closest("[aria-hidden='true']")).toBeNull()
      expect(screen.getAllByText(`«${review.quote}»`)).toHaveLength(1)
    }
  })

  it("features the most recent review once, outside the review list", () => {
    render(<Reviews />)
    const quote = screen.getByText(`«${reviews[0].quote}»`)
    expect(quote.closest("figure")).not.toBeNull()
    expect(quote.closest("ul")).toBeNull()
    expect(screen.getAllByText(reviews[0].author)).toHaveLength(1)
  })

  it("does not add a separate link to all Doctoralia reviews", () => {
    render(<Reviews />)
    expect(screen.queryByRole("link", { name: "Ver todas las reseñas en Doctoralia" })).not.toBeInTheDocument()
  })

  it("shows a single set of decorative SVG stars and has no autoplay controls", () => {
    const { container } = render(<Reviews />)
    const stars = [...container.querySelectorAll("svg")]
    expect(stars).toHaveLength(5)
    for (const star of stars) {
      expect(star).toHaveAttribute("aria-hidden", "true")
      expect(star).toHaveAttribute("focusable", "false")
    }
    expect(screen.queryByRole("button")).not.toBeInTheDocument()
    expect(container.querySelector(".animate-marquee")).toBeNull()
  })

  it("makes the horizontally scrollable review list keyboard focusable on mobile", () => {
    vi.stubGlobal("matchMedia", () => ({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))
    try {
      render(<Reviews />)
      expect(screen.getByRole("list", { name: /Más reseñas/ })).toHaveAttribute("tabindex", "0")
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
