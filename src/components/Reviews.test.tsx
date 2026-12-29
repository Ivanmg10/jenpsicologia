import userEvent from "@testing-library/user-event"
import { render, screen, within } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { doctoraliaStats, reviews } from "../data/site"
import { MOBILE_QUERY } from "../hooks/useMediaQuery"
import Reviews from "./Reviews"

describe("Reviews", () => {
  afterEach(() => vi.unstubAllGlobals())

  it("shows the Spanish heading and the Doctoralia rating once with a decimal comma", () => {
    render(<Reviews />)
    expect(screen.getByRole("heading", { name: "Lo que dicen mis pacientes" })).toBeInTheDocument()
    const average = doctoraliaStats.average.toFixed(1)
    expect(
      screen.getAllByText(`${doctoraliaStats.count} reseñas · ${average.replace(".", ",")} en Doctoralia`),
    ).toHaveLength(1)
    expect(screen.queryByText(`${average} en Doctoralia`, { exact: false })).not.toBeInTheDocument()
  })

  it.each([
    { viewport: "desktop fallback", columnCount: 3, matchMedia: undefined },
    {
      viewport: "mobile",
      columnCount: 2,
      matchMedia: (query: string) => ({
        matches: query === MOBILE_QUERY,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }),
    },
  ])("alternates reviews between $columnCount columns on $viewport", ({ columnCount, matchMedia }) => {
    vi.stubGlobal("matchMedia", matchMedia)
    render(<Reviews />)
    const columns = screen.getAllByRole("region", { name: /columna de reseñas/i })
    expect(columns).toHaveLength(columnCount)

    for (const [index, review] of reviews.entries()) {
      const quotes = screen.getAllByText(`«${review.quote}»`)
      expect(quotes).toHaveLength(2)
      const originals = quotes.filter((quote) => !quote.closest("[aria-hidden='true']"))
      expect(originals).toHaveLength(1)
      expect(columns[index % columnCount]).toContainElement(originals[0])

      for (const quote of quotes) {
        const card = within(quote.closest("figure")!)
        expect(card.getByText(review.author)).toBeInTheDocument()
        expect(card.getByText(review.date)).toBeInTheDocument()
      }
    }
  })

  it("pauses and resumes the columns", async () => {
    const user = userEvent.setup()
    render(<Reviews />)
    const boton = screen.getByRole("button", { name: "Parar movimiento" })
    await user.click(boton)
    expect(boton).toHaveAttribute("aria-pressed", "true")
    expect(boton).toHaveTextContent("Reanudar movimiento")
    await user.click(boton)
    expect(boton).toHaveAttribute("aria-pressed", "false")
  })

  it("does not add a separate link to all Doctoralia reviews", () => {
    render(<Reviews />)
    expect(screen.queryByRole("link", { name: "Ver todas las reseñas en Doctoralia" })).not.toBeInTheDocument()
  })
})
