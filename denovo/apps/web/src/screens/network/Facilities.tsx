/**
 * Network > Facilities and HQ, and ATMs (13 §6, §7; 05 §4.2): the head office's space, how it grows and
 * space ordered for it (bought or built premises always ask, 26 §4), the books of the bank's premises; and
 * the bank's ATMs, what they cost and what it gives back of other banks' ATM fees.
 */
import { operationsConfig, type ControlMode, type Tenure } from '@denovo/config';
import type { DecisionPatch, DecisionsView, DepositsView, HeadOfficeOrder, OperationsView, SatisfactionView } from '@denovo/sim';
import { Button, Field, Figure, Figures, Panel, Select, cx, formatMoney, formatNumber } from '@denovo/ui';
import { useMemo, useState } from 'react';
import { DecisionPage } from '../../components/DecisionPage';
import { ModeControl } from '../../components/ModeControl';
import { NOTED } from '../../components/noted';
import { NumberField } from '../../components/NumberField';
import { RuleStatus } from '../../components/PolicyPanel';
import type { NetworkScreen } from '../../engine/api';
import { monthNameAt, share } from '../../figures';
import { COST_PART_NAMES, TENURE_NAMES, pointsText } from '../../labels';
import { useGame } from '../../state/game';
import { useDecision, useDraft, useTopics, useWhoDecides, type ModePatch } from '../../state/use-decision';
import { useView } from '../../state/use-view';
import lines from '../businesses/Businesses.module.css';
import { catalogLink, lineName } from '../businesses/words';
import { TableScroll } from '../../components/TableScroll';
import table from '../decision-table.module.css';
import styles from '../Markets.module.css';
import { KIND_NAMES } from './Offices';

const TOPICS = {
  mode: 'Who decides the branch network',
  headOfficeGrowth: 'How the head office grows',
  headOfficeOrder: 'Space ordered for the head office',
} as const;
const GROWTH_NAMES: Record<string, string> = { lease: 'Lease more as its people fill it', hold: 'Hold it to the space ordered' };
const HQ_TENURES: readonly Tenure[] = ['lease', 'buy', 'build'];
const MOST_SEATS = 5_000;

interface Draft {
  readonly mode: ControlMode | null;
  readonly growth: string | null;
  readonly orders: readonly HeadOfficeOrder[] | null;
}
const EMPTY: Draft = { mode: null, growth: null, orders: null };

