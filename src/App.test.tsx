import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it } from "vitest"
import App from "./App"
import { siteInfo } from "./data/site"

afterEach(() => { history.replaceState(null, "", "/") })

it.each([
  ["/", "Inicio"],
  ["/presentacion/", "Presentación"],
  ["/terapias", "Terapias"],
  ["/blog/", "Blog"],
  ["/blog/no-existe/", "Blog"],
])("marca la página actual en %s", (ruta, nombre) => {
  history.replaceState(null, "", ruta)
  render(<App />)
  const barra = within(screen.getByRole("navigation", { name: "Principal" }))
  expect(barra.getByRole("link", { current: "page" })).toHaveTextContent(nombre)
  expect(barra.getByText("Pedir cita")).toHaveAttribute("href", "#contacto")
  expect(barra.getByText("FAQ")).toHaveAttribute("href", ruta === "/" ? "#faq" : "/#faq")
  expect(screen.getByRole("form")).toBeInTheDocument()
})

it.each(["/privacidad/", "/aviso-legal"])("mantiene la página legal %s", ruta => {
  history.replaceState(null, "", ruta)
  render(<App />)
  expect(screen.getByText(/Volver al inicio/)).toHaveAttribute("href", "/")
  expect(screen.queryByRole("form")).toBeNull()
})

it("ofrece volver al inicio para una ruta desconocida", () => {
  history.replaceState(null, "", "/blog/a/b")
  render(<App />)
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Esta página no existe")
  expect(screen.getByRole("main").querySelector("header a")).toHaveAttribute("href", "/")
})

it("mantiene el orden de portada y los dos accesos a WhatsApp", () => {
  const { container } = render(<App />)
  expect([...container.querySelectorAll("main > [id]")].map(s => s.id)).toEqual([
    "inicio", "presentacion", "enfoque", "para-mi", "proceso", "cuotas", "reviews", "faq", "contacto",
  ])
  expect(container.querySelectorAll("footer")).toHaveLength(1)
  expect(container.querySelectorAll('a[href="https://wa.me/' + siteInfo.telefono.replace(/\D/g, "") + '"]')).toHaveLength(2)
  expect(container.querySelector(".hero img")).toHaveAttribute("fetchpriority", "high")
})

it("cierra el menú al pulsar Escape o elegir un enlace", async () => {
  const user = userEvent.setup()
  render(<App />)
  const boton = screen.getByRole("button", { name: "Abrir menú" })
  await user.click(boton)
  expect(boton).toHaveAttribute("aria-expanded", "true")
  await user.keyboard("{Escape}")
  expect(boton).toHaveFocus()
  expect(boton).toHaveAttribute("aria-expanded", "false")
  await user.click(boton)
  await user.click(screen.getByText("Pedir cita"))
  expect(boton).toHaveAttribute("aria-expanded", "false")
})
