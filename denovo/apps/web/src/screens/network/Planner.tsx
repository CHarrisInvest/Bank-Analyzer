import { officesConfig, type OfficeKind, type Tenure } from '@denovo/config';
import type { OfficeOrder, ValidationResult } from '@denovo/sim';
import { Button, DataTable, Field, Figure, Figures, Panel, SegmentedControl, Select, cx, formatCount, formatMoney, formatPercent, type DataColumn } from '@denovo/ui';
import { useEffect, useMemo, useState } from 'react';
import { DecisionPage } from '../../components/DecisionPage';
import type { CountyOption } from '../../data/assets';
import { useGameData } from '../../data/use-game-data';
import type { NetworkScreen as NetworkView, OfficePlan } from '../../engine/api';
import { engine } from '../../engine/client';
import { share } from '../../figures';
import { monthName, TENURE_NAMES } from '../../labels';
import { useGame } from '../../state/game';
import { useTopic } from '../../state/use-decision';
import { useView } from '../../state/use-view';
import table from '../decision-table.module.css';
import styles from './Network.module.css';

const KIND_NAMES = Object.fromEntries(Object.entries(officesConfig.kinds).map(([kind, entry]) => [kind, entry.name])) as Record<OfficeKind, string>;
const KIND_OPTIONS = [
  { value: 'branch', label: 'Branch' },
  { value: 'inStore', label: 'In-store' },
  { value: 'limited', label: 'Limited' },
  { value: 'lpo', label: 'Loan office' },
  { value: 'atm', label: 'ATM site' },
] as const;
/** The ways an office of a kind may be had. */
const tenuresOf = (kind: OfficeKind) => Object.keys(officesConfig.kinds[kind].tenures) as Tenure[];
const KIND_NOTES: Record<OfficeKind, string> = {
  branch: 'A full-service branch takes deposits and makes loans. It needs the regulator’s approval, which a bank short of capital does not get.',
  lpo: 'A loan production office makes loans and takes no deposits. It opens sooner, costs less, and needs no approval.',
  inStore: 'An in-store branch takes deposits from a counter inside a shop, with a small team. It needs the regulator’s approval.',
  limited: 'A drive-through or limited-service office takes deposits with fewer people and less room than a branch. It needs the regulator’s approval.',
  atm: 'An ATM site serves customers near it and takes no deposits at a counter. It needs no approval.',
};
const ALL_STATES = 'all';
const SETTLE_MS = 150;

const sum = (values: Readonly<Record<string, number>>) => Object.values(values).reduce((total, amount) => total + amount, 0);
const offices = (branches: number, loanOffices: number): string => {
  const parts = [branches > 0 ? `${branches} ${branches === 1 ? 'branch' : 'branches'}` : '', loanOffices > 0 ? `${loanOffices} loan ${loanOffices === 1 ? 'office' : 'offices'}` : ''].filter((part) => part !== '');
  return parts.join(', ');
};

/** Why a list of offices cannot be started, in a sentence. */
function problemText(issues: ValidationResult['issues']): string | null {
  const issue = issues[0];
  if (!issue) return null;
  if (issue.code === 'undercapitalized') return 'An office that takes deposits needs the regulator’s approval, and the bank is too short of capital to get it. A loan production office or an ATM site needs none.';
  if (issue.code === 'restricted') return 'While the bank is undercapitalized or under a formal agreement or consent order, it may open no office without the regulator’s approval.';
  if (issue.control === 'offices' && issue.code === 'outOfRange') return `The bank can have ${officesConfig.maxUnderWay} offices under way at once. Take some off the list.`;
  return 'One of the offices on the list cannot be opened. Take it off the list and add it again.';
}

