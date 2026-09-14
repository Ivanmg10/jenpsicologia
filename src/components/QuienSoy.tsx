import { siteInfo } from "../data/site"
import Reveal from "./Reveal"

export default function QuienSoy() {
  return (
    <section id="quien-soy" className="flex min-h-screen items-center bg-[var(--bg-alt)]">
      <Reveal
        direction="right"
        className="mx-auto grid w-full max-w-6xl items-center gap-12 px-6 py-20 md:grid-cols-2"
      >
        <div className="order-2 flex aspect-square w-full items-center justify-center rounded-3xl bg-[var(--placeholder-bg)] text-[var(--placeholder-text)] md:order-1">
          Foto profesional
        </div>

        <div className="order-1 md:order-2">
          <p className="mb-3 font-medium text-[var(--accent)]">Quién soy</p>
          <h2 className="mb-6 font-serif text-3xl text-[var(--text)] md:text-4xl">
            {siteInfo.name}
          </h2>
          <p className="mb-4 text-[var(--text-muted)]">
            Texto de presentación personal de ejemplo — enfoque terapéutico, años de
            experiencia y filosofía de trabajo. Se reemplaza con el contenido real más
            adelante.
          </p>
          <p className="text-[var(--text-muted)]">
            Segundo párrafo de ejemplo con más detalle sobre la forma de trabajar y el tipo
            de espacio que se ofrece en las sesiones.
          </p>
        </div>
      </Reveal>
    </section>
  )
}
