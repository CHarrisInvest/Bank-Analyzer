/** A business's own page: whether it may work, is paid for, staffed and running and can take more; its last month; and what it waits for. */
import { businessesUi } from '@denovo/config';
import type { CatalogLine, MonthRef, PayIn } from '@denovo/sim';
import { Figure, Figures, Panel, Under, cx } from '@denovo/ui';
import { useParams } from '@tanstack/react-router';
import { useEffect, useState, type RefObject } from 'react';
import type { Stop } from '../../business-words';
import { NOTED } from '../../components/noted';
import { SignedOrders, Withdrawn } from '../../components/SignedOrders';
import { monthNameAt } from '../../figures';
import { useGame } from '../../state/game';
import { useAsk } from '../../state/use-ask';
import { useView } from '../../state/use-view';
import table from '../decision-table.module.css';
import { Await } from '../corporate/display';
import styles from './Businesses.module.css';
import { FAMILY_ORDERS, FAMILY_PANELS } from './families';
import { SendHome } from './family/company-orders';
import { DeskPolicy } from './DeskPolicy';
import { Stops } from './LineDetail';
import { Opening, Renewal } from './Opening';
import { BusinessOrders } from './Orders';
import { officeOwnText } from './performance-words';
import { idleText, outcomeTexts, standsOf } from './restart-words';
import { useArrival } from './use-chosen';
import { activePath, answersOf, catalogLink, dollars, lineName, nextOf, ownerOf, pageLink, peopleText, lastReason, owedBy, shutBy, stageOf, waitsOf, type Business, type BusinessesView } from './words';

interface Props {
  readonly view: BusinessesView;
  readonly business: Business;
  readonly now: MonthRef;
}

