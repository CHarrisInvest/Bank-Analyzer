/** What the Economy and Plan screens share: labels for months, the wording of changes, and the notes beside each figure. */
import { economyUiConfig } from '@denovo/config';
import type { EconomyMonth, IndicatorDriver } from '@denovo/sim';
import { Panel, formatBps, formatMonth, formatMonthShort, formatNumber, formatPercent, formatQuarter, SubHeading } from '@denovo/ui';
import type { ReactNode } from 'react';
import styles from './Economy.module.css';

export const monthLabel = (m: EconomyMonth) => formatMonth({ year: m.year, month: m.monthOfYear });
export const monthShortLabel = (m: EconomyMonth) => formatMonthShort({ year: m.year, month: m.monthOfYear });
export const quarterLabel = (m: EconomyMonth) => formatQuarter({ year: m.year, month: m.monthOfYear });

/** The month `steps` after `first`. */
export function monthAfter(first: EconomyMonth, steps: number): EconomyMonth {
  const total = first.year * 12 + (first.monthOfYear - 1) + steps;
  return { period: first.period + steps, year: Math.floor(total / 12), monthOfYear: (((total % 12) + 12) % 12) + 1 };
}

/** Short labels for a run of months, for a chart's axis and its table. */
export const monthsFrom = (first: EconomyMonth, count: number): string[] => Array.from({ length: count }, (_, i) => monthShortLabel(monthAfter(first, i)));

export const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] as const;

const MINUS = '−';
const signedText = (value: number, text: string) => `${value > 0 ? '+' : value < 0 ? MINUS : ''}${text}`;

/** A rate or share: 0.0525 as "5.25%". */
export const rate = (value: number | null | undefined, decimals = 2) => formatPercent(value, { decimals });
/** A change in a rate or share, in percentage points: 0.0025 as "+0.25 pts". */
export const points = (value: number | null | undefined, decimals = 2) => (value === null || value === undefined || !Number.isFinite(value) ? '—' : signedText(Number((value * 100).toFixed(decimals)), `${Math.abs(value * 100).toFixed(decimals)} pts`));
/** A change in a rate, in basis points: 0.0025 as "+25 bps". */
export const bps = (value: number | null | undefined) => formatBps(value, { signed: true });
/** Growth or a chance: 0.031 as "+3.1%" when signed. */
export const share = (value: number | null | undefined, options: { signed?: boolean; decimals?: number } = {}) => formatPercent(value, { decimals: options.decimals ?? 1, ...(options.signed ? { signed: true } : {}) });
export const plain = (value: number | null | undefined, decimals = 1) => formatNumber(value, { decimals });

type Indicator = (typeof economyUiConfig.indicators)[number];
export const INDICATORS: ReadonlyMap<string, Indicator> = new Map(economyUiConfig.indicators.map((indicator) => [indicator.id, indicator]));
export const GROUP_LABELS: ReadonlyMap<string, string> = new Map(economyUiConfig.groups.map((group) => [group.id, group.label]));

/** A note from the config, by key; the key itself if the config has none, so a missing note is seen. */
export const note = (key: string): string => economyUiConfig.notes[key] ?? key;

/**
 * "The 30-year mortgage rate rose 40 bps over the month: the 10-year Treasury yield +25 bps, the
 * spread over the 10-year yield +15 bps." The parts come from the model's own breakdown.
 */
export function drivenSentence(subject: string, drivers: readonly IndicatorDriver[], unit: 'bps' | 'points' = 'bps'): string {
  const show = unit === 'bps' ? bps : (value: number) => points(value);
  const total = drivers.reduce((sum, driver) => sum + driver.amount, 0);
  const moved = Math.abs(total) >= (unit === 'bps' ? 0.00005 : 0.00005);
  const size = unit === 'bps' ? formatBps(Math.abs(total)) : `${Math.abs(total * 100).toFixed(2)} points`;
  const head = moved ? `${subject} ${total > 0 ? 'rose' : 'fell'} ${size} over the month` : `${subject} did not move over the month`;
  const parts = drivers
    .filter((driver) => Math.abs(driver.amount) >= 0.00005)
    .sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount))
    .map((driver) => `${economyUiConfig.drivers[driver.id] ?? driver.id} ${show(driver.amount)}`);
  return parts.length > 0 ? `${head}: ${parts.join(', ')}.` : `${head}.`;
}

/** Shown where a game has no simulated economy, or no counties, instead of an empty screen. */
export function Unavailable({ what }: { readonly what: 'economy' | 'counties' }) {
  return (
    <Panel title={what === 'economy' ? 'No simulated economy' : 'No county data'}>
      <p className={styles.prose}>
        {what === 'economy'
          ? 'This game was started with market rates held fixed, so there is no economy to show. A game founded from the title screen has one.'
          : 'This game has no county economies. They come with the data the game is served with; a game founded after that data is in place has them.'}
      </p>
    </Panel>
  );
}

/** Plain-language guidance beside a figure or a control (19_ui_ux_spec.md §6). */
export function Guidance({ title, children }: { readonly title: string; readonly children: ReactNode }) {
  return (
    <section className={styles.guidance} aria-label={title}>
      <SubHeading>{title}</SubHeading>
      {children}
    </section>
  );
}
