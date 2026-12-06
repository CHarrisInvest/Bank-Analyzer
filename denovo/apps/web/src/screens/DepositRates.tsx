import { playerDefaults, type ControlMode } from '@denovo/config';
import type { DecisionPatch, DecisionsView } from '@denovo/sim';
import { Button, Checkbox, Field, Panel, TextField, formatBps, formatMoney, formatMoneyFull, formatPercent } from '@denovo/ui';
import { useMemo, useState } from 'react';
import { DecisionPage } from '../components/DecisionPage';
import { FundingBandFields, fundingSentence, readBand } from '../components/FundingBand';
import { ModeControl } from '../components/ModeControl';
import { useGame } from '../state/game';
import { useImpact } from '../state/use-impact';
import { useView } from '../state/use-view';
import table from './decision-table.module.css';

const MODE_NOTES: Record<ControlMode, string> = {
  manual: 'You set each rate. It stays where you put it until you change it.',
  policy: 'Every rate follows what the banks in your markets pay, plus or minus your offset. The bank pays more when loans outgrow your band and less when it has funding to spare.',
  delegated: 'The head of deposits follows what the banks in your markets pay, paying more when loans outgrow the bank’s funding and less when there is funding to spare.',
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
  readonly bandLow: string | null;
  readonly bandHigh: string | null;
  /** Accounts taken over, or handed back, by product id. */
  readonly byHand: Readonly<Record<string, boolean>>;
}

const EMPTY: Draft = { mode: null, rates: {}, offset: null, bandLow: null, bandHigh: null, byHand: {} };

