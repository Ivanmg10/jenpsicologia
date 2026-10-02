import { render, screen } from "@testing-library/react"
import { act } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { bio, highlights, siteInfo } from "../data/site"
import Hero from "./Hero"

describe("Hero", () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("renders the professional title and bio intro", () => {
    render(<Hero />)
    expect(screen.getByText(siteInfo.title)).toBeInTheDocument()
    expect(screen.getByText(bio.intro)).toBeInTheDocument()
    expect(screen.getByText(bio.story)).toBeInTheDocument()
  })

  it("exposes the full tagline via aria-label even before typing finishes", () => {
    render(<Hero />)
    expect(screen.getByLabelText(siteInfo.tagline)).toBeInTheDocument()
  })

  it("types the tagline out over time", () => {
    render(<Hero />)
    const heading = screen.getByLabelText(siteInfo.tagline)

    expect(heading.textContent).toBe("")

    act(() => {
      vi.advanceTimersByTime(35 * siteInfo.tagline.length)
    })

    expect(heading.textContent).toBe(siteInfo.tagline)
  })

  it("renders every trust highlight", () => {
    render(<Hero />)
    for (const item of highlights) {
      expect(screen.getByText(item.label)).toBeInTheDocument()
    }
  })

  it("links the CTA button to the contact section", () => {
    render(<Hero />)
    const cta = screen.getByRole("link", { name: "Agendar una consulta" })
    expect(cta).toHaveAttribute("href", "#contacto")
  })

  it("renders the portrait photo with a descriptive alt text", () => {
    render(<Hero />)
    const img = screen.getByRole("img", {
      name: `${siteInfo.fullName}, ${siteInfo.title.toLowerCase()} en Murcia`,
    })
    expect(img).toBeInTheDocument()
  })
})
