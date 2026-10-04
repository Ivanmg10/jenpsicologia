import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { proceso, procesoIntro } from "../data/site"
import Proceso from "./Proceso"

describe("Proceso", () => {
  it("renders the section intro", () => {
    render(<Proceso />)
    expect(screen.getByText(procesoIntro)).toBeInTheDocument()
  })

  it("renders every phase with its title, description and step number", () => {
    render(<Proceso />)
    proceso.forEach((item, i) => {
      expect(screen.getByText(item.title)).toBeInTheDocument()
      expect(screen.getByText(item.description)).toBeInTheDocument()
      expect(screen.getByText(String(i + 1))).toBeInTheDocument()
    })
  })

  it("renders the phases in order (Evaluación, Tratamiento, Seguimiento)", () => {
    render(<Proceso />)
    const titles = screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)
    expect(titles).toEqual(proceso.map((item) => item.title))
  })

  it("aligns each description with its title, beside the timeline", () => {
    render(<Proceso />)
    // la columna tiene que caer en el panel desplegable, que es el elemento que
    // se coloca dentro del paso; en el <p> de dentro no posiciona nada
    const panel = screen.getByText(proceso[0].description).closest("[data-expanded]")
    expect(panel).toHaveClass("col-start-2")
  })

  it("renders the phases as an ordered list", () => {
    render(<Proceso />)
    expect(screen.getAllByRole("listitem")).toHaveLength(proceso.length)
  })
})
