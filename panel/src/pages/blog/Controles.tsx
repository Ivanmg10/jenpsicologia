import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { LinkButton, Chip } from '../../ui';
import { Icon, type IconName } from '../../Icon';
import type { Entrada } from '../../../../src/blog/modelo';
import { cambios } from './entradas';

export function Estado({ entrada }: { entrada: Entrada }) {
  if (!entrada.publicada) return <Chip>Borrador</Chip>;
  if (!cambios(entrada)) return <Chip tone="ok">Publicada</Chip>;
  return <Chip tone="warn"><span className="sm:hidden">Con cambios</span><span className="max-sm:hidden">Cambios sin publicar</span></Chip>;
}

export function Volver() {
  return <LinkButton to="/blog" variant="ghost" aria-label="Volver al blog" className="self-start max-sm:w-11">
    <Icon name="back" /><span className="max-sm:hidden">Blog</span>
  </LinkButton>;
}

export function Accion({ icon, label, onClick, disabled, pressed, className = '' }: {
  icon: IconName; label: string; onClick: () => void; disabled?: boolean; pressed?: boolean; className?: string;
}) {
  return <button type="button" className={`grid size-11 shrink-0 place-items-center rounded-control hover:bg-surface-2 disabled:opacity-40 ${className}`}
    aria-label={label} title={label} aria-pressed={pressed} disabled={disabled} onClick={onClick}><Icon name={icon} /></button>;
}

export function Dialogo({ titulo, cerrar, children, grande = false }: {
  titulo: string; cerrar: () => void; children: ReactNode; grande?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useLayoutEffect(() => {
    const d = ref.current!;
    d.showModal();
    d.querySelector<HTMLElement>('[data-focus]')?.focus();
    return () => d.close();
  }, []);
  return createPortal(
    <dialog ref={ref} aria-labelledby={id} onCancel={cerrar} className={grande ? 'blog-preview' : 'blog-dialog'}>
      <h2 id={id} className={grande ? 'sr-only' : 'mb-3 font-serif text-[22px] font-medium'}>{titulo}</h2>
      {children}
    </dialog>, document.body);
}

export type Opcion = { label: string; action: () => void; detail?: string; icon?: string; checked?: boolean; disabled?: boolean };

export function Menu({ anchor, options, close }: { anchor: HTMLElement; options: Opcion[]; close: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ top: 0, left: 0 });
  useLayoutEffect(() => {
    const m = ref.current!;
    const place = () => {
      const r = anchor.getBoundingClientRect();
      const top = r.bottom + m.offsetHeight + 8 > innerHeight ? r.top - m.offsetHeight - 6 : r.bottom + 6;
      setPos({ top: Math.max(8, Math.min(top, innerHeight - m.offsetHeight - 8)), left: Math.max(8, Math.min(r.left, document.documentElement.clientWidth - m.offsetWidth - 8)) });
    };
    place();
    (m.querySelector<HTMLElement>('[aria-checked=true]') ?? m.querySelector<HTMLElement>('button:enabled'))?.focus({ preventScroll: true });
    const outside = (e: PointerEvent) => { if (!m.contains(e.target as Node)) close(); };
    document.addEventListener('pointerdown', outside);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place);
    return () => {
      document.removeEventListener('pointerdown', outside);
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place);
    };
  }, [anchor, close]);
  return createPortal(
    <div role="menu" ref={ref} style={pos} className={`blog-menu ${options[0].detail ? 'w-[310px]' : 'w-[220px]'}`}
      onKeyDown={(e) => {
        if (e.key === 'Escape' || e.key === 'Tab') {
          close();
          (anchor.closest<HTMLElement>('[contenteditable=true]') ?? anchor).focus({ preventScroll: true });
        }
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          const items = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('button:enabled'));
          const i = items.indexOf(e.target as HTMLButtonElement);
          items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus();
        }
      }}>
      {options.map(({ label, detail, icon, checked, action, disabled }) =>
        <button type="button" key={label} role={checked === undefined ? 'menuitem' : 'menuitemradio'} aria-checked={checked}
          tabIndex={-1} disabled={disabled} onClick={() => { close(); anchor.focus({ preventScroll: true }); action(); }}>
          {icon && <span aria-hidden="true" className="grid h-10 w-11 shrink-0 place-items-center rounded-lg border border-line bg-[#ece1d3] font-serif text-xl text-[#2a211b]">{icon}</span>}
          <span><b className="font-semibold">{label}</b>{detail && <small className="block text-[13px] text-muted">{detail}</small>}</span>
        </button>)}
    </div>, document.body);
}
