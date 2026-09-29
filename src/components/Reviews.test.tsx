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

  it("uses Spanish for the section label", () => {
    render(<Reviews />)
    expect(screen.getByText("Reseñas")).toBeInTheDocument()
  })

  it("keeps the visual marquee copy hidden from assistive technology", () => {
    render(<Reviews />)
    for (const review of reviews) {
      const authorLabels = screen.getAllByText(review.author)
      expect(authorLabels).toHaveLength(2)
      expect(authorLabels[0].closest("[aria-hidden='true']")).toBeNull()
      expect(authorLabels[1].closest("[aria-hidden='true']")).not.toBeNull()
    }
    expect(document.querySelector('[data-role="marquee-copy"]')).toHaveAttribute("aria-hidden", "true")
  })

  it("links to the Doctoralia profile", () => {
    render(<Reviews />)
    const link = screen.getByRole("link", { name: "Ver todas las reseñas en Doctoralia" })
    expect(link).toHaveAttribute("href", siteInfo.doctoralia)
    expect(link).toHaveAttribute("target", "_blank")
  })

  it("provides a keyboard-accessible control to pause and resume the moving reviews", async () => {
    const user = userEvent.setup()
    render(<Reviews />)
    const track = document.querySelector(".animate-marquee") as HTMLElement
    const button = screen.getByRole("button", { name: "Pausar reseñas" })

    await user.click(button)
    expect(button).toHaveAttribute("aria-pressed", "true")
    expect(track.style.animationPlayState).toBe("paused")

    await user.click(screen.getByRole("button", { name: "Reanudar reseñas" }))
    expect(screen.getByRole("button", { name: "Pausar reseñas" })).toHaveAttribute("aria-pressed", "false")
    expect(track.style.animationPlayState).toBe("running")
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
