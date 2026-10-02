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

  it("lets each description span the whole card width on mobile", () => {
    render(<Proceso />)
    // el colspan tiene que caer en el panel desplegable, que es el elemento que
    // se coloca dentro de la card; en el <p> de dentro no posiciona nada y el
    // texto se queda encajonado en la columna del número
    const panel = screen.getByText(proceso[0].description).closest("[data-expanded]")
    expect(panel).toHaveClass("col-span-2")
  })
})
