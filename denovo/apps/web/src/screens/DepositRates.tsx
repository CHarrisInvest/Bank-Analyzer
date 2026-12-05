import { playerDefaults, type ControlMode } from '@denovo/config';
import type { DecisionPatch, DecisionsView } from '@denovo/sim';
import { Button, Field, Panel, TextField, formatBps, formatMoney, formatMoneyFull, formatPercent } from '@denovo/ui';
import { useMemo, useState } from 'react';
import { DecisionPage } from '../components/DecisionPage';
import { ModeControl } from '../components/ModeControl';
import { useGame } from '../state/game';
import { useImpact } from '../state/use-impact';
import { useView } from '../state/use-view';
import table from './decision-table.module.css';

const MODE_NOTES: Record<ControlMode, string> = {
  manual: 'You set each rate. It stays where you put it until you change it.',
  policy: 'Every rate follows the market median each month, plus or minus the offset you set.',
  delegated: 'The head of deposits prices every account at the market median each month.',
};

const percent = (rate: number) => (rate * 100).toFixed(2);

/** A rate typed as a percentage; null when it is not a number. */
function parsePercent(text: string): number | null {
  const value = Number(text.trim());
  return text.trim() !== '' && Number.isFinite(value) ? Math.round(value * 100) / 10_000 : null;
}

function parseBps(text: string): number | null {
  const value = Number(text.trim());
  return text.trim() !== '' && Number.isFinite(value) ? value / 10_000 : null;
}

interface Draft {
  readonly mode: ControlMode | null;
  /** Rates as typed, by product id. */
  readonly rates: Readonly<Record<string, string>>;
  readonly offset: string | null;
}

const EMPTY: Draft = { mode: null, rates: {}, offset: null };

