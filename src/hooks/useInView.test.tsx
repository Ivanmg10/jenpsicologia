import { render, screen } from "@testing-library/react"
import { act } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { useInView } from "./useInView"

class ControllableObserver implements IntersectionObserver {
  static instances: ControllableObserver[] = []
  readonly root: Element | Document | null = null
  readonly rootMargin: string = ""
  readonly scrollMargin: string = ""
  readonly thresholds: ReadonlyArray<number> = []
  observedNodes: Element[] = []
  disconnected = false
  callback: IntersectionObserverCallback

  constructor(callback: IntersectionObserverCallback) {
    this.callback = callback
    ControllableObserver.instances.push(this)
  }
  observe = (node: Element) => {
    this.observedNodes.push(node)
  }
  unobserve = () => {}
  disconnect = () => {
    this.disconnected = true
  }
  takeRecords = () => []

  trigger(isIntersecting: boolean) {
    this.callback([{ isIntersecting } as IntersectionObserverEntry], this)
  }
}

function TestTarget() {
  const { ref, inView } = useInView<HTMLDivElement>()
  return <div ref={ref}>{inView ? "in-view" : "not-in-view"}</div>
}

describe("useInView", () => {
  beforeEach(() => {
    ControllableObserver.instances = []
    vi.stubGlobal("IntersectionObserver", ControllableObserver)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("starts as not in view and observes the rendered node", () => {
    render(<TestTarget />)
    expect(screen.getByText("not-in-view")).toBeInTheDocument()

    const observer = ControllableObserver.instances.at(-1)!
    expect(observer.observedNodes).toHaveLength(1)
  })

  it("becomes true once the observed element intersects, then disconnects", () => {
    render(<TestTarget />)
    const observer = ControllableObserver.instances.at(-1)!

    act(() => {
      observer.trigger(true)
    })

    expect(screen.getByText("in-view")).toBeInTheDocument()
    expect(observer.disconnected).toBe(true)
  })

  it("stays false if the entry is not intersecting", () => {
    render(<TestTarget />)
    const observer = ControllableObserver.instances.at(-1)!

    act(() => {
      observer.trigger(false)
    })

    expect(screen.getByText("not-in-view")).toBeInTheDocument()
    expect(observer.disconnected).toBe(false)
  })
})
