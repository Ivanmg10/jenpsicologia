import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { bio, highlights, siteInfo } from "../data/site"
import Hero from "./Hero"

describe("Hero", () => {
  it("renders the professional title and bio intro", () => {
    render(<Hero />)
    expect(screen.getByText(siteInfo.title)).toBeInTheDocument()
    expect(screen.getByText(bio.intro)).toBeInTheDocument()
    expect(screen.getByText(bio.story)).toBeInTheDocument()
  })

  it("renders the tagline as the main heading", () => {
    render(<Hero />)
    expect(screen.getByRole("heading", { level: 1, name: siteInfo.tagline })).toBeInTheDocument()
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
    expect(img).toHaveAttribute("fetchpriority", "high")
    expect(img).toHaveAttribute("width", "720")
    expect(img).toHaveAttribute("height", "1280")
  })
})
