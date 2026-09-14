import { siteInfo } from "../data/site"

export default function Footer() {
  return (
    <footer className="border-t border-[var(--border)] py-8">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-2 px-6 text-center text-sm text-[var(--text-muted)] md:flex-row md:justify-between md:text-left">
        <p>
          © {new Date().getFullYear()} {siteInfo.brandName} — {siteInfo.fullName}. Colegiada{" "}
          {siteInfo.colegiado} ({siteInfo.colegio}).
        </p>
        <a
          href={siteInfo.doctoralia}
          target="_blank"
          rel="noreferrer"
          className="hover:text-[var(--accent)]"
        >
          Doctoralia
        </a>
      </div>
    </footer>
  )
}
