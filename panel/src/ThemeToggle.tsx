import type { Theme } from './domain/types';
import { Icon, type IconName } from './Icon';
import { chooseTheme, useTheme } from './theme';

const options: { theme: Theme; icon: IconName; label: string; title: string }[] = [
  { theme: 'auto', icon: 'device', label: 'Tema automático (dispositivo)', title: 'Automático' },
  { theme: 'dia', icon: 'sun', label: 'Tema de día', title: 'Día' },
  { theme: 'noche', icon: 'moon', label: 'Tema de noche', title: 'Noche' },
];

export function ThemeToggle() {
  const selected = useTheme();
  return (
    <div role="group" aria-label="Tema" className="flex items-center gap-0.5 rounded-full border border-line bg-page p-[3px]">
      {options.map(({ theme, icon, label, title }) => (
        <button
          key={theme}
          type="button"
          aria-pressed={selected === theme}
          aria-label={label}
          title={title}
          onClick={() => chooseTheme(theme)}
          className={`grid size-11 place-items-center rounded-full text-ink sm:h-9 sm:w-10 ${
            selected === theme ? 'bg-surface' : 'hover:bg-surface-2'
          }`}
        >
          <Icon name={icon} size={18} strokeWidth={1.8} />
        </button>
      ))}
    </div>
  );
}
