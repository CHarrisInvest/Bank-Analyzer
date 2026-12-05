import type { ControlMode } from '@denovo/config';
import type { DecisionPatch, DecisionsView } from '@denovo/sim';
import { Panel, Select, cx, formatMoney, formatMoneyFull, formatPercent } from '@denovo/ui';
import { useMemo, useState } from 'react';
import { DecisionPage } from '../components/DecisionPage';
import { ModeControl } from '../components/ModeControl';
import { useGame } from '../state/game';
import { useImpact } from '../state/use-impact';
import { useView } from '../state/use-view';
import table from './decision-table.module.css';

const MODE_NOTES: Record<ControlMode, string> = {
  manual: 'You set pricing and standards for each loan type.',
  policy: 'Pricing and standards stay where you set them. Nothing here changes on its own.',
  delegated: 'The chief lending officer keeps pricing and standards where you last set them.',
};

interface Draft {
  readonly mode: ControlMode | null;
  readonly pricing: Readonly<Record<string, number>>;
  readonly standards: Readonly<Record<string, number>>;
}

const EMPTY: Draft = { mode: null, pricing: {}, standards: {} };
const KEEP = 'keep';

function Editor({ view }: { readonly view: DecisionsView }) {
  const submit = useGame((s) => s.submit);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [topic, setTopic] = useState<{ id: string; label: string }>({ id: 'loanPricingLevel', label: 'Loan pricing' });
  const mode = draft.mode ?? view.modes.loanPricing;
  const products = view.loans.filter((p) => p.offered);
  const pricingOptions = view.pricingLevels.map((l) => ({ value: String(l.level), label: l.name }));
  const standardsOptions = view.standardsLevels.map((l) => ({ value: String(l.level), label: l.name }));

  const patch = useMemo<DecisionPatch | null>(() => {
    const pricing = Object.fromEntries(products.filter((p) => draft.pricing[p.id] !== undefined && draft.pricing[p.id] !== p.pricingLevel).map((p) => [p.id, draft.pricing[p.id] as number]));
    const standards = Object.fromEntries(products.filter((p) => draft.standards[p.id] !== undefined && draft.standards[p.id] !== p.standardsLevel).map((p) => [p.id, draft.standards[p.id] as number]));
    const next: { modes?: { loanPricing: ControlMode }; loanPricingLevel?: Record<string, number>; loanStandardsLevel?: Record<string, number> } = {};
    if (mode !== view.modes.loanPricing) next.modes = { loanPricing: mode };
    if (Object.keys(pricing).length > 0) next.loanPricingLevel = pricing;
    if (Object.keys(standards).length > 0) next.loanStandardsLevel = standards;
    return Object.keys(next).length > 0 ? next : null;
  }, [draft, mode, products, view.modes.loanPricing]);
  const impact = useImpact(patch);
  const setAll = (key: 'pricing' | 'standards', level: number) => setDraft((d) => ({ ...d, [key]: Object.fromEntries(products.map((p) => [p.id, level])) }));

  return (
    <DecisionPage
      topic={topic.id}
      topicLabel={topic.label}
      impact={impact}
      dirty={patch !== null}
      applyLabel="Set pricing and standards"
      onApply={() => {
        if (patch) void submit(patch).then((result) => (result.ok ? setDraft(EMPTY) : undefined));
      }}
      onReset={() => setDraft(EMPTY)}
    >
      <ModeControl area="loan pricing" value={mode} notes={MODE_NOTES} onChange={(next) => setDraft((d) => ({ ...d, mode: next }))} onFocus={() => setTopic({ id: 'mode', label: 'Who decides loan pricing' })} />
      <Panel
        title="Loan types"
        flush
        actions={
          products.length > 1 ? (
            <div className={table.bulk}>
              <Select aria-label="Set pricing for every loan type" value={KEEP} onValueChange={(v) => (v === KEEP ? undefined : setAll('pricing', Number(v)))} options={[{ value: KEEP, label: 'Set all pricing' }, ...pricingOptions]} />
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
                <th scope="col">Pricing</th>
                <th scope="col" className={table.num}>
                  Your quote
                </th>
                <th scope="col">Credit standards</th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => {
                const pricing = draft.pricing[p.id] ?? p.pricingLevel;
                const standards = draft.standards[p.id] ?? p.standardsLevel;
                return (
                  <tr key={p.id}>
                    <th scope="row">{p.name}</th>
                    <td className={table.num} title={formatMoneyFull(p.balance)}>
                      {formatMoney(p.balance)}
                    </td>
                    <td className={table.num}>{formatPercent(p.marketRate)}</td>
                    <td onFocus={() => setTopic({ id: 'loanPricingLevel', label: `${p.name}: pricing` })}>
                      <Select className={cx(table.select)} aria-label={`${p.name} pricing`} value={String(pricing)} onValueChange={(v) => setDraft((d) => ({ ...d, pricing: { ...d.pricing, [p.id]: Number(v) } }))} options={pricingOptions} />
                    </td>
                    <td className={table.num}>{formatPercent(p.quotedRateByLevel[pricing - 1] ?? p.quotedRate)}</td>
                    <td onFocus={() => setTopic({ id: 'loanStandardsLevel', label: `${p.name}: credit standards` })}>
                      <Select
                        className={cx(table.select)}
                        aria-label={`${p.name} credit standards`}
                        value={String(standards)}
                        onValueChange={(v) => setDraft((d) => ({ ...d, standards: { ...d.standards, [p.id]: Number(v) } }))}
                        options={standardsOptions}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>
      <p className={table.muted}>Market rate and your quote are for a borrower of middling credit. Stronger borrowers are quoted less and weaker ones more.</p>
    </DecisionPage>
  );
}

export function LoanPricingScreen() {
  const view = useView((engine) => engine.decisions(), []);
  return view ? <Editor view={view} /> : null;
}
