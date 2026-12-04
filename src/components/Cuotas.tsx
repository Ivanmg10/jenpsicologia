import { cuotas, cuotasIntro, siteInfo } from "../data/site"

function ModeIcon({ mode }: { mode: "online" | "presencial" }) {
  const common = {
    width: 22,
    height: 22,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    "aria-hidden": true,
    focusable: false,
  } as const

  if (mode === "online") {
    return (
      <svg {...common}>
        <rect x="3" y="4" width="18" height="12" rx="1.5" />
        <path strokeLinecap="round" d="M2 19h20" />
      </svg>
    )
  }
  return (
    <svg {...common}>
      <path d="M12 21s-7-6.1-7-11.5C5 5.9 8.1 3 12 3s7 2.9 7 6.5C19 14.9 12 21 12 21Z" />
      <circle cx="12" cy="9.5" r="2.3" />
    </svg>
  )
}

// Las dos modalidades cuestan lo mismo: el precio se dice una vez, en grande,
// en lugar de repetirlo en dos tarjetas y destacar una sin motivo. Si algún
// día difieren, cada fila vuelve a mostrar el suyo.
const [firstPlan] = cuotas
const samePrice = cuotas.every((item) => item.price === firstPlan.price && item.duration === firstPlan.duration)

export default function Cuotas() {
  return (
    <section id="cuotas">
      <div className="mx-auto grid w-full max-w-6xl items-center gap-8 px-6 py-12 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:gap-16 md:py-24">
        <div>
          <h2 className="font-serif text-3xl leading-tight text-[var(--text)] md:text-5xl">Valor de las sesiones</h2>
          <p className="mt-4 max-w-md text-[var(--text-muted)]">{cuotasIntro}</p>
        </div>

        <div className="rounded-[var(--radius-feature)] border border-[var(--border)] bg-[var(--surface)] p-6 md:p-10">
          {samePrice && (
            <p className="flex flex-wrap items-baseline gap-x-3">
              <span className="font-serif text-6xl leading-none text-[var(--accent-2)] tabular-nums md:text-7xl">
                {firstPlan.price}
              </span>
              <span className="text-[var(--text-muted)]">/ {firstPlan.duration} por sesión</span>
            </p>
          )}

          <ul className={`divide-y divide-[var(--border)] ${samePrice ? "mt-8 border-t border-[var(--border)]" : ""}`}>
            {cuotas.map((item) => (
              <li key={item.title} className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 py-5 last:pb-0">
                <span className="mt-0.5 flex h-10 w-10 items-center justify-center rounded-full bg-[var(--bg-alt)] text-[var(--accent-2)]">
                  <ModeIcon mode={item.mode} />
                </span>
                <div>
                  <h3 className="font-serif text-xl text-[var(--text)]">
                    {item.title}
                    {!samePrice && (
                      <span className="ml-2 font-sans text-base text-[var(--accent-2)]">
                        {item.price} / {item.duration}
                      </span>
                    )}
                  </h3>
                  {item.mode === "presencial" ? (
                    <a
                      href={siteInfo.mapsUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1 inline-block text-sm text-[var(--text-muted)] underline decoration-[var(--border-strong)] underline-offset-4 hover:text-[var(--accent)]"
                    >
                      {item.description}
                    </a>
                  ) : (
                    <p className="mt-1 text-sm text-[var(--text-muted)]">{item.description}</p>
                  )}
                  <div className="mt-4">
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
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}
