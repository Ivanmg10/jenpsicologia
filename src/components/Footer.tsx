import { siteInfo } from "../data/site"
import { OPEN_ANALYTICS_PREFERENCES_EVENT } from "../analytics/googleAnalytics"

export default function Footer() {
  return (
    <footer className="border-t border-[var(--border)] py-8">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-2 px-6 text-center text-sm text-[var(--text-muted)] md:flex-row md:justify-between md:text-left">
        <p>
          © {new Date().getFullYear()} {siteInfo.brandName} — {siteInfo.fullName}. Colegiada{" "}
          {siteInfo.colegiado} ({siteInfo.colegio}).
        </p>
        <div className="flex flex-wrap items-center justify-center gap-4">
          <a href="/aviso-legal" className="hover:text-[var(--accent)] max-md:py-3">
            Aviso legal
          </a>
          <a href="/privacidad" className="hover:text-[var(--accent)] max-md:py-3">
            Privacidad y cookies
          </a>
          <button
            type="button"
            onClick={() => window.dispatchEvent(new Event(OPEN_ANALYTICS_PREFERENCES_EVENT))}
            className="hover:text-[var(--accent)] max-md:py-3"
          >
            Preferencias de analítica
          </button>
          <a
            href={siteInfo.doctoralia}
            target="_blank"
            rel="noreferrer"
            className="hover:text-[var(--accent)] max-md:py-3"
          >
            Doctoralia
          </a>
        </div>
      </div>
    </footer>
  )
}