function Editor({ view, network, decisions }: { readonly view: OperationsView; readonly network: NetworkScreen | null; readonly decisions: DecisionsView }) {
  const shell = useGame((s) => s.shell);
  const now = shell?.month ?? { period: 0, year: 2026, monthOfYear: 7 };
  const [draft, setDraft, reset] = useDraft(EMPTY);
  const [guide, setTopic] = useTopics(TOPICS, 'headOfficeGrowth');
  const who = useWhoDecides('branchNetwork', decisions.modes, draft.mode);
  const policy = decisions.policies.branchNetwork;
  const [tenure, setTenure] = useState<Tenure>('lease');
  const [seats, setSeats] = useState('10');
  const growth = draft.growth ?? (who.takenBack ? policy.headOffice.inForce : policy.headOffice.own);
  const orders = draft.orders ?? policy.headOfficeOrders;
  const seatCount = /^\d+$/.test(seats.trim()) && Number(seats) >= 1 && Number(seats) <= MOST_SEATS ? Number(seats) : null;
  const patch = useMemo<DecisionPatch | null>(() => {
    const next: ModePatch & { headOffice?: 'lease' | 'hold'; headOfficeOrders?: HeadOfficeOrder[] } = { ...who.patch };
    if (who.mode !== 'delegated' && growth !== policy.headOffice.own) next.headOffice = growth as 'lease' | 'hold';
    if (draft.orders !== null && JSON.stringify(draft.orders) !== JSON.stringify(policy.headOfficeOrders)) next.headOfficeOrders = [...draft.orders];
    return Object.keys(next).length > 0 ? next : null;
  }, [who.patch, who.mode, growth, draft.orders, policy]);
  const decision = useDecision(patch, reset);
  const hq = view.headOffice;
  const { headquarters } = operationsConfig;
  const perSeat = headquarters.squareFeetPerSeat;
  const modeNotes: Record<ControlMode, string> = {
    manual: 'The head office grows as you set it. Space bought or built is always yours to order.',
    policy: 'The head office grows as you set it; your policy remodels worn offices. Space bought or built is always yours to order.',
    delegated: 'The head of the network leases more space as the head office’s people fill it. Space bought or built is always yours to order.',
  };
  const premises = view.parts.filter((part) => ['headOffice', 'depreciation', 'offices', 'carrying', 'equipment', 'turnover'].includes(part.id) && Math.abs(part.annual) >= 0.5);
  return (
    <DecisionPage {...guide} {...decision} applyLabel="Set the head office">
      <Panel title="The head office">
        <div className={table.stack}>
        <Figures className={NOTED}>
          <Figure label="Seats" value={formatNumber(hq.seats + hq.owned)}>
            <span>{`${formatNumber(hq.seats)} leased, ${formatNumber(hq.owned)} owned; ${formatNumber(hq.squareFeet)} square feet`}</span>
          </Figure>
          <Figure label="Full-time equivalents on site" value={hq.people.toFixed(1)}>
            <span>{hq.crowding > 0.005 ? `${share(hq.crowding)} over its seats: they get less done, and more of them leave` : 'within its seats'}</span>
          </Figure>
          <Figure label="Rent, a square foot a year" value={formatMoney(hq.rent, { decimals: 2 })}>
            <span>{`space in its county at ${hq.spaceIndex.toFixed(2)} times the nation’s price`}</span>
          </Figure>
          {hq.coming.map((entry, i) => (
            <Figure key={i} label={`Space ${entry.owned ? 'bought or built' : 'leased'}, ready ${monthNameAt(now, entry.ready)}`} value={`${formatNumber(entry.seats)} seats`} />
          ))}
        </Figures>
        {hq.businesses.length > 0 ? (
          <p className={table.muted}>
            {'The people of the bank’s own lines of business work here too: '}
            {hq.businesses.map(({ line, people }, i) => (
              <span key={line}>
                {i > 0 ? ', ' : ''}
                {`${people.toFixed(1)} of `}
                <a className={lines.link} href={catalogLink(line)}>
                  {lineName(line)}
                </a>
              </span>
            ))}
            {'. A company the group owns houses its own.'}
          </p>
        ) : null}
        </div>
      </Panel>
      <ModeControl saved={who.saved} area="the branch network" value={who.mode} notes={modeNotes} onChange={(next) => setDraft((d) => ({ ...d, mode: next }))} onFocus={() => setTopic('mode')} />
      <RuleStatus>{who.mode === 'delegated' && who.inForce ? `The head office ${policy.headOffice.inForce === 'lease' ? 'is grown by lease as its people fill it' : 'is held to the space ordered'}.` : null}</RuleStatus>
      <Panel title="How it grows">
        <div className={table.stack}>
          <div onFocus={() => setTopic('headOfficeGrowth')}>
            {who.mode !== 'delegated' ? (
              <Field label="Growth">{(control) => <Select {...control} value={growth} onValueChange={(value) => setDraft((d) => ({ ...d, growth: value }))} options={Object.entries(GROWTH_NAMES).map(([value, label]) => ({ value, label }))} />}</Field>
            ) : (
              <p>{GROWTH_NAMES[policy.headOffice.inForce]}</p>
            )}
          </div>
          <p className={table.muted}>{`Leased as it grows, the head office takes more seats once ${share(headquarters.expandAt)} of them are filled, ready ${String(headquarters.leadMonths)} months later, with room for a quarter more. Held, it has what is ordered below, and a crowded office costs people: each share over its seats takes half of it off their work and loses more of them.`}</p>
          <div className={table.orderForm} onFocus={() => setTopic('headOfficeOrder')}>
            <Field label="Order space">{(control) => <Select {...control} value={tenure} onValueChange={(value) => setTenure(value)} options={HQ_TENURES.map((t) => ({ value: t, label: t === 'lease' ? 'Lease' : t === 'buy' ? 'Buy a building' : 'Build' }))} />}</Field>
            <NumberField label="Seats" value={seats} inputMode="numeric" error={seatCount === null ? `From 1 to ${formatNumber(MOST_SEATS)}.` : undefined} onChange={setSeats} />
            <Button disabled={seatCount === null} onClick={() => setDraft((d) => ({ ...d, orders: [...orders, { tenure, seats: seatCount ?? 0 }] }))}>
              Add to this month’s orders
            </Button>
          </div>
          {orders.length > 0 ? (
            <table className={table.table}>
              <tbody>
                {orders.map((order, i) => (
                  <tr key={i}>
                    <th scope="row">{`${formatNumber(order.seats)} seats, ${(TENURE_NAMES[order.tenure] ?? order.tenure).toLowerCase()}`}</th>
                    <td>
                      <Button variant="quiet" aria-label={`Remove the order of ${String(order.seats)} seats`} onClick={() => setDraft((d) => ({ ...d, orders: orders.filter((_, at) => at !== i) }))}>
                        Remove
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : null}
          <p className={table.muted}>{`A seat is ${formatNumber(perSeat)} square feet. A building is bought in ${String(headquarters.own.buy.leadMonths)} months at ${formatMoney(headquarters.own.buy.pricePerSquareFoot)} a square foot, or built in ${String(headquarters.own.build.leadMonths)} at ${formatMoney(headquarters.own.build.pricePerSquareFoot)}, before the county’s price of space; both are capitalized and depreciated.`}</p>
        </div>
      </Panel>
      <Panel title="Premises on the books">
        <Figures className={NOTED}>
          {network ? (
            <>
              <Figure label="Land, buildings and fit-outs, net" value={formatMoney(network.books.premisesNet)}>
                <span>{`of ${formatMoney(network.books.premises)} at cost`}</span>
              </Figure>
              <Figure label="Software capitalized, net" value={formatMoney(network.books.softwareNet)}>
                <span>{`of ${formatMoney(network.books.software)} at cost`}</span>
              </Figure>
            </>
          ) : null}
          {premises.map((part) => (
            <Figure key={part.id} label={`${COST_PART_NAMES[part.id] ?? part.id}, a year`} value={formatMoney(part.annual)} />
          ))}
        </Figures>
      </Panel>
    </DecisionPage>
  );
}

export function FacilitiesScreen() {
  const view = useView((engine) => engine.operations(), []);
  const network = useView((engine) => engine.network().then((value) => ({ value })), []);
  const decisions = useView((engine) => engine.decisions(), []);
  return view && network && decisions ? <Editor view={view} network={network.value} decisions={decisions} /> : null;
}

function Atms({ network, operations, fees, satisfaction }: { readonly network: NetworkScreen | null; readonly operations: OperationsView; readonly fees: DepositsView['fees']; readonly satisfaction: SatisfactionView }) {
  const shell = useGame((s) => s.shell);
  const now = shell?.month ?? { period: 0, year: 2026, monthOfYear: 7 };
  const offices = network?.offices ?? [];
  const machines = offices.reduce((total, office) => total + (operationsConfig.offices[office.kind].atms ?? 0), 0);
  const sites = offices.filter((office) => office.kind === 'atm');
  const yearly = operations.parts.find((part) => part.id === 'atms')?.annual ?? 0;
  const convenience = satisfaction.scores.map((score) => ({ id: score.id, points: score.drivers.find((driver) => driver.id === 'convenience')?.points ?? 0 }));
  return (
    <div className={styles.page}>
      <Panel title="The bank’s ATMs">
        <div className={table.stack}>
          <Figures className={NOTED}>
            <Figure label="ATMs" value={formatNumber(network ? machines : 1)}>
              <span>{sites.length > 0 ? `${String(sites.length)} at ATM sites of their own, the rest at its offices` : 'all at its offices'}</span>
            </Figure>
            <Figure label="What they cost, a year" value={formatMoney(yearly)}>
              <span>{`about ${formatMoney(operationsConfig.atm)} each, cash, servicing and the network`}</span>
            </Figure>
            <Figure label="Other banks’ ATM fees given back, last month" value={formatMoney(fees.reimbursedLastMonth)} />
            {convenience.map((entry) => (
              <Figure key={entry.id} label={entry.id === 'retail' ? 'Convenience in households’ satisfaction' : 'Convenience in larger businesses’'} value={pointsText(entry.points)}>
                <span>points: offices against the average bank’s, ATM fees reimbursed</span>
              </Figure>
            ))}
          </Figures>
          <p className={table.muted}>
            An ATM site is opened on the <a href="#/play/network/planner">Expansion planner</a>, and counts toward the bank’s convenience in its county at a share of a branch. What is given back of other banks’ ATM fees is set in each kind of checking account’s schedule on <a href="#/play/customers/fees">Customers, Fees and features</a>.
          </p>
        </div>
      </Panel>
      <Panel title="ATM sites" flush>
        {sites.length > 0 ? (
          <TableScroll plain label="ATM sites, sideways">
            <table className={table.table}>
              <thead>
                <tr>
                  <th scope="col">Site</th>
                  <th scope="col">Opened</th>
                  <th scope="col" className={table.num}>
                    Costs a year
                  </th>
                </tr>
              </thead>
              <tbody>
                {sites.map((office) => (
                  <tr key={office.id}>
                    <th scope="row">{`${KIND_NAMES.atm ?? 'ATM site'} in ${office.label}`}</th>
                    <td>{monthNameAt(now, office.opened)}</td>
                    <td className={table.num}>{formatMoney(office.occupancy)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
        ) : (
          <p className={table.note}>{network ? 'The bank has no ATM site of its own: its ATMs are at its offices.' : 'This game was started without the county markets: the bank has its one office and its ATM.'}</p>
        )}
      </Panel>
      <Panel title="Other banks’ ATM fees given back" flush>
        <TableScroll plain label="Other banks’ ATM fees given back, sideways">
          <table className={cx(table.table)}>
            <thead>
              <tr>
                <th scope="col">Accounts</th>
                <th scope="col" className={table.num}>
                  Given back, a month at most
                </th>
              </tr>
            </thead>
            <tbody>
              {fees.families
                .filter((family) => family.controls.includes('atmReimbursement'))
                .map((family) => (
                  <tr key={family.id}>
                    <th scope="row">{family.name}</th>
                    <td className={table.num}>{family.schedule.atmReimbursement > 0 ? formatMoney(family.schedule.atmReimbursement) : 'Nothing'}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </TableScroll>
      </Panel>
    </div>
  );
}

export function AtmsScreen() {
  const network = useView((engine) => engine.network().then((value) => ({ value })), []);
  const operations = useView((engine) => engine.operations(), []);
  const deposits = useView((engine) => engine.deposits(), []);
  const satisfaction = useView((engine) => engine.satisfaction(), []);
  return network && operations && deposits && satisfaction ? <Atms network={network.value} operations={operations} fees={deposits.fees} satisfaction={satisfaction} /> : null;
}
