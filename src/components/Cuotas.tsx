import { cuotas, cuotasIntro, siteInfo } from "../data/site"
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
          <h2 className="mb-3 font-serif text-3xl text-[var(--text)] md:text-4xl lg:text-5xl">
            Valor de las sesiones
          </h2>
          <p className="text-[var(--text-muted)]">{cuotasIntro}</p>
        </div>

        <div className="mx-auto grid max-w-4xl gap-8 md:grid-cols-2">
          {cuotas.map((item) => (
            <div
              key={item.title}
              className={`flex flex-col rounded-[var(--radius-card)] border bg-[var(--surface)] p-8 shadow-sm ${
                item.highlighted
                  ? "border-2 border-[var(--brand-red)]"
                  : "border-[var(--border)]"
              }`}
            >
              <div className="mb-4 flex items-center justify-between">
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--bg-alt)] text-[var(--accent-2)]">
                  <ModeIcon mode={item.mode} />
                </span>
              </div>
              <h3 className="font-serif text-xl text-[var(--text)]">{item.title}</h3>
              <p className="my-4 flex items-baseline gap-2">
                <span className="text-3xl font-semibold text-[var(--accent-2)]">
                  {item.price}
                </span>
                <span className="text-sm text-[var(--text-muted)]">/ {item.duration}</span>
              </p>
              {item.mode === "presencial" ? (
                <a
                  href={siteInfo.mapsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-sm text-[var(--text-muted)] underline underline-offset-4 hover:text-[var(--accent)]"
                >
                  {item.description}
                </a>
              ) : (
                <p className="text-sm text-[var(--text-muted)]">{item.description}</p>
              )}
              <div className="mt-auto pt-6">
                <a
                  href="#contacto"
                  className={`inline-block rounded-full px-6 py-3 font-medium transition-colors ${
                    item.highlighted
                      ? "bg-[var(--brand-red)] text-white hover:bg-[var(--brand-red-hover)]"
                      : "border border-[var(--brand-red)] text-[var(--brand-red)] hover:bg-[var(--brand-red)] hover:text-white"
                  }`}
                >
                  Reservar {item.title.toLowerCase()}
                </a>
              </div>
            </div>
          ))}
        </div>
      </Reveal>
    </section>
  )
}
