import { render, screen, within } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { cuotas, cuotasIntro, siteInfo } from "../data/site"
import Cuotas from "./Cuotas"

describe("Cuotas", () => {
  it("renders the section intro", () => {
    render(<Cuotas />)
    expect(screen.getByText(cuotasIntro)).toBeInTheDocument()
  })

  it("states the shared price once and lists every modality", () => {
    render(<Cuotas />)
    const [first] = cuotas
    expect(screen.getAllByText(first.price)).toHaveLength(1)
    expect(screen.getByText(`/ ${first.duration} por sesión`)).toBeInTheDocument()
    for (const item of cuotas) {
      const heading = screen.getByRole("heading", { level: 3, name: item.title })
      const row = within(heading.closest("li")!)
      expect(row.getByText(item.description)).toBeInTheDocument()
      expect(row.getByRole("link", { name: "Reservar " + item.title.toLowerCase() })).toHaveAttribute("href", "#contacto")
    }
  })

  it("links the in-person address to the map", () => {
    render(<Cuotas />)
    const presencial = cuotas.find((item) => item.mode === "presencial")!
    expect(screen.getByRole("link", { name: presencial.description })).toHaveAttribute("href", siteInfo.mapsUrl)
  })
})
