import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"
import { doctoraliaStats, reviews } from "../data/site"
import Reviews from "./Reviews"

describe("Reviews", () => {
  it("shows the Spanish heading and the Doctoralia rating once with a decimal comma", () => {
    render(<Reviews />)
    expect(screen.getByRole("heading", { name: "Lo que dicen mis pacientes" })).toBeInTheDocument()
    const average = doctoraliaStats.average.toFixed(1)
    expect(
      screen.getAllByText(`${doctoraliaStats.count} reseñas · ${average.replace(".", ",")} en Doctoralia`),
    ).toHaveLength(1)
    expect(screen.queryByText(`${average} en Doctoralia`, { exact: false })).not.toBeInTheDocument()
  })

  it("alternates reviews between columns and hides each duplicate from assistive technology", () => {
    render(<Reviews />)
    const columns = screen.getAllByRole("region", { name: /columna de reseñas/i })
    expect(columns).toHaveLength(2)

    for (const [index, review] of reviews.entries()) {
      const quotes = screen.getAllByText(`«${review.quote}»`)
      expect(quotes).toHaveLength(2)
      const [original, copy] = within(columns[index % 2]).getAllByText(`«${review.quote}»`)
      expect(original.closest("[aria-hidden='true']")).toBeNull()
      expect(copy.closest("[aria-hidden='true']")).not.toBeNull()

      for (const quote of quotes) {
        const card = within(quote.closest("figure")!)
        expect(card.getByText(review.author)).toBeInTheDocument()
        expect(card.getByText(review.date)).toBeInTheDocument()
      }
    }
  })

  it("pauses and resumes both columns using a keyboard-accessible toggle", async () => {
    const user = userEvent.setup()
    render(<Reviews />)
    const tracks = screen.getAllByRole("region", { name: /columna de reseñas/i })
      .map((column) => column.querySelector<HTMLElement>(".reviews-track")!)
    const button = screen.getByRole("button", { name: "Pausar reseñas" })
    expect(button).toHaveAttribute("aria-pressed", "false")

    await user.tab()
    expect(button).toHaveFocus()
    await user.keyboard(" ")
    expect(screen.getByRole("button", { name: "Reanudar reseñas" })).toHaveAttribute("aria-pressed", "true")
    for (const track of tracks) expect(track.style.animationPlayState).toBe("paused")

    await user.keyboard(" ")
    expect(screen.getByRole("button", { name: "Pausar reseñas" })).toHaveAttribute("aria-pressed", "false")
    for (const track of tracks) expect(track.style.animationPlayState).toBe("")
  })

  it("does not add a separate link to all Doctoralia reviews", () => {
    render(<Reviews />)
    expect(screen.queryByRole("link", { name: "Ver todas las reseñas en Doctoralia" })).not.toBeInTheDocument()
  })
})
