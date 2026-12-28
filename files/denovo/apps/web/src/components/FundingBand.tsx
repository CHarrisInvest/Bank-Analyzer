import type { DecisionsView } from '@denovo/sim';
import { formatPercent } from '@denovo/ui';
import table from '../screens/decision-table.module.css';
import { NumberField, asPercent, readPercent } from './NumberField';

const share = (value: number) => formatPercent(value, { kind: 'ratio', decimals: 0 });

export interface BandDraft {
  readonly low: string | null;
  readonly high: string | null;
}

/** The band as typed, what is wrong with it if anything, and the change it makes to what is in force. */
export function readBand(view: DecisionsView, draft: BandDraft): { readonly lowText: string; readonly highText: string; readonly error: string | undefined; readonly patch: { low?: number; high?: number } | null } {
  const lowText = draft.low ?? asPercent(view.funding.band.low);
  const highText = draft.high ?? asPercent(view.funding.band.high);
  const low = readPercent(lowText);
  const high = readPercent(highText);
  if (low === null || high === null || low < 0 || high > 2 || !(low < high)) return { lowText, highText, error: 'Enter two percentages, the first below the second, between 0 and 200.', patch: null };
  const patch = { ...(Math.abs(low - view.funding.band.low) > 1e-9 ? { low } : {}), ...(Math.abs(high - view.funding.band.high) > 1e-9 ? { high } : {}) };
  return { lowText, highText, error: undefined, patch: Object.keys(patch).length > 0 ? patch : null };
}

/** Where the bank's loans stand against the band an area steers by, in a sentence. */
export function fundingSentence(view: DecisionsView, band: { readonly low: number; readonly high: number }): string {
  const ratio = view.funding.ratio;
  if (ratio === null) return 'The bank has no deposits or capital to lend yet.';
  const where = ratio > band.high ? `above the band of ${asPercent(band.low)}% to ${asPercent(band.high)}%` : ratio < band.low ? `below the band of ${asPercent(band.low)}% to ${asPercent(band.high)}%` : `inside the band of ${asPercent(band.low)}% to ${asPercent(band.high)}%`;
  return `Loans are ${share(ratio)} of deposits and capital, ${where}.`;
}

/** The two ends of the band a policy steers between. Deposit pricing and loan pricing share it. */
export function FundingBandFields({ lowText, highText, error, onChange, onFocus }: { readonly lowText: string; readonly highText: string; readonly error: string | undefined; readonly onChange: (end: 'low' | 'high', text: string) => void; readonly onFocus: () => void }) {
  return (
    <div className={table.fields} onFocus={onFocus}>
      <NumberField label="Lend at least" hint="Of deposits and capital. Below this, pricing works to lend more." error={error} suffix="%" value={lowText} onChange={(text) => onChange('low', text)} />
      <NumberField label="Lend at most" hint="Above this, pricing works to gather deposits and lend less." suffix="%" value={highText} onChange={(text) => onChange('high', text)} />
    </div>
  );
}
