import { renderHook } from "@testing-library/react"
import { expect, it } from "vitest"
import { useBlog } from "./publico"

it("sin VITE_PRUEBA no hay entradas", () => {
  expect(renderHook(useBlog).result.current).toEqual({ estado: "listo", entradas: [] })
})
