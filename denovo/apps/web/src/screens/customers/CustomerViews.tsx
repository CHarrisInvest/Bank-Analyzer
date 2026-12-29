/**
 * The Customers screens that show and do not decide (11 §1, §2): how satisfied the bank's customers are
 * and why, who they are and what they hold, and how much of what the bank offers each kind is sold to
 * them. What is decided about customers is on Fees and features, Marketing and Operations.
 */
import { lineProductsUi, satisfactionConfig } from '@denovo/config';
import type { CustomersView, MarketingView, SatisfactionView, TechnologyView } from '@denovo/sim';
import { Figure, Figures, Panel, Sparkline, cx, formatMoney, formatNumber } from '@denovo/ui';
import { NOTED } from '../../components/noted';
import { useCountyNames } from '../../data/county-names';
import { share } from '../../figures';
import { HOLDING_NAMES, SATISFACTION_BAND_TEXT, SATISFACTION_DRIVER_NAMES, SCORE_NAMES, pointsText, timesText } from '../../labels';
import { useView } from '../../state/use-view';
import { lineName, pageLink, type BusinessesView } from '../businesses/words';
import { standingIn } from '../businesses/catalog-words';
import lines from '../businesses/Businesses.module.css';
import { TableScroll } from '../../components/TableScroll';
import table from '../decision-table.module.css';
import styles from '../Markets.module.css';

const whole = (value: number) => formatNumber(Math.round(value));
const score = (value: number) => value.toFixed(1);
/** A multiple as a change: 1.08 as "8% more", 0.92 as "8% less". */
const moreOrLess = (multiple: number, more = 'more', less = 'less') => (Math.abs(multiple - 1) < 0.005 ? 'No change' : `${share(Math.abs(multiple - 1))} ${multiple > 1 ? more : less}`);