function Editor({ view }: { readonly view: DecisionsView }) {
  const submit = useGame((s) => s.submit);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [topic, setTopic] = useState<{ id: string; label: string }>({ id: 'depositRate', label: 'Deposit rates' });
  const [bulk, setBulk] = useState('0');
  const saved = view.modes.depositPricing;
  const mode = draft.mode ?? saved;
  const products = view.deposits.filter((p) => p.offered);
  const offsetText = draft.offset ?? (view.depositOffsetVsMarket * 10_000).toFixed(0);
  const offset = parseBps(offsetText);
  const cap = view.maxDepositRate;
  const band = readBand(view, { low: draft.bandLow, high: draft.bandHigh });
  // Setting the area's mode hands every account back to it, so accounts are taken over only once the mode is in force.
  const canTakeOver = mode !== 'manual' && mode === saved;
  const byHand = (p: DecisionsView['deposits'][number]): boolean => p.priced && (mode === 'manual' || (canTakeOver && (draft.byHand[p.id] ?? p.takenOver)));

  const errors: Record<string, string> = {};
  const changedRates: Record<string, number> = {};
  for (const p of products) {
    const typed = draft.rates[p.id];
    if (typed === undefined || !byHand(p)) continue;
    const rate = parsePercent(typed);
    // The message names the account: the marked field alone is easy to miss in a long table.
    if (rate === null) errors[p.id] = `${p.name}: enter a rate as a percentage, such as 3.25.`;
    else if (rate < 0 || rate > cap) errors[p.id] = `${p.name}: enter a rate between 0% and ${formatPercent(cap, { decimals: 0 })}.`;
    else if (Math.abs(rate - p.rate) > 1e-9) changedRates[p.id] = rate;
  }
  let offsetError: string | undefined;
  if (mode === 'policy' && (offset === null || Math.abs(offset) > 0.05)) offsetError = 'Enter an offset between −500 and 500 basis points.';
  const bandError = mode === 'policy' ? band.error : undefined;
  const taken = canTakeOver ? Object.fromEntries(products.filter((p) => draft.byHand[p.id] !== undefined && draft.byHand[p.id] !== p.takenOver).map((p) => [p.id, draft.byHand[p.id] as boolean])) : {};

  const patch = useMemo<DecisionPatch | null>(() => {
    const next: { modes?: { depositPricing: ControlMode }; depositRates?: Record<string, number>; depositOffsetVsMarket?: number; fundingBand?: { low?: number; high?: number }; takeOver?: { deposits: Record<string, boolean> } } = {};
    if (mode !== saved) next.modes = { depositPricing: mode };
    if (Object.keys(changedRates).length > 0) next.depositRates = changedRates;
    if (mode === 'policy' && offset !== null && Math.abs(offset - view.depositOffsetVsMarket) > 1e-9) next.depositOffsetVsMarket = offset;
    if (mode === 'policy' && band.patch) next.fundingBand = band.patch;
    if (Object.keys(taken).length > 0) next.takeOver = { deposits: taken };
    return Object.keys(next).length > 0 ? next : null;
    // The draft's parsed values are captured by these keys.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, JSON.stringify(changedRates), JSON.stringify(taken), JSON.stringify(band.patch), offset, saved, view.depositOffsetVsMarket]);

  const problem = Object.values(errors)[0] ?? offsetError ?? bandError ?? null;
  const impact = useImpact(problem ? null : patch);
  const shown = (p: DecisionsView['deposits'][number]): number => {
    if (!p.priced) return 0;
    if (byHand(p)) return parsePercent(draft.rates[p.id] ?? '') ?? p.rate;
    // In the mode in force the view already has the coming month's rate; only a new offset moves it.
    if (mode === saved && !p.takenOver) return Math.min(cap, Math.max(0, p.rate + (mode === 'policy' ? (offset ?? view.depositOffsetVsMarket) - view.depositOffsetVsMarket : 0)));
    const add = mode === 'policy' ? (offset ?? 0) : playerDefaults.depositOffsetVsMarket;
    return Math.min(cap, Math.max(0, p.marketRate + add + view.funding.depositPremium));
  };
  const bulkOffset = parseBps(bulk);
  const steering = mode === 'policy' ? view.funding.band : view.funding.house.band;
  const premium = mode === saved ? view.funding.depositPremium : 0;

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
      <ModeControl area="deposit pricing" value={mode} notes={MODE_NOTES} onChange={(next) => setDraft((d) => ({ ...d, mode: next, byHand: {} }))} onFocus={() => setTopic({ id: 'mode', label: 'Who decides deposit pricing' })} />

      {mode === 'policy' ? (
        <Panel title="Your policy">
          <div className={table.stack}>
            <div className={table.inlineField} onFocus={() => setTopic({ id: 'depositOffsetVsMarket', label: 'Offset to the market' })}>
              <Field label="Offset to the market" hint="Zero pays what the banks in your markets pay. A positive offset pays more than most of them." error={offsetError}>
                {(control) => <TextField {...control} numeric suffix="bps" inputMode="numeric" value={offsetText} onChange={(e) => setDraft((d) => ({ ...d, offset: e.target.value }))} />}
              </Field>
            </div>
            <FundingBandFields
              lowText={band.lowText}
              highText={band.highText}
              error={bandError}
              onChange={(end, text) => setDraft((d) => (end === 'low' ? { ...d, bandLow: text } : { ...d, bandHigh: text }))}
              onFocus={() => setTopic({ id: 'fundingBand', label: 'Share of funding lent' })}
            />
          </div>
        </Panel>
      ) : null}
      {mode !== 'manual' ? (
        <p className={table.muted}>
          {fundingSentence(view, steering)} {Math.abs(premium) < 0.00005 ? 'Nothing is added to the market’s rates for it.' : `For that, the coming month pays ${formatBps(Math.abs(premium))} ${premium > 0 ? 'more' : 'less'} than the market.`}
        </p>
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
                  Market rate
                </th>
                <th scope="col" className={table.num}>
                  {mode === 'manual' ? 'Your rate, %' : 'Rate paid'}
                </th>
                <th scope="col" className={table.num}>
                  Against the market
                </th>
                {canTakeOver ? <th scope="col">By hand</th> : null}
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
                      ) : byHand(p) ? (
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
                    {canTakeOver ? (
                      <td onFocus={() => setTopic({ id: 'takeOver', label: `${p.name}: priced by hand` })}>
                        {p.priced ? <Checkbox checked={draft.byHand[p.id] ?? p.takenOver} onCheckedChange={(checked) => setDraft((d) => ({ ...d, byHand: { ...d.byHand, [p.id]: checked } }))} label={<span className="sr-only">{`Price ${p.name} by hand`}</span>} /> : null}
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>
      {mode !== 'manual' && mode !== saved ? <p className={table.muted}>Once this mode is in force you can price single accounts by hand from here.</p> : null}
      {problem && Object.keys(errors).length > 0 ? (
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