function Editor({ view }: { readonly view: DecisionsView }) {
  const submit = useGame((s) => s.submit);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [topic, setTopic] = useState<{ id: string; label: string }>({ id: 'depositRate', label: 'Deposit rates' });
  const [bulk, setBulk] = useState('0');
  const mode = draft.mode ?? view.modes.depositPricing;
  const products = view.deposits.filter((p) => p.offered);
  const offsetText = draft.offset ?? (view.depositOffsetVsMarket * 10_000).toFixed(0);
  const offset = parseBps(offsetText);
  const cap = view.maxDepositRate;

  const errors: Record<string, string> = {};
  const changedRates: Record<string, number> = {};
  if (mode === 'manual') {
    for (const p of products) {
      const typed = draft.rates[p.id];
      if (typed === undefined || !p.priced) continue;
      const rate = parsePercent(typed);
      // The message names the account: the marked field alone is easy to miss in a long table.
      if (rate === null) errors[p.id] = `${p.name}: enter a rate as a percentage, such as 3.25.`;
      else if (rate < 0 || rate > cap) errors[p.id] = `${p.name}: enter a rate between 0% and ${formatPercent(cap, { decimals: 0 })}.`;
      else if (Math.abs(rate - p.rate) > 1e-9) changedRates[p.id] = rate;
    }
  }
  let offsetError: string | undefined;
  if (mode === 'policy' && (offset === null || Math.abs(offset) > 0.05)) offsetError = 'Enter an offset between −500 and 500 basis points.';

  const patch = useMemo<DecisionPatch | null>(() => {
    const next: { modes?: { depositPricing: ControlMode }; depositRates?: Record<string, number>; depositOffsetVsMarket?: number } = {};
    if (mode !== view.modes.depositPricing) next.modes = { depositPricing: mode };
    if (mode === 'manual' && Object.keys(changedRates).length > 0) next.depositRates = changedRates;
    if (mode === 'policy' && offset !== null && Math.abs(offset - view.depositOffsetVsMarket) > 1e-9) next.depositOffsetVsMarket = offset;
    return Object.keys(next).length > 0 ? next : null;
    // The draft's parsed values are captured by this key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, JSON.stringify(changedRates), offset, view.modes.depositPricing, view.depositOffsetVsMarket]);

  const problem = Object.values(errors)[0] ?? offsetError ?? null;
  const impact = useImpact(problem ? null : patch);
  const shown = (p: DecisionsView['deposits'][number]): number => {
    if (!p.priced) return 0;
    if (mode === 'manual') return parsePercent(draft.rates[p.id] ?? '') ?? p.rate;
    const add = mode === 'policy' ? (offset ?? 0) : playerDefaults.depositOffsetVsMarket;
    return Math.min(cap, Math.max(0, p.marketRate + add));
  };
  const bulkOffset = parseBps(bulk);

  return (
    <DecisionPage
      topic={topic.id}
      topicLabel={topic.label}
      impact={impact}
      dirty={patch !== null || Object.keys(errors).length > 0}
      problem={problem}
      applyLabel="Set deposit rates"
      onApply={() => {
        if (patch) void submit(patch).then((result) => (result.ok ? setDraft(EMPTY) : undefined));
      }}
      onReset={() => setDraft(EMPTY)}
    >
      <ModeControl area="deposit pricing" value={mode} notes={MODE_NOTES} onChange={(next) => setDraft((d) => ({ ...d, mode: next }))} onFocus={() => setTopic({ id: 'mode', label: 'Who decides deposit pricing' })} />

      {mode === 'policy' ? (
        <div className={table.inlineField} onFocus={() => setTopic({ id: 'depositOffsetVsMarket', label: 'Offset to the market' })}>
          <Field label="Offset to the market median" hint="Zero pays the median. A positive offset pays more than most banks." error={offsetError}>
            {(control) => <TextField {...control} numeric suffix="bps" inputMode="numeric" value={offsetText} onChange={(e) => setDraft((d) => ({ ...d, offset: e.target.value }))} />}
          </Field>
        </div>
      ) : null}

      <Panel
        title="Deposit accounts"
        flush
        actions={
          mode === 'manual' ? (
            <div className={table.bulk}>
              <label htmlFor="bulk-offset">Set every rate to the market plus</label>
              <TextField
                id="bulk-offset"
                numeric
                suffix="bps"
                inputMode="numeric"
                value={bulk}
                onChange={(e) => setBulk(e.target.value)}
                className={table.bulkInput}
                aria-invalid={bulkOffset === null ? true : undefined}
                title={bulkOffset === null ? 'Enter a number of basis points, such as 25 or -10.' : undefined}
              />
              <Button
                disabled={bulkOffset === null}
                onClick={() =>
                  setDraft((d) => ({ ...d, rates: Object.fromEntries(products.filter((p) => p.priced).map((p) => [p.id, percent(Math.min(cap, Math.max(0, p.marketRate + (bulkOffset ?? 0))))])) }))
                }
              >
                Fill all rates
              </Button>
            </div>
          ) : undefined
        }
      >
        <div className={table.scroll}>
          <table className={table.table}>
            <thead>
              <tr>
                <th scope="col">Account</th>
                <th scope="col" className={table.num}>
                  Balance
                </th>
                <th scope="col" className={table.num}>
                  Market median
                </th>
                <th scope="col" className={table.num}>
                  {mode === 'manual' ? 'Your rate, %' : 'Rate paid'}
                </th>
                <th scope="col" className={table.num}>
                  Against the market
                </th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => {
                const rate = shown(p);
                return (
                  <tr key={p.id} onFocus={() => setTopic({ id: 'depositRate', label: `${p.name} rate` })}>
                    <th scope="row">{p.name}</th>
                    <td className={table.num} title={formatMoneyFull(p.balance)}>
                      {formatMoney(p.balance)}
                    </td>
                    <td className={table.num}>{p.priced ? formatPercent(p.marketRate) : 'Pays no interest'}</td>
                    <td className={table.num}>
                      {!p.priced ? (
                        ''
                      ) : mode === 'manual' ? (
                        <TextField
                          numeric
                          inputMode="decimal"
                          className={table.rateInput}
                          aria-label={`${p.name} rate, percent`}
                          aria-invalid={errors[p.id] ? true : undefined}
                          title={errors[p.id]}
                          value={draft.rates[p.id] ?? percent(p.rate)}
                          onChange={(e) => setDraft((d) => ({ ...d, rates: { ...d.rates, [p.id]: e.target.value } }))}
                        />
                      ) : (
                        formatPercent(rate)
                      )}
                    </td>
                    <td className={table.num}>{p.priced ? formatBps(rate - p.marketRate, { signed: true }) : ''}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>
      {problem && mode === 'manual' ? (
        <p className={table.error} role="alert">
          {problem}
        </p>
      ) : null}
    </DecisionPage>
  );
}

export function DepositRatesScreen() {
  const view = useView((engine) => engine.decisions(), []);
  return view ? <Editor view={view} /> : null;
}
