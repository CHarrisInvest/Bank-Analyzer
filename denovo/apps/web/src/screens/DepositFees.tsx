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

/** By family of accounts: the preset chosen here and not yet applied. */
type Draft = Readonly<Record<string, string>>;
const EMPTY: Draft = {};
/** A schedule set control by control is none of the presets. */
const CUSTOM = 'custom';

/** What a schedule does to customers against the market's: "satisfaction 1.4 points higher, 2% more new ones come". */
function customers(satisfaction: number, appeal: number): string {
  const points = Math.abs(satisfaction) < 0.05 ? null : `satisfaction ${Math.abs(satisfaction).toFixed(1)} points ${satisfaction > 0 ? 'higher' : 'lower'}`;
  const drawn = Math.abs(appeal - 1) < 0.005 ? null : `${formatPercent(Math.abs(appeal - 1), { kind: 'ratio', decimals: 0 })} ${appeal > 1 ? 'more' : 'fewer'} new ones come`;
  const parts = [points, drawn].filter((text) => text !== null);
  return parts.length === 0 ? 'As at the market’s charges' : parts.join(', ').replace(/^./, (first) => first.toUpperCase());
}

/** Who sets fees, in a sentence: nothing where they are yours by hand. */
function feeRule(decisions: DecisionsView): string | null {
  const rule = decisions.policies.fees;
  if (decisions.modes.fees === 'policy') return `Your policy keeps the fees you set, and takes a kind of account a level lower each quarter its customers’ satisfaction stands under ${String(rule.rule.floor)}, giving it back once they stand ${String(rule.recover)} points over it.`;
  if (decisions.modes.fees === 'delegated') return `The department head keeps fees at the ${rule.house.preset} level a bank like yours opens at, buys no digital feature, and tells you when customers’ satisfaction nears ${String(rule.house.floor)}.`;
  return null;
}

function Editor({ view, decisions }: { readonly view: DepositsView; readonly decisions: DecisionsView }) {
  const [draft, setDraft, reset] = useDraft(EMPTY);
  const { fees } = view;
  const presetOf = (family: DepositsView['fees']['families'][number]) => draft[family.id] ?? family.preset;
  const presetName = (id: string) => (id === CUSTOM ? 'Set control by control' : (fees.presets.find((preset) => preset.id === id)?.name ?? id));
  const patch = useMemo<DecisionPatch | null>(() => {
    const changed = Object.fromEntries(fees.families.filter((family) => draft[family.id] !== undefined && draft[family.id] !== family.preset && draft[family.id] !== CUSTOM).map((family) => [family.id, draft[family.id] as string]));
    return Object.keys(changed).length > 0 ? { feeLevels: changed } : null;
  }, [draft, fees.families]);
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
      <RuleStatus>{feeRule(decisions)}</RuleStatus>
      <Panel
        title="Service charges"
        flush
        actions={
          fees.families.length > 1 ? (
            <div className={table.bulk}>
              <SetAll label="Set the fee level of every kind of account" placeholder="Set every kind" options={fees.presets.map((preset) => ({ value: preset.id, label: preset.name }))} onSet={(value) => setDraft(Object.fromEntries(fees.families.map((family) => [family.id, value])))} />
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
                const preset = presetOf(family);
                const terms = preset === CUSTOM ? family.effect : family.byPreset.find((entry) => entry.id === preset);
                const options = [...fees.presets.map((entry) => ({ value: entry.id, label: entry.name })), ...(preset === CUSTOM ? [{ value: CUSTOM, label: presetName(CUSTOM) }] : [])];
                return (
                  <tr key={family.id}>
                    <th scope="row" className={table.lead}>
                      {family.name}
                      <div className={table.under}>{family.description}</div>
                    </th>
                    <td className={table.controls}>
                      <div className={table.stacked}>
                        <Select className={cx(table.select)} aria-label={`${family.name}: fee level`} value={preset} onValueChange={(value) => setDraft((d) => ({ ...d, [family.id]: value }))} options={options} />
                        <span className={table.under}>{`About ${formatMoney((terms?.perAccountPerYear ?? 0) * family.accounts)} a year on today’s accounts`}</span>
                      </div>
                    </td>
                    <td className={table.num}>{formatMoney(terms?.perAccountPerYear ?? 0)}</td>
                    <td className={cx(table.num, table.figure)}>
                      {formatMoney(family.chargedLastMonth)}
                      <span className={table.under}>{`${formatNumber(family.accounts)} accounts`}</span>
                    </td>
                    <td className={table.prose}>{customers(terms?.satisfaction ?? 0, terms?.appeal ?? 1)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className={table.note}>
          A fee level sets the whole schedule of a kind of checking account: monthly charges and their waivers, overdraft and returned items with their limit, daily cap and de minimis amount, and for businesses account analysis less its earnings credit. Higher fees earn more on
          each account and cost customers: they are less satisfied, so more of those the bank has leave each month, and fewer new ones choose it. Medium is what the market’s banks charge. The accounts counted are checking accounts, at the average balance of their kind.
        </p>
      </Panel>
      <Panel title="What each level charges an account" flush>
        <div className={table.scroll}>
          <table className={table.table}>
            <thead>
              <tr>
                <th scope="col">Accounts</th>
                {fees.presets.map((preset) => (
                  <th key={preset.id} scope="col" className={table.num}>
                    {preset.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {fees.families.map((family) => (
                <tr key={family.id}>
                  <th scope="row">{`${family.name}, a year`}</th>
                  {family.byPreset.map((entry) => (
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
