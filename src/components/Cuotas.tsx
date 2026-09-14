import { cuotas } from "../data/site"
import Reveal from "./Reveal"

export default function Cuotas() {
  return (
    <section id="cuotas" className="flex min-h-screen items-center">
      <Reveal direction="right" className="mx-auto w-full max-w-6xl px-6 py-24">
        <div className="mb-16 text-center">
          <p className="mb-3 font-medium text-[var(--accent)]">Cuotas</p>
          <h2 className="font-serif text-3xl text-[var(--text)] md:text-4xl lg:text-5xl">
            Valor de las sesiones
          </h2>
        </div>

        <div className="mx-auto grid max-w-3xl gap-8 md:grid-cols-2">
          {cuotas.map((item) => (
            <div
              key={item.title}
              className={`flex flex-col rounded-2xl border bg-[var(--surface)] p-8 shadow-sm ${
                item.highlighted
                  ? "border-2 border-[var(--brand-red)]"
                  : "border-[var(--border)]"
              }`}
            >
              {item.highlighted && (
                <span className="mb-4 w-fit rounded-full bg-[var(--brand-red)] px-3 py-1 text-xs font-semibold text-white">
                  En Murcia
                </span>
              )}
              <h3 className="font-serif text-xl text-[var(--text)]">{item.title}</h3>
              <p className="my-4 flex items-baseline gap-2">
                <span className="text-3xl font-semibold text-[var(--accent-2)]">
                  {item.price}
                </span>
                <span className="text-sm text-[var(--text-muted)]">/ {item.duration}</span>
              </p>
              <p className="mb-6 text-sm text-[var(--text-muted)]">{item.description}</p>
              <ul className="mt-auto space-y-3 border-t border-[var(--border)] pt-6">
                {item.features.map((feature) => (
                  <li
                    key={feature}
                    className="flex items-start gap-2 text-sm text-[var(--text-muted)]"
                  >
                    <span className="text-[var(--brand-green)]" aria-hidden="true">
                      ✓
                    </span>
                    {feature}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Reveal>
    </section>
  )
}
