/**
 * The Deposits screens that show and do not decide (08_deposits_funding_liquidity.md §9): the rate
 * survey, whose the deposits are, what they cost against the policy rate, and how much of them is
 * over the insurance limit. What is decided about deposits is on Products and rates, Customers > Fees and features, and
 * Treasury > Funding.
 */
import type { DecisionsView, DepositsView, FundingView, RunsView, WholesaleView } from '@denovo/sim';
import { ColumnChart, Figure, Figures, Panel, cx, formatBps, formatMoney, formatMoneyFull, formatNumber, formatShareSet } from '@denovo/ui';
import { monthNameAt, rate, share, shareOrNone, termText } from '../figures';
import { depositKindName } from '../labels';
import { useGame } from '../state/game';
import { useView } from '../state/use-view';
import table from './decision-table.module.css';
import styles from './Markets.module.css';
import { NOTED } from '../components/noted';

type Product = DepositsView['products'][number];

/** The products that matter to a screen about what the bank holds: those it offers, and those with money still in them. */
const live = (view: DepositsView): Product[] => view.products.filter((p) => p.offered || p.balance > 0);
const beta = (value: number) => value.toFixed(2);

/** Where a rate stands in a survey's range, in words. */
function standing(own: number, range: { readonly p10: number; readonly median: number; readonly p90: number }): string {
  const near = 0.00005;
  if (own < range.p10 - near) return 'Below the lowest tenth';
  if (own > range.p90 + near) return 'Above the highest tenth';
  if (Math.abs(own - range.median) <= near) return 'At the middle bank';
  return own < range.median ? 'Between the lowest tenth and the middle' : 'Between the middle and the highest tenth';
}

