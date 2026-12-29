/** Deposits > Fees: what the bank's accounts and cards earn and cost. The fees themselves are set on Customers > Fees and features. */
import { TableScroll } from '../components/TableScroll';
import type { DecisionsView, DepositsView } from '@denovo/sim';
import { Figure, Figures, Panel, cx, formatMoney, formatMoneyFull, formatNumber } from '@denovo/ui';
import { NOTED } from '../components/noted';
import { useView } from '../state/use-view';
import table from './decision-table.module.css';
import styles from './Markets.module.css';

/** Who sets fees, in a sentence. */
function feeRule(decisions: DecisionsView): string {
  const rule = decisions.policies.fees;
  if (decisions.modes.fees === 'policy') return `Your policy keeps the fees you set, and takes a kind of account a level lower each quarter its customers’ satisfaction stands under ${String(rule.rule.floor)}, giving it back once they stand ${String(rule.recover)} points over it.`;
  if (decisions.modes.fees === 'delegated') return `The department head keeps fees at the ${rule.house.preset} level a bank like yours opens at, buys no digital feature, and tells you when customers’ satisfaction nears ${String(rule.house.floor)}.`;
  return 'Fees are as you set them.';
}

function Fees({ view, decisions }: { readonly view: DepositsView; readonly decisions: DecisionsView }) {
  const { fees } = view;
  const presetName = (id: string) => (fees.presets.find((preset) => preset.id === id)?.name ?? 'Set control by control');
  const { interchange } = fees;
  const charged = fees.families.reduce((sum, family) => sum + family.chargedLastMonth, 0);

  return (
    <div className={styles.page}>
      <Panel title="Fees and interchange, last month">
        <div className={table.stack}>
          <Figures className={NOTED}>
            <Figure label="Service charges on deposit accounts" value={formatMoney(charged)} title={formatMoneyFull(charged)} />
            <Figure label="Interchange on debit card purchases" value={formatMoney(interchange.earnedLastMonth)} />
            <Figure label="What the cards cost: processing, fraud and rewards" value={formatMoney(-interchange.costLastMonth)} />
            {fees.networkFeesLastMonth > 0 ? <Figure label="Paid to the reciprocal network" value={formatMoney(-fees.networkFeesLastMonth)} /> : null}
            {fees.reimbursedLastMonth > 0 ? <Figure label="Other banks’ ATM fees reimbursed" value={formatMoney(-fees.reimbursedLastMonth)} /> : null}
            {fees.bonusesLastMonth > 0 ? <Figure label="Opening bonuses paid" value={formatMoney(-fees.bonusesLastMonth)} /> : null}
            {fees.featuresLastMonth > 0 ? <Figure label="Digital features" value={formatMoney(-fees.featuresLastMonth)} /> : null}
            <Figure label="Net" value={formatMoney(fees.netLastMonth)} />
          </Figures>
          <p className={table.muted}>
            {feeRule(decisions)} The schedules, the digital features and who decides them are set on <a href="#/play/customers/fees">Customers, Fees and features</a>.
          </p>
        </div>
      </Panel>
      <Panel title="Service charges" flush>
        <TableScroll>
          <table className={cx(table.table, table.wrapHead)}>
            <thead>
              <tr>
                <th scope="col">Accounts</th>
                <th scope="col">Fee level in force</th>
                <th scope="col" className={table.num}>
                  An account pays, a year
                </th>
                <th scope="col" className={table.num}>
                  Charged last month
                </th>
                <th scope="col" className={table.num}>
                  Opened last month
                </th>
              </tr>
            </thead>
            <tbody>
              {fees.families.map((family) => (
                <tr key={family.id}>
                  <th scope="row" className={table.lead}>
                    {family.name}
                    <div className={table.under}>{family.description}</div>
                  </th>
                  <td>{presetName(family.presetInForce)}</td>
                  <td className={table.num}>{formatMoney(family.effect.perAccountPerYear)}</td>
                  <td className={cx(table.num, table.figure)}>
                    {formatMoney(family.chargedLastMonth)}
                    <span className={table.under}>{`${formatNumber(family.accounts)} accounts`}</span>
                  </td>
                  <td className={table.num}>{formatNumber(Math.round(family.openedLastMonth))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
        <p className={table.note}>The accounts counted are checking accounts, at the average balance of their kind.</p>
      </Panel>
      <Panel title="What each level charges an account" flush>
        <TableScroll>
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
        </TableScroll>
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
    </div>
  );
}

export function DepositFeesScreen() {
  const view = useView((engine) => engine.deposits(), []);
  const decisions = useView((engine) => engine.decisions(), []);
  return view && decisions ? <Fees view={view} decisions={decisions} /> : null;
}
