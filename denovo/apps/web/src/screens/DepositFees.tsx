import type { DecisionPatch, DecisionsView, DepositsView } from '@denovo/sim';
import { Figure, Figures, Panel, Select, cx, formatMoney, formatMoneyFull, formatNumber, formatPercent } from '@denovo/ui';
import { useMemo } from 'react';
import { DecisionPage } from '../components/DecisionPage';
import { RuleStatus } from '../components/PolicyPanel';
import { SetAll } from '../components/SetAll';
import { useDecision, useDraft } from '../state/use-decision';
import { useView } from '../state/use-view';
import table from './decision-table.module.css';
import { NOTED } from '../components/noted';

/** By family of accounts: the level chosen here and not yet applied. */
type Draft = Readonly<Record<string, string>>;
const EMPTY: Draft = {};

/** What a level does to customers against the bank's usual level: "20% more leave each month, 15% fewer new ones come". */
function customers(attrition: number, appeal: number): string {
  const part = (multiple: number, more: string, fewer: string) => (Math.abs(multiple - 1) < 0.005 ? null : `${formatPercent(Math.abs(multiple - 1), { kind: 'ratio', decimals: 0 })} ${multiple > 1 ? more : fewer}`);
  const parts = [part(attrition, 'more leave each month', 'fewer leave each month'), part(appeal, 'more new ones come', 'fewer new ones come')].filter((text) => text !== null);
  return parts.length === 0 ? 'As at the bank’s usual level' : parts.join(', ');
}

