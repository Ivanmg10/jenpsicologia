import { siteInfo } from "../data/site"
import Reveal from "./Reveal"

export default function Reviews() {
  return (
    <section id="reviews" className="flex min-h-screen items-center bg-[var(--bg-alt)]">
      <Reveal
        direction="left"
        className="mx-auto flex w-full max-w-3xl flex-col items-center px-6 py-24 text-center"
      >
        <p className="mb-3 font-medium text-[var(--accent)]">Reviews</p>
        <h2 className="mb-6 font-serif text-3xl text-[var(--text)] md:text-4xl lg:text-5xl">
          Lo que dicen mis pacientes
        </h2>
        <div className="mb-8 text-3xl text-[var(--brand-red)]" aria-hidden="true">
          ★★★★★
        </div>
        <p className="mb-10 max-w-xl text-lg text-[var(--text-muted)]">
          Podés leer las opiniones y reseñas reales de pacientes en mi perfil de Doctoralia,
          donde también podés reservar tu cita.
        </p>
        <a
          href={siteInfo.doctoralia}
          target="_blank"
          rel="noreferrer"
          className="inline-block rounded-full bg-[var(--brand-red)] px-8 py-3 font-medium text-white transition-colors hover:bg-[var(--brand-red-hover)]"
        >
          Ver reseñas en Doctoralia
        </a>
      </Reveal>
    </section>
  )
}
