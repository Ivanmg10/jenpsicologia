import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { paraMi } from "../data/site"
import ParaMi from "./ParaMi"

describe("ParaMi", () => {
  it("uses the question as the heading and keeps the rest of the copy", () => {
    render(<ParaMi />)
    expect(screen.getByRole("heading", { level: 3, name: paraMi.eyebrow })).toBeInTheDocument()
    expect(screen.getByText(paraMi.heading)).toBeInTheDocument()
    expect(screen.getByText(paraMi.description)).toBeInTheDocument()
  })

  it("lists every specialization exactly once, with no toggle to hide them", () => {
    render(<ParaMi />)
    const items = screen.getAllByRole("listitem").map((li) => li.textContent)
    expect(items).toEqual(paraMi.tags)
    expect(screen.queryByRole("button")).not.toBeInTheDocument()
  })
})
