import { proceso, procesoIntro } from "../data/site"
import Disclosure from "./Disclosure"

export default function Proceso() {
  return (
    <section id="proceso">
      <div className="mx-auto w-full max-w-6xl px-6 py-10 md:py-16">
        <div className="mx-auto mb-6 max-w-2xl text-center md:mb-10">
          <h2 className="mb-3 font-serif text-3xl text-[var(--text)] md:text-4xl lg:text-5xl">
            Fases de la terapia
          </h2>
          <p className="text-[var(--text-muted)] max-md:hidden">{procesoIntro}</p>
        </div>

        {/* Línea de tiempo: en móvil vertical y en escritorio horizontal. Cada
            paso dibuja el tramo que lo une con el siguiente (::after), así el
            último no necesita caso especial. */}
        <ol className="mx-auto grid max-w-5xl md:grid-cols-3 md:gap-10">
          {proceso.map((item, i) => (
            <li
              key={item.title}
              className="relative grid grid-cols-[auto_1fr] items-center gap-x-4 pb-8 last:pb-0 md:block md:pb-0 md:text-center md:[&_h3_button]:justify-center [&:not(:last-child)]:after:absolute [&:not(:last-child)]:after:bg-[var(--border)] max-md:[&:not(:last-child)]:after:top-12 max-md:[&:not(:last-child)]:after:bottom-1 max-md:[&:not(:last-child)]:after:left-[1.375rem] max-md:[&:not(:last-child)]:after:w-0.5 md:[&:not(:last-child)]:after:top-[1.375rem] md:[&:not(:last-child)]:after:left-[calc(50%+2.25rem)] md:[&:not(:last-child)]:after:-right-[calc(50%+0.25rem)] md:[&:not(:last-child)]:after:h-0.5"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--brand-red)] font-serif text-lg font-semibold text-white ring-8 ring-[var(--bg)] md:mx-auto md:mb-6">
                {i + 1}
              </span>
              <Disclosure title={item.title} className="col-start-2 md:mx-auto md:max-w-xs">
                {item.description}
              </Disclosure>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
