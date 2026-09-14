import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"
import { doctoraliaStats, reviews, siteInfo } from "../data/site"
import Reviews from "./Reviews"

describe("Reviews", () => {
  it("shows the Doctoralia stats", () => {
    render(<Reviews />)
    expect(
      screen.getByText(`${doctoraliaStats.count} reseñas · ${doctoraliaStats.average.toFixed(1)} en Doctoralia`),
    ).toBeInTheDocument()
  })

  it("renders each review twice (duplicated for the seamless marquee loop)", () => {
    render(<Reviews />)
    for (const review of reviews) {
      expect(screen.getAllByText(review.author)).toHaveLength(2)
    }
  })

  it("links to the Doctoralia profile", () => {
    render(<Reviews />)
    const link = screen.getByRole("link", { name: "Ver todas las reseñas en Doctoralia" })
    expect(link).toHaveAttribute("href", siteInfo.doctoralia)
    expect(link).toHaveAttribute("target", "_blank")
  })

  it("pauses the marquee only while a specific card is hovered", async () => {
    const user = userEvent.setup()
    render(<Reviews />)

    const track = document.querySelector(".animate-marquee") as HTMLElement
    expect(track.style.animationPlayState).toBe("running")

    const [firstAuthorLabel] = screen.getAllByText(reviews[0].author)
    const card = firstAuthorLabel.closest("div")!

    await user.hover(card)
    expect(track.style.animationPlayState).toBe("paused")

    await user.unhover(card)
    expect(track.style.animationPlayState).toBe("running")
  })
})
