import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"
import { faq } from "../data/site"
import Faq from "./Faq"

describe("Faq", () => {
  it("renders every question as a collapsed, closed button by default", () => {
    render(<Faq />)
    for (const item of faq) {
      const button = screen.getByRole("button", { name: item.question })
      expect(button).toHaveAttribute("aria-expanded", "false")
    }
  })

  it("expands a question when clicked, independently of the others", async () => {
    const user = userEvent.setup()
    render(<Faq />)

    const firstButton = screen.getByRole("button", { name: faq[0].question })
    await user.click(firstButton)

    expect(firstButton).toHaveAttribute("aria-expanded", "true")
    for (const item of faq.slice(1)) {
      expect(screen.getByRole("button", { name: item.question })).toHaveAttribute(
        "aria-expanded",
        "false",
      )
    }
  })

  it("allows more than one question open at the same time", async () => {
    const user = userEvent.setup()
    render(<Faq />)

    await user.click(screen.getByRole("button", { name: faq[0].question }))
    await user.click(screen.getByRole("button", { name: faq[1].question }))

    expect(screen.getByRole("button", { name: faq[0].question })).toHaveAttribute(
      "aria-expanded",
      "true",
    )
    expect(screen.getByRole("button", { name: faq[1].question })).toHaveAttribute(
      "aria-expanded",
      "true",
    )
  })

  it("collapses an open question when clicked again", async () => {
    const user = userEvent.setup()
    render(<Faq />)

    const button = screen.getByRole("button", { name: faq[0].question })
    await user.click(button)
    expect(button).toHaveAttribute("aria-expanded", "true")

    await user.click(button)
    expect(button).toHaveAttribute("aria-expanded", "false")
  })

  it("shows an answer inside each item, linked via aria-controls", () => {
    render(<Faq />)
    const uniqueAnswers = [...new Set(faq.map((item) => item.answer))]
    for (const answer of uniqueAnswers) {
      const count = faq.filter((item) => item.answer === answer).length
      expect(screen.getAllByText(answer)).toHaveLength(count)
    }

    for (const item of faq) {
      const button = screen.getByRole("button", { name: item.question })
      const panelId = button.getAttribute("aria-controls")
      expect(panelId).toBeTruthy()
      expect(document.getElementById(panelId!)).not.toBeNull()
    }
  })

  it("marks the answer panel as aria-hidden while collapsed, and not while expanded", async () => {
    const user = userEvent.setup()
    render(<Faq />)

    const button = screen.getByRole("button", { name: faq[0].question })
    const panelId = button.getAttribute("aria-controls")!
    expect(document.getElementById(panelId)).toHaveAttribute("aria-hidden", "true")

    await user.click(button)
    expect(document.getElementById(panelId)).toHaveAttribute("aria-hidden", "false")
  })
})