function Satisfaction({ view }: { readonly view: SatisfactionView }) {
  const { thresholds, scores } = view;
  const pace = satisfactionConfig.pace;
  const effects: readonly { readonly id: keyof SatisfactionView['scores'][number]['effects']; readonly label: string; readonly more: string; readonly less: string }[] = [
    { id: 'attrition', label: 'How fast their money leaves', more: 'faster', less: 'slower' },
    { id: 'attraction', label: 'The pull on new money and loans that come for the bank', more: 'more', less: 'less' },
    { id: 'crossSell', label: 'How fast they are sold more', more: 'faster', less: 'slower' },
    { id: 'sensitivity', label: 'What a rate under the market’s does to their money', more: 'more', less: 'less' },
    { id: 'loans', label: 'Loans paid off to refinance elsewhere', more: 'more', less: 'fewer' },
  ];
  return (
    <div className={styles.page}>
      <Panel title="Where customers stand">
        <div className={table.stack}>
          <Figures className={NOTED}>
            {scores.map((entry) => (
              <Figure key={entry.id} label={SCORE_NAMES[entry.id] ?? entry.id} value={score(entry.score)}>
                <Sparkline values={entry.history} baseline={view.neutral} label={`The last ${String(entry.history.length)} month ends, from ${score(entry.history[0] ?? entry.score)} to ${score(entry.score)}`} />
                <span>{`Heading for ${score(entry.target)}. ${SATISFACTION_BAND_TEXT[entry.band] ?? ''}`}</span>
              </Figure>
            ))}
          </Figures>
          <p className={table.muted}>
            Each score runs from 0 to 100, {String(view.neutral)} being the market’s average bank. It moves toward its target by {share(pace.rising, 1)} of the gap a month when rising and {share(pace.falling, 1)} when falling: customers are won back more slowly than they are lost. A shock (an outage, a public
            action, a run) lands on the score at once. You are told when a score falls under {String(thresholds.low)} or {String(thresholds.flight)}, and again once it is back over {String(thresholds.recovered)}.
          </p>
        </div>
      </Panel>
      <Panel title="What sets each score’s target" flush>
        <TableScroll plain label="What sets each score’s target, sideways">
          <table className={cx(table.table, table.wrapHead)}>
            <thead>
              <tr>
                <th scope="col">Driver</th>
                {scores.map((entry) => (
                  <th key={entry.id} scope="col" className={table.num}>
                    {SCORE_NAMES[entry.id] ?? entry.id}
                  </th>
                ))}
                <th scope="col" className={table.num}>
                  Can add
                </th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row" className={table.lead}>
                  The market’s average bank
                </th>
                {scores.map((entry) => (
                  <td key={entry.id} className={table.num}>
                    {String(view.neutral)}
                  </td>
                ))}
                <td />
              </tr>
              {(scores[0]?.drivers ?? []).map((driver) => (
                <tr key={driver.id}>
                  <th scope="row" className={table.lead}>
                    {SATISFACTION_DRIVER_NAMES[driver.id]?.name ?? driver.id}
                    <div className={table.under}>{SATISFACTION_DRIVER_NAMES[driver.id]?.what ?? ''}</div>
                  </th>
                  {scores.map((entry) => (
                    <td key={entry.id} className={table.num}>
                      {pointsText(entry.drivers.find((d) => d.id === driver.id)?.points ?? 0)}
                    </td>
                  ))}
                  <td className={table.num}>{`${pointsText(driver.least)} to ${pointsText(driver.most)}`}</td>
                </tr>
              ))}
              <tr>
                <th scope="row" className={table.lead}>
                  Target
                </th>
                {scores.map((entry) => (
                  <td key={entry.id} className={table.num}>
                    {score(entry.target)}
                  </td>
                ))}
                <td />
              </tr>
            </tbody>
          </table>
        </TableScroll>
        <p className={table.note}>Points past {String(satisfactionConfig.mostInFull)} above the average count at half. Larger businesses weigh rates and service more, and convenience at half.</p>
      </Panel>
      <Panel title="What the scores do to customers" flush>
        <TableScroll plain label="What the scores do to customers, sideways">
          <table className={cx(table.table, table.wrapHead)}>
            <thead>
              <tr>
                <th scope="col">Against a customer at the average</th>
                {scores.map((entry) => (
                  <th key={entry.id} scope="col" className={table.num}>
                    {SCORE_NAMES[entry.id] ?? entry.id}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {effects.map((effect) => (
                <tr key={effect.id}>
                  <th scope="row">{effect.label}</th>
                  {scores.map((entry) => (
                    <td key={entry.id} className={table.num}>
                      {moreOrLess(entry.effects[effect.id], effect.more, effect.less)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
      </Panel>
      <Panel title="Runs, complaints and fraud">
        <Figures className={NOTED}>
          <Figure label="A run on the bank would be" value={timesText(view.runSeverity)}>
            <span>as severe as at the average bank: satisfied depositors are slower to leave</span>
          </Figure>
          <Figure label="Complaints to the CFPB, a year for each 1,000 checking accounts" value={view.complaints.toFixed(1)} />
          <Figure label="Fraud on the bank’s debit cards" value={timesText(view.fraud)}>
            <span>what the features bought leave of it</span>
          </Figure>
        </Figures>
      </Panel>
    </div>
  );
}

export function SatisfactionScreen() {
  const view = useView((engine) => engine.satisfaction(), []);
  return view ? <Satisfaction view={view} /> : null;
}

type Kind = CustomersView['kinds'][number];
/** The kinds with anyone counted, or anything the bank offers them. */
const present = (view: CustomersView): Kind[] => view.kinds.filter((kind) => kind.customers >= 0.5 || kind.holdings.some((h) => h.offered));
/** A product a kind of customer is offered, or holds from a line of business though the bank offers it to nobody by itself. */
const holds = (held: Kind['holdings'][number] | undefined): held is Kind['holdings'][number] => held !== undefined && (held.offered || held.holders >= 0.5);
/** What the bank offers any kind, in the order a customer's holdings are kept. */
const offeredHoldings = (kinds: readonly Kind[]): string[] => (kinds[0]?.holdings ?? []).map((h) => h.id).filter((id) => kinds.some((kind) => holds(kind.holdings.find((h) => h.id === id))));

/** Of the columns shown, those that count the customers of lines of business the bank has, with a link to each. */
export function LineCustomers({ kinds, businesses }: { readonly kinds: readonly Kind[]; readonly businesses: Pick<BusinessesView, 'cases'> | null }) {
  const told = lineProductsUi.holdings.flatMap(({ holding, lines: of, says }) => {
    const own = businesses && kinds.some((kind) => (kind.holdings.find((h) => h.id === holding)?.holders ?? 0) >= 0.5) ? of.flatMap((line) => {
      const at = standingIn(businesses.cases, line);
      return at?.standing.opened ? [{ line, id: at.id }] : [];
    }) : [];
    return own.length > 0 ? [{ holding, says, own }] : [];
  });
  if (told.length === 0) return null;
  return (
    <p className={table.note}>
      {told.map(({ holding, says, own }) => (
        <span key={holding}>
          {`${says} `}
          {own.map(({ line, id }, i) => (
            <span key={line}>
              {i > 0 ? ' and of ' : ''}
              <a className={lines.link} href={pageLink(id)}>
                {lineName(line)}
              </a>
            </span>
          ))}
          {'. '}
        </span>
      ))}
    </p>
  );
}

function Segments({ view, businesses }: { readonly view: CustomersView; readonly businesses: BusinessesView | null }) {
  const countyName = useCountyNames();
  const kinds = present(view);
  const holdings = offeredHoldings(kinds);
  const brought = view.bring.deposits.reduce((total, amount) => total + amount, 0);
  return (
    <div className={styles.page}>
      <Panel title="The bank’s customers">
        <Figures className={NOTED}>
          <Figure label="Customers" value={whole(view.total.customers)} />
          <Figure label="Products each" value={view.total.productsEach === null ? 'None yet' : view.total.productsEach.toFixed(2)} />
          <Figure label="Brought by its customers this month" value={formatMoney(brought)}>
            <span>{`of new deposits, and ${formatMoney(view.bring.loans)} of loans asked for`}</span>
          </Figure>
          <Figure label="Purchases on its debit cards" value={timesText(view.cardSpending)}>
            <span>what a bank’s cards see, for the share of its customers for whom it is primary</span>
          </Figure>
        </Figures>
      </Panel>
      <Panel title="By kind of customer" flush>
        <TableScroll plain label="By kind of customer, sideways">
          <table className={cx(table.table, table.wrapHead)}>
            <thead>
              <tr>
                <th scope="col">Kind</th>
                <th scope="col" className={table.num}>
                  Customers
                </th>
                <th scope="col" className={table.num}>
                  Products each
                </th>
                <th scope="col" className={table.num}>
                  The bank is primary for
                </th>
                <th scope="col" className={table.num}>
                  Won, last year
                </th>
                <th scope="col" className={table.num}>
                  Lost, last year
                </th>
                <th scope="col" className={table.num}>
                  Lost, of those there were
                </th>
                <th scope="col" className={table.num}>
                  Margin each, a year
                </th>
                <th scope="col" className={table.num}>
                  Worth each over its years
                </th>
              </tr>
            </thead>
            <tbody>
              {kinds.map((kind) => (
                <tr key={kind.id}>
                  <th scope="row">{kind.name}</th>
                  <td className={table.num}>{whole(kind.customers)}</td>
                  <td className={table.num}>{kind.customers >= 0.5 ? kind.productsEach.toFixed(2) : ''}</td>
                  <td className={table.num}>{kind.customers >= 0.5 ? share(kind.primaryShare) : ''}</td>
                  <td className={table.num}>{whole(kind.wonYear)}</td>
                  <td className={table.num}>{whole(kind.lostYear)}</td>
                  <td className={table.num}>{kind.attrition === null ? '' : share(kind.attrition)}</td>
                  <td className={table.num}>{kind.marginEach === null ? '' : formatMoney(kind.marginEach)}</td>
                  <td className={table.num}>{kind.valueEach === null ? '' : formatMoney(kind.valueEach)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
        <p className={table.note}>
          Customers are counted from the bank’s balances at what each kind of customer keeps on average, and follow the month’s flows: a customer won opens its products at once, one lost takes them all. A customer’s margin is what its deposits earn over the overnight rate and its loans over it, and what its
          accounts are charged, less what they cost to keep; what it is worth is that margin over the years a customer of its kind stays, discounted.
        </p>
      </Panel>
      <Panel title="What they hold" flush>
        <TableScroll plain label="What they hold, sideways">
          <table className={cx(table.table, table.wrapHead)}>
            <thead>
              <tr>
                <th scope="col">Kind</th>
                {holdings.map((id) => (
                  <th key={id} scope="col" className={table.num}>
                    {HOLDING_NAMES[id] ?? id}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {kinds.map((kind) => (
                <tr key={kind.id}>
                  <th scope="row">{kind.name}</th>
                  {holdings.map((id) => {
                    const held = kind.holdings.find((h) => h.id === id);
                    return (
                      <td key={id} className={table.num}>
                        {holds(held) ? whole(held.holders) : 'Not offered'}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
        <p className={table.note}>Customers holding each product. A product not offered to a kind of customer is one the bank’s business model or its products leave out for them.</p>
        <LineCustomers kinds={kinds} businesses={businesses} />
      </Panel>
      {view.counties ? (
        <Panel title="In the bank’s counties" flush>
          <TableScroll plain label="In the bank’s counties, sideways">
            <table className={cx(table.table, table.wrapHead)}>
              <thead>
                <tr>
                  <th scope="col">County</th>
                  {view.kinds.map((kind) => (
                    <th key={kind.id} scope="col" className={table.num}>
                      {kind.name}
                    </th>
                  ))}
                  <th scope="col" className={table.num}>
                    The other banks’ customers
                  </th>
                  <th scope="col" className={table.num}>
                    The bank’s share
                  </th>
                </tr>
              </thead>
              <tbody>
                {view.counties.map((county) => {
                  const own = county.customers.reduce((total, count) => total + count, 0);
                  const others = county.others.reduce((total, count) => total + count, 0);
                  return (
                    <tr key={county.county}>
                      <th scope="row">{countyName(county.county)}</th>
                      {view.kinds.map((kind, k) => (
                        <td key={kind.id} className={table.num}>
                          {whole(county.customers[k] ?? 0)}
                        </td>
                      ))}
                      <td className={table.num}>{whole(others)}</td>
                      <td className={table.num}>{own + others > 0 ? share(own / (own + others), 1) : ''}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableScroll>
          <p className={table.note}>The other banks’ customers are read from their balances in each county at what each kind of customer keeps on average.</p>
        </Panel>
      ) : (
        <p className={table.muted}>This game was started without the county markets: the bank’s customers are counted, and none are counted for the other banks.</p>
      )}
    </div>
  );
}

export function SegmentsScreen() {
  const view = useView((engine) => engine.customers(), []);
  const businesses = useView((engine) => engine.businesses(), []);
  return view ? <Segments view={view} businesses={businesses} /> : null;
}

function CrossSell({ view, satisfaction, marketing, technology, businesses }: { readonly businesses: BusinessesView | null; readonly view: CustomersView; readonly satisfaction: SatisfactionView; readonly marketing: MarketingView; readonly technology: TechnologyView }) {
  const kinds = present(view).filter((kind) => kind.customers >= 0.5);
  const holdings = offeredHoldings(kinds);
  const retail = satisfaction.scores.find((entry) => entry.id === 'retail');
  const commercial = satisfaction.scores.find((entry) => entry.id === 'commercial');
  return (
    <div className={styles.page}>
      <Panel title="What speeds selling to customers">
        <div className={table.stack}>
          <Figures className={NOTED}>
            {retail ? (
              <Figure label="Satisfaction, households and small businesses" value={moreOrLess(retail.effects.crossSell, 'faster', 'slower')}>
                <span>{`at a score of ${score(retail.score)}`}</span>
              </Figure>
            ) : null}
            {commercial ? (
              <Figure label="Satisfaction, larger businesses" value={moreOrLess(commercial.effects.crossSell, 'faster', 'slower')}>
                <span>{`at a score of ${score(commercial.score)}`}</span>
              </Figure>
            ) : null}
            <Figure label="Email, CRM and in-app marketing" value={moreOrLess(marketing.retention.crossSell, 'faster', 'slower')}>
              <span>{`${formatMoney(marketing.retention.perCustomer, { decimals: 2 })} a customer last month; customers leave ${moreOrLess(marketing.retention.attrition, 'faster', 'slower').toLowerCase()} for it`}</span>
            </Figure>
            <Figure label="The platforms and the data warehouse" value={moreOrLess(technology.effects.crossSell, 'faster', 'slower')} />
          </Figures>
          <p className={table.muted}>
            Each kind of customer is sold what it lacks of what the bank offers it at its own pace, times the bank’s capacity to sell: its branch staff against its retail customers, its business lenders against its business customers. Staff are set on Operations, marketing on Marketing.
          </p>
        </div>
      </Panel>
      <Panel title="By kind of customer" flush>
        <TableScroll plain label="By kind of customer, sideways">
          <table className={cx(table.table, table.wrapHead)}>
            <thead>
              <tr>
                <th scope="col">Kind</th>
                <th scope="col" className={table.num}>
                  Capacity to sell, of full pace
                </th>
                <th scope="col" className={table.num}>
                  Products each
                </th>
                <th scope="col" className={table.num}>
                  Sold last month
                </th>
                <th scope="col" className={table.num}>
                  Relationships make their money leave
                </th>
                <th scope="col" className={table.num}>
                  And a rate gap tell
                </th>
              </tr>
            </thead>
            <tbody>
              {kinds.map((kind) => (
                <tr key={kind.id}>
                  <th scope="row">{kind.name}</th>
                  <td className={table.num}>{share(kind.capacity)}</td>
                  <td className={table.num}>{kind.productsEach.toFixed(2)}</td>
                  <td className={table.num}>{whole(kind.holdings.reduce((total, h) => total + h.sold, 0))}</td>
                  <td className={table.num}>{moreOrLess(kind.attritionEffect, 'faster', 'slower')}</td>
                  <td className={table.num}>{moreOrLess(kind.sensitivityEffect)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
        <p className={table.note}>Against a customer with the products of the reference relationship. A customer with fewer products than that leaves faster and minds a rate gap more; one for whom the bank is primary stays longest.</p>
      </Panel>
      <Panel title="What each kind holds of what it is offered" flush>
        <TableScroll plain label="What each kind holds of what it is offered, sideways">
          <table className={cx(table.table, table.wrapHead)}>
            <thead>
              <tr>
                <th scope="col">Kind</th>
                {holdings.map((id) => (
                  <th key={id} scope="col" className={table.num}>
                    {HOLDING_NAMES[id] ?? id}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {kinds.map((kind) => (
                <tr key={kind.id}>
                  <th scope="row">{kind.name}</th>
                  {holdings.map((id) => {
                    const held = kind.holdings.find((h) => h.id === id);
                    return (
                      <td key={id} className={cx(table.num, table.figure)}>
                        {holds(held) ? share(held.holders / Math.max(kind.customers, 1)) : 'Not offered'}
                        {holds(held) && held.sold >= 0.5 ? <span className={table.under}>{`${whole(held.sold)} sold last month`}</span> : null}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
        <LineCustomers kinds={kinds} businesses={businesses} />
      </Panel>
    </div>
  );
}

export function CrossSellScreen() {
  const view = useView((engine) => engine.customers(), []);
  const satisfaction = useView((engine) => engine.satisfaction(), []);
  const marketing = useView((engine) => engine.marketing(), []);
  const technology = useView((engine) => engine.technology(), []);
  const businesses = useView((engine) => engine.businesses(), []);
  return view && satisfaction && marketing && technology ? <CrossSell businesses={businesses} view={view} satisfaction={satisfaction} marketing={marketing} technology={technology} /> : null;
}
