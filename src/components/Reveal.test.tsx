import { render, screen } from "@testing-library/react"
import { act } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import Reveal from "./Reveal"

class ControllableObserver implements IntersectionObserver {
  static instances: ControllableObserver[] = []
  readonly root: Element | Document | null = null
  readonly rootMargin: string = ""
  readonly scrollMargin: string = ""
  readonly thresholds: ReadonlyArray<number> = []
  callback: IntersectionObserverCallback

  constructor(callback: IntersectionObserverCallback) {
    this.callback = callback
    ControllableObserver.instances.push(this)
  }
  observe = () => {}
  unobserve = () => {}
  disconnect = () => {}
  takeRecords = () => []

  trigger(isIntersecting: boolean) {
    this.callback([{ isIntersecting } as IntersectionObserverEntry], this)
  }
}

describe("Reveal", () => {
  beforeEach(() => {
    ControllableObserver.instances = []
    vi.stubGlobal("IntersectionObserver", ControllableObserver)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("renders its children", () => {
    render(
      <Reveal>
        <p>contenido</p>
      </Reveal>,
    )
    expect(screen.getByText("contenido")).toBeInTheDocument()
  })

  it("starts hidden (opacity-0) offset to the left by default", () => {
    render(
      <Reveal>
        <p>contenido</p>
      </Reveal>,
    )
    const wrapper = screen.getByText("contenido").parentElement!
    expect(wrapper.className).toContain("opacity-0")
    expect(wrapper.className).toContain("-translate-x-12")
  })

  it("offsets to the right when direction='right'", () => {
    render(
      <Reveal direction="right">
        <p>contenido</p>
      </Reveal>,
    )
    const wrapper = screen.getByText("contenido").parentElement!
    expect(wrapper.className).toContain("translate-x-12")
    expect(wrapper.className).not.toContain("-translate-x-12")
  })

  it("becomes visible once it scrolls into view", () => {
    render(
      <Reveal>
        <p>contenido</p>
      </Reveal>,
    )
    const wrapper = screen.getByText("contenido").parentElement!
    const observer = ControllableObserver.instances.at(-1)!

    act(() => {
      observer.trigger(true)
    })

    expect(wrapper.className).toContain("opacity-100")
    expect(wrapper.className).toContain("translate-x-0")
  })

  it("forwards a custom className", () => {
    render(
      <Reveal className="my-custom-class">
        <p>contenido</p>
      </Reveal>,
    )
    const wrapper = screen.getByText("contenido").parentElement!
    expect(wrapper.className).toContain("my-custom-class")
  })
})
