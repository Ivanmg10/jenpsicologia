import { vi } from "vitest"
import "@testing-library/jest-dom/vitest"

class MockResizeObserver implements ResizeObserver {
  observe = () => {}
  unobserve = () => {}
  disconnect = () => {}
}

// jsdom no implementa ResizeObserver — lo necesita el aviso de analítica.
vi.stubGlobal("ResizeObserver", MockResizeObserver)

// jsdom no implementa window.scrollTo (main.tsx lo llama al montar); los
// tests que quieran espiarlo pueden hacer vi.spyOn(window, "scrollTo") igual.
window.scrollTo = () => {}
