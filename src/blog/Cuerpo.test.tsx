import { render, screen } from "@testing-library/react"
import { expect, it } from "vitest"
import Cuerpo from "./Cuerpo"
import type { Nodo } from "./modelo"

const texto: Nodo = { type: "text", text: "Contenido" }
const p: Nodo = { type: "paragraph", content: [texto] }

it("pinta los bloques, listas anidadas y solo el primer párrafo destacado", () => {
  const { container } = render(<Cuerpo nodo={{ type: "doc", content: [
    { type: "heading", attrs: { level: 2 }, content: [texto] }, p, p,
    { type: "heading", attrs: { level: 3 }, content: [texto] },
    { type: "bulletList", content: [{ type: "listItem", content: [p,
      { type: "orderedList", content: [{ type: "listItem", content: [p] }] },
    ] }] },
    { type: "blockquote", content: [p] }, { type: "horizontalRule" },
    { type: "recuadro", content: [p] },
    { type: "foto", attrs: { src: "/foto.jpg", alt: "Hojas", ancha: true, pie: "Pie" } },
    { type: "cita", attrs: { texto: "Pedir cita" } },
  ] }} />)
  expect(container.querySelectorAll(".ent0")).toHaveLength(1)
  expect(container.querySelector("h2 + p")).toHaveClass("ent0")
  for (const selector of ["h3", "ul li ol li p", "blockquote", "hr", ".rc p", "figure.w figcaption"]) {
    expect(container.querySelector(selector)).toBeInTheDocument()
  }
  expect(screen.getByRole("img")).toHaveAccessibleName("Hojas")
  expect(screen.getByRole("link")).toHaveAttribute("href", "#contacto")
})

it("conserva el texto y descarta tipos, fotos y enlaces no permitidos", () => {
  const { container } = render(<Cuerpo nodo={{ type: "doc", content: [
    { type: "paragraph", content: [
      { ...texto, marks: [{ type: "bold" }, { type: "italic" }, { type: "link", attrs: { href: "javascript:alert(1)" } }] },
      { type: "hardBreak" },
      { type: "text", text: "Web", marks: [{ type: "link", attrs: { href: "https://edenpsicologia.com" } }] },
    ] },
    { type: "foto", attrs: { src: "https://example.org/foto.jpg" } },
    { type: "heading", attrs: { level: 1 }, content: [texto] },
    { type: "desconocido", content: [p] } as unknown as Nodo,
  ] }} />)
  expect(container.querySelector("em strong")).toHaveTextContent("Contenido")
  expect(container.querySelector("br")).toBeInTheDocument()
  expect(screen.getByRole("link")).toHaveAttribute("rel", "noopener")
  expect(screen.queryByRole("img")).toBeNull()
  expect(container.textContent).toBe("ContenidoWeb")
})
