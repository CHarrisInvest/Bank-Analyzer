import { COLORS, DATA_COLORS, DEFAULT_DENSITY, DEFAULT_THEME, DENSITIES, DENSITY, FONTS, MOTION, RADII, SPACE, THEMES, TYPE_STEPS, typeSizeRem, type Density, type ThemeName, type TypeStep } from './tokens';

const kebab = (name: string) => name.replace(/[A-Z0-9]/g, (c) => `-${c.toLowerCase()}`);

function themeDeclarations(theme: ThemeName): string[] {
  const colors = COLORS[theme];
  const data = DATA_COLORS[theme];
  return [
    `color-scheme: ${theme === 'vault' ? 'dark' : 'light'};`,
    ...Object.entries(colors).map(([name, value]) => `--${kebab(name)}: ${value};`),
    ...data.categorical.map((value, i) => `--data-${i + 1}: ${value};`),
    ...data.sequential.map((value, i) => `--seq-${i + 1}: ${value};`),
    ...data.diverging.map((value, i) => `--div-${i + 1}: ${value};`),
  ];
}

function densityDeclarations(density: Density): string[] {
  const d = DENSITY[density];
  return [
    ...(Object.keys(TYPE_STEPS) as TypeStep[]).map((step) => `--text-${step}: ${typeSizeRem(step, density)};`),
    `--row-height: ${d.rowHeight}px;`,
    `--control-height: ${d.controlHeight}px;`,
    `--pad-x: ${d.padX}px;`,
    `--gap: ${d.gap}px;`,
  ];
}

const block = (selector: string, declarations: string[]) => `${selector} {\n${declarations.map((d) => `  ${d}`).join('\n')}\n}\n`;

/** The stylesheet of custom properties: the default theme and density on `:root`, the others by attribute. */
export function tokensCss(): string {
  const fixed = [
    `--font-ui: ${FONTS.ui};`,
    `--font-document: ${FONTS.document};`,
    `--font-code: ${FONTS.code};`,
    ...SPACE.map((px, i) => `--space-${i}: ${px}px;`),
    `--radius-control: ${RADII.control}px;`,
    `--radius-panel: ${RADII.panel}px;`,
    `--radius-dialog: ${RADII.dialog}px;`,
    `--duration-fast: ${MOTION.fast}ms;`,
    `--duration: ${MOTION.base}ms;`,
    `--duration-slow: ${MOTION.slow}ms;`,
    `--ease: ${MOTION.ease};`,
  ];
  const parts = [
    '/* Generated from src/tokens/tokens.ts by `pnpm --filter @denovo/ui tokens`. Do not edit. */\n',
    block(':root', [...fixed, ...themeDeclarations(DEFAULT_THEME), ...densityDeclarations(DEFAULT_DENSITY)]),
    ...THEMES.filter((t) => t !== DEFAULT_THEME).map((t) => block(`[data-theme='${t}']`, themeDeclarations(t))),
    // A nested region can switch back to the default theme (a dark preview inside a light page).
    block(`[data-theme='${DEFAULT_THEME}']`, themeDeclarations(DEFAULT_THEME)),
    ...DENSITIES.filter((d) => d !== DEFAULT_DENSITY).map((d) => block(`[data-density='${d}']`, densityDeclarations(d))),
    block(`[data-density='${DEFAULT_DENSITY}']`, densityDeclarations(DEFAULT_DENSITY)),
    `@media (prefers-reduced-motion: reduce) {\n${block(':root', ['--duration-fast: 0ms;', '--duration: 0ms;', '--duration-slow: 0ms;'])
      .split('\n')
      .filter(Boolean)
      .map((line) => `  ${line}`)
      .join('\n')}\n}\n`,
  ];
  return parts.join('\n');
}