function Survey({ decisions, wholesale }: { readonly decisions: DecisionsView; readonly wholesale: WholesaleView }) {
  const policy = decisions.policies.depositPricing;
  const market = policy.market;
  const kinds = Object.keys(policy.posture);
  const offered = decisions.deposits.filter((p) => p.offered && p.priced);
  const mode = decisions.modes.depositPricing;
  /** What the bank's own accounts of a kind pay, by balance; a plain average while they hold nothing. */
  const ownRate = (kind: string): number | null => {
    const own = offered.filter((p) => p.type === kind);
    if (own.length === 0) return null;
    const held = own.reduce((sum, p) => sum + p.balance, 0);
    return held > 0 ? own.reduce((sum, p) => sum + p.rate * p.balance, 0) / held : own.reduce((sum, p) => sum + p.rate, 0) / own.length;
  };
  const postureLabel = (kind: string) => policy.postures.find((entry) => entry.id === (mode === 'delegated' ? policy.house.posture : policy.posture[kind]))?.label ?? '';
  // What the policy adds to the posture's rate: its offset, and what the bank's need for funding adds or takes off.
  const added = (mode === 'policy' ? decisions.depositOffsetVsMarket : 0) + decisions.funding.depositPremium;
  const adjusted = Math.abs(added) < 0.00005 ? '' : `, ${added > 0 ? 'plus' : 'less'} ${formatBps(Math.abs(added))}`;
  const surveyed = kinds.some((kind) => market[kind]);
  const terms = [...new Set(wholesale.certificates.flatMap((c) => c.quotes.map((quote) => quote.termMonths)))].sort((a, b) => a - b);
  const quote = (c: WholesaleView['certificates'][number], months: number) => c.quotes.find((entry) => entry.termMonths === months)?.rate ?? null;
  const ownCertificate = (months: number) => offered.find((p) => p.id === `cd_${months}m`)?.rate ?? null;
  return (
    <div className={styles.page}>
      <Panel title="What the banks of your markets pay" flush>
        {surveyed ? (
          <div className={table.scroll}>
            <table className={cx(table.table, table.wrapHead)}>
              <thead>
                <tr>
                  <th scope="col">Kind of account</th>
                  <th scope="col" className={table.num}>
                    Lowest tenth
                  </th>
                  <th scope="col" className={table.num}>
                    Middle bank
                  </th>
                  <th scope="col" className={table.num}>
                    Highest tenth
                  </th>
                  <th scope="col" className={table.num}>
                    By balances
                  </th>
                  <th scope="col" className={table.num}>
                    Your bank
                  </th>
                  <th scope="col">Where that stands</th>
                </tr>
              </thead>
              <tbody>
                {kinds.map((kind) => {
                  const range = market[kind];
                  const own = ownRate(kind);
                  return (
                    <tr key={kind}>
                      <th scope="row">{depositKindName(kind)}</th>
                      <td className={table.num}>{range ? rate(range.p10) : ''}</td>
                      <td className={table.num}>{range ? rate(range.median) : ''}</td>
                      <td className={table.num}>{range ? rate(range.p90) : ''}</td>
                      <td className={table.num}>{range ? rate(range.surveyed) : ''}</td>
                      <td className={table.num}>{own === null ? 'Not offered' : rate(own)}</td>
                      <td>{range && own !== null ? standing(own, range) : ''}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className={table.note}>The bank is in no county market, so there are no banks beside it to survey. Its accounts are set beside the market’s rate for each, below.</p>
        )}
        <p className={table.note}>
          The survey is of the banks with offices in the counties where the bank has one, as last month closed: a tenth of them pay no more than the lowest tenth’s rate, half no more than the middle bank’s. The figure by balances counts each bank by what it holds, so the
          largest banks weigh most in it. This month’s rates are set by every bank at once, so the survey is always a month old.
        </p>
      </Panel>
      <Panel title="Account by account" flush>
        <div className={table.scroll}>
          <table className={cx(table.table, table.wrapHead)}>
            <thead>
              <tr>
                <th scope="col">Account</th>
                <th scope="col" className={table.num}>
                  Market rate
                </th>
                <th scope="col" className={table.num}>
                  The coming month pays
                </th>
                <th scope="col" className={table.num}>
                  Against the market
                </th>
                <th scope="col">Priced</th>
              </tr>
            </thead>
            <tbody>
              {offered.map((p) => (
                <tr key={p.id}>
                  <th scope="row">{p.name}</th>
                  <td className={table.num}>{rate(p.marketRate)}</td>
                  <td className={table.num}>{rate(p.rate)}</td>
                  <td className={table.num}>{formatBps(p.rate - p.marketRate, { signed: true })}</td>
                  <td>{mode === 'manual' || p.takenOver ? 'By hand' : `${surveyed ? postureLabel(p.type) : 'At the market’s rate'}${adjusted}`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className={table.note}>
          The market rate of an account is the survey’s figure by balances for its kind, at its own term for a certificate. Where pricing is not by hand, what is added to or taken from a posture’s rate is the policy’s offset and what the bank’s need for funding calls for: more
          while loans have outgrown its funding, less while it has funding to spare. Rates and postures are set on Products and rates.
        </p>
      </Panel>
      {terms.length > 0 ? (
        <Panel title="Certificates sold across the country" flush>
          <div className={table.scroll}>
            <table className={cx(table.table, table.wrapHead)}>
              <thead>
                <tr>
                  <th scope="col">Term</th>
                  {wholesale.certificates.map((c) => (
                    <th key={c.id} scope="col" className={table.num}>
                      {c.name}
                    </th>
                  ))}
                  <th scope="col" className={table.num}>
                    Your own certificate of that term
                  </th>
                </tr>
              </thead>
              <tbody>
                {terms.map((months) => (
                  <tr key={months}>
                    <th scope="row">{termText(months)}</th>
                    {wholesale.certificates.map((c) => (
                      <td key={c.id} className={table.num}>
                        {quote(c, months) === null ? '' : rate(quote(c, months) as number)}
                      </td>
                    ))}
                    <td className={table.num}>{ownCertificate(months) === null ? '' : rate(ownCertificate(months) as number)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className={table.note}>
            What a certificate sold through brokers, or listed on a rate board, would pay today. Either raises money in a month that a branch takes years to gather, at close to what the Treasury pays, and it leaves when it comes due unless it is sold again. They are sold in
            Treasury, under Funding.
          </p>
        </Panel>
      ) : null}
    </div>
  );
}

export function RateSurveyScreen() {
  const decisions = useView((engine) => engine.decisions(), []);
  const wholesale = useView((engine) => engine.wholesale(), []);
  return decisions && wholesale ? <Survey decisions={decisions} wholesale={wholesale} /> : null;
}

function Composition({ view }: { readonly view: DepositsView }) {
  const products = live(view);
  const segments = view.segments.map((segment, at) => ({ ...segment, at })).filter((segment) => segment.market || segment.balance > 0);
  const held = segments.filter((segment) => segment.balance > 0);
  const flows = products.filter((p) => p.month.inflow + p.month.outflow + p.month.movedIn + p.month.movedOut + p.month.brokenEarly > 0);
  return (
    <div className={styles.page}>
      <Panel title="Whose the deposits are">
        <div className={table.stack}>
          <Figures className={NOTED}>
            <Figure label="Deposits" value={formatMoney(view.total)} title={formatMoneyFull(view.total)} />
            <Figure label="Accounts, at each kind of depositor’s average balance" value={formatNumber(view.accounts)} />
            <Figure label="In checking that pays no interest" value={shareOrNone(view.noninterestShare)} />
            <Figure label="Came for the rate" value={shareOrNone(view.forRateShare)} />
            <Figure label="With the two kinds of depositor that hold the largest accounts" value={shareOrNone(view.largeAccountShare)} />
          </Figures>
          <p className={table.muted}>
            Who banks here follows from how the bank competes. Offices, service and loans bring households’ and businesses’ operating accounts, which stay and are paid little. A rate above the market’s, a special or a listing brings money that came for the rate: it is
            repriced nearly one for one with the market, and it is the first to leave when the rate does, or in a run.
          </p>
        </div>
      </Panel>
      <Panel title="By kind of depositor" flush>
        <div className={table.scroll}>
          <table className={cx(table.table, table.wrapHead)}>
            <thead>
              <tr>
                <th scope="col">Depositor</th>
                <th scope="col" className={table.num}>
                  Balance
                </th>
                <th scope="col" className={table.num}>
                  Of deposits
                </th>
                <th scope="col" className={table.num}>
                  Accounts
                </th>
                <th scope="col" className={table.num}>
                  Average account
                </th>
                <th scope="col" className={table.num}>
                  Came for the rate
                </th>
                <th scope="col" className={table.num}>
                  Over the insurance limit
                </th>
              </tr>
            </thead>
            <tbody>
              {segments.map((segment) => (
                <tr key={segment.id}>
                  <th scope="row">{segment.name}</th>
                  <td className={table.num} title={formatMoneyFull(segment.balance)}>
                    {formatMoney(segment.balance)}
                  </td>
                  <td className={table.num}>{share(segment.share)}</td>
                  <td className={table.num}>{formatNumber(segment.accounts)}</td>
                  <td className={table.num}>{formatMoney(segment.averageBalance)}</td>
                  <td className={table.num}>{formatMoney(segment.forRate)}</td>
                  <td className={table.num}>{segment.balance > 0 ? share(segment.uninsuredShare) : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
      {held.length > 0 ? (
        <Panel title="Deposits by kind of depositor">
          <ColumnChart label="Deposits by kind of depositor" categories={held.map((segment) => segment.name)} values={held.map((segment) => segment.balance)} format={(value) => formatMoney(value)} xHeader="Depositor" valueHeader="Balance" />
        </Panel>
      ) : null}
      <Panel title="By account and depositor" flush>
        {held.length === 0 ? (
          <p className={table.note}>The bank holds no deposits yet.</p>
        ) : (
          <div className={table.scroll}>
            <table className={cx(table.table, table.wrapHead)}>
              <thead>
                <tr>
                  <th scope="col">Account</th>
                  {held.map((segment) => (
                    <th key={segment.id} scope="col" className={table.num}>
                      {segment.name}
                    </th>
                  ))}
                  <th scope="col" className={table.num}>
                    All
                  </th>
                </tr>
              </thead>
              <tbody>
                {products
                  .filter((p) => p.balance > 0)
                  .map((p) => (
                    <tr key={p.id}>
                      <th scope="row">{p.name}</th>
                      {held.map((segment) => (
                        <td key={segment.id} className={table.num}>
                          {(p.bySegment[segment.at] ?? 0) >= 0.5 ? formatMoney(p.bySegment[segment.at] ?? 0) : ''}
                        </td>
                      ))}
                      <td className={table.num}>{formatMoney(p.balance)}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}
        <p className={table.note}>An account is for some kinds of depositor and not others: a kind of depositor the bank offers no account for brings it none of that money.</p>
      </Panel>
      <Panel title="Last month, by account" flush>
        {flows.length === 0 ? (
          <p className={table.note}>No month has been played yet.</p>
        ) : (
          <div className={table.scroll}>
            <table className={cx(table.table, table.wrapHead)}>
              <thead>
                <tr>
                  <th scope="col">Account</th>
                  <th scope="col" className={table.num}>
                    New money
                  </th>
                  <th scope="col" className={table.num}>
                    Withdrawn
                  </th>
                  <th scope="col" className={table.num}>
                    Moved in from the bank’s other accounts
                  </th>
                  <th scope="col" className={table.num}>
                    Moved out to them
                  </th>
                  <th scope="col" className={table.num}>
                    Certificates broken early
                  </th>
                </tr>
              </thead>
              <tbody>
                {flows.map((p) => (
                  <tr key={p.id}>
                    <th scope="row">{p.name}</th>
                    <td className={table.num}>{formatMoney(p.month.inflow)}</td>
                    <td className={table.num}>{formatMoney(p.month.outflow)}</td>
                    <td className={table.num}>{formatMoney(p.month.movedIn)}</td>
                    <td className={table.num}>{formatMoney(p.month.movedOut)}</td>
                    <td className={cx(table.num, table.figure)}>
                      {p.type === 'time' ? formatMoney(p.month.brokenEarly) : ''}
                      {p.month.penalties >= 0.5 ? <span className={table.under}>{`${formatMoney(p.month.penalties)} of penalties kept`}</span> : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className={table.note}>
          As rates rise, customers move money from checking that pays nothing into accounts that pay, and from those into certificates, without leaving the bank; as rates fall some of it moves back. When money market funds pay well over the bank’s savings and money market
          accounts, some of those balances leave for the funds.
        </p>
      </Panel>
    </div>
  );
}

export function DepositCompositionScreen() {
  const view = useView((engine) => engine.deposits(), []);
  return view ? <Composition view={view} /> : null;
}

function Betas({ view }: { readonly view: DepositsView }) {
  const shell = useGame((s) => s.shell);
  const products = live(view).filter((p) => p.type !== 'nib');
  const segments = view.segments.filter((segment) => segment.balance > 0);
  const { betas } = view;
  const measured = betas.realized !== null;
  const since = shell && betas.sinceMonth >= 0 ? monthNameAt(shell.month, betas.sinceMonth) : null;
  const moved = `${betas.policyMove < 0 ? 'fallen' : 'risen'} ${(Math.abs(betas.policyMove) * 100).toFixed(2)} points`;
  return (
    <div className={styles.page}>
      <Panel title="What the deposits cost">
        <div className={table.stack}>
          <Figures className={NOTED}>
            <Figure label="Paid on deposits that bear interest" value={rate(betas.costInterestBearing)} />
            <Figure label="Paid on all deposits" value={rate(betas.costAll)} />
            <Figure label={since ? `The policy rate since it last turned, in ${since}` : 'The policy rate since it last turned'} value={Math.abs(betas.policyMove) < 0.00005 ? 'Has not moved' : `Has ${moved}`} />
            <Figure label="The bank’s beta over that move" value={measured ? beta(betas.realized as number) : 'The policy rate has not moved enough to say'} />
            <Figure label="Beta its depositors point to for the next rise" value={beta(betas.projectedRising)} />
            <Figure label="For the next fall" value={beta(betas.projectedFalling)} />
          </Figures>
          <p className={table.muted}>
            A beta is the share of a move in the policy rate that comes through to what deposits are paid. It is not set: it follows from who the bank’s depositors are and how it prices. A bank that has been bidding for funding while the policy rate moved will show a beta
            that says more about its bidding than about its depositors. What the bank assumes of its deposits for its measures of interest-rate risk is set in Treasury, under Interest-rate risk.
          </p>
        </div>
      </Panel>
      <Panel title="By account" flush>
        <div className={table.scroll}>
          <table className={cx(table.table, table.wrapHead)}>
            <thead>
              <tr>
                <th scope="col">Account</th>
                <th scope="col" className={table.num}>
                  Balance
                </th>
                <th scope="col" className={table.num}>
                  Rate offered
                </th>
                <th scope="col" className={table.num}>
                  Paid on its balances
                </th>
                <th scope="col" className={table.num}>
                  Beta since the turn
                </th>
                <th scope="col" className={table.num}>
                  A quarter point more costs, a year
                </th>
                <th scope="col" className={table.num}>
                  Came for the rate
                </th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.id}>
                  <th scope="row">{p.name}</th>
                  <td className={table.num} title={formatMoneyFull(p.balance)}>
                    {formatMoney(p.balance)}
                  </td>
                  <td className={table.num}>{p.offered ? rate(p.rate) : 'Not offered'}</td>
                  <td className={table.num}>{p.balance > 0 ? rate(p.paid) : ''}</td>
                  <td className={table.num}>{p.beta === null ? '' : beta(p.beta)}</td>
                  <td className={table.num}>{p.type === 'time' ? 'As they renew' : formatMoney(p.costOfQuarterPoint)}</td>
                  <td className={table.num}>{formatMoney(p.forRate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className={table.note}>
          What is paid on an account’s balances differs from the rate offered where rates differ by balance, where new money or relationship customers are paid more, and on certificates, which keep the rate they were opened at. A quarter point added to an account’s rate
          is paid on every dollar already in it: that is what growth bought with rate costs, beyond the new money itself.
        </p>
      </Panel>
      <Panel title="By kind of depositor" flush>
        {segments.length === 0 ? (
          <p className={table.note}>The bank holds no deposits yet.</p>
        ) : (
          <div className={table.scroll}>
            <table className={cx(table.table, table.wrapHead)}>
              <thead>
                <tr>
                  <th scope="col">Depositor</th>
                  <th scope="col" className={table.num}>
                    Balance
                  </th>
                  <th scope="col" className={table.num}>
                    Of a rise in the policy rate, comes to be paid
                  </th>
                  <th scope="col" className={table.num}>
                    Of a fall
                  </th>
                  <th scope="col" className={table.num}>
                    Came for the rate
                  </th>
                </tr>
              </thead>
              <tbody>
                {segments.map((segment) => (
                  <tr key={segment.id}>
                    <th scope="row">{segment.name}</th>
                    <td className={table.num}>{formatMoney(segment.balance)}</td>
                    <td className={table.num}>{beta(segment.betaRising)}</td>
                    <td className={table.num}>{beta(segment.betaFalling)}</td>
                    <td className={table.num}>{formatMoney(segment.forRate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className={table.note}>What each kind of depositor comes to be paid of a move at a bank that prices as most do. Money that came for the rate is paid nearly all of a move, whoever holds it.</p>
      </Panel>
    </div>
  );
}

export function DepositBetasScreen() {
  const view = useView((engine) => engine.deposits(), []);
  return view ? <Betas view={view} /> : null;
}

function Uninsured({ view, funding, runs, wholesale }: { readonly view: DepositsView; readonly funding: FundingView; readonly runs: RunsView; readonly wholesale: WholesaleView }) {
  const segments = view.segments.filter((segment) => segment.balance > 0);
  const products = live(view).filter((p) => p.balance > 0);
  const limit = funding.limits.find((entry) => entry.id === 'concentration');
  const network = wholesale.reciprocal;
  return (
    <div className={styles.page}>
      <Panel title="Insured and uninsured">
        <div className={table.stack}>
          <Figures className={NOTED}>
            <Figure label="Deposits" value={formatMoney(view.total)} title={formatMoneyFull(view.total)} />
            <Figure label="Insured" value={formatMoney(view.insured)} />
            <Figure label={`Over the insurance limit of ${formatMoney(view.insuredLimit)} a depositor`} value={view.uninsuredShare === null ? formatMoney(view.uninsured) : `${formatMoney(view.uninsured)} (${share(view.uninsuredShare)} of deposits)`} />
            <Figure label="Of it, what nothing secures: what a run could reach" value={formatMoney(runs.exposed)} />
            <Figure label="What the worst run would take of that in its first month" value={formatMoney(runs.worstFirstMonth)} />
            <Figure label="With the two kinds of depositor that hold the largest accounts" value={shareOrNone(view.largeAccountShare)}>
              {limit ? <span className={limit.breached ? table.outside : undefined}>{limit.breached ? `Over the board’s limit of ${formatShareSet(limit.limit)}` : `The board’s limit is ${formatShareSet(limit.limit)}`}</span> : null}
            </Figure>
          </Figures>
          <p className={table.muted}>
            No depositor is kept one by one. Each kind of depositor’s accounts are spread around its average balance, and what lies over the limit follows from that spread: a few large accounts hold most of it. Deposits of local governments are secured by securities the bank
            pledges, and what is placed through a reciprocal network comes back insured, so neither is counted as money a run could reach. How depositors read the bank is under Bank, Liquidity.
          </p>
        </div>
      </Panel>
      <Panel title="By kind of depositor" flush>
        {segments.length === 0 ? (
          <p className={table.note}>The bank holds no deposits yet.</p>
        ) : (
          <div className={table.scroll}>
            <table className={cx(table.table, table.wrapHead)}>
              <thead>
                <tr>
                  <th scope="col">Depositor</th>
                  <th scope="col" className={table.num}>
                    Balance
                  </th>
                  <th scope="col" className={table.num}>
                    Average account
                  </th>
                  <th scope="col" className={table.num}>
                    Over the limit
                  </th>
                  <th scope="col" className={table.num}>
                    Of its balances
                  </th>
                  <th scope="col" className={table.num}>
                    Of all that is over the limit
                  </th>
                </tr>
              </thead>
              <tbody>
                {segments.map((segment) => (
                  <tr key={segment.id}>
                    <th scope="row">{segment.name}</th>
                    <td className={table.num}>{formatMoney(segment.balance)}</td>
                    <td className={table.num}>{formatMoney(segment.averageBalance)}</td>
                    <td className={table.num}>{formatMoney(segment.uninsured)}</td>
                    <td className={table.num}>{share(segment.uninsuredShare)}</td>
                    <td className={table.num}>{view.uninsured > 0 ? share(segment.uninsured / view.uninsured) : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      <Panel title="By account" flush>
        {products.length === 0 ? (
          <p className={table.note}>The bank holds no deposits yet.</p>
        ) : (
          <div className={table.scroll}>
            <table className={table.table}>
              <thead>
                <tr>
                  <th scope="col">Account</th>
                  <th scope="col" className={table.num}>
                    Balance
                  </th>
                  <th scope="col" className={table.num}>
                    Over the limit
                  </th>
                  <th scope="col" className={table.num}>
                    Of its balances
                  </th>
                </tr>
              </thead>
              <tbody>
                {products.map((p) => (
                  <tr key={p.id}>
                    <th scope="row">{p.name}</th>
                    <td className={table.num}>{formatMoney(p.balance)}</td>
                    <td className={table.num}>{formatMoney(p.uninsured)}</td>
                    <td className={table.num}>{share(p.uninsured / p.balance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      {network ? (
        <Panel title="The reciprocal network">
          <div className={table.stack}>
            <Figures className={NOTED}>
              <Figure label="Large balances are placed through a network" value={network.placing ? 'Yes' : 'No'} />
              <Figure label="Placed, and insured at the banks that hold it" value={formatMoney(network.balance)} />
              <Figure label="Over the limit in the accounts of the customers a network serves" value={formatMoney(network.uninsuredOfItsCustomers)} />
              <Figure label="What the network charges a year" value={formatBps(network.networkFee)} />
              <Figure label="Counted as brokered deposits" value={formatMoney(network.countedAsBrokered)} />
            </Figures>
            <p className={table.muted}>
              A network places a large customer’s balance over the limit with other banks in insured pieces, and the bank takes other banks’ customers’ pieces in return: its deposits are the same, and the customer’s money is insured. A network takes a bank that is well
              capitalized. Whether the bank uses one is set in Treasury, under Funding.
            </p>
          </div>
        </Panel>
      ) : null}
    </div>
  );
}

export function UninsuredScreen() {
  const view = useView((engine) => engine.deposits(), []);
  const funding = useView((engine) => engine.funding(), []);
  const runs = useView((engine) => engine.runs(), []);
  const wholesale = useView((engine) => engine.wholesale(), []);
  return view && funding && runs && wholesale ? <Uninsured view={view} funding={funding} runs={runs} wholesale={wholesale} /> : null;
}
