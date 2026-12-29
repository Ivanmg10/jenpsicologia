// El formato de una entrada del blog. Lo comparten la web (que la pinta) y el panel (que la escribe con Tiptap).

/** Un nodo del documento, en el JSON de Tiptap. La web solo pinta los tipos de esta lista e ignora cualquier otro. */
export interface Nodo {
  type:
    | "doc" | "paragraph" | "heading" | "bulletList" | "orderedList" | "listItem" | "blockquote" | "horizontalRule" | "hardBreak" | "text"
    /** Recuadro: un aviso o una idea clave. */
    | "recuadro"
    /** Foto dentro del texto: attrs { src, alt, pie, ancha }. */
    | "foto"
    /** Botón que lleva a pedir cita: attrs { texto }. */
    | "cita"
  attrs?: Record<string, unknown>
  marks?: { type: "bold" | "italic" | "link"; attrs?: { href?: string } }[]
  text?: string
  content?: Nodo[]
}

export interface Foto {
  src: string
  /** Qué se ve en ella, para quien no puede verla. Obligatorio para publicar. */
  alt: string
  /** Altura del encuadre, de 0 (arriba) a 100 (abajo). */
  y: number
}

export interface Contenido {
  titulo: string
  tema: string
  resumen: string
  /** La portada es opcional: sin ella la web recoloca el texto y no deja hueco. */
  foto: Foto | null
  cuerpo: Nodo
}

/** Lo que ve la web: una copia de la entrada tal y como se publicó. */
export interface Publicada extends Contenido {
  slug: string
  /** Fecha ISO de la primera publicación; publicar cambios no la mueve. */
  fecha: string
}

/** Una entrada en el panel. `publicada` es null en un borrador; si existe, los cambios no salen hasta volver a publicar. */
export interface Entrada extends Contenido {
  id: string
  /** Fecha ISO del último cambio. */
  editada: string
  publicada: Publicada | null
}

export interface DatosBlog {
  entradas: Entrada[]
  temas: string[]
}

export const contenidoDe = ({ titulo, tema, resumen, foto, cuerpo }: Contenido): Contenido => ({ titulo, tema, resumen, foto, cuerpo })

/** El texto de un nodo, sin formato. */
export const textoDe = (nodo: Nodo): string =>
  nodo.text ?? (nodo.type === "hardBreak" ? " " : (nodo.content ?? []).map(textoDe).join(nodo.type === "paragraph" || nodo.type === "heading" ? "" : " "))

/** Solo direcciones web, de email o de teléfono; cualquier otra (javascript:, data:) se queda en texto. */
export function enlaceSeguro(valor: unknown): string | null {
  const texto = String(valor ?? "").trim()
  if (!texto) return null
  const url = /^\S+@\S+\.\S+$/.test(texto) && !texto.includes(":") ? `mailto:${texto}` : /^[a-z][\w+.-]*:/i.test(texto) ? texto : `https://${texto}`
  try {
    const { protocol, hostname, href } = new URL(url)
    if (protocol === "http:" || protocol === "https:") return hostname.includes(".") ? href : null
    return protocol === "mailto:" || protocol === "tel:" ? href : null
  } catch {
    return null
  }
}

/** Solo fotos de esta web o incrustadas. */
export const fotoSegura = (src: unknown): string | null => {
  const texto = String(src ?? "")
  return /^\/(?![/\\])/.test(texto) || /^data:image\/(png|jpeg|webp);base64,/.test(texto) ? texto : null
}

/** La dirección de una entrada, a partir de su título; con un número detrás si ya la usa otra. */
export function slugDe(titulo: string, usados: string[]): string {
  const base =
    titulo
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 70)
      .replace(/-+$/, "") || "entrada"
  let slug = base
  for (let n = 2; usados.includes(slug); n++) slug = `${base}-${n}`
  return slug
}
