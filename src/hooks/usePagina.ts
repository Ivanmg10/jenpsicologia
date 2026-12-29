import { useEffect } from "react"
import { siteInfo } from "../data/site"

export function usePagina(titulo: string, descripcion: string, inicio = false) {
  useEffect(() => {
    const ruta = window.location.pathname.replace(/\/+$/, "") || "/"
    document.title = inicio ? titulo : `${titulo} | ${siteInfo.brandName}`
    document.querySelector('meta[name="description"]')?.setAttribute("content", descripcion)
    document.querySelector('link[rel="canonical"]')?.setAttribute("href", "https://edenpsicologia.com" + ruta)
  }, [titulo, descripcion, inicio])
}
