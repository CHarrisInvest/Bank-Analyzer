/**
 * Design tokens (19_ui_ux_spec.md §1.3-§1.5). This file is the source; `pnpm --filter @denovo/ui
 * tokens` writes `styles/tokens.css` from it, and a test fails if the two drift apart.
 *
 * The six colors of the spec table are taken as written. The rest are derived from them for
 * needs the table does not cover (control borders that must reach 3:1, text on brass, status
 * inks, the chart colors).
 */

export const THEMES = ['vault', 'ledger'] as const;
export type ThemeName = (typeof THEMES)[number];
export const DEFAULT_THEME: ThemeName = 'vault';

export const DENSITIES = ['compact', 'comfortable', 'touch'] as const;
export type Density = (typeof DENSITIES)[number];
export const DEFAULT_DENSITY: Density = 'comfortable';

export interface ThemeColors {
  /** App ground. */
  readonly surface0: string;
  /** Panels and tables. */
  readonly surface1: string;
  /** Hovered rows, pressed controls, wells. */
  readonly surface2: string;
  /** Menus and dialogs, the one elevated layer. */
  readonly surfaceOverlay: string;
  readonly ink: string;
  readonly inkMuted: string;
  /** Ledger lines and quiet borders. */
  readonly rule: string;
  /** Borders of controls, which must be visible on their own (3:1). */
  readonly ruleStrong: string;
  /** The single accent: primary action, selection, focus ring, the seal. */
  readonly brass: string;
  /** Text and icons on a brass fill. */
  readonly onBrass: string;
  /** A wash of brass behind the selected row or item. */
  readonly selection: string;
  /** Status inks, legible as text on every surface. Always paired with a sign, arrow or label. */
  readonly positive: string;
  readonly caution: string;
  readonly negative: string;
  readonly info: string;
  /** Dimming behind a dialog. */
  readonly scrim: string;
  /** The overlay elevation. */
  readonly overlayShadow: string;
}

export const COLORS: Readonly<Record<ThemeName, ThemeColors>> = {
  vault: {
    surface0: '#1B2A26',
    surface1: '#22342F',
    surface2: '#2A3F39',
    surfaceOverlay: '#283C36',
    ink: '#E4EAE1',
    inkMuted: '#9DB0A6',
    rule: '#34504A',
    ruleStrong: '#7B958C',
    brass: '#C9A24A',
    onBrass: '#1B2A26',
    selection: 'rgba(201, 162, 74, 0.16)',
    positive: '#67D283',
    caution: '#F5AD5A',
    negative: '#F6857A',
    info: '#80BAF1',
    scrim: 'rgba(10, 18, 16, 0.62)',
    overlayShadow: '0 12px 32px rgba(6, 12, 10, 0.5), 0 0 0 1px #34504A',
  },
  ledger: {
    surface0: '#EEF2EC',
    surface1: '#F8FAF6',
    surface2: '#E8EDE6',
    surfaceOverlay: '#FCFDFB',
    ink: '#1D2A26',
    inkMuted: '#5B6E66',
    rule: '#C8D3CB',
    ruleStrong: '#76887F',
    brass: '#8E6B1F',
    onBrass: '#FCFDFB',
    selection: 'rgba(142, 107, 31, 0.13)',
    positive: '#006E30',
    caution: '#905203',
    negative: '#B02B27',
    info: '#13619D',
    scrim: 'rgba(29, 42, 38, 0.38)',
    overlayShadow: '0 12px 32px rgba(29, 42, 38, 0.18), 0 0 0 1px #C8D3CB',
  },
};

/**
 * Chart colors. The categorical order is fixed and is itself what keeps neighbors apart for
 * color-blind readers: series take slots in order and the order is never shuffled or cycled.
 * Hues: steel blue, orange, sky, red, teal, violet, green, magenta; none sits on the brass hue.
 * Checked in `test/tokens.test.ts` on each theme's panel surface.
 */
