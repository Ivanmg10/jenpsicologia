import { cuotas, cuotasIntro } from "../data/site"
import Reveal from "./Reveal"

function ModeIcon({ mode }: { mode: "online" | "presencial" }) {
  if (mode === "online") {
    return (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
        <rect x="3" y="4" width="18" height="12" rx="1.5" />
        <path strokeLinecap="round" d="M2 19h20" />
      </svg>
    )
  }
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M12 21s-7-6.1-7-11.5C5 5.9 8.1 3 12 3s7 2.9 7 6.5C19 14.9 12 21 12 21Z" />
      <circle cx="12" cy="9.5" r="2.3" />
    </svg>
  )
}

export default function Cuotas() {
  return (
    <section id="cuotas">
      <Reveal direction="right" className="mx-auto w-full max-w-6xl px-6 py-16">
        <div className="mx-auto mb-10 max-w-2xl text-center">
          <p className="mb-3 font-medium text-[var(--accent)]">Cuotas</p>
          <h2 className="mb-3 font-serif text-3xl text-[var(--text)] md:text-4xl lg:text-5xl">
            Valor de las sesiones
          </h2>
          <p className="text-[var(--text-muted)]">{cuotasIntro}</p>
        </div>

        <div className="mx-auto grid max-w-4xl gap-8 md:grid-cols-2">
          {cuotas.map((item) => (
            <div
              key={item.title}
              className={`flex flex-col rounded-2xl border bg-[var(--surface)] p-8 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-xl ${
                item.highlighted
                  ? "border-2 border-[var(--brand-red)]"
                  : "border-[var(--border)]"
              }`}
            >
              <div className="mb-4 flex items-center justify-between">
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--bg-alt)] text-[var(--accent-2)]">
                  <ModeIcon mode={item.mode} />
                </span>
                {item.highlighted && (
                  <span className="w-fit rounded-full bg-[var(--brand-red)] px-3 py-1 text-xs font-semibold text-white">
                    En Murcia
                  </span>
                )}
              </div>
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
