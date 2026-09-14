import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { enfoque, enfoqueIntro } from "../data/site"
import Enfoque from "./Enfoque"

describe("Enfoque", () => {
  it("renders the section intro", () => {
    render(<Enfoque />)
    expect(screen.getByText(enfoqueIntro)).toBeInTheDocument()
  })

  it("renders every enfoque card with its title and description", () => {
    render(<Enfoque />)
    for (const item of enfoque) {
      expect(screen.getByText(item.title)).toBeInTheDocument()
      expect(screen.getByText(item.description)).toBeInTheDocument()
    }
  })

  it("has exactly the number of cards defined in the data", () => {
    render(<Enfoque />)
    for (const item of enfoque) {
      expect(screen.getAllByText(item.title)).toHaveLength(1)
    }
  })
})
