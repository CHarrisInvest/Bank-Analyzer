import type { ControlMode } from '@denovo/config';
import type { DecisionPatch, DecisionsView } from '@denovo/sim';
import { Checkbox, Field, Panel, Select, cx, formatMoney, formatMoneyFull, formatPercent } from '@denovo/ui';
import { useMemo, useState } from 'react';
import { DecisionPage } from '../components/DecisionPage';
import { FundingBandFields, fundingSentence, readBand } from '../components/FundingBand';
import { ModeControl } from '../components/ModeControl';
import { useGame } from '../state/game';
import { useImpact } from '../state/use-impact';
import { useView } from '../state/use-view';
import table from './decision-table.module.css';

const MODE_NOTES: Record<ControlMode, string> = {
  manual: 'You set pricing and standards for each loan type.',
  policy: 'Pricing starts from the level you set for each loan type. The bank prices dearer when loans outgrow your band and cheaper when it has funding to spare, within the room you allow. Standards stay where you set them.',
  delegated: 'The chief lending officer starts from market pricing, prices dearer when loans outgrow the bank’s funding and cheaper when there is funding to spare. Standards stay where you set them.',
};

interface Draft {
  readonly mode: ControlMode | null;
  readonly pricing: Readonly<Record<string, number>>;
  readonly standards: Readonly<Record<string, number>>;
  readonly bandLow: string | null;
  readonly bandHigh: string | null;
  readonly down: number | null;
  readonly up: number | null;
  /** Loan types taken over, or handed back, by product id. */
  readonly byHand: Readonly<Record<string, boolean>>;
}

const EMPTY: Draft = { mode: null, pricing: {}, standards: {}, bandLow: null, bandHigh: null, down: null, up: null, byHand: {} };
const KEEP = 'keep';

