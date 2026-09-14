import { estudios } from "../data/site"
import Reveal from "./Reveal"

export default function Estudios() {
  return (
    <section id="estudios" className="flex min-h-screen items-center bg-[var(--bg-alt)]">
      <Reveal direction="left" className="mx-auto w-full max-w-6xl px-6 py-20">
        <div className="mb-12 text-center">
          <p className="mb-3 font-medium text-[var(--accent)]">Estudios</p>
          <h2 className="font-serif text-3xl text-[var(--text)] md:text-4xl">
            Formación académica
          </h2>
        </div>

        <ul className="mx-auto max-w-2xl space-y-6">
          {estudios.map((item) => (
            <li
              key={item.title}
              className="rounded-2xl border border-[var(--border)] border-l-4 border-l-[var(--brand-green)] bg-[var(--surface)] p-6 shadow-sm"
            >
              <h3 className="font-serif text-lg text-[var(--text)]">{item.title}</h3>
              <p className="text-sm text-[var(--text-muted)]">{item.place}</p>
            </li>
          ))}
        </ul>
      </Reveal>
    </section>
  )
}
