import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Marks that carry meaning without text stand out from the card at 3:1 at least (WCAG 2.2, 1.4.11), in Día and in Noche,
// with the theme's own tokens (styles.css).

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const css = read('./styles.css');
const darkAt = css.indexOf('@variant dark {');
/** A theme's tokens: --name: #rrggbb. */
const tokens = (block: string) => Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6});/g)].map((m) => [m[1], m[2]]));
const themes = { 'Día': tokens(css.slice(css.indexOf(':root {'), darkAt)), Noche: tokens(css.slice(darkAt, css.indexOf('}', darkAt))) };

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

describe('non-text contrast in both themes', () => {
  for (const [theme, t] of Object.entries(themes)) {
    it(`${theme}: a colour swatch's ring (muted) on the card and on its hover`, () => {
      expect(contrast(t.muted, t.surface)).toBeGreaterThanOrEqual(3);
      expect(contrast(t.muted, t['surface-2'])).toBeGreaterThanOrEqual(3);
    });
    it(`${theme}: a Previsto bar's outline (accent-ink) on the card`, () => {
      expect(contrast(t['accent-ink'], t.surface)).toBeGreaterThanOrEqual(3);
    });
  }

  it('the swatches and the Previsto bars are drawn with those tokens, not a faint line or a see-through fill alone', () => {
    const plantilla = read('./pages/ajustes/sections/Plantilla.tsx');
    expect(plantilla).toContain('className="size-4 rounded-full border border-muted" style={{ background: c }}');
    expect(plantilla).toContain('[&::-webkit-color-swatch]:border-muted');
    const ingresos = read('./pages/ingresos/Ingresos.tsx');
    expect(ingresos).toMatch(/<rect [^>]*y=\{y\(s\.expected\)[^>]*className="fill-accent-ink\/15 stroke-accent-ink"/);
    expect(ingresos).toContain('border-[1.5px] border-accent-ink bg-accent-ink/15');
    // The month open in the chart is underlined in the solid colour, not only shaded.
    expect(ingresos).toContain("'border-accent-ink bg-accent-ink/10'");
    expect(ingresos).not.toMatch(/opacity(=\{0\.3\}|-30)/);
  });
});
