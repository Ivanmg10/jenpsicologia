import { isValidElement, type ReactElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { AccessForm } from './Ajustes';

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
