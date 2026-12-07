import { loanProducts } from '@denovo/config';
import type { DecisionPatch, DecisionsView, LendingProductView, LendingView } from '@denovo/sim';
import { Panel, TextField, formatMoney, formatPercent } from '@denovo/ui';
import { useMemo, useState } from 'react';
import { DecisionPage } from '../components/DecisionPage';
import { useGame } from '../state/game';
import { useImpact } from '../state/use-impact';
import { useView } from '../state/use-view';
import table from './decision-table.module.css';

/** What is typed for each tier of each loan type; null where the limit in force stands. */
type Draft = Readonly<Record<string, readonly (string | null)[]>>;
const EMPTY: Draft = {};

const asPercent = (value: number) => String(Math.round(value * 1000) / 10);
/** What a field of percent holds, as a share; null where it is not a share from none to all. */
function limitOf(text: string): number | null {
  const value = Number(text);
  return text.trim() !== '' && Number.isFinite(value) && value >= 0 && value <= 100 ? value / 100 : null;
}
const KIND = new Map(loanProducts.map((p) => [p.id, p.credit.tiers]));
const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);

function Editor({ view, decisions }: { readonly view: LendingView; readonly decisions: DecisionsView }) {
  const submit = useGame((s) => s.submit);
  // Tier limits are part of loan pricing and standards: a policy holds them under its risk appetite, a department head sets them.
  const mode = decisions.modes.loanPricing;
  const lending = decisions.policies.lending;
  const appetite = lending.appetites.find((entry) => entry.id === (mode === 'policy' ? lending.appetite : lending.house.appetite));
  const inForceOf = new Map(decisions.loans.map((p) => [p.id, p]));
  const inForce = (p: LendingProductView, t: number): number => inForceOf.get(p.id)?.tierLimitsInForce[t] ?? p.tierLimits[t] ?? 1;
  const ownHand = (p: LendingProductView): boolean => mode !== 'delegated' || inForceOf.get(p.id)?.takenOver === true;
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [all, setAll] = useState<readonly string[]>(view.tiers.map(() => ''));
  const [topic, setTopic] = useState('Tier limits');
  const products = view.products.filter((p) => p.offered);
  const textOf = (p: LendingProductView, t: number) => draft[p.id]?.[t] ?? asPercent(p.tierLimits[t] ?? 1);
  const set = (id: string, t: number, text: string) => setDraft((d) => ({ ...d, [id]: view.tiers.map((_, k) => (k === t ? text : (d[id]?.[k] ?? null))) }));
  const invalid = products.some((p) => view.tiers.some((_, t) => limitOf(textOf(p, t)) === null));

  const patch = useMemo<DecisionPatch | null>(() => {
    const changed: Record<string, number[]> = {};
    for (const p of products) {
      const limits = view.tiers.map((_, t) => limitOf(textOf(p, t)));
      if (limits.some((limit) => limit === null)) return null;
      if (limits.some((limit, t) => Math.abs((limit as number) - (p.tierLimits[t] ?? 1)) > 1e-9)) changed[p.id] = limits as number[];
    }
    return Object.keys(changed).length > 0 ? { loanTierLimits: changed } : null;
    // `textOf` reads the draft and the view, which are listed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, view]);
  const impact = useImpact(invalid ? null : patch);
  const reset = () => {
    setDraft(EMPTY);
    setAll(view.tiers.map(() => ''));
  };
  /** One figure for a tier of every loan type. */
  const setColumn = (t: number, text: string) => {
    setAll((current) => current.map((value, k) => (k === t ? text : value)));
    if (limitOf(text) === null) return;
    setDraft((d) => Object.fromEntries(products.map((p) => [p.id, view.tiers.map((_, k) => (k === t ? text : (d[p.id]?.[k] ?? null)))])));
  };
  const totals = view.tiers.map((_, t) => ({
    applications: sum(products.map((p) => p.applications[t] ?? 0)),
    approved: sum(products.map((p) => p.approved[t] ?? 0)),
    booked: sum(products.map((p) => p.booked[t] ?? 0)),
  }));
  const booked = sum(totals.map((tier) => tier.booked));

  return (
    <DecisionPage
      topic="loanTierLimits"
      topicLabel={topic}
      impact={impact}
      dirty={patch !== null || invalid}
      problem={invalid ? 'Enter a share from 0% to 100% for every tier.' : null}
      applyLabel="Set tier limits"
      onApply={() => {
        if (patch) void submit(patch).then((result) => (result.ok ? reset() : undefined));
      }}
      onReset={reset}
    >
      {mode !== 'manual' ? (
        <p className={table.muted}>
          {mode === 'policy'
            ? `Loan pricing and standards follow your policy. The bank books no more of a tier than the limit you set here, and no more than a ${(appetite?.label ?? '').toLowerCase()} risk appetite takes; where the two differ, what is in force is shown under your limit. The risk appetite is set on Pricing and standards.`
            : 'The chief lending officer sets the tier limits: every tier the bank’s standards approve, with the weakest given up first while more loans are approved than the bank’s lenders can close. The limits you set are kept for the day you take lending back, and for any loan type you price by hand.'}
        </p>
      ) : null}
      <Panel title="Most of each tier the bank will book" flush>
        {products.length === 0 ? (
          <p className={table.note}>The bank offers no loans yet.</p>
        ) : (
          <div className={table.scroll}>
            <table className={table.table}>
              <thead>
                <tr>
                  <th scope="col">Loan type</th>
                  {view.tiers.map((tier) => (
                    <th key={tier.label} scope="col" className={table.num}>
                      {tier.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {products.length > 1 && mode !== 'delegated' ? (
                  <tr onFocus={() => setTopic('Tier limits for every loan type')}>
                    <th scope="row" className={table.muted}>
                      Every loan type
                    </th>
                    {view.tiers.map((tier, t) => (
                      <td key={tier.label}>
                        <TextField className={table.tierInput} numeric suffix="%" aria-label={`Limit on tier ${tier.label} for every loan type`} placeholder="Set all" value={all[t] ?? ''} onChange={(e) => setColumn(t, e.target.value)} />
                      </td>
                    ))}
                  </tr>
                ) : null}
                {products.map((p) => (
                  <tr key={p.id} onFocus={() => setTopic(`${p.name}: tier limits`)}>
                    <th scope="row" className={table.wrap}>
                      {p.name}
                    </th>
                    {view.tiers.map((tier, t) => {
                      const text = textOf(p, t);
                      const bad = limitOf(text) === null;
                      const now = inForce(p, t);
                      if (!ownHand(p))
                        return (
                          <td key={tier.label} className={table.num} title={`${tier[KIND.get(p.id) ?? 'consumer']}: set by the chief lending officer.`}>
                            {formatPercent(now, { kind: 'ratio', decimals: 0 })}
                          </td>
                        );
                      return (
                        <td key={tier.label}>
                          <TextField
                            className={table.tierInput}
                            numeric
                            suffix="%"
                            aria-label={`${p.name}: most of tier ${tier.label}, ${tier[KIND.get(p.id) ?? 'consumer']}, booked`}
                            aria-invalid={bad || undefined}
                            title={`${tier[KIND.get(p.id) ?? 'consumer']}: the bank’s standards and terms approve ${formatPercent(p.approvalRates[t] ?? 0, { kind: 'ratio', decimals: 0 })} of these applicants today.`}
                            value={text}
                            onChange={(e) => set(p.id, t, e.target.value)}
                          />
                          {mode === 'policy' && Math.abs(now - (p.tierLimits[t] ?? 1)) > 1e-9 ? <span className={table.under}>{`In force: ${formatPercent(now, { kind: 'ratio', decimals: 0 })}`}</span> : null}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className={table.note}>
          100% books every application of the tier that the bank’s standards approve; 0% turns the tier away. Tiers run from the strongest borrowers ({view.tiers[0]?.label}: {view.tiers[0]?.consumer.toLowerCase()} for people,{' '}
          {view.tiers[0]?.commercial.toLowerCase()} for businesses) to the weakest ({view.tiers.at(-1)?.label}: {view.tiers.at(-1)?.consumer.toLowerCase()}, {view.tiers.at(-1)?.commercial.toLowerCase()}). A limit applies to loans approved from the coming month.
        </p>
      </Panel>
      <Panel title="Last month by tier" flush>
        <div className={table.scroll}>
          <table className={table.table}>
            <thead>
              <tr>
                <th scope="col">Tier</th>
                <th scope="col">People</th>
                <th scope="col">Businesses</th>
                <th scope="col" className={table.num}>
                  Applied
                </th>
                <th scope="col" className={table.num}>
                  Approved
                </th>
                <th scope="col" className={table.num}>
                  Took the loan
                </th>
                <th scope="col" className={table.num}>
                  Share of loans taken
                </th>
              </tr>
            </thead>
            <tbody>
              {view.tiers.map((tier, t) => (
                <tr key={tier.label}>
                  <th scope="row">{tier.label}</th>
                  <td>{tier.consumer}</td>
                  <td>{tier.commercial}</td>
                  <td className={table.num}>{formatMoney(totals[t]?.applications ?? 0)}</td>
                  <td className={table.num}>{formatMoney(totals[t]?.approved ?? 0)}</td>
                  <td className={table.num}>{formatMoney(totals[t]?.booked ?? 0)}</td>
                  <td className={table.num}>{booked > 0 ? formatPercent((totals[t]?.booked ?? 0) / booked, { kind: 'ratio' }) : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
      <p className={table.muted}>
        Weaker borrowers are quoted more and default more. What each tier of each loan type has cost the bank is on Portfolio and vintages; who decides pricing, standards and these limits is set on Pricing and standards.
      </p>
    </DecisionPage>
  );
}

export function TierAllocationScreen() {
  const view = useView((engine) => engine.lending(), []);
  const decisions = useView((engine) => engine.decisions(), []);
  return view && decisions ? <Editor view={view} decisions={decisions} /> : null;
}
