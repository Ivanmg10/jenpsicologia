import rotulo from "../assets/eden-rotulo-transparente.png"
import { navLinks, siteInfo } from "../data/site"
import { OPEN_ANALYTICS_PREFERENCES_EVENT } from "../analytics/googleAnalytics"

const columnTitle = "mb-3 font-serif text-lg text-[var(--text)]"
const columnLink = "hover:text-[var(--accent)] max-md:inline-block max-md:py-1.5"

export default function Footer() {
  const sectionLinks = navLinks.slice(0, -1)
  const ctaLink = navLinks[navLinks.length - 1]

  return (
    <footer className="border-t border-[var(--border)] text-sm text-[var(--text-muted)]">
      <div className="mx-auto grid max-w-6xl gap-10 px-6 py-12 md:grid-cols-[1.4fr_1fr_1.2fr] max-md:py-10">
        <div>
          <a href="#inicio" aria-label={siteInfo.brandName} className="inline-block">
            <img src={rotulo} alt="" width={900} height={419} className="h-16 w-auto" />
          </a>
          <p className="mt-3 max-w-xs">{siteInfo.tagline}.</p>
          <a
            href={ctaLink.href}
            className="mt-5 inline-block rounded-full bg-[var(--brand-red)] px-5 py-2.5 font-medium text-white transition-colors hover:bg-[var(--brand-red-hover)]"
          >
            {ctaLink.label}
          </a>
        </div>

        <nav aria-label="Secciones" className="max-md:hidden">
          <p className={columnTitle}>La consulta</p>
          <ul className="space-y-2 max-md:space-y-0">
            {sectionLinks.map((link) => (
              <li key={link.href}>
                <a href={link.href} className={columnLink}>
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="max-md:hidden">
          <p className={columnTitle}>Contacto</p>
          <ul className="space-y-2 max-md:space-y-0">
            <li>
              <a href={`mailto:${siteInfo.email}`} className={`${columnLink} break-all`}>
                {siteInfo.email}
              </a>
            </li>
            <li>
              <a href={`tel:${siteInfo.telefono.replace(/\s/g, "")}`} className={columnLink}>
                {siteInfo.telefono}
              </a>
            </li>
            <li>
              <a href={siteInfo.mapsUrl} target="_blank" rel="noreferrer" className={columnLink}>
                {siteInfo.direccionPresencial}
              </a>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-[var(--border)]">
        <p className="mx-auto max-w-6xl px-6 py-5 text-center md:text-left">
          Esta web no atiende urgencias. Si estás pensando en hacerte daño, llama al{" "}
          <a href="tel:024" className="font-medium text-[var(--accent)] underline underline-offset-4">
            024
          </a>{" "}
          (línea de atención a la conducta suicida, gratuita y 24 h) o al{" "}
          <a href="tel:112" className="font-medium text-[var(--accent)] underline underline-offset-4">
            112
          </a>
          .
        </p>
      </div>

      <div className="bg-[var(--bg-alt)]">
        <div className="mx-auto flex max-w-6xl flex-col items-center gap-2 px-6 py-5 text-center text-xs md:flex-row md:justify-between md:text-left">
          <p>
            © {new Date().getFullYear()} {siteInfo.brandName} — {siteInfo.fullName}. Colegiada{" "}
            {siteInfo.colegiado} ({siteInfo.colegio}).
          </p>
          <div className="flex flex-wrap items-center justify-center gap-x-4">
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
      </div>
    </footer>
  )
}