/** The questions and their answers. Pure, so that its words are tested on a business of every kind. */
export function Answers({ view, business, pay = null }: Omit<Props, 'now'> & { /** What a company short of money lacks. */ readonly pay?: PayIn | null }) {
  const answers = answersOf(view, business), stands = standsOf(business, pay), host = view.cases.find((other) => other.id === business.standing.host);
  // One that is part of another has no terms of its own: they are set there.
  const held = shutBy(business).map((hold): Stop => { const { says, mend, to } = businessesUi.holds[hold]; return { says, mend: host ? mend.replace('among its terms', `among the terms of the business it is part of, ${lineName(host.terms.line)}`) : mend, to: to === undefined ? null : `#${to}` }; });
  if (answers.length === 0) return null;
  return (
    <Panel title="Can it do business" flush>
      <table className={table.table}>
        <thead className="sr-only">
          <tr>
            <th scope="col">Question</th>
            <th scope="col">Answer</th>
            <th scope="col">Why</th>
          </tr>
        </thead>
        <tbody>
          {answers.map(({ asks, answer, why }) => (
            <tr key={asks}>
              <th scope="row">{asks}</th>
              <td className={cx(styles.answer, answer === 'No' && table.outside)}>{answer}</td>
              <td className={table.prose}>
                {why}
                {asks === 'Allowed' && stands.length > 0 ? <Stops stops={stands} /> : null}
                {asks === 'Room for more' && held.length > 0 ? <Stops stops={held} /> : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}

export function Waits({ view, business, now, pay = null, line: again = null }: Props & { /** What a company short of money lacks. */ readonly pay?: PayIn | null; /** Of one that is over: its line as the catalog has it now. */ readonly line?: CatalogLine | null }) {
  // One that is over waits for nothing: what became of it is told, and whether its line may be proposed again.
  if (business.standing.finished) {
    const { line } = business.terms, since = view.cases.some((other) => other.id > business.id && other.terms.line === line);
    return (
      <Panel title="What became of it">
        <div className={table.stack}>
          <p>{outcomeTexts(business, view.month, since, again).join(' ')}</p>
        </div>
      </Panel>
    );
  }
  const waits = waitsOf(view, business, view.month, pay);
  return (
    <Panel title="What waits" flush>
      {waits.length === 0 ? (
        <p className={table.note}>{business.status !== 'runoff' || owedBy(business) === 0 ? 'Nothing has a date or waits for a decision.' : pay && pay.owes > 0 ? idleText(pay) : answersOf(view, business).find((row) => row.asks === 'Funded')?.why}</p>
      ) : (
        <table className={table.table}>
          <thead>
            <tr>
              <th scope="col">What</th>
              <th scope="col">When</th>
            </tr>
          </thead>
          <tbody>
            {waits.map(({ what, month }, i) => (
              <tr key={i}>
                <th scope="row" className={table.lead}>
                  {what}
                </th>
                <td>{month === null ? 'No date' : monthNameAt(now, month)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Panel>
  );
}

/** What it earned in the month last closed, with its share of the bank's common costs. An add-on's is in the line it is part of. */
function LastMonth({ view, business, now }: Props) {
  const { close, host } = business.standing;
  const line = view.cases.find((other) => other.id === host)?.terms.line ?? business.terms.line;
  const closed = view.month - 1;
  const recent = close !== null && close.month === closed;
  const report = useAsk((engine) => engine.profitability({ dimension: 'line', span: 'month' }), recent ? line : '', 0);
  if (!close) return null;
  const reason = lastReason(business);
  return (
    <Panel title={`Its last month closed: ${monthNameAt(now, close.month)}`}>
      <div className={table.stack}>
        {recent ? (
          <Await answer={report}>
            {({ health, offices }) => {
              // The work of a holding company's mortgage office is told where it stands: in the bank's row, unless another business has a part of that.
              const office = offices?.find((one) => one.id === business.id), row = health.find((entry) => entry.name === (office?.others.length === 0 ? office.row : line));
              return row ? (
                <>
                  <Figures label="Result of the month">
                    <Figure label="Revenue" value={dollars(row.revenue)} />
                    <Figure label="Its own costs" value={dollars(row.direct)} />
                    {row.provision !== 0 ? <Figure label="Set aside for credit losses" value={dollars(row.provision)} /> : null}
                    <Figure label="Its share of the bank’s common costs" value={dollars(row.allocated + row.overhead)} />
                    <Figure label="Before tax" value={dollars(row.pretax)} />
                    <Figure label="After tax" value={dollars(row.net)} />
                    <Figure label="People" value={peopleText(close.people)} />
                  </Figures>
                  {office ? <p>{officeOwnText(office)}</p> : null}
                </>
              ) : (
                <p className={table.muted}>Nothing was earned or spent on it.</p>
              );
            }}
          </Await>
        ) : (
          <p className={table.muted}>Nothing has been booked for it since.</p>
        )}
        {host !== null ? <p className={table.muted}>{`Its figures are kept with ${lineName(line)}, of which it is a part. The amounts above are for the whole.`}</p> : null}
        {reason ? <p className={table.muted}>{`Why it took no new business: ${reason}`}</p> : null}
      </div>
    </Panel>
  );
}

export function Head({ view, business, now, arrived }: Props & { /** Takes the focus as a link leads here. */ readonly arrived?: RefObject<HTMLHeadingElement> }) {
  const stage = stageOf(business);
  const next = nextOf(business, view.month);
  const line = business.terms.line;
  const host = view.cases.find((other) => other.id === business.standing.host);
  return (
    <div className={styles.head}>
      <h2 {...(arrived ? { ref: arrived, tabIndex: -1 } : {})}>{lineName(line)}</h2>
      <p className={table.muted}>{businessesUi.lines[line]?.what}</p>
      <Panel title="Where it stands">
        <Figures className={NOTED}>
          <Figure label="Stage" value={stage.name}>
            {stage.says}
          </Figure>
          <Figure label="Owner" value={businessesUi.owners[ownerOf(view, line)].name}>
            {host ? (
              <span>
                Part of{' '}
                <a className={styles.link} href={pageLink(host.id)}>
                  {lineName(host.terms.line)}
                </a>
              </span>
            ) : (
              businessesUi.owners[ownerOf(view, line)].says
            )}
          </Figure>
          <Figure label="Way into it" value={businessesUi.routes[business.terms.route.mode]} />
          <Figure label="Next date" value={!next || next.month === null ? 'None' : monthNameAt(now, next.month)}>
            {next?.what}
          </Figure>
        </Figures>
      </Panel>
    </div>
  );
}

/** What was withdrawn on a business's page, and the desk that goes on where it was to be handed over. */
interface Told {
  readonly id: string;
  readonly text: string;
  readonly desk: number | null;
}

function Page({ onWithdrawn, ...props }: Props & { readonly onWithdrawn: NonNullable<Parameters<typeof SignedOrders>[0]['onWithdrawn']> }) {
  const { business } = props;
  // What it lacks is found by playing it forward: asked for a company alone, and once for as long as the game stands as it does.
  const pay = useView((engine) => (business.entity ? engine.payIn(business.id) : Promise.resolve(null)), [business.id, Boolean(business.entity)]);
  // Whether a line that is over may be had again is the catalog's to say.
  const { finished } = business.standing, again = useView(async (engine) => (finished ? ((await engine.businessCatalog()).lines.find((one) => one.id === business.terms.line) ?? null) : null), [business.id, finished]);
  const name = lineName(business.terms.line), arrived = useArrival(business.id);
  const bank = useGame((s) => s.shell?.bankName);
  // The browser's tab names the business once it is read.
  useEffect(() => {
    if (bank) document.title = `${name}, Businesses – ${bank} – De Novo`;
  }, [name, bank]);
  const Orders = FAMILY_ORDERS[business.terms.line], Family = FAMILY_PANELS[business.terms.line];
  return (
    <>
      <Head {...props} arrived={arrived} />
      <div className={styles.columns}>
        <div className={styles.column}>
          {finished ? <Waits {...props} line={again?.id === business.terms.line ? again : null} /> : <Answers {...props} pay={pay} />}
          {business.standing.finished && !business.standing.seized ? <SendHome business={business} now={props.now} /> : null}
          {/* The desk of one that is over goes on being closed each month with nothing in it: that is no last month of its own. */}
          {business.standing.finished ? null : <LastMonth {...props} />}
          {Orders ? null : <BusinessOrders key={business.id} view={props.view} business={business} pay={pay} />}
        </div>
        <div className={styles.column}>
          <SignedOrders business={business.id} onWithdrawn={onWithdrawn} />
          <Renewal business={business} now={props.now} />
          <Opening business={business} now={props.now} />
          {business.standing.finished ? null : <Waits {...props} pay={pay} />}
          {/* A family with an order of its own a month brings that up under the first panels: what is ordered once stands beside them. */}
          {Orders ? <BusinessOrders key={business.id} view={props.view} business={business} pay={pay} /> : null}
        </div>
      </div>
      {business.standing.finished ? null : <DeskPolicy key={business.id} business={business.id} now={props.now} decides={!Orders} />}
      {Orders && !business.standing.finished ? <Orders key={`orders-${String(business.id)}`} view={props.view} business={business} now={props.now} /> : null}
      {Family ? <Family key={`family-${String(business.id)}`} view={props.view} business={business} now={props.now} /> : null}
      <p className={styles.links}>
        <a className={styles.link} href={`#${activePath}`}>
          All of the bank’s businesses
        </a>
        <a className={styles.link} href={catalogLink(business.terms.line)}>
          Its line in the catalog
        </a>
      </p>
    </>
  );
}

export function BusinessPage() {
  const { id } = useParams({ from: '/play/businesses/line/$id' });
  const view = useView((engine) => engine.businesses(), []);
  const now = useGame((s) => s.shell)?.month;
  const business = view?.cases.find((c) => String(c.id) === id);
  const [told, setTold] = useState<Told | null>(null);
  const gone = view && !business;
  const bank = useGame((s) => s.shell?.bankName);
  // A proposal withdrawn here takes its page with it: the browser's tab names it no longer.
  useEffect(() => {
    if (gone && bank) document.title = `Active businesses, Businesses – ${bank} – De Novo`;
  }, [gone, bank]);
  return (
    <div className={styles.page}>
      {!view || !now ? (
        <p role="status">Reading the business.</p>
      ) : business ? (
        <Under>
          <Page view={view} business={business} now={now} onWithdrawn={(text, order) => setTold({ id, text, desk: order.patch.business?.action === 'convert' ? order.patch.business.id : null })} />
        </Under>
      ) : told?.id === id ? (
        <Withdrawn text={told.text}>
          <p>
            {told.desk !== null ? (
              <a className={styles.link} href={pageLink(told.desk)}>
                Go to the desk that goes on
              </a>
            ) : null}{' '}
            <a className={styles.link} href={`#${activePath}`}>
              Go to the bank’s businesses
            </a>
          </p>
        </Withdrawn>
      ) : (
        <Panel title="No such business">
          <p className={table.muted}>
            The bank has no business at this address.{' '}
            <a className={styles.link} href={`#${activePath}`}>
              Go to the bank’s businesses
            </a>
          </p>
        </Panel>
      )}
    </div>
  );
}
