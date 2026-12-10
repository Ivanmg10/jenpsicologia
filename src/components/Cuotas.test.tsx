import { render, screen, within } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { cuotas, cuotasIntro, siteInfo } from "../data/site"
import Cuotas from "./Cuotas"

describe("Cuotas", () => {
  it("renders the section intro", () => {
    render(<Cuotas />)
    expect(screen.getByText(cuotasIntro)).toBeInTheDocument()
  })

  it("places the shared price beside the modality list", () => {
    render(<Cuotas />)
    const [first] = cuotas
    const heading = screen.getByRole("heading", { level: 2, name: "Valor de las sesiones" })
    const intro = within(heading.parentElement!)
    expect(intro.getByText(first.price)).toBeInTheDocument()
    expect(intro.getByText(`/ ${first.duration} por sesión`)).toBeInTheDocument()
    expect(screen.getAllByText(first.price)).toHaveLength(1)
  })

  it("lists each modality with its description and booking link", () => {
    render(<Cuotas />)
    expect(screen.getAllByRole("listitem")).toHaveLength(cuotas.length)
    for (const item of cuotas) {
      const heading = screen.getByRole("heading", { level: 3, name: item.title })
      const card = within(heading.closest("li")!)
      expect(card.getByText(item.description)).toBeInTheDocument()
      expect(card.getByRole("link", { name: "Reservar " + item.title.toLowerCase() })).toHaveAttribute("href", "#contacto")
    }
  })

  it("places different prices inside their respective cards", async () => {
    const [online, presencial] = cuotas
    const plans = [online, { ...presencial, price: "70€" }]
    vi.resetModules()
    vi.doMock("../data/site", () => ({ cuotas: plans, cuotasIntro, siteInfo }))

    try {
      const { default: CuotasWithDifferentPrices } = await import("./Cuotas")
      render(<CuotasWithDifferentPrices />)

      for (const item of plans) {
        const heading = screen.getByRole("heading", { level: 3, name: item.title })
        const card = within(heading.closest("li")!)
        expect(card.getByText(item.price)).toBeInTheDocument()
        expect(card.getByText(`/ ${item.duration} por sesión`)).toBeInTheDocument()
        expect(screen.getAllByText(item.price)).toHaveLength(1)
      }
    } finally {
      vi.doUnmock("../data/site")
      vi.resetModules()
    }
  })

  it("links the in-person address to the map", () => {
    render(<Cuotas />)
    const presencial = cuotas.find((item) => item.mode === "presencial")!
    expect(screen.getByRole("link", { name: presencial.description })).toHaveAttribute("href", siteInfo.mapsUrl)
  })
})
