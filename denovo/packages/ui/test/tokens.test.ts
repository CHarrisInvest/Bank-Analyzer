import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COLORS, DATA_COLORS, DENSITIES, DENSITY, THEMES, tokensCss, typeSizePx, type ThemeName } from '../src/index';

type Rgb = readonly [number, number, number];
const linear = (hex: string): Rgb => {
  const n = parseInt(hex.slice(1), 16);
  const channel = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return [channel(((n >> 16) & 255) / 255), channel(((n >> 8) & 255) / 255), channel((n & 255) / 255)];
};
const luminance = ([r, g, b]: Rgb) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
/** WCAG 2 contrast ratio. */
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(linear(a)), luminance(linear(b))].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};
const oklab = ([r, g, b]: Rgb): Rgb => {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
};
/** Color-vision-deficiency simulation, Machado, Oliveira and Fernandes (2009), severity 1. */
const CVD = {
  normal: [1, 0, 0, 0, 1, 0, 0, 0, 1],
  protan: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
  deutan: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881],
} as const;
const seen = (hex: string, kind: keyof typeof CVD): Rgb => {
  const [r, g, b] = linear(hex);
  const m = CVD[kind];
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  return oklab([clamp(m[0] * r + m[1] * g + m[2] * b), clamp(m[3] * r + m[4] * g + m[5] * b), clamp(m[6] * r + m[7] * g + m[8] * b)]);
};
/** Distance in OKLab × 100. */
const difference = (a: string, b: string, kind: keyof typeof CVD) => {
  const [x, y] = [seen(a, kind), seen(b, kind)];
  return 100 * Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
};
const hue = (hex: string) => {
  const [, a, b] = oklab(linear(hex));
  return (Math.atan2(b, a) * 180) / Math.PI;
};
const lightness = (hex: string) => oklab(linear(hex))[0];

describe('tokens.css', () => {
  it('is what tokens.ts generates (run `pnpm --filter @denovo/ui tokens` after changing tokens)', () => {
    const file = readFileSync(new URL('../src/styles/tokens.css', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
    expect(file).toBe(tokensCss());
  });

  it('declares every theme and density', () => {
    const css = tokensCss();
    for (const theme of THEMES) expect(css).toContain(`--surface-0: ${COLORS[theme].surface0};`);
    expect(css).toContain("[data-theme='ledger']");
    expect(css).toContain("[data-density='touch']");
    expect(css).toContain('prefers-reduced-motion');
  });
});

describe.each(THEMES)('%s theme', (theme: ThemeName) => {
  const c = COLORS[theme];
  const surfaces = [c.surface0, c.surface1, c.surface2, c.surfaceOverlay];

  it('keeps the six colors of the spec table', () => {
    const spec = { vault: ['#1B2A26', '#22342F', '#E4EAE1', '#9DB0A6', '#34504A', '#C9A24A'], ledger: ['#EEF2EC', '#F8FAF6', '#1D2A26', '#5B6E66', '#C8D3CB', '#8E6B1F'] }[theme];
    expect([c.surface0, c.surface1, c.ink, c.inkMuted, c.rule, c.brass]).toEqual(spec);
  });

  it('has text that meets WCAG AA (4.5:1) on every surface', () => {
    for (const surface of surfaces) {
      expect(contrast(c.ink, surface)).toBeGreaterThanOrEqual(7);
      for (const ink of [c.inkMuted, c.positive, c.caution, c.negative, c.info]) expect(contrast(ink, surface), `${ink} on ${surface}`).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast(c.onBrass, c.brass)).toBeGreaterThanOrEqual(4.5);
  });

  it('has control borders, the accent and chart marks that meet 3:1', () => {
    for (const surface of [c.surface0, c.surface1, c.surfaceOverlay]) {
      expect(contrast(c.ruleStrong, surface), `rule on ${surface}`).toBeGreaterThanOrEqual(3);
      expect(contrast(c.brass, surface), `brass on ${surface}`).toBeGreaterThanOrEqual(3);
    }
    for (const color of DATA_COLORS[theme].categorical) expect(contrast(color, c.surface1), color).toBeGreaterThanOrEqual(3);
  });

  it('has eight chart hues that stay apart for color-blind readers and avoid brass', () => {
    const series = DATA_COLORS[theme].categorical;
    expect(new Set(series).size).toBe(8);
    for (let i = 0; i < series.length - 1; i++) {
      const [a, b] = [series[i] as string, series[i + 1] as string];
      expect(difference(a, b, 'normal'), `${a} and ${b}`).toBeGreaterThanOrEqual(15);
      expect(difference(a, b, 'protan'), `${a} and ${b}, protan`).toBeGreaterThanOrEqual(8);
      expect(difference(a, b, 'deutan'), `${a} and ${b}, deutan`).toBeGreaterThanOrEqual(8);
    }
    const brass = hue(c.brass);
    for (const color of series) expect(Math.abs(hue(color) - brass), color).toBeGreaterThan(25);
  });

  it('has a quantity ramp that runs steadily away from the surface, and a balanced benchmark ramp', () => {
    const ramp = DATA_COLORS[theme].sequential.map(lightness);
    const away = theme === 'vault' ? 1 : -1;
    for (let i = 1; i < ramp.length; i++) expect(((ramp[i] as number) - (ramp[i - 1] as number)) * away).toBeGreaterThan(0.04);
    const diverging = DATA_COLORS[theme].diverging;
    expect(diverging).toHaveLength(7);
    // Blue below, orange above, and the two arms a matching distance from the middle.
    expect(hue(diverging[0] as string)).toBeLessThan(-90);
    expect(hue(diverging[6] as string)).toBeGreaterThan(30);
    for (let i = 0; i < 3; i++) expect(Math.abs(lightness(diverging[i] as string) - lightness(diverging[6 - i] as string))).toBeLessThan(0.06);
  });
});

describe('type and density scales', () => {
  it('follows the 1.2 scale of the spec', () => {
    expect([typeSizePx('legend'), typeSizePx('body'), typeSizePx('section'), typeSizePx('panel'), typeSizePx('page'), typeSizePx('cover')].map((n) => Number(n.toFixed(1)))).toEqual([11.7, 14, 16.8, 20.2, 24.2, 34]);
    expect(typeSizePx('body', 'touch')).toBe(15);
  });

  it('gives touch targets of 44 px and tighter rows as density rises', () => {
    expect(DENSITY.touch.controlHeight).toBeGreaterThanOrEqual(44);
    expect(DENSITY.touch.rowHeight).toBeGreaterThanOrEqual(44);
    const rows = DENSITIES.map((d) => DENSITY[d].rowHeight);
    expect(rows).toEqual([...rows].sort((a, b) => a - b));
  });
});
