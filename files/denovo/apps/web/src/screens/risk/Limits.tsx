import type { LiquidityLimit, SecuritySector } from '@denovo/config';
import type { CapitalView, DecisionsView, FundingView, LineRules, RateRiskView, SecuritiesView } from '@denovo/sim';
import { Panel, cx, formatMultiple, formatShareSet } from '@denovo/ui';
import type { ReactNode } from 'react';
import { limitMeasureOf, share } from '../../figures';
import { SECURITY_SECTOR_NAMES } from '../../labels';
import { TARGET_NAMES, capitalRatioText } from '../../regulation';
import { useView } from '../../state/use-view';
import { TableScroll } from '../../components/TableScroll';
import table from '../decision-table.module.css';
import styles from '../Markets.module.css';
import { LineLimitsPanel } from './LineRules';

/** The board's limits on liquidity, as a row names each. */
const LIQUIDITY: Record<LiquidityLimit, { readonly name: string; readonly asks: string }> = {
  liquidity: { name: 'Liquid assets, of assets', asks: 'At least' },
  loansToDeposits: { name: 'Loans, of deposits', asks: 'At most' },
  wholesale: { name: 'Wholesale funding, of liabilities', asks: 'At most' },
  brokered: { name: 'Brokered deposits, of deposits', asks: 'At most' },
  survivalDays: { name: 'Days the bank would last in its stress scenario', asks: 'At least' },
  concentration: { name: 'Deposits with the two kinds of depositor that hold the largest accounts', asks: 'At most' },
};

interface Row {
  readonly name: string;
  readonly set: string;
  readonly stands: string;
  /** Null where the limit is not judged yet. */
  readonly inside: boolean | null;
  readonly note?: string;
}

function Group({ title, href, where, rows, children }: { readonly title: string; readonly href: string; readonly where: string; readonly rows: readonly Row[]; readonly children?: ReactNode }) {
  return (
    <Panel title={title} flush>
      <TableScroll plain label={`${title}, sideways`}>
        <table className={cx(table.table, table.wrapHead)}>
          <thead>
            <tr>
              <th scope="col">Limit</th>
              <th scope="col" className={table.num}>
                Set at
              </th>
              <th scope="col" className={table.num}>
                The bank stands at
              </th>
              <th scope="col">Standing</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.name}>
                <th scope="row" className={table.lead}>
                  {row.name}
                  {row.note ? <div className={table.under}>{row.note}</div> : null}
                </th>
                <td className={table.num}>{row.set}</td>
                <td className={table.num}>{row.stands}</td>
                <td className={row.inside === false ? table.outside : undefined}>{row.inside === null ? 'Not judged yet' : row.inside ? 'Inside' : 'Outside'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableScroll>
      <p className={table.note}>
        {children} Set under <a href={href}>{where}</a>.
      </p>
    </Panel>
  );
}

interface Views {
  readonly capital: CapitalView;
  readonly funding: FundingView;
  readonly rateRisk: RateRiskView;
  readonly securities: SecuritiesView;
  readonly decisions: DecisionsView;
  readonly rules: LineRules;
}

