import { useEffect, useState } from "react"
import type { Publicada } from "./modelo"

interface Blog {
  estado: "cargando" | "listo"
  entradas: Publicada[]
}

export function useBlog(): Blog {
  const [blog, setBlog] = useState<Blog>({
    estado: import.meta.env.VITE_PRUEBA === "1" ? "cargando" : "listo",
    entradas: [],
  })

  useEffect(() => {
    if (import.meta.env.VITE_PRUEBA === "1") {
      let activo = true
      let cerrar: (() => void) | undefined
      const vacio = () => {
        if (activo) setBlog({ estado: "listo", entradas: [] })
      }
      void import("./prueba").then(({ leerBlog, alCambiar }) => {
        if (!activo) return
        async function actualizar() {
          try {
            const datos = await leerBlog()
            const entradas = datos.entradas.flatMap(e => e.publicada ?? [])
            entradas.sort((a, b) => Date.parse(b.fecha) - Date.parse(a.fecha))
            if (activo) setBlog({ estado: "listo", entradas })
          } catch {
            vacio()
          }
        }
        cerrar = alCambiar(actualizar)
        void actualizar()
      }).catch(vacio)
      return () => {
        activo = false
        cerrar?.()
      }
    }
  }, [])

  return blog
}
