import { act, renderHook } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { useScrollProgress } from "./useScrollProgress"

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

describe("useScrollProgress", () => {
  it("starts at 0 when the page hasn't scrolled", () => {
    setScrollEnv({ scrollHeight: 3000, innerHeight: 800, scrollY: 0 })
    const { result } = renderHook(() => useScrollProgress())
    expect(result.current).toBe(0)
  })

  it("updates on scroll, as a fraction of the scrollable height", () => {
    setScrollEnv({ scrollHeight: 3000, innerHeight: 800, scrollY: 0 })
    let scheduledFrame: FrameRequestCallback | undefined
    window.requestAnimationFrame = (callback) => {
      scheduledFrame = callback
      return 1
    }
    window.cancelAnimationFrame = () => {}
    const { result } = renderHook(() => useScrollProgress())

    act(() => {
      setScrollEnv({ scrollHeight: 3000, innerHeight: 800, scrollY: 1100 })
      window.dispatchEvent(new Event("scroll"))
      scheduledFrame?.(0)
    })

    // max scroll = 3000 - 800 = 2200; 1100 / 2200 = 0.5
    expect(result.current).toBe(0.5)
  })

  it("clamps to 1 at the bottom of the page", () => {
    setScrollEnv({ scrollHeight: 3000, innerHeight: 800, scrollY: 5000 })
    let scheduledFrame: FrameRequestCallback | undefined
    window.requestAnimationFrame = (callback) => {
      scheduledFrame = callback
      return 1
    }
    window.cancelAnimationFrame = () => {}
    const { result } = renderHook(() => useScrollProgress())

    act(() => {
      window.dispatchEvent(new Event("scroll"))
      scheduledFrame?.(0)
    })

    expect(result.current).toBe(1)
  })

  it("returns 0 when the page isn't scrollable", () => {
    setScrollEnv({ scrollHeight: 500, innerHeight: 800, scrollY: 0 })
    const { result } = renderHook(() => useScrollProgress())
    expect(result.current).toBe(0)
  })

  it("recalculates on resize", () => {
    setScrollEnv({ scrollHeight: 3000, innerHeight: 800, scrollY: 1100 })
    let scheduledFrame: FrameRequestCallback | undefined
    window.requestAnimationFrame = (callback) => {
      scheduledFrame = callback
      return 1
    }
    window.cancelAnimationFrame = () => {}
    const { result } = renderHook(() => useScrollProgress())
    expect(result.current).toBe(0.5)

    act(() => {
      setScrollEnv({ scrollHeight: 3000, innerHeight: 1000, scrollY: 1100 })
      window.dispatchEvent(new Event("resize"))
      scheduledFrame?.(0)
    })

    // max scroll = 3000 - 1000 = 2000; 1100 / 2000 = 0.55
    expect(result.current).toBe(0.55)
  })
})