function Limits({ capital, funding, rateRisk, securities, decisions, rules }: Views) {
  const lending = decisions.policies.lending;
  const appetite = lending.appetites.find((entry) => entry.id === (decisions.modes.loanPricing === 'delegated' ? lending.house.appetite : lending.appetite));
  const capitalRows: Row[] = capital.targets.byTarget.map((target) => ({ name: TARGET_NAMES[target.id], set: `At least ${formatShareSet(target.target, 1)}`, stands: capital.period === null ? 'Not measured yet' : capitalRatioText(target.ratio), inside: capital.period === null ? null : !capital.targets.missed.includes(target.id) }));
  const liquidityRows: Row[] = funding.limits.map((limit) => {
    const value = limitMeasureOf(limit, funding.measures);
    const days = limit.id === 'survivalDays';
    return { name: LIQUIDITY[limit.id].name, set: `${LIQUIDITY[limit.id].asks} ${days ? `${String(Math.round(limit.limit))} days` : formatShareSet(limit.limit)}`, stands: value === null ? 'Nothing to measure yet' : days ? `${String(Math.round(value))} days` : share(value), inside: limit.value === null ? null : !limit.breached };
  });
  const rateRows: Row[] = rateRisk.limits.map((limit) => ({
    name: `${limit.measure === 'economicValue' ? 'Economic value of equity' : `Net interest income over ${String(rateRisk.limitMonths)} months`}, a move of ${String(Math.round(limit.shock * 100))} ${Math.round(limit.shock * 100) === 1 ? 'point' : 'points'}`,
    set: `Falls no more than ${formatShareSet(limit.limit)}`,
    stands: limit.worst === null ? 'Nothing to measure yet' : limit.worst < 0 ? `Falls ${share(-limit.worst)}` : `Rises ${share(limit.worst)}`,
    inside: rateRisk.judged ? !limit.outside : null,
  }));
  const policyRows: Row[] = securities.policy.limits.map((limit) => {
    const duration = limit.id === 'duration';
    const sector = limit.id.replace(/^sector\./, '') as SecuritySector;
    return { name: duration ? 'Duration of the portfolio' : `${SECURITY_SECTOR_NAMES[sector] ?? sector}, of the portfolio`, set: duration ? `At most ${limit.limit.toFixed(1)} years` : `At most ${formatShareSet(limit.limit)}`, stands: duration ? `${limit.value.toFixed(1)} years` : share(limit.value), inside: !limit.breached };
  });
  const gate = lending.gate;
  const cap = gate.inForce?.concentrationCap ?? lending.concentrationCap;
  const lendingRows: Row[] = [
    { name: 'Construction and land development, of the supervisors’ guidance', set: `At most ${formatShareSet(cap)}`, stands: formatMultiple(gate.construction), inside: gate.inForce ? gate.construction <= cap + 1e-9 : null, note: gate.inForce ? 'Holds new loans while lending is automated' : 'Holds nothing while lending is run by hand' },
    { name: 'Commercial real estate, of the supervisors’ guidance', set: `At most ${formatShareSet(cap)}`, stands: formatMultiple(gate.commercialRealEstate), inside: gate.inForce ? gate.commercialRealEstate <= cap + 1e-9 : null },
    {
      name: 'Floor on a new loan’s return on its capital',
      set: decisions.modes.loanPricing === 'delegated' ? formatShareSet(lending.house.returnFloor) : lending.returnFloor > 0 ? formatShareSet(lending.returnFloor) : 'No floor',
      stands: '',
      inside: decisions.modes.loanPricing === 'manual' ? null : true,
      note: 'Each quarter a loan type that earns less is priced a level dearer',
    },
  ];
  return (
    <div className={styles.page}>
      <Panel title="The board’s risk appetite">
        <p className={table.muted}>
          {`Every limit the board has set, and where the bank stands against each. Each limit is set where its area is decided, beside what it does to the bank: a limit holds the bank back only where a policy or a department head runs the area, and otherwise tells it when it is outside. Lending’s risk appetite is ${(appetite?.label ?? '').toLowerCase()}. ${appetite?.what ?? ''}`}
        </p>
      </Panel>
      <Group title="Capital: the bank’s own targets" href="#/play/bank/capital" where="Bank, Capital" rows={capitalRows}>
        {capital.period === null ? 'The ratios are measured at the first month end.' : `The bank could grow its assets by ${share(capital.targets.assetsRoom > 0 && capital.riskWeighted.totalAssets > 0 ? capital.targets.assetsRoom / capital.riskWeighted.totalAssets : 0)} before the first of them binds.`}
      </Group>
      <Group title="Liquidity" href="#/play/bank/liquidity" where="Bank, Liquidity" rows={liquidityRows}>
        The limits on the mix of funding are not judged while the bank has no more deposits than equity.
      </Group>
      <Group title="Interest-rate risk" href="#/play/treasury/rate-risk" where="Treasury, Interest-rate risk" rows={rateRows}>
        Judged on the balance sheet held as it is, for a rise and a fall of each size: the worse of the two is shown.
      </Group>
      <Group title="The investment policy" href="#/play/treasury/securities" where="Treasury, Securities" rows={policyRows}>
        The policy also names the classes of security the bank may buy.
      </Group>
      <Group title="Lending" href="#/play/lending/pricing" where="Lending, Pricing and standards" rows={lendingRows}>
        The cap on property lending is the lending policy’s, as a multiple of the guidance on the bank’s total capital.
      </Group>
      <LineLimitsPanel rules={rules} />
    </div>
  );
}

export function LimitsScreen() {
  const capital = useView((engine) => engine.capital(), []);
  const funding = useView((engine) => engine.funding(), []);
  const rateRisk = useView((engine) => engine.rateRisk(), []);
  const securities = useView((engine) => engine.securities(), []);
  const decisions = useView((engine) => engine.decisions(), []);
  const rules = useView((engine) => engine.lineRules(), []);
  return capital && funding && rateRisk && securities && decisions && rules ? <Limits rules={rules} capital={capital} funding={funding} rateRisk={rateRisk} securities={securities} decisions={decisions} /> : null;
}
