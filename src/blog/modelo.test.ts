import { expect, it } from "vitest"
import { enlaceSeguro, fotoSegura, slugDe, textoDe } from "./modelo"

it("normaliza el título y evita colisiones", () => {
  expect(slugDe("¿Qué sesión?", ["que-sesion", "que-sesion-2"])).toBe("que-sesion-3")
  expect(slugDe("…", [])).toBe("entrada")
  expect(slugDe("a".repeat(90), [])).toHaveLength(70)
})

it("admite solo direcciones web, correo o teléfono", () => {
  expect(enlaceSeguro("edenpsicologia.com")).toBe("https://edenpsicologia.com/")
  expect(enlaceSeguro("a@b.es")).toBe("mailto:a@b.es")
  expect(enlaceSeguro("tel:112")).toBe("tel:112")
  expect(enlaceSeguro("javascript:alert(1)")).toBeNull()
  expect(enlaceSeguro("data:text/html,x")).toBeNull()
})

it("admite solo fotos propias o incrustadas", () => {
  expect(fotoSegura("/assets/a.jpg")).toBe("/assets/a.jpg")
  expect(fotoSegura("//otra.com/a.jpg")).toBeNull()
  expect(fotoSegura("/\\otra.com/a.jpg")).toBeNull()
})

it("extrae texto de bloques y saltos sin separar las marcas", () => {
  expect(textoDe({ type: "doc", content: [
    { type: "paragraph", content: [{ type: "text", text: "Ho" }, { type: "text", text: "la" }] },
    { type: "heading", content: [{ type: "text", text: "uno" }, { type: "hardBreak" }, { type: "text", text: "dos" }] },
  ] })).toBe("Hola uno dos")
})
