import { cuotas } from "../data/site"
import Reveal from "./Reveal"

export default function Cuotas() {
  return (
    <section id="cuotas" className="flex min-h-screen items-center bg-[var(--bg-alt)]">
      <Reveal direction="right" className="mx-auto w-full max-w-6xl px-6 py-20">
        <div className="mb-12 text-center">
          <p className="mb-3 font-medium text-[var(--accent)]">Cuotas</p>
          <h2 className="font-serif text-3xl text-[var(--text)] md:text-4xl">
            Valor de las sesiones
          </h2>
        </div>

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {cuotas.map((item) => (
            <div
              key={item.title}
              className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center shadow-sm"
            >
              <h3 className="font-serif text-lg text-[var(--text)]">{item.title}</h3>
              <p className="my-3 text-2xl font-semibold text-[var(--accent-2)]">
                {item.price}
              </p>
              <p className="text-sm text-[var(--text-muted)]">{item.description}</p>
            </div>
          ))}
        </div>
      </Reveal>
    </section>
  )
}
