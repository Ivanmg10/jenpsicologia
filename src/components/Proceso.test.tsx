import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { proceso, procesoIntro } from "../data/site"
import Proceso from "./Proceso"

describe("Proceso", () => {
  it("renders the section intro", () => {
    render(<Proceso />)
    expect(screen.getByText(procesoIntro)).toBeInTheDocument()
  })

  it("renders every phase with its title and description", () => {
    render(<Proceso />)
    for (const item of proceso) {
      expect(screen.getByText(item.title)).toBeInTheDocument()
      expect(screen.getByText(item.description)).toBeInTheDocument()
    }
  })

  it("renders the phases as an ordered list (Evaluación, Tratamiento, Seguimiento)", () => {
    render(<Proceso />)
    const list = screen.getByRole("list")
    expect(list.tagName).toBe("OL")
    const titles = screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)
    expect(titles).toEqual(proceso.map((item) => item.title))
  })

  it("keeps the session rhythm illustration out of the accessibility tree", () => {
    render(<Proceso />)
    const dots = document.querySelectorAll(".session-dot")
    expect(dots.length).toBeGreaterThan(proceso.length)
    for (const dot of dots) {
      expect(dot.closest("[aria-hidden='true']")).not.toBeNull()
    }
  })
})