function Editor({ view }: { readonly view: DecisionsView }) {
  const submit = useGame((s) => s.submit);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [topic, setTopic] = useState<{ id: string; label: string }>({ id: 'loanPricingLevel', label: 'Loan pricing' });
  const saved = view.modes.loanPricing;
  const mode = draft.mode ?? saved;
  const products = view.loans.filter((p) => p.offered);
  const pricingOptions = view.pricingLevels.map((l) => ({ value: String(l.level), label: l.name }));
  const standardsOptions = view.standardsLevels.map((l) => ({ value: String(l.level), label: l.name }));
  const moveOptions = view.pricingLevels.slice(0, -1).map((_, i) => ({ value: String(i), label: i === 0 ? 'None' : i === 1 ? '1 level' : `${i} levels` }));
  const levelName = (level: number) => view.pricingLevels.find((l) => l.level === level)?.name ?? '';
  const band = readBand(view, { low: draft.bandLow, high: draft.bandHigh });
  const bandError = mode === 'policy' ? band.error : undefined;
  const down = draft.down ?? view.funding.loanPricingMoves.down;
  const up = draft.up ?? view.funding.loanPricingMoves.up;
  // Setting the area's mode hands every loan type back to it, so loan types are taken over only once the mode is in force.
  const canTakeOver = mode !== 'manual' && mode === saved;
  const byHand = (p: DecisionsView['loans'][number]): boolean => mode === 'manual' || (canTakeOver && (draft.byHand[p.id] ?? p.takenOver));
  // The level the player sets is the one in force by hand, and where a policy starts from; a department head starts from the market.
  const setsLevel = (p: DecisionsView['loans'][number]): boolean => mode === 'policy' || byHand(p);
  const taken = canTakeOver ? Object.fromEntries(products.filter((p) => draft.byHand[p.id] !== undefined && draft.byHand[p.id] !== p.takenOver).map((p) => [p.id, draft.byHand[p.id] as boolean])) : {};

  const patch = useMemo<DecisionPatch | null>(() => {
    const pricing = Object.fromEntries(products.filter((p) => setsLevel(p) && draft.pricing[p.id] !== undefined && draft.pricing[p.id] !== p.pricingLevel).map((p) => [p.id, draft.pricing[p.id] as number]));
    const standards = Object.fromEntries(products.filter((p) => draft.standards[p.id] !== undefined && draft.standards[p.id] !== p.standardsLevel).map((p) => [p.id, draft.standards[p.id] as number]));
    const moves = { ...(down !== view.funding.loanPricingMoves.down ? { down } : {}), ...(up !== view.funding.loanPricingMoves.up ? { up } : {}) };
    const next: { modes?: { loanPricing: ControlMode }; loanPricingLevel?: Record<string, number>; loanStandardsLevel?: Record<string, number>; fundingBand?: { low?: number; high?: number }; loanPricingMoves?: { down?: number; up?: number }; takeOver?: { loans: Record<string, boolean> } } = {};
    if (mode !== saved) next.modes = { loanPricing: mode };
    if (Object.keys(pricing).length > 0) next.loanPricingLevel = pricing;
    if (Object.keys(standards).length > 0) next.loanStandardsLevel = standards;
    if (mode === 'policy' && band.patch) next.fundingBand = band.patch;
    if (mode === 'policy' && Object.keys(moves).length > 0) next.loanPricingMoves = moves;
    if (Object.keys(taken).length > 0) next.takeOver = { loans: taken };
    return Object.keys(next).length > 0 ? next : null;
    // The draft's parsed values are captured by these keys.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, mode, products, saved, JSON.stringify(band.patch), JSON.stringify(taken), down, up]);
  const impact = useImpact(bandError ? null : patch);
  const setAll = (key: 'pricing' | 'standards', level: number) => setDraft((d) => ({ ...d, [key]: Object.fromEntries(products.map((p) => [p.id, level])) }));
  const steering = mode === 'policy' ? view.funding.band : view.funding.house.band;
  const posture = mode === saved ? view.funding.loanPosture : 0;
  /** The level the coming month prices at, as far as this screen can tell before the draft is applied. */
  const pricedAt = (p: DecisionsView['loans'][number]): number => {
    if (byHand(p)) return draft.pricing[p.id] ?? p.pricingLevel;
    // In the mode in force the view has the coming month's level; a new starting level moves it by as much.
    if (mode === saved) return Math.min(view.pricingLevels.length, Math.max(1, p.decidedLevel + (mode === 'policy' ? (draft.pricing[p.id] ?? p.pricingLevel) - p.pricingLevel : 0)));
    return mode === 'policy' ? (draft.pricing[p.id] ?? p.pricingLevel) : p.decidedLevel;
  };

  return (
    <DecisionPage
      topic={topic.id}
      topicLabel={topic.label}
      impact={impact}
      dirty={patch !== null}
      problem={bandError ?? null}
      applyLabel="Set pricing and standards"
      onApply={() => {
        if (patch) void submit(patch).then((result) => (result.ok ? setDraft(EMPTY) : undefined));
      }}
      onReset={() => setDraft(EMPTY)}
    >
      <ModeControl area="loan pricing" value={mode} notes={MODE_NOTES} onChange={(next) => setDraft((d) => ({ ...d, mode: next, byHand: {} }))} onFocus={() => setTopic({ id: 'mode', label: 'Who decides loan pricing' })} />

      {mode === 'policy' ? (
        <Panel title="Your policy">
          <div className={table.stack}>
            <FundingBandFields
              lowText={band.lowText}
              highText={band.highText}
              error={bandError}
              onChange={(end, text) => setDraft((d) => (end === 'low' ? { ...d, bandLow: text } : { ...d, bandHigh: text }))}
              onFocus={() => setTopic({ id: 'fundingBand', label: 'Share of funding lent' })}
            />
            <div className={table.fields} onFocus={() => setTopic({ id: 'loanPricingMoves', label: 'Room to move pricing' })}>
              <Field label="May price cheaper by" hint="Levels below the one you set, when the bank has funding to spare.">
                {(control) => <Select {...control} className={cx(table.select)} value={String(down)} onValueChange={(v) => setDraft((d) => ({ ...d, down: Number(v) }))} options={moveOptions} />}
              </Field>
              <Field label="May price dearer by" hint="Levels above the one you set, when loans outgrow the band.">
                {(control) => <Select {...control} className={cx(table.select)} value={String(up)} onValueChange={(v) => setDraft((d) => ({ ...d, up: Number(v) }))} options={moveOptions} />}
              </Field>
            </div>
          </div>
        </Panel>
      ) : null}
      {mode !== 'manual' ? (
        <p className={table.muted}>
          {fundingSentence(view, steering)} {Math.abs(posture) < 0.005 ? 'Pricing is where it starts from.' : posture > 0 ? 'For that, the coming month prices loans dearer than where it starts from.' : 'For that, the coming month prices loans cheaper than where it starts from.'}
        </p>
      ) : null}

      <Panel
        title="Loan types"
        flush
        actions={
          products.length > 1 ? (
            <div className={table.bulk}>
              {mode !== 'delegated' ? (
                <Select
                  aria-label="Set pricing for every loan type"
                  value={KEEP}
                  onValueChange={(v) => (v === KEEP ? undefined : setAll('pricing', Number(v)))}
                  options={[{ value: KEEP, label: mode === 'policy' ? 'Set all starting levels' : 'Set all pricing' }, ...pricingOptions]}
                />
              ) : null}
              <Select
                aria-label="Set standards for every loan type"
                value={KEEP}
                onValueChange={(v) => (v === KEEP ? undefined : setAll('standards', Number(v)))}
                options={[{ value: KEEP, label: 'Set all standards' }, ...standardsOptions]}
              />
            </div>
          ) : undefined
        }
      >
        <div className={table.scroll}>
          <table className={table.table}>
            <thead>
              <tr>
                <th scope="col">Loan type</th>
                <th scope="col" className={table.num}>
                  Balance
                </th>
                <th scope="col" className={table.num}>
                  Market rate
                </th>
                <th scope="col">{mode === 'policy' ? 'Pricing starts from' : 'Pricing'}</th>
                <th scope="col" className={table.num}>
                  Your quote
                </th>
                <th scope="col">Credit standards</th>
                {canTakeOver ? <th scope="col">By hand</th> : null}
              </tr>
            </thead>
            <tbody>
              {products.map((p) => {
                const pricing = draft.pricing[p.id] ?? p.pricingLevel;
                const standards = draft.standards[p.id] ?? p.standardsLevel;
                const at = pricedAt(p);
                return (
                  <tr key={p.id}>
                    <th scope="row" className={table.wrap}>
                      {p.name}
                    </th>
                    <td className={table.num} title={formatMoneyFull(p.balance)}>
                      {formatMoney(p.balance)}
                    </td>
                    <td className={table.num}>{formatPercent(p.marketRate)}</td>
                    <td onFocus={() => setTopic({ id: 'loanPricingLevel', label: `${p.name}: pricing` })}>
                      <div className={mode === 'manual' ? undefined : table.stacked}>
                        {setsLevel(p) ? (
                          <Select className={cx(table.select)} aria-label={`${p.name} pricing`} value={String(pricing)} onValueChange={(v) => setDraft((d) => ({ ...d, pricing: { ...d.pricing, [p.id]: Number(v) } }))} options={pricingOptions} />
                        ) : (
                          levelName(at)
                        )}
                        {/* What the starting level comes to once the bank's funding has moved it. */}
                        {mode !== 'manual' && !byHand(p) ? <span className={table.under}>{mode === 'policy' ? `Priced at ${levelName(at)}` : 'Set by the chief lending officer'}</span> : null}
                      </div>
                    </td>
                    <td className={table.num}>{formatPercent(p.quotedRateByLevel[at - 1] ?? p.quotedRate)}</td>
                    <td onFocus={() => setTopic({ id: 'loanStandardsLevel', label: `${p.name}: credit standards` })}>
                      <Select
                        className={cx(table.select)}
                        aria-label={`${p.name} credit standards`}
                        value={String(standards)}
                        onValueChange={(v) => setDraft((d) => ({ ...d, standards: { ...d.standards, [p.id]: Number(v) } }))}
                        options={standardsOptions}
                      />
                    </td>
                    {canTakeOver ? (
                      <td onFocus={() => setTopic({ id: 'takeOver', label: `${p.name}: priced by hand` })}>
                        <Checkbox checked={draft.byHand[p.id] ?? p.takenOver} onCheckedChange={(checked) => setDraft((d) => ({ ...d, byHand: { ...d.byHand, [p.id]: checked } }))} label={<span className="sr-only">{`Price ${p.name} by hand`}</span>} />
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>
      {mode !== 'manual' && mode !== saved ? <p className={table.muted}>Once this mode is in force you can price single loan types by hand from here.</p> : null}
      <p className={table.muted}>Market rate and your quote are for a borrower of middling credit. Stronger borrowers are quoted less and weaker ones more.</p>
    </DecisionPage>
  );
}

export function LoanPricingScreen() {
  const view = useView((engine) => engine.decisions(), []);
  return view ? <Editor view={view} /> : null;
}
