import { render } from "@testing-library/react"
import { act } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import App from "./App"
import { siteInfo } from "./data/site"

class NoopObserver implements IntersectionObserver {
  readonly root: Element | Document | null = null
  readonly rootMargin: string = ""
  readonly scrollMargin: string = ""
  readonly thresholds: ReadonlyArray<number> = []
  constructor(_callback: IntersectionObserverCallback) {}
  observe = () => {}
  unobserve = () => {}
  disconnect = () => {}
  takeRecords = () => []
}

class NoopResizeObserver implements ResizeObserver {
  observe = () => {}
  unobserve = () => {}
  disconnect = () => {}
}

describe("App", () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal("IntersectionObserver", NoopObserver)
    vi.stubGlobal("ResizeObserver", NoopResizeObserver)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it("renders every section with its id, in order, without crashing", () => {
    const { container } = render(<App />)

    act(() => {
      vi.runOnlyPendingTimers()
    })

    const ids = ["inicio", "enfoque", "proceso", "cuotas", "reviews", "faq", "contacto"]
    const found = ids.map((id) => container.querySelector(`#${id}`))
    for (const el of found) {
      expect(el).not.toBeNull()
    }

    const positions = found.map((el) => el!.compareDocumentPosition(document.body))
    expect(positions.length).toBe(ids.length)

    // sanity check the DOM order matches the expected order
    const allSections = Array.from(container.querySelectorAll("section")).map((s) => s.id)
    expect(allSections).toEqual(ids)
  })

  it("renders exactly one header and one footer", () => {
    const { container } = render(<App />)
    act(() => {
      vi.runOnlyPendingTimers()
    })
    expect(container.querySelectorAll("header")).toHaveLength(1)
    expect(container.querySelectorAll("footer")).toHaveLength(1)
  })

  it("adds a fixed WhatsApp shortcut without replacing the contact button", () => {
    const { container } = render(<App />)
    act(() => {
      vi.runOnlyPendingTimers()
    })

    const digits = siteInfo.telefono.replace(/\D/g, "")
    const links = container.querySelectorAll(`a[href="https://wa.me/${digits}"]`)
    expect(links).toHaveLength(2)
    expect(Array.from(links).filter((link) => link.classList.contains("fixed"))).toHaveLength(1)
  })

})
