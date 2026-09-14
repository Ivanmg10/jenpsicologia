import { render, screen, within } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { cuotas, cuotasIntro } from "../data/site"
import Cuotas from "./Cuotas"

describe("Cuotas", () => {
  it("renders the section intro", () => {
    render(<Cuotas />)
    expect(screen.getByText(cuotasIntro)).toBeInTheDocument()
  })

  it("renders every plan with its own title, price and duration", () => {
    render(<Cuotas />)
    for (const item of cuotas) {
      const title = screen.getByText(item.title)
      // the h3 title's nearest ancestor div is the card itself
      const card = title.closest("div")!
      const scoped = within(card)
      expect(scoped.getByText(item.price)).toBeInTheDocument()
      expect(scoped.getByText(`/ ${item.duration}`)).toBeInTheDocument()
      expect(scoped.getByText(item.description)).toBeInTheDocument()
    }
  })

  it("shows the 'En Murcia' badge only on the highlighted plan", () => {
    render(<Cuotas />)
    const highlighted = cuotas.filter((c) => c.highlighted)
    const badges = screen.getAllByText("En Murcia")
    expect(badges).toHaveLength(highlighted.length)
  })
})