/** What the listed offices would take and bring, asked of the engine once the list has settled. */
function useOfficePlan(orders: readonly OfficeOrder[], candidate: OfficeOrder): { readonly plan: OfficePlan | null; readonly pending: boolean } {
  const revision = useGame((s) => s.revision);
  const key = JSON.stringify([orders, candidate]);
  const [state, setState] = useState<{ plan: OfficePlan | null; pending: boolean }>({ plan: null, pending: true });
  useEffect(() => {
    let current = true;
    setState((s) => ({ plan: s.plan, pending: true }));
    const timer = setTimeout(() => {
      const [list, considered] = JSON.parse(key) as [OfficeOrder[], OfficeOrder];
      void engine()
        .officePlan(list, considered)
        .then(
          (plan) => {
            if (current) setState({ plan, pending: false });
          },
          (error: unknown) => {
            if (!current) return;
            setState((s) => ({ plan: s.plan, pending: false }));
            useGame.getState().report(`The offices could not be costed. ${error instanceof Error ? error.message : ''}`.trim());
          },
        );
    }, SETTLE_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [key, revision]);
  return state;
}

function Planner({ view, counties, states }: { readonly view: NetworkView; readonly counties: readonly CountyOption[]; readonly states: readonly { readonly abbr: string; readonly name: string }[] }) {
  const submit = useGame((s) => s.submit);
  const queued = useMemo(() => view.queued.map(({ county, kind, tenure }) => ({ county, kind, ...(tenure !== 'lease' ? { tenure } : {}) })), [view.queued]);
  const [draft, setDraft] = useState<readonly OfficeOrder[] | null>(null);
  const [county, setCounty] = useState(view.homeCounty);
  const [kind, setKind] = useState<OfficeKind>('branch');
  const [tenure, setTenure] = useState<Tenure>('lease');
  const tenureHere: Tenure = tenuresOf(kind).includes(tenure) ? tenure : 'lease';
  const [state, setState] = useState(ALL_STATES);
  const [guide, setTopic] = useTopic('officeOrder', 'Opening an office');
  const orders = draft ?? queued;
  const dirty = draft !== null && JSON.stringify(draft) !== JSON.stringify(queued);
  const { plan, pending } = useOfficePlan(orders, { county, kind, ...(tenureHere !== 'lease' ? { tenure: tenureHere } : {}) });
  const here = useMemo(() => new Map(view.counties.map((entry) => [entry.county, entry])), [view.counties]);
  const rows = useMemo(() => (state === ALL_STATES ? counties : counties.filter((c) => c.state === state)), [counties, state]);
  const columns = useMemo<readonly DataColumn<CountyOption>[]>(
    () => [
      { id: 'name', header: 'County', value: (c) => c.name, width: 220, hideable: false },
      { id: 'state', header: 'State', value: (c) => c.state, width: 72 },
      { id: 'deposits', header: 'Deposit market', kind: 'number', value: (c) => c.deposits, format: (v) => formatMoney(v as number), width: 156, description: 'Deposits held by banks and credit unions in the county, plus what households without an account could bring.' },
      { id: 'yours', header: 'Your offices', value: (c) => offices(here.get(c.idx)?.branches ?? 0, here.get(c.idx)?.loanOffices ?? 0), width: 170 },
      { id: 'population', header: 'Population', kind: 'number', value: (c) => c.population, format: (v) => formatCount(v as number) },
      { id: 'banks', header: 'Banks based here', kind: 'number', value: (c) => c.banksBased, width: 132 },
    ],
    [here],
  );
  const chosen = counties.find((c) => c.idx === county);
  const candidate = plan?.candidate ?? null;
  const chosenTenure = candidate?.tenures.find((t) => t.tenure === tenureHere) ?? null;
  const full = orders.length >= view.room;
  const refusal = !candidate ? null : candidate.reason === 'undercapitalized' ? 'The bank is too short of capital for a branch to be approved.' : candidate.reason === 'tooManyUnderWay' || full ? `The bank can have ${officesConfig.maxUnderWay} offices under way at once.` : null;
  const problem = plan ? problemText(plan.issues) : null;
  const years = plan?.years ?? null;

  return (
    <DecisionPage
      {...guide}
      impact={{ view: plan?.impact ?? null, pending }}
      dirty={dirty}
      problem={dirty ? problem : null}
      applyLabel="Queue these offices"
      onApply={() => {
        void submit({ offices: orders }).then((result) => (result.ok ? setDraft(null) : undefined));
      }}
      onReset={() => setDraft(null)}
    >
      <p className={table.muted}>
        {`The bank has ${offices(view.branches, view.loanOffices) || 'no office open yet'}${view.limited > 0 ? `, ${String(view.limited)} limited` : ''}${view.atms > 0 ? `, ${String(view.atms)} ATM ${view.atms === 1 ? 'site' : 'sites'}` : ''} in ${String(view.states)} ${view.states === 1 ? 'state' : 'states'}${view.opening.length > 0 ? `, and ${String(view.opening.length)} being opened` : ''}: each is on Branches and offices. `}
        {`Its offices’ space and upkeep${view.states > 1 ? ', and the states beyond the first,' : ''} cost ${formatMoney(view.annualCost)} a year to run; their people are paid with the bank’s staff.`}
      </p>

      <Panel title="Open an office">
        <div className={styles.planner}>
          <div className={styles.pick} onFocus={() => setTopic('officeCounty', 'Where to open')}>
            <Field label="State">
              {(control) => <Select {...control} className={cx(styles.stateSelect)} value={state} onValueChange={setState} options={[{ value: ALL_STATES, label: 'All states' }, ...states.map((s) => ({ value: s.abbr, label: s.name }))]} />}
            </Field>
            <div className={styles.countyTable}>
              <DataTable
                label="Counties"
                rows={rows}
                columns={columns}
                rowId={(c) => String(c.idx)}
                selectedId={String(county)}
                onSelect={(_, picked) => setCounty(picked.idx)}
                defaultView={{ sort: [{ id: 'deposits', desc: true }], hidden: [], filter: '' }}
                filterPlaceholder="Filter counties"
                emptyText="No county matches the filter."
                height="100%"
              />
            </div>
          </div>
          <div className={styles.quote}>
            <div onFocus={() => setTopic('officeKind', 'Kind of office')}>
              <SegmentedControl label="Kind of office" value={kind} onValueChange={(next) => setKind(next)} options={KIND_OPTIONS} />
              <p className={styles.note}>{KIND_NOTES[kind]}</p>
            </div>
            {tenuresOf(kind).length > 1 ? (
              <div onFocus={() => setTopic('officeTenure', 'How the space is had')}>
                <SegmentedControl label="How the space is had" value={tenureHere} onValueChange={(next) => setTenure(next)} options={tenuresOf(kind).map((t) => ({ value: t, label: TENURE_NAMES[t] ?? t }))} />
              </div>
            ) : null}
            <h3 className={styles.where}>{chosen ? `${chosen.name}, ${chosen.state}` : 'Choose a county'}</h3>
            {candidate ? (
              <>
                <Figures>
                  <Figure label="Opens" value={monthName(candidate.opensMonth)} />
                  <Figure label={tenureHere === 'lease' ? 'Fit-out, paid at once and depreciated' : 'Building, land and fit-out, paid as committed and depreciated'} value={formatMoney(chosenTenure ? chosenTenure.fitOut + chosenTenure.property : candidate.oneTime)} />
                  <Figure label={tenureHere === 'lease' ? 'Rent, a year' : 'Taxes and upkeep of the building, a year'} value={formatMoney(chosenTenure?.occupancy ?? 0)} />
                  <Figure label="Other running costs, a year" value={formatMoney(sum(candidate.annual) - (candidate.tenures.find((t) => t.tenure === 'lease')?.occupancy ?? 0))} />
                  {candidate.newState ? <Figure label="First office in the state, spent at once" value={formatMoney(candidate.newState.oneTime)} /> : null}
                  {candidate.newState ? <Figure label="Operating in the state, a year" value={formatMoney(candidate.newState.annual)} /> : null}
                  {candidate.application ? <Figure label="The regulator’s approval" value={`${String(candidate.application.months)} months`}>{<span>{`${formatMoney(candidate.application.cost)} to apply, odds ${share(candidate.application.odds)} today`}</span>}</Figure> : null}
                </Figures>
                {candidate.economics ? (
                  <Figures label="Where it breaks even">
                    <Figure label="Its people, space and running costs, a year" value={formatMoney(candidate.economics.fixed)} />
                    <Figure label="Breaks even, at the bank’s margins" value={candidate.economics.breakEven === null ? 'Not yet measured' : formatMoney(candidate.economics.breakEven)}>
                      <span>of deposits</span>
                    </Figure>
                    <Figure label="At the middle of a rate cycle" value={candidate.economics.breakEvenMidCycle === null ? '' : formatMoney(candidate.economics.breakEvenMidCycle)}>
                      <span>of deposits</span>
                    </Figure>
                  </Figures>
                ) : null}
              </>
            ) : (
              <p className={styles.note}>{pending ? 'Calculating' : 'No figures are available for this county.'}</p>
            )}
            {refusal ? (
              <p className={styles.refusal} role="status">
                {refusal}
              </p>
            ) : null}
            <Button
              disabled={!candidate || !candidate.allowed || full}
              onClick={() => {
                setDraft([...orders, { county, kind, ...(tenureHere !== 'lease' ? { tenure: tenureHere } : {}) }]);
                setTopic('officeOrder', 'Opening an office');
              }}
            >
              Add to this month’s list
            </Button>
          </div>
        </div>
      </Panel>

      {candidate && candidate.tenures.length > 1 ? (
        <Panel title="Leased, bought or built, compared" flush>
          <div className={table.scroll}>
            <table className={cx(table.table, table.wrapHead)}>
              <thead>
                <tr>
                  <th scope="col">Had</th>
                  <th scope="col" className={table.num}>
                    Opens in
                  </th>
                  <th scope="col" className={table.num}>
                    Fit-out
                  </th>
                  <th scope="col" className={table.num}>
                    Building and land
                  </th>
                  <th scope="col" className={table.num}>
                    Rent or upkeep, a year
                  </th>
                  <th scope="col" className={table.num}>
                    Depreciation, a year
                  </th>
                  <th scope="col" className={table.num}>
                    {`All of it over ${String(officesConfig.comparison.horizonYears)} years, today`}
                  </th>
                </tr>
              </thead>
              <tbody>
                {candidate.tenures.map((entry) => (
                  <tr key={entry.tenure}>
                    <th scope="row">{TENURE_NAMES[entry.tenure] ?? entry.tenure}</th>
                    <td className={table.num}>{`${String(entry.leadMonths)} months`}</td>
                    <td className={table.num}>{formatMoney(entry.fitOut)}</td>
                    <td className={table.num}>{entry.property > 0 ? formatMoney(entry.property) : ''}</td>
                    <td className={table.num}>{formatMoney(entry.occupancy)}</td>
                    <td className={table.num}>{formatMoney(entry.depreciation)}</td>
                    <td className={table.num}>{formatMoney(entry.presentCost)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className={table.note}>{`What each way costs over ${String(officesConfig.comparison.horizonYears)} years, discounted at ${share(officesConfig.comparison.discountRate)} a year with prices rising ${share(officesConfig.comparison.priceGrowth)}: a fit-out renewed as it is used up, and an owned building worth what prices have made of it at the end, less selling it. A building is built over a year, the bank working from a modular building meanwhile.`}</p>
        </Panel>
      ) : null}

      <Panel title="To be started this month" flush>
        {orders.length === 0 ? (
          <p className={styles.empty}>No office is on the list. Choose a county and a kind of office above, and add it.</p>
        ) : (
          <div className={table.scroll}>
            <table className={table.table}>
              <thead>
                <tr>
                  <th scope="col">Office</th>
                  <th scope="col">County</th>
                  <th scope="col">Opens</th>
                  <th scope="col" className={table.num}>
                    Spent at once
                  </th>
                  <th scope="col" className={table.num}>
                    To run, a year
                  </th>
                  <th scope="col">
                    <span className="sr-only">Remove</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {orders.map((order, i) => {
                  const quote = plan?.quotes[i];
                  const same = quote && quote.county === order.county && quote.kind === order.kind ? quote : null;
                  return (
                    <tr key={`${i}-${order.county}-${order.kind}`}>
                      <th scope="row">{`${KIND_NAMES[order.kind]}, ${(TENURE_NAMES[order.tenure ?? 'lease'] ?? 'leased').toLowerCase()}`}</th>
                      <td>{same?.label ?? counties.find((c) => c.idx === order.county)?.name ?? ''}</td>
                      <td>{same ? monthName(same.opensMonth) : ''}</td>
                      <td className={table.num}>{same ? formatMoney(same.oneTime + (same.newState?.oneTime ?? 0)) : ''}</td>
                      <td className={table.num}>{same ? formatMoney(sum(same.annual) + (same.newState?.annual ?? 0)) : ''}</td>
                      <td>
                        <Button variant="quiet" aria-label={`Remove the ${KIND_NAMES[order.kind].toLowerCase()} in ${same?.label ?? 'this county'}`} onClick={() => setDraft(orders.filter((_, at) => at !== i))}>
                          Remove
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      {orders.length > 0 ? (
        <p className={table.muted}>
          {plan ? `${formatMoney(plan.spentAtOnce)} is spent in the month these are started. ` : ''}Offices are started when you continue to the next month. Until then this list can be changed; after that an office under way cannot be called off.
        </p>
      ) : null}

      {orders.length > 0 && years ? (
        <Panel title="The bank with these offices, and without" flush>
          <div className={table.scroll}>
            <table className={table.table}>
              <thead>
                <tr>
                  <th scope="col">Year ending</th>
                  <th scope="col" className={table.num}>
                    Deposits
                  </th>
                  <th scope="col" className={table.num}>
                    Against none
                  </th>
                  <th scope="col" className={table.num}>
                    Loans
                  </th>
                  <th scope="col" className={table.num}>
                    Against none
                  </th>
                  <th scope="col" className={table.num}>
                    Net income
                  </th>
                  <th scope="col" className={table.num}>
                    Against none
                  </th>
                  <th scope="col" className={table.num}>
                    Leverage ratio
                  </th>
                </tr>
              </thead>
              <tbody>
                {years.with.map((year, i) => {
                  const base = years.without[i];
                  return (
                    <tr key={year.month.period}>
                      <th scope="row">{monthName(year.month)}</th>
                      <td className={table.num}>{formatMoney(year.deposits)}</td>
                      <td className={table.num}>{base ? formatMoney(year.deposits - base.deposits, { signed: true }) : ''}</td>
                      <td className={table.num}>{formatMoney(year.loans)}</td>
                      <td className={table.num}>{base ? formatMoney(year.loans - base.loans, { signed: true }) : ''}</td>
                      <td className={table.num}>{formatMoney(year.netIncome)}</td>
                      <td className={table.num}>{base ? formatMoney(year.netIncome - base.netIncome, { signed: true }) : ''}</td>
                      <td className={table.num}>{formatPercent(year.leverageRatio, { kind: 'ratio' })}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>
      ) : null}
      {orders.length > 0 && years ? <p className={table.muted}>A forecast on the consensus economy, with every other bank and every county as they stand today. A county the bank has not entered is read at rest: what its competitors there do next is not in it.</p> : null}
    </DecisionPage>
  );
}

export function PlannerScreen() {
  const loaded = useView((client) => client.network().then((network) => ({ network })), []);
  const data = useGameData();
  if (!loaded) return null;
  if (!loaded.network) {
    return (
      <Panel title="Offices">
        <p className={table.muted}>
          This game was started without the other banks and the county markets, so the bank has its one office and takes a share of its county by rule. Offices can be opened in a game founded with the full data set.
        </p>
      </Panel>
    );
  }
  if (data.status === 'failed') {
    return (
      <Panel title="Offices">
        <p className={table.muted}>The list of counties could not be read, so no office can be chosen. {data.message}</p>
      </Panel>
    );
  }
  if (data.status !== 'ready') return null;
  return <Planner view={loaded.network} counties={data.data.counties} states={data.data.states} />;
}
