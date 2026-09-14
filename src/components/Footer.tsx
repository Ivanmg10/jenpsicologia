import { siteInfo } from "../data/site"

export default function Footer() {
  return (
    <footer className="border-t border-[var(--border)] py-8">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-2 px-6 text-sm text-[var(--text-muted)] md:flex-row md:justify-between">
        <p>
          © {new Date().getFullYear()} {siteInfo.name}. Todos los derechos reservados.
        </p>
        <a
          href={siteInfo.instagram}
          target="_blank"
          rel="noreferrer"
          className="hover:text-[var(--accent)]"
        >
          Instagram
        </a>
      </div>
    </footer>
  )
}
