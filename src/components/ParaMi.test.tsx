import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { paraMi } from "../data/site"
import ParaMi from "./ParaMi"

describe("ParaMi", () => {
  it("renders the eyebrow, heading and description", () => {
    render(<ParaMi />)
    expect(screen.getByText(paraMi.eyebrow)).toBeInTheDocument()
    expect(screen.getByText(paraMi.heading)).toBeInTheDocument()
    expect(screen.getByText(paraMi.description)).toBeInTheDocument()
  })

  it("renders every tag exactly once", () => {
    render(<ParaMi />)
    for (const tag of paraMi.tags) {
      expect(screen.getAllByText(tag)).toHaveLength(1)
    }
  })
})
