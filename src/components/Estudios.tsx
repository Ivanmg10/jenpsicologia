import { estudios } from "../data/site"
import Reveal from "./Reveal"

export default function Estudios() {
  return (
    <section id="estudios" className="flex min-h-screen items-center bg-[var(--bg-alt)]">
      <Reveal direction="left" className="mx-auto w-full max-w-6xl px-6 py-24">
        <div className="mb-16 text-center">
          <p className="mb-3 font-medium text-[var(--accent)]">Estudios</p>
          <h2 className="font-serif text-3xl text-[var(--text)] md:text-4xl lg:text-5xl">
            Formación académica
          </h2>
        </div>

        <div className="grid gap-8 md:grid-cols-3">
          {estudios.map((item) => (
            <div
              key={item.title}
              className="flex flex-col rounded-2xl border border-[var(--border)] border-t-4 border-t-[var(--brand-green)] bg-[var(--surface)] p-8 shadow-sm"
            >
              <h3 className="mb-2 font-serif text-xl text-[var(--text)]">{item.title}</h3>
              <p className="mb-4 text-sm font-medium text-[var(--accent-2)]">{item.place}</p>
              <p className="text-[var(--text-muted)]">{item.description}</p>
            </div>
          ))}
        </div>
      </Reveal>
    </section>
  )
}
