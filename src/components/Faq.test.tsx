import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"
import { faq } from "../data/site"
import Faq from "./Faq"

describe("Faq", () => {
  it("renders every question, collapsed by default", () => {
    render(<Faq />)
    for (const item of faq) {
      const question = screen.getByText(item.question)
      expect(question).toBeInTheDocument()
      const details = question.closest("details")!
      expect(details.open).toBe(false)
    }
  })

  it("expands a question when clicked, independently of the others", async () => {
    const user = userEvent.setup()
    render(<Faq />)

    const firstQuestion = screen.getByText(faq[0].question)
    await user.click(firstQuestion)

    expect(firstQuestion.closest("details")!.open).toBe(true)
    for (const item of faq.slice(1)) {
      expect(screen.getByText(item.question).closest("details")!.open).toBe(false)
    }
  })

  it("shows an answer inside each item", () => {
    render(<Faq />)
    const uniqueAnswers = [...new Set(faq.map((item) => item.answer))]
    for (const answer of uniqueAnswers) {
      const count = faq.filter((item) => item.answer === answer).length
      expect(screen.getAllByText(answer)).toHaveLength(count)
    }
  })
})
