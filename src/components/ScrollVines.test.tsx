import { render } from "@testing-library/react"
import { act } from "react"
import { describe, expect, it } from "vitest"
import ScrollVines from "./ScrollVines"

function setScrollEnv({
  scrollHeight,
  innerHeight,
  scrollY,
}: {
  scrollHeight: number
  innerHeight: number
  scrollY: number
}) {
  Object.defineProperty(document.documentElement, "scrollHeight", {
    value: scrollHeight,
    configurable: true,
  })
  Object.defineProperty(window, "innerHeight", { value: innerHeight, configurable: true })
  Object.defineProperty(window, "scrollY", { value: scrollY, configurable: true })
}

describe("ScrollVines", () => {
  it("renders a left and right vine, hidden below ~1700px, and out of the tab order", () => {
    setScrollEnv({ scrollHeight: 3000, innerHeight: 800, scrollY: 0 })
    const { container } = render(<ScrollVines />)

    const wrapper = container.firstElementChild as HTMLElement
    expect(wrapper.className).toContain("hidden")
    expect(wrapper.className).toContain("min-[1700px]:block")
    expect(wrapper).toHaveAttribute("aria-hidden", "true")
    expect(container.querySelectorAll("svg")).toHaveLength(2)
  })

  it("draws the stems further as the user scrolls down", () => {
    setScrollEnv({ scrollHeight: 3000, innerHeight: 800, scrollY: 0 })
    const { container } = render(<ScrollVines />)
    // branch paths are also direct <path> children of <svg>, so the main
    // stem is identified by its data-role instead of just its position.
    const stems = container.querySelectorAll('svg > path[data-role="main-stem"]')
    expect(stems).toHaveLength(2)
    for (const stem of stems) {
      expect((stem as SVGPathElement).style.strokeDashoffset).toBe("1")
    }

    act(() => {
      setScrollEnv({ scrollHeight: 3000, innerHeight: 800, scrollY: 1100 })
      window.dispatchEvent(new Event("scroll"))
    })

    for (const stem of stems) {
      expect((stem as SVGPathElement).style.strokeDashoffset).toBe("0.5")
    }
  })

  it("keeps leaves and the flower hidden until scroll passes their growth threshold", () => {
    setScrollEnv({ scrollHeight: 3000, innerHeight: 800, scrollY: 0 })
    const { container } = render(<ScrollVines />)
    // the animated leaf/flower groups are the only <g> elements with an
    // inline style (position-only groups just carry the SVG transform attribute)
    const sprouts = container.querySelectorAll("svg g[style]")
    expect(sprouts.length).toBeGreaterThan(0)
    for (const sprout of sprouts) {
      expect((sprout as SVGGElement).style.opacity).toBe("0")
    }

    act(() => {
      // scroll to the very bottom so every leaf/flower threshold is passed
      setScrollEnv({ scrollHeight: 3000, innerHeight: 800, scrollY: 2200 })
      window.dispatchEvent(new Event("scroll"))
    })

    for (const sprout of sprouts) {
      expect((sprout as SVGGElement).style.opacity).toBe("1")
    }
  })
})
