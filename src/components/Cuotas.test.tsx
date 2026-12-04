import { render, screen } from "@testing-library/react"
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
    // el precio se pinta con espacio fino; el normalizador lo lee como espacio
    expect(screen.getAllByText(first.price)).toHaveLength(1)
    expect(screen.getByText(`/ ${first.duration} por sesión`)).toBeInTheDocument()
    for (const item of cuotas) {
      expect(screen.getByRole("heading", { level: 3, name: item.title })).toBeInTheDocument()
      expect(screen.getByText(item.description)).toBeInTheDocument()
    }
  })

  it("links the in-person address to the map", () => {
    render(<Cuotas />)
    const presencial = cuotas.find((item) => item.mode === "presencial")!
    expect(screen.getByRole("link", { name: presencial.description })).toHaveAttribute("href", siteInfo.mapsUrl)
  })
})
