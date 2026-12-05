import { isValidElement, type ReactElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { AccessForm } from './Ajustes';
import { MoneyField } from './form';

// Ajustes > Seguridad: each form that opens under Email, Contraseña or Google has Cancelar, which closes it.

/** The elements of a tree whose text is `text`. */
function find(node: ReactNode, text: string): ReactElement<{ children?: ReactNode; onClick?: () => void; type?: string }>[] {
  if (!isValidElement<{ children?: ReactNode }>(node)) return Array.isArray(node) ? node.flatMap((n) => find(n, text)) : [];
  const own = node.props.children === text ? [node] : [];
  return [...own, ...find(node.props.children, text)];
}

describe('Seguridad forms', () => {
  const props = { onSubmit: vi.fn(), onCancel: vi.fn(), submit: 'Guardar contraseña', disabled: false, error: null, children: <input aria-label="Contraseña nueva" /> };

  it('offer Cancelar beside their action, a plain button that does not submit', () => {
    const html = renderToStaticMarkup(<AccessForm {...props} />);
    expect(html).toMatch(/<button type="submit"[^>]*>Guardar contraseña<\/button><button type="button"[^>]*>Cancelar<\/button>/);
  });

  it('close with Cancelar, sending nothing', () => {
    const [cancel] = find(AccessForm(props), 'Cancelar');
    cancel.props.onClick?.();
    expect(props.onCancel).toHaveBeenCalledOnce();
    expect(props.onSubmit).not.toHaveBeenCalled();
  });
});

describe('price fields in Ajustes', () => {
  it('say a price over 9.999,99 € is too high, and take 0 €', () => {
    const field = (cents: number) => renderToStaticMarkup(<MoneyField id="p" label="Precio online" cents={cents} onChange={() => {}} />);
    expect(field(1_000_000)).toContain('Como mucho 9.999,99 €');
    expect(field(0)).not.toContain('role="alert"');
  });

  it('do not ask for an amount before she has been to an empty one (a new account)', () => {
    const empty = renderToStaticMarkup(<MoneyField id="p" label="Precio online" cents={NaN} onChange={() => {}} />);
    expect(empty).not.toContain('Escribe un importe');
    expect(empty).toContain('aria-invalid="false"');
  });
});
