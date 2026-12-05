import { Link } from 'react-router';
import { signOut } from './auth';
import { Icon } from './Icon';
import { PageTitle } from './PageTitle';
import { moreTabs } from './Shell';

const row = 'flex min-h-14 items-center justify-between border-b border-line-soft px-4 font-semibold text-ink last:border-b-0 hover:bg-surface-2';

/** Phone only in practice: the tabs that do not fit the bottom bar (Ayuda among them), then Salir. */
export function More() {
  return (
    <>
      <PageTitle title="Más" />
      <nav aria-label="Más secciones" className="overflow-hidden rounded-card border border-line bg-surface shadow-card">
        {moreTabs.map((tab) => (
          <Link key={tab.path} to={`/${tab.path}`} className={row}>
            {tab.label}
            <Icon name="chevron" size={20} strokeWidth={2} />
          </Link>
        ))}
      </nav>
      <div className="overflow-hidden rounded-card border border-line bg-surface shadow-card">
        <button type="button" onClick={() => void signOut()} className="flex min-h-14 w-full items-center px-4 text-left font-semibold text-accent-ink hover:bg-surface-2">
          Salir
        </button>
      </div>
    </>
  );
}
