import { paraMi } from "../data/site"

function LeafIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 21c8 0 14-6 14-14V5h-2C9 5 5 11 5 19v2Z" />
      <path d="M5 21c4-6 8-9 14-11" />
    </svg>
  )
}

export default function ParaMi() {
  return (
    <div
      id="para-mi"
      className="relative mx-auto mt-12 w-full max-w-4xl overflow-hidden rounded-[var(--radius-feature)] bg-gradient-to-br from-[var(--dark-surface)] to-[#1c140f] px-8 py-12 shadow-xl ring-1 ring-black/5 md:px-14 md:py-16"
    >
      <div
        className="pointer-events-none absolute -top-20 -right-20 h-64 w-64 rounded-full opacity-25 blur-3xl"
        style={{ background: "var(--brand-green)" }}
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -bottom-24 -left-16 h-56 w-56 rounded-full opacity-20 blur-3xl"
        style={{ background: "var(--pill-terracotta)" }}
        aria-hidden="true"
      />

      <div className="relative grid gap-10 md:grid-cols-2 md:items-center">
        <div>
          <p className="mb-3 flex items-center gap-2 text-sm font-semibold tracking-[0.08em] text-[var(--dark-eyebrow)] uppercase">
            <LeafIcon />
            {paraMi.eyebrow}
          </p>
          <h3 className="mb-5 text-balance font-serif text-3xl leading-snug text-[var(--dark-heading)] md:text-4xl">
            {paraMi.heading}
          </h3>
          <p className="max-w-md leading-relaxed text-[var(--dark-muted)]">{paraMi.description}</p>
        </div>

        <div className="flex flex-wrap gap-3 md:justify-end">
          {paraMi.tags.map((tag, i) => (
            <span
              key={tag}
              className="rounded-full px-5 py-3 text-sm font-semibold text-white shadow-sm transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-md"
              style={{
                backgroundColor: i % 2 === 0 ? "var(--pill-terracotta)" : "var(--brand-green)",
              }}
            >
              {tag}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}