function Editor({ view, decisions }: { readonly view: DepositsView; readonly decisions: DecisionsView }) {
  const [draft, setDraft, reset] = useDraft(EMPTY);
  const { fees } = view;
  // Fees are part of deposit pricing: a department head keeps the bank's usual level.
  const delegated = decisions.modes.depositPricing === 'delegated';
  const levelOf = (family: DepositsView['fees']['families'][number]) => (delegated ? family.levelInForce : (draft[family.id] ?? family.level));
  const levelName = (id: string) => fees.levels.find((level) => level.id === id)?.name ?? id;
  const patch = useMemo<DecisionPatch | null>(() => {
    const changed = Object.fromEntries(fees.families.filter((family) => draft[family.id] !== undefined && draft[family.id] !== family.level).map((family) => [family.id, draft[family.id] as string]));
    return !delegated && Object.keys(changed).length > 0 ? { feeLevels: changed } : null;
  }, [draft, fees.families, delegated]);
  const decision = useDecision(patch, reset);
  const { interchange } = fees;
  const charged = fees.families.reduce((sum, family) => sum + family.chargedLastMonth, 0);

  return (
    <DecisionPage topic="feeLevel" topicLabel="Fee level" {...decision} applyLabel="Set fees">
      <Panel title="Fees and interchange, last month">
        <Figures className={NOTED}>
          <Figure label="Service charges on deposit accounts" value={formatMoney(charged)} title={formatMoneyFull(charged)} />
          <Figure label="Interchange on debit card purchases" value={formatMoney(interchange.earnedLastMonth)} />
          <Figure label="What the cards cost: processing, fraud and rewards" value={formatMoney(-interchange.costLastMonth)} />
          {fees.networkFeesLastMonth > 0 ? <Figure label="Paid to the reciprocal network" value={formatMoney(-fees.networkFeesLastMonth)} /> : null}
          <Figure label="Net" value={formatMoney(fees.netLastMonth)} />
        </Figures>
      </Panel>
      <RuleStatus>
        {delegated
          ? 'Deposit pricing is delegated: the head of deposits keeps the bank’s usual fees. The levels you had set are kept for the day you take deposit pricing back, on Products and rates.'
          : decisions.modes.depositPricing === 'policy'
            ? 'Deposit rates follow your policy. Fees are yours to set: no rule moves them.'
            : null}
      </RuleStatus>
      <Panel
        title="Service charges"
        flush
        actions={
          !delegated && fees.families.length > 1 ? (
            <div className={table.bulk}>
              <SetAll label="Set the fee level of every kind of account" placeholder="Set every kind" options={fees.levels.map((level) => ({ value: level.id, label: level.name }))} onSet={(value) => setDraft(Object.fromEntries(fees.families.map((family) => [family.id, value])))} />
            </div>
          ) : undefined
        }
      >
        <div className={table.scroll}>
          <table className={cx(table.table, table.wrapHead)}>
            <thead>
              <tr>
                <th scope="col">Accounts</th>
                <th scope="col">Fee level</th>
                <th scope="col" className={table.num}>
                  An account pays, a year
                </th>
                <th scope="col" className={table.num}>
                  Charged last month
                </th>
                <th scope="col">What it does to customers</th>
              </tr>
            </thead>
            <tbody>
              {fees.families.map((family) => {
                const level = levelOf(family);
                const terms = family.byLevel.find((entry) => entry.id === level);
                return (
                  <tr key={family.id}>
                    <th scope="row" className={table.lead}>
                      {family.name}
                      <div className={table.under}>{family.description}</div>
                    </th>
                    <td className={table.controls}>
                      <div className={table.stacked}>
                        {delegated ? (
                          <span>{levelName(level)}</span>
                        ) : (
                          <Select className={cx(table.select)} aria-label={`${family.name}: fee level`} value={level} onValueChange={(value) => setDraft((d) => ({ ...d, [family.id]: value }))} options={fees.levels.map((entry) => ({ value: entry.id, label: entry.name }))} />
                        )}
                        <span className={table.under}>{delegated ? 'Set by the head of deposits' : `About ${formatMoney((terms?.perAccountPerYear ?? 0) * family.accounts)} a year on today’s accounts`}</span>
                      </div>
                    </td>
                    <td className={table.num}>{formatMoney(terms?.perAccountPerYear ?? 0)}</td>
                    <td className={cx(table.num, table.figure)}>
                      {formatMoney(family.chargedLastMonth)}
                      <span className={table.under}>{`${formatNumber(family.accounts)} accounts`}</span>
                    </td>
                    <td className={table.prose}>{customers(terms?.attrition ?? 1, terms?.appeal ?? 1)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className={table.note}>
          A fee level stands for the whole schedule of a kind of checking account: monthly charges and their waivers, overdraft, and for businesses the charges of account analysis. Higher fees earn more on each account and cost customers: more of those the bank has
          leave each month, and fewer new ones choose it. The accounts counted are checking accounts, at the average balance of their kind.
        </p>
      </Panel>
      <Panel title="What each level charges" flush>
        <div className={table.scroll}>
          <table className={table.table}>
            <thead>
              <tr>
                <th scope="col">Accounts</th>
                {fees.levels.map((level) => (
                  <th key={level.id} scope="col" className={table.num}>
                    {level.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {fees.families.map((family) => (
                <tr key={family.id}>
                  <th scope="row">{`${family.name}, a year`}</th>
                  {family.byLevel.map((entry) => (
                    <td key={entry.id} className={table.num}>
                      {formatMoney(entry.perAccountPerYear)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
      <Panel title="Debit cards">
        <div className={table.stack}>
          <Figures className={NOTED}>
            <Figure label="Active cards" value={formatNumber(interchange.cards)} />
            <Figure label="Purchases last month" value={formatNumber(interchange.purchasesLastMonth)} />
            <Figure label="Earned on a purchase" value={formatMoney(interchange.earnedPerPurchase, { decimals: 2 })} />
            <Figure label="What a purchase costs the bank" value={formatMoney(interchange.costPerPurchase, { decimals: 2 })} />
            <Figure label="The cap on a large issuer’s interchange" value={interchange.covered ? 'Covers the bank' : `Covers a bank from ${formatMoney(interchange.coveredFromAssets)} of assets`} />
          </Figures>
          <p className={table.muted}>
            Every checking account carries a debit card, and each purchase on it earns the bank interchange from the merchant’s bank. Nothing here is set: interchange follows the checking accounts the bank holds and what their owners spend. A bank that ends a year with{' '}
            {formatMoney(interchange.coveredFromAssets)} of assets or more is held, from the July after, to the capped rate, which is less than half of what a smaller bank earns on a purchase.
          </p>
        </div>
      </Panel>
    </DecisionPage>
  );
}

export function DepositFeesScreen() {
  const view = useView((engine) => engine.deposits(), []);
  const decisions = useView((engine) => engine.decisions(), []);
  return view && decisions ? <Editor view={view} decisions={decisions} /> : null;
}