export interface DataColors {
  readonly categorical: readonly string[];
  /** One blue-green hue for quantities, from "little" to "much". */
  readonly sequential: readonly string[];
  /** Blue below the benchmark, orange above, a neutral in the middle. */
  readonly diverging: readonly string[];
}

export const DATA_COLORS: Readonly<Record<ThemeName, DataColors>> = {
  vault: {
    categorical: ['#337FC0', '#D17D47', '#1491B2', '#CC5B55', '#16B4AD', '#916CCC', '#64B35C', '#BB618B'],
    sequential: ['#045259', '#076D76', '#118A95', '#35A7B2', '#6AC1CB', '#A0DAE0', '#CEEFF3'],
    diverging: ['#6AB1F3', '#4585BF', '#3A5E80', '#3B4D48', '#795033', '#B96E34', '#F0995B'],
  },
  ledger: {
    categorical: ['#005894', '#AA5305', '#1398BA', '#863A37', '#009E98', '#61418F', '#488941', '#86325C'],
    sequential: ['#CEEFF3', '#A0DAE0', '#6AC1CB', '#35A7B2', '#118A95', '#076D76', '#045259'],
    diverging: ['#065893', '#4585BF', '#91B9DF', '#DCE3DD', '#DDA783', '#C47131', '#974C00'],
  },
};

/** Type scale: ratio 1.2 on a 14 px base (15 px for touch), in rem so text resizes with the browser. */
export const TYPE_RATIO = 1.2;
export const TYPE_STEPS = { legend: -1, body: 0, section: 1, panel: 2, page: 3, cover: 5 } as const;
export type TypeStep = keyof typeof TYPE_STEPS;
/** The cover size is set by the spec (34 px), a little under five steps of the ratio. */
const COVER_PX = 34;
const ROOT_PX = 16;

export interface DensityScale {
  /** Body and table text, px at the default browser size. */
  readonly basePx: number;
  readonly rowHeight: number;
  readonly controlHeight: number;
  /** Horizontal padding of cells and controls. */
  readonly padX: number;
  /** Gap between stacked items in a panel. */
  readonly gap: number;
}

export const DENSITY: Readonly<Record<Density, DensityScale>> = {
  compact: { basePx: 14, rowHeight: 26, controlHeight: 26, padX: 8, gap: 8 },
  comfortable: { basePx: 14, rowHeight: 32, controlHeight: 30, padX: 10, gap: 12 },
  touch: { basePx: 15, rowHeight: 44, controlHeight: 44, padX: 14, gap: 16 },
};

export function typeSizePx(step: TypeStep, density: Density = DEFAULT_DENSITY): number {
  const base = DENSITY[density].basePx;
  if (step === 'cover') return (COVER_PX * base) / DENSITY.comfortable.basePx;
  let size = base;
  const n = TYPE_STEPS[step];
  for (let i = 0; i < Math.abs(n); i++) size = n > 0 ? size * TYPE_RATIO : size / TYPE_RATIO;
  return size;
}

export function typeSizeRem(step: TypeStep, density: Density = DEFAULT_DENSITY): string {
  return `${Number((typeSizePx(step, density) / ROOT_PX).toFixed(4))}rem`;
}

export const SPACE = [0, 2, 4, 6, 8, 12, 16, 24, 32, 48] as const;

/** Radii by role (§1.5). */
export const RADII = { control: 2, panel: 6, dialog: 10 } as const;

export const FONTS = {
  ui: "'Public Sans Variable', 'Public Sans', system-ui, -apple-system, 'Segoe UI', sans-serif",
  /** Report covers, statement titles and the charter certificate only. */
  document: "'Libre Caslon Text', 'Iowan Old Style', Georgia, serif",
  /** Code-like identifiers only (report line references). */
  code: "ui-monospace, 'Cascadia Mono', Consolas, monospace",
} as const;

export const MOTION = { fast: 120, base: 200, slow: 360, ease: 'cubic-bezier(0.2, 0, 0, 1)' } as const;
