import type { CapitalView, ComplianceView, CreditQualityView, DecisionsView, FundingView, LineRules } from '@denovo/sim';
import { Figure, Figures, Panel, cx, formatMoney, formatShareSet } from '@denovo/ui';
import { NOTED } from '../../components/noted';
import { dollarsOf, share, shareOrNone } from '../../figures';
import { LOAN_KIND_NAMES } from '../../labels';
import { TARGET_NAMES } from '../../regulation';
import { useView } from '../../state/use-view';
import { TableScroll } from '../../components/TableScroll';
import table from '../decision-table.module.css';
import styles from '../Markets.module.css';
import { LineConcentrationsPanel } from './LineRules';

interface Views {
  readonly compliance: ComplianceView;
  readonly decisions: DecisionsView;
  readonly credit: CreditQualityView;
  readonly capital: CapitalView;
  readonly funding: FundingView;
  readonly rules: LineRules;
}

function Concentrations({ compliance, decisions, credit, capital, funding, rules }: Views) {
  const { concentration, partners, property, allowance, capitalAllIn } = compliance;
  const lending = decisions.policies.lending;
  const gate = lending.gate;
  const totalCapital = capital.components.totalCapital;
  const { loans, byKind } = credit;
  const largest = byKind.reduce((top, row) => (row.balance > top ? row.balance : top), 0);
  return (
    <div className={styles.page}>
      <Panel title="Commercial real estate against the supervisors’ guidance" flush>
        <TableScroll plain label="Commercial real estate against the supervisors’ guidance, sideways">
          <table className={cx(table.table, table.wrapHead)}>
            <thead>
              <tr>
                <th scope="col">Measure</th>
                <th scope="col" className={table.num}>
                  The bank
                </th>
                <th scope="col" className={table.num}>
                  The guidance
                </th>
                <th scope="col">Standing</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row" className={table.lead}>
                  Construction and land development, of total capital
                </th>
                <td className={table.num}>{share(concentration.construction)}</td>
                <td className={table.num}>{share(concentration.lines.construction)}</td>
                <td className={concentration.construction > concentration.lines.construction ? table.outside : undefined}>{concentration.construction > concentration.lines.construction ? 'Past the guidance' : 'Within it'}</td>
              </tr>
              <tr>
                <th scope="row" className={table.lead}>
                  Commercial real estate, of total capital
                </th>
                <td className={table.num}>{share(concentration.commercialRealEstate)}</td>
                <td className={table.num}>{share(concentration.lines.commercialRealEstate)}</td>
                <td className={concentration.commercialRealEstate > concentration.lines.commercialRealEstate ? table.outside : undefined}>{concentration.commercialRealEstate > concentration.lines.commercialRealEstate ? 'Past the guidance' : 'Within it'}</td>
              </tr>
              <tr>
                <th scope="row" className={table.lead}>
                  {`Growth of commercial real estate over the last ${String(concentration.lines.growthQuarters)} quarters`}
                </th>
                <td className={table.num}>{concentration.growth === null ? 'Not measured yet' : share(concentration.growth)}</td>
                <td className={table.num}>{share(concentration.lines.growth)}</td>
                <td>{concentration.growth === null ? '' : concentration.growth > concentration.lines.growth ? 'Past the guidance, with the level' : 'Within it'}</td>
              </tr>
            </tbody>
          </table>
        </TableScroll>
        <p className={table.note}>
          {concentration.past
            ? `The bank stands past the guidance: examiners expect heightened risk management of it, which costs ${formatMoney(concentration.stepUpCost)} a year while it does, and its property loans answer more sharply to the economy. A finding on it comes with the next report.`
            : 'A bank stands past the guidance when construction and land development pass their line, or when commercial real estate passes its line and has grown by half in three years. Examiners then expect heightened risk management, and find against the bank where it is missing.'}
        </p>
      </Panel>

      <Panel title="The lending policy’s cap">
        <div className={table.stack}>
          <Figures className={NOTED}>
            <Figure label="Cap on commercial real estate and construction, of the guidance" value={gate.inForce ? formatShareSet(gate.inForce.concentrationCap) : 'Not in force'}>
              <span>{gate.inForce ? 'New loans of these kinds stop once the bank reaches it' : 'Lending is run by hand: nothing holds it to a cap'}</span>
            </Figure>
            <Figure label="Where the bank stands, of the guidance" value={share(Math.max(gate.commercialRealEstate, gate.construction))}>
              <span>{`Commercial real estate ${share(gate.commercialRealEstate)}, construction ${share(gate.construction)}`}</span>
            </Figure>
            {gate.capitalRoom
              ? (Object.entries(gate.capitalRoom) as [keyof typeof TARGET_NAMES, number][]).map(([id, room]) => (
                  <Figure key={id} label={`Room under its target for its ${TARGET_NAMES[id].toLowerCase()}`} value={formatMoney(dollarsOf(room))}>
                    <span>{room < 0 ? 'Under the target: automated lending adds no loans that weigh on it' : 'Of assets it could add at their usual weight'}</span>
                  </Figure>
                ))
              : null}
          </Figures>
          <p className={table.muted}>
            {`While lending runs by policy or by a department head, new loans are held to the cap and to the room the bank’s own capital targets leave. The cap is set with the lending policy, under Lending, Pricing and standards (the house’s is ${share(lending.house.concentrationCap)} of the guidance); the targets under Bank, Capital.`}
          </p>
        </div>
      </Panel>

      <Panel title="Loans by kind" flush>
        {byKind.length > 0 ? (
          <TableScroll plain label="Loans by kind, sideways">
            <table className={table.table}>
              <thead>
                <tr>
                  <th scope="col">Kind of lending</th>
                  <th scope="col" className={table.num}>
                    Owed
                  </th>
                  <th scope="col" className={table.num}>
                    Of loans
                  </th>
                  <th scope="col" className={table.num}>
                    Of total capital
                  </th>
                </tr>
              </thead>
              <tbody>
                {byKind.map((row) => (
                  <tr key={row.kind}>
                    <th scope="row">{LOAN_KIND_NAMES[row.kind]}</th>
                    <td className={table.num}>{formatMoney(row.balance)}</td>
                    <td className={table.num}>{share(loans > 0 ? row.balance / loans : 0)}</td>
                    <td className={table.num}>{totalCapital > 0 ? share(row.balance / totalCapital) : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
        ) : null}
        <p className={table.note}>{byKind.length > 0 ? `The largest kind is ${share(loans > 0 ? largest / loans : 0)} of the bank’s loans.` : 'The bank has made no loans yet.'}</p>
      </Panel>

      <LineConcentrationsPanel rules={rules} totalCapital={totalCapital} />

      <div className={table.pair}>
        <Panel title="Lending through partners">
          <Figures className={NOTED}>
            <Figure label="Partner programs" value={String(partners.programs)} />
            <Figure label="Sent over the last year" value={formatMoney(partners.lentYear)} />
            <Figure label="What third-party risk oversees where it stands" value={formatMoney(partners.overseen)}>
              <span className={partners.within ? undefined : table.outside}>{partners.within ? 'Covers what partners send' : 'Less than partners send: examiners find against it'}</span>
            </Figure>
          </Figures>
        </Panel>
        <Panel title="Deposits">
          <Figures className={NOTED}>
            <Figure label="Deposits over the insurance limit" value={shareOrNone(funding.measures.uninsuredShare)}>
              <span>Of deposits</span>
            </Figure>
            <Figure label="With the two kinds of depositor that hold the largest accounts" value={shareOrNone(funding.measures.concentration)}>
              <span>Of deposits; the board’s limit on it is under Bank, Liquidity</span>
            </Figure>
            <Figure label="Brokered deposits" value={shareOrNone(funding.measures.brokeredShare)}>
              <span>Of deposits</span>
            </Figure>
          </Figures>
        </Panel>
      </div>

      <div className={table.pair}>
        <Panel title="Property taken in foreclosure">
          <Figures className={NOTED}>
            <Figure label="Held past the legal limit" value={formatMoney(property.pastLimit)}>
              <span>{`The law allows ${String(property.limitMonths / 12)} years`}</span>
            </Figure>
            <Figure label="Held longest" value={property.longestMonths > 0 ? `${String(property.longestMonths)} months` : 'None held'} />
          </Figures>
        </Panel>
        <Panel title="As examiners read the books">
          <Figures className={NOTED}>
            <Figure label="The allowance’s overlay" value={share(allowance.overlay, 1)}>
              <span>{allowance.buildRequired ? 'Examiners require it built to what the model calls for' : `Examiners find against an allowance more than ${share(-allowance.line)} under the model`}</span>
            </Figure>
            <Figure label="Tangible equity with every mark counted, of assets" value={capitalAllIn.ratio === null ? 'Not measured yet' : share(capitalAllIn.ratio, 1)}>
              <span>{`Examiners find against it under ${share(capitalAllIn.line, 1)}`}</span>
            </Figure>
          </Figures>
        </Panel>
      </div>
    </div>
  );
}

export function ConcentrationsScreen() {
  const compliance = useView((engine) => engine.compliance(), []);
  const decisions = useView((engine) => engine.decisions(), []);
  const credit = useView((engine) => engine.creditQuality(), []);
  const capital = useView((engine) => engine.capital(), []);
  const funding = useView((engine) => engine.funding(), []);
  const rules = useView((engine) => engine.lineRules(), []);
  return compliance && decisions && credit && capital && funding && rules ? <Concentrations rules={rules} compliance={compliance} decisions={decisions} credit={credit} capital={capital} funding={funding} /> : null;
}
