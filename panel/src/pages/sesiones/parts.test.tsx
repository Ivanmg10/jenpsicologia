import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';

// The month and day fields beside the arrows, called as plain functions: no DOM here, so their hooks are stubbed.
vi.mock('react', async (original) => ({ ...(await original<typeof import('react')>()), useRef: () => ({ current: null }), useEffect: () => {} }));

const { JumpTo } = await import('./parts');
type Field = ReactElement<{ onBlur: (e: { target: { value: string } }) => void }>;

describe('JumpTo', () => {
  it('shows the month on screen again when she clears the field or leaves it half typed', () => {
    const onJump = vi.fn();
    const field = JumpTo({ kind: 'month', value: '2026-11', onJump }) as Field;
    for (const typed of ['', '2026-1', '2026-11']) {
      const target = { value: typed };
      field.props.onBlur({ target });
      expect(target.value).toBe('2026-11');
    }
    expect(onJump).not.toHaveBeenCalled();
  });
});
