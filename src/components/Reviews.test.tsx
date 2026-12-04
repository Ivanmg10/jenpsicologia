import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { doctoraliaStats, reviews } from "../data/site"
import Reviews from "./Reviews"

const rating = doctoraliaStats.average.toFixed(1).replace(".", ",")

describe("Reviews", () => {
  it("shows the Doctoralia stats once, with a Spanish decimal comma", () => {
    render(<Reviews />)
    expect(screen.getByText(`${doctoraliaStats.count} reseñas · ${rating} en Doctoralia`)).toBeInTheDocument()
  })

  it("renders every review exactly once, the first one as the featured quote", () => {
    render(<Reviews />)
    for (const review of reviews) {
      expect(screen.getAllByText(`«${review.quote}»`)).toHaveLength(1)
      expect(screen.getAllByText(review.author)).toHaveLength(1)
    }
    const featured = screen.getByText(`«${reviews[0].quote}»`).closest("figure")!
    expect(featured.closest("li")).toBeNull()
  })

  it("does not move on its own (no marquee, no pause control needed)", () => {
    render(<Reviews />)
    expect(document.querySelector(".animate-marquee")).toBeNull()
    expect(screen.queryByRole("button")).not.toBeInTheDocument()
  })

  it("does not add a separate link to all Doctoralia reviews", () => {
    render(<Reviews />)
    expect(screen.queryByRole("link", { name: "Ver todas las reseñas en Doctoralia" })).not.toBeInTheDocument()
  })
})
