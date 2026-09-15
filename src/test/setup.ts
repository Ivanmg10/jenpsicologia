import { vi } from "vitest"
import "@testing-library/jest-dom/vitest"

class MockIntersectionObserver implements IntersectionObserver {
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

// jsdom no implementa IntersectionObserver — lo necesitan Reveal/useInView.
vi.stubGlobal("IntersectionObserver", MockIntersectionObserver)

class MockResizeObserver implements ResizeObserver {
  observe = () => {}
  unobserve = () => {}
  disconnect = () => {}
}

// jsdom no implementa ResizeObserver — lo necesita Navbar para medir su alto.
vi.stubGlobal("ResizeObserver", MockResizeObserver)

// jsdom no implementa window.scrollTo (main.tsx lo llama al montar); los
// tests que quieran espiarlo pueden hacer vi.spyOn(window, "scrollTo") igual.
window.scrollTo = () => {}
