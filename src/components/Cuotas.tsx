import { cuotas, cuotasIntro, siteInfo } from "../data/site"

const [firstPlan] = cuotas
const samePrice = cuotas.every((item) => item.price === firstPlan.price && item.duration === firstPlan.duration)

function SessionPrice({ price, duration, shared = false }: { price: string; duration: string; shared?: boolean }) {
  return (
    <p className="mt-4 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 text-sm text-[var(--text-muted)]">
      <span className={`font-serif leading-none whitespace-nowrap text-[var(--accent-2)] tabular-nums ${shared ? "text-5xl md:text-6xl" : "text-2xl"}`}>
        {price}
      </span>
      <span>/ {duration} por sesión</span>
    </p>
  )
}

export default function Cuotas() {
  return (
    <section id="cuotas">
      <div className="mx-auto grid w-full max-w-6xl items-center gap-4 px-6 py-12 md:py-20 xl:grid-cols-[max-content_minmax(0,1fr)] xl:gap-12">
        <div>
          <h2 className="font-serif text-3xl leading-tight text-[var(--text)] md:text-4xl lg:text-[2.5rem]">Valor de las sesiones</h2>
          <p className="mt-4 max-w-md text-[var(--text-muted)]">{cuotasIntro}</p>
          {samePrice && <SessionPrice price={firstPlan.price} duration={firstPlan.duration} shared />}
        </div>

        <ul className="grid gap-3 md:grid-cols-2">
          {cuotas.map((item) => (
            <li
              key={item.title}
              className="flex min-w-0 flex-col items-start rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5"
            >
              <h3 className="font-serif text-xl text-[var(--text)]">{item.title}</h3>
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
              {!samePrice && <SessionPrice price={item.price} duration={item.duration} />}
              <div className="mt-auto pt-4">
                <a
                  href="#contacto"
                  className={`relative inline-flex h-9 items-center justify-center rounded-full px-4 text-center text-sm font-medium transition-colors after:absolute after:inset-x-0 after:-inset-y-1 ${
                    item.highlighted
                      ? "bg-[var(--brand-red)] text-white hover:bg-[var(--brand-red-hover)]"
                      : "text-[var(--brand-red)] inset-ring inset-ring-[var(--brand-red)] hover:bg-[var(--brand-red)] hover:text-white"
                  }`}
                >
                  Reservar {item.title.toLowerCase()}
                </a>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
