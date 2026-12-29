import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { expect, it, vi } from "vitest"
import Blog from "./Blog"
import { useBlog } from "./publico"

vi.mock("./publico")
const entradas = ["Uno", "Dos", "Tres", "Cuatro"].map((titulo, i) => ({
  titulo, slug: titulo.toLowerCase(), tema: i % 2 ? "Sesiones" : "Proceso", resumen: "Resumen " + titulo,
  foto: null, fecha: "2026-12-26T12:00:00Z", cuerpo: { type: "doc" as const },
}))

it("destaca la primera y filtra las filas por tema", async () => {
  vi.mocked(useBlog).mockReturnValue({ estado: "listo", entradas })
  const user = userEvent.setup()
  render(<Blog />)
  const lista = within(screen.getByRole("region", { name: "Entradas" }))
  expect(screen.getByText("Uno").closest("a")).toHaveClass("ds", "sf")
  expect(screen.getByText("Proceso, 26 de diciembre de 2026")).toBeInTheDocument()
  expect(lista.getAllByRole("link")).toHaveLength(3)
  const filtro = screen.getByRole("button", { name: "Proceso" })
  await user.click(filtro)
  expect(filtro).toHaveAttribute("aria-pressed", "true")
  expect(lista.getAllByRole("heading").map(h => h.textContent)).toEqual(["Uno", "Tres"])
  await user.click(screen.getByRole("button", { name: "Todas" }))
  expect(lista.queryByText("Uno")).toBeNull()
})

it("recoloca el cuerpo sin foto y sugiere otras dos entradas", () => {
  vi.mocked(useBlog).mockReturnValue({ estado: "listo", entradas })
  const { container } = render(<Blog slug="uno" />)
  expect(container.querySelector(".ar.sf")).toBeInTheDocument()
  expect(container.querySelector(".ah .im")).toBeNull()
  expect(container.querySelectorAll(".sg a")).toHaveLength(2)
  expect(document.title).toContain("Uno")
})

it("distingue la carga, el listado vacío y el slug desconocido", () => {
  vi.mocked(useBlog).mockReturnValue({ estado: "cargando", entradas: [] })
  const { rerender } = render(<Blog slug="otro" />)
  expect(screen.queryByText("Esta entrada no está disponible")).toBeNull()
  vi.mocked(useBlog).mockReturnValue({ estado: "listo", entradas: [] })
  rerender(<Blog slug="otro" />)
  expect(screen.getByText("Esta entrada no está disponible")).toBeInTheDocument()
  expect(screen.getByRole("link")).toHaveAttribute("href", "/blog")
  rerender(<Blog />)
  expect(screen.getByText("Todavía no hay entradas.")).toBeInTheDocument()
})
