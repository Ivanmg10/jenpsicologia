import { render } from "@testing-library/react"
import { act } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import indexCss from "../index.css?raw"
import ScrollVines from "./ScrollVines"
import { HEART_LEAF_PATH } from "./leafShape"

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

function mockAnimationFrame() {
  let callback: FrameRequestCallback | undefined
  window.requestAnimationFrame = (next) => {
    callback = next
    return 1
  }
  window.cancelAnimationFrame = () => {}
  return () => callback?.(0)
}

function setWideViewport(matches: boolean, reducedMotion = false) {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query === "(min-width: 1700px)" ? matches : reducedMotion,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  })
}

describe("ScrollVines", () => {
  beforeEach(() => {
    setWideViewport(true)
  })

  it("does not mount decorative SVG vines below 1700px", () => {
    setWideViewport(false)
    setScrollEnv({ scrollHeight: 3000, innerHeight: 800, scrollY: 0 })
    const { container } = render(<ScrollVines />)

    expect(container.querySelectorAll("svg")).toHaveLength(0)
  })

  it("mounts the fully grown vines without listening to scroll in reduced motion", () => {
    setWideViewport(true, true)
    setScrollEnv({ scrollHeight: 3000, innerHeight: 800, scrollY: 0 })
    const listener = vi.spyOn(window, "addEventListener")
    try {
      const { container } = render(<ScrollVines />)
      const vines = container.querySelectorAll('[data-role^="reference-vine-"]')
      expect(vines).toHaveLength(2)
      for (const vine of vines) expect(vine).toHaveAttribute("data-progress", "1")
      expect(listener.mock.calls.some(([event]) => event === "scroll")).toBe(false)
    } finally {
      listener.mockRestore()
    }
  })

  it("draws the stems further as the user scrolls down", () => {
    setScrollEnv({ scrollHeight: 3000, innerHeight: 800, scrollY: 0 })
    const flushFrame = mockAnimationFrame()
    const { container } = render(<ScrollVines />)
    const stems = container.querySelectorAll('svg > path[data-role="main-stem"]')
    const referenceVines = container.querySelectorAll('[data-role^="reference-vine-"]')
    expect(stems).toHaveLength(2)
    expect(referenceVines).toHaveLength(2)
    for (const vine of referenceVines) {
      expect(vine).toHaveAttribute("data-progress", "0")
      // nothing of the reference art is visible before the first pixel of scroll
      expect(vine).toHaveAttribute("data-front", "0%")
      expect((vine as HTMLElement).style.getPropertyValue("--vine-front")).toBe("0%")
    }
    for (const stem of stems) {
      expect((stem as SVGPathElement).style.strokeDashoffset).toBe("1")
    }

    act(() => {
      setScrollEnv({ scrollHeight: 3000, innerHeight: 800, scrollY: 1100 })
      window.dispatchEvent(new Event("scroll"))
      flushFrame()
    })

    for (const stem of stems) {
      expect((stem as SVGPathElement).style.strokeDashoffset).toBe("0.5")
    }
    for (const vine of referenceVines) {
      expect(vine).toHaveAttribute("data-progress", "0.5")
      expect(vine).toHaveAttribute("data-front", "50%")
    }
  })

  it("keeps leaves and the berries hidden until scroll passes their growth threshold", () => {
    setScrollEnv({ scrollHeight: 3000, innerHeight: 800, scrollY: 0 })
    const flushFrame = mockAnimationFrame()
    const { container } = render(<ScrollVines />)
    // the animated leaf/berry groups are the only <g> elements with an
    // inline style (position-only groups just carry the SVG transform attribute)
    const sprouts = container.querySelectorAll("svg g[style]")
    expect(sprouts.length).toBeGreaterThan(0)
    for (const sprout of sprouts) {
      expect((sprout as SVGGElement).style.opacity).toBe("0")
    }

    act(() => {
      // scroll to the very bottom so every leaf/berry threshold is passed
      setScrollEnv({ scrollHeight: 3000, innerHeight: 800, scrollY: 2200 })
      window.dispatchEvent(new Event("scroll"))
      flushFrame()
    })

    for (const sprout of sprouts) {
      expect((sprout as SVGGElement).style.opacity).toBe("1")
    }
  })

  it("marks the stems with red berries instead of flowers", () => {
    setScrollEnv({ scrollHeight: 3000, innerHeight: 800, scrollY: 0 })
    const { container } = render(<ScrollVines />)

    // four berries per side, and no petal clusters left behind: the berries are
    // HTML dots, not SVG circles, so the stretched viewBox cannot turn them
    // into ellipses
    const berries = container.querySelectorAll('[data-role="berry"]')
    expect(berries).toHaveLength(8)
    expect(container.querySelectorAll("svg circle")).toHaveLength(0)
    for (const berry of berries) {
      const element = berry as HTMLElement
      expect(element.style.backgroundColor).toBe("var(--brand-red)")
      expect(element.className).toContain("rounded-full")
      expect(element.className).toContain("aspect-square")
      // ~12% of the vine width, matching the dots in the reference art
      expect(element.style.width).toBe("12%")
      expect(element.style.opacity).toBe("0")
    }
  })

  it("draws the leaves as the flat, cut-out heart leaf of the reference art", () => {
    setScrollEnv({ scrollHeight: 3000, innerHeight: 800, scrollY: 0 })
    const { container } = render(<ScrollVines />)

    const leaves = container.querySelectorAll('svg path[fill="var(--brand-green)"]')
    expect(leaves.length).toBeGreaterThan(0)
    for (const leaf of leaves) {
      expect(leaf).toHaveAttribute("d", HEART_LEAF_PATH)
      // calados como huecos reales y sin contorno, igual que la ilustración
      expect(leaf).toHaveAttribute("fill-rule", "evenodd")
      expect(leaf).not.toHaveAttribute("stroke")
    }
  })

  it("feathers the reference mask above the front, so an idle front hides the art", () => {
    // jsdom no resuelve mask-image, así que la geometría del degradado se
    // comprueba sobre el texto de la regla. Con el plumón por debajo del
    // frente, --vine-front: 0% dejaba el tramo superior del PNG a opacidad 1
    // y el follaje se colaba en la parte alta de la página.
    const rule = indexCss.slice(indexCss.indexOf(".reference-vine {"))
    const webkit = rule.indexOf("-webkit-mask-image")
    const standard = rule.indexOf("mask-image")
    expect(webkit).toBeGreaterThan(-1)
    expect(standard).toBeGreaterThan(webkit)

    const gradients = rule.slice(webkit, rule.indexOf("}"))
    // both the prefixed and the standard declaration must fade out exactly at
    // the front, never past it
    const fadeStops = gradients.match(/#0000[^)]*/g) ?? []
    expect(fadeStops).toHaveLength(2)
    for (const stop of fadeStops) {
      expect(stop).toMatch(/#0000\s+var\(--vine-front/)
      expect(stop).not.toMatch(/calc\(/)
    }
  })
})
