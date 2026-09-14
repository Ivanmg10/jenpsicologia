import { waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

describe("main.tsx entry point", () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="root"></div>'
    vi.resetModules()
  })

  // No usamos vi.unstubAllGlobals() acá: borraría también el mock global de
  // IntersectionObserver que setup.ts deja stubbeado para todo el archivo.
  afterEach(() => {
    vi.restoreAllMocks()
    window.history.replaceState(null, "", "/")
  })

  it("strips a residual #hash from the URL on load", async () => {
    window.history.replaceState(null, "", "/#contacto")
    expect(window.location.hash).toBe("#contacto")

    await import("./main")

    expect(window.location.hash).toBe("")
  })

  it("forces scroll to the top on initial load", async () => {
    const scrollToSpy = vi.spyOn(window, "scrollTo").mockImplementation(() => {})

    await import("./main")

    expect(scrollToSpy).toHaveBeenCalledWith(0, 0)
  })

  it("sets history.scrollRestoration to manual", async () => {
    window.history.scrollRestoration = "auto"

    await import("./main")

    expect(window.history.scrollRestoration).toBe("manual")
  })

  it("re-forces scroll to top on the window 'load' event", async () => {
    const scrollToSpy = vi.spyOn(window, "scrollTo").mockImplementation(() => {})

    await import("./main")
    scrollToSpy.mockClear()

    window.dispatchEvent(new Event("load"))

    expect(scrollToSpy).toHaveBeenCalledWith(0, 0)
  })

  it("mounts the app into #root", async () => {
    await import("./main")
    const root = document.getElementById("root")!
    // React's initial commit isn't synchronous with the dynamic import, so poll for it
    await waitFor(() => expect(root.innerHTML).not.toBe(""))
    expect(root.querySelector("header")).not.toBeNull()
  })
})
