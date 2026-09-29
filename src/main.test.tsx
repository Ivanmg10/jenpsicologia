import { act, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

describe("main.tsx entry point", () => {
  let requestAnimationFrameDescriptor: PropertyDescriptor | undefined
  let cancelAnimationFrameDescriptor: PropertyDescriptor | undefined

  beforeEach(() => {
    document.body.innerHTML = '<div id="root"></div>'
    vi.resetModules()
    requestAnimationFrameDescriptor = Object.getOwnPropertyDescriptor(window, "requestAnimationFrame")
    cancelAnimationFrameDescriptor = Object.getOwnPropertyDescriptor(window, "cancelAnimationFrame")
  })

  afterEach(() => {
    vi.restoreAllMocks()
    if (requestAnimationFrameDescriptor) {
      Object.defineProperty(window, "requestAnimationFrame", requestAnimationFrameDescriptor)
    } else {
      Reflect.deleteProperty(window, "requestAnimationFrame")
    }
    if (cancelAnimationFrameDescriptor) {
      Object.defineProperty(window, "cancelAnimationFrame", cancelAnimationFrameDescriptor)
    } else {
      Reflect.deleteProperty(window, "cancelAnimationFrame")
    }
    window.history.replaceState(null, "", "/")
    window.history.scrollRestoration = "auto"
  })

  it("preserves a deep link and scrolls to its section after mounting", async () => {
    window.history.replaceState(null, "", "/#contacto")
    const scrollToSpy = vi.spyOn(window, "scrollTo")
    let scrollFrame: FrameRequestCallback | undefined
    window.requestAnimationFrame = (callback) => {
      scrollFrame = callback
      return 1
    }
    window.cancelAnimationFrame = vi.fn()

    await act(async () => {
      await import("./main")
    })

    await waitFor(() => expect(scrollFrame).toBeDefined())
    act(() => scrollFrame?.(0))
    expect(scrollToSpy).toHaveBeenCalledWith({ top: 0, behavior: "auto" })
    expect(window.location.hash).toBe("#contacto")
  })

  it("leaves browser scroll restoration enabled", async () => {
    window.history.scrollRestoration = "auto"

    await act(async () => {
      await import("./main")
    })

    expect(window.history.scrollRestoration).toBe("auto")
  })

  it("mounts the app into #root", async () => {
    await act(async () => {
      await import("./main")
    })
    const root = document.getElementById("root")!

    await waitFor(() => expect(root.innerHTML).not.toBe(""))
    expect(root.querySelector("header")).not.toBeNull()
  })
})
