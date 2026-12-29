import { contenidoDe, type Contenido, type DatosBlog, type Entrada, type Foto, type Nodo, slugDe } from "./modelo"
import fotoCara from "../assets/foto-cara.jpg"
import fotoManos from "../assets/foto-manos.jpg"
import fotoPlanta from "../assets/foto-planta.jpg"

// Solo para las vistas previas (VITE_PRUEBA): el blog vive en el navegador de quien lo prueba (IndexedDB), así que lo
// que se publica en /prueba/ aparece en /blog de ese mismo navegador y en ningún otro sitio. La web real no lo incluye.

const BASE = "eden-prueba"
const CLAVE = "blog"

function abrir(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const peticion = indexedDB.open(BASE, 1)
    peticion.onupgradeneeded = () => peticion.result.createObjectStore("kv")
    peticion.onsuccess = () => resolve(peticion.result)
    peticion.onerror = () => reject(peticion.error)
  })
}

async function usar<T>(modo: IDBTransactionMode, hacer: (tabla: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const base = await abrir()
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaccion = base.transaction("kv", modo)
      const peticion = hacer(transaccion.objectStore("kv"))
      transaccion.oncomplete = () => resolve(peticion.result)
      transaccion.onerror = transaccion.onabort = () => reject(transaccion.error)
    })
  } finally {
    base.close()
  }
}

export const leer = <T>(clave: string): Promise<T | undefined> => usar("readonly", (t) => t.get(clave) as IDBRequest<T | undefined>)
export const guardar = (clave: string, valor: unknown): Promise<unknown> => usar("readwrite", (t) => t.put(valor, clave))
export const borrar = (clave: string): Promise<unknown> => usar("readwrite", (t) => t.delete(clave))
export const claves = async (): Promise<string[]> => (await usar("readonly", (t) => t.getAllKeys())).map(String)

const CANAL = "eden-prueba-blog"

/** Guarda el blog; con `avisar`, la web abierta en otra pestaña se actualiza sola. */
export async function guardarBlog(datos: DatosBlog, avisar = false): Promise<void> {
  await guardar(CLAVE, datos)
  if (!avisar) return
  const canal = new BroadcastChannel(CANAL)
  canal.postMessage("cambio")
  canal.close()
}

export async function leerBlog(): Promise<DatosBlog> {
  const guardado = await leer<DatosBlog>(CLAVE)
  if (guardado) return guardado
  const datos = ejemplos(new Date())
  await guardar(CLAVE, datos)
  return datos
}

export function alCambiar(hacer: () => void): () => void {
  const canal = new BroadcastChannel(CANAL)
  canal.onmessage = hacer
  return () => canal.close()
}

/** Fotos que se ofrecen al elegir, además de las que se suban. */
export const fotosDeEjemplo: Foto[] = [
  { src: fotoPlanta, alt: "Hojas de monstera junto a la silla de la consulta", y: 45 },
  { src: fotoManos, alt: "Manos apoyadas sobre la silla de la consulta", y: 50 },
  { src: fotoCara, alt: "Retrato de Jennifer sonriendo", y: 20 },
]

const LOREM =
  "Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua, ut enim ad minim veniam."
const texto = (text: string): Nodo => ({ type: "text", text })
const p = (...content: Nodo[]): Nodo => ({ type: "paragraph", content })
const h = (titulo: string): Nodo => ({ type: "heading", attrs: { level: 2 }, content: [texto(titulo)] })

/** Entradas inventadas con frases de la web actual. */
export function ejemplos(ahora: Date): DatosBlog {
  const slugs: string[] = []
  const entrada = (id: string, dias: number, contenido: Omit<Contenido, "cuerpo">, cuerpo: Nodo[], publicada = true): Entrada => {
    const editada = new Date(ahora.getTime() - dias * 86_400_000).toISOString()
    const base: Contenido = { ...contenido, cuerpo: { type: "doc", content: cuerpo } }
    if (!publicada) return { ...base, id, editada, publicada: null }
    const slug = slugDe(base.titulo, slugs)
    slugs.push(slug)
    return { ...base, id, editada, publicada: { ...contenidoDe(base), slug, fecha: editada } }
  }
  const [planta, manos, cara] = fotosDeEjemplo
  return {
    temas: ["Proceso", "Adolescentes", "ACT", "Sesiones"],
    entradas: [
      entrada("ejemplo-1", 3, { titulo: "Las tres fases de la terapia", tema: "Proceso", resumen: "Todos los procesos terapéuticos siguen una estructura: evaluación, tratamiento y seguimiento.", foto: planta }, [
        p(texto("Todos los procesos terapéuticos siguen una estructura. Saber en qué punto estás ayuda a entender "), { type: "text", text: "qué se trabaja en cada sesión", marks: [{ type: "bold" }] }, texto(".")),
        h("Evaluación"),
        p(texto("Las primeras sesiones sirven para conocer a la persona y la naturaleza de sus problemas. Es un momento de desahogo emocional y escucha activa, en el que también se definen los objetivos del cambio.")),
        { type: "blockquote", content: [p(texto("No hay procesos terapéuticos buenos o malos; simplemente diferentes."))] },
        h("Tratamiento"),
        p(texto("Es la parte central del proceso: psicóloga y cliente trabajan juntos para entender cómo funciona la persona y aprender las técnicas necesarias.")),
        { type: "recuadro", content: [p(texto("Se busca el mínimo número de sesiones posible."))] },
        { type: "cita", attrs: { texto: "Pedir cita" } },
      ]),
      entrada("ejemplo-2", 0, { titulo: "Cuando un adolescente siente que no se le escucha", tema: "Adolescentes", resumen: "Sus problemas merecen la misma relevancia que los de un adulto.", foto: cara }, [p(texto("Muchos jóvenes sienten que no se les escucha."))], false),
      entrada("ejemplo-3", 17, { titulo: "Cómo son las sesiones online", tema: "Sesiones", resumen: "Por videollamada, con la misma calidad y confidencialidad que en consulta presencial.", foto: manos }, [
        p(texto("Las sesiones online se realizan mediante Google Meet. Se envía el enlace con antelación.")),
        p(texto(LOREM)),
      ]),
      entrada("ejemplo-4", 1, { titulo: "", tema: "", resumen: "", foto: null }, [p(texto("Idea: qué llevar a la primera sesión."))], false),
      entrada("ejemplo-5", 32, { titulo: "No hay dos procesos vitales iguales", tema: "ACT", resumen: "Por qué combino la terapia de aceptación y compromiso con herramientas de otras corrientes.", foto: null }, [
        p(texto("No hay dos procesos vitales iguales.")),
        p(texto(LOREM)),
        h("Lorem ipsum"),
        p(texto(LOREM)),
      ]),
      entrada("ejemplo-6", 48, { titulo: "¿Cuántas sesiones se necesitan para obtener resultados?", tema: "Proceso", resumen: "Depende de muchas variables, como el tipo de problema y la frecuencia de las sesiones.", foto: { ...planta, y: 60 } }, [
        p(texto("Depende de muchas variables, como el tipo de problema y la frecuencia de las sesiones.")),
        p(texto(LOREM)),
      ]),
    ],
  }
}
