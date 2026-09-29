import { renderHook } from "@testing-library/react"
import { act } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { useTypewriter } from "./useTypewriter"

describe("useTypewriter", () => {
  beforeEach(() => {
    vi.useFakeTimers()
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: vi.fn().mockReturnValue({ matches: false }),
    })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("starts empty", () => {
    const { result } = renderHook(() => useTypewriter("Hola", 10))
    expect(result.current).toBe("")
  })

  it("reveals the text one character at a time", () => {
    const { result } = renderHook(() => useTypewriter("Hola", 10))

    act(() => {
      vi.advanceTimersByTime(10)
    })
    expect(result.current).toBe("H")

    act(() => {
      vi.advanceTimersByTime(10)
    })
    expect(result.current).toBe("Ho")
  })

  it("reaches the full text and stops", () => {
    const { result } = renderHook(() => useTypewriter("Hi", 10))

    act(() => {
      vi.advanceTimersByTime(1000)
    })
    expect(result.current).toBe("Hi")
  })

  it("resets and retypes when the text prop changes", () => {
    const { result, rerender } = renderHook(({ text }) => useTypewriter(text, 10), {
      initialProps: { text: "Hola" },
    })

    act(() => {
      vi.advanceTimersByTime(40)
    })
    expect(result.current).toBe("Hola")

    rerender({ text: "Chau" })
    expect(result.current).toBe("")

    act(() => {
      vi.advanceTimersByTime(10)
    })
    expect(result.current).toBe("C")
  })

  it("shows the full text immediately when reduced motion is preferred", () => {
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: vi.fn().mockReturnValue({ matches: true }),
    })

    const { result } = renderHook(() => useTypewriter("Hola", 10))

    expect(result.current).toBe("Hola")
    expect(vi.getTimerCount()).toBe(0)
  })
})
