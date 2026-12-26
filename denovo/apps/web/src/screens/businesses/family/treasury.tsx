/** Treasury management and its services (12_business_lines.md §4.1; Stage 35, E1): the price list with what each service did and lacks, the terms for clients, the handover of a closing desk, its figures; and on a service's own page what it does at the desk. */
import { companiesLike, companyKey, treasuryUi } from '@denovo/config';
import type { MonthRef, TreasuryServiceRow, TreasuryView } from '@denovo/sim';
import { Field, Figure, Figures, Panel, Select, cx } from '@denovo/ui';
import { Fragment, useState, type ReactNode } from 'react';
import { NOTED } from '../../../components/noted';
import { NumberField } from '../../../components/NumberField';
import { TableScroll } from '../../../components/TableScroll';
import { monthNameAt, rate, share } from '../../../figures';
import type { UndatedOrders } from '../../../state/signed';
import { useAsk } from '../../../state/use-ask';
import { useView } from '../../../state/use-view';
import table from '../../decision-table.module.css';
import styles from '../Businesses.module.css';
import { DeskOrders } from '../DeskOrders';
import type { FamilyProps } from '../families';
import { FamilyTrend, FigureTable } from '../FamilyFigures';
import { distanceShort } from '../health-words';
import { SignOrder } from '../Orders';
import { useFamily } from '../use-family';
import { catalogLink, lineName, pageLink } from '../words';
import { boundText, costsOf, draftTerms, figureRows, heldBack, itemPrice, lastText, monthly, readSum, short, termsNotes, typed, usageText, usualHandover, type ClientDraft, type ClientFigure } from './treasury-words';

const words = treasuryUi;
type Topic = keyof typeof words.topics;
export const boxesPath = '/play/network/boxes';

/** Where a service stands, with what it lacks. */
function Stands({ row }: { readonly row: Pick<TreasuryServiceRow, 'stands' | 'waits' | 'business' | 'name'> }) {
  const wait = row.waits ? words.waits[row.waits] : null, to = row.waits === 'remoteDeposit' ? `#${wait?.to ?? ''}` : row.waits === 'domesticWire' ? catalogLink('domesticWire') : catalogLink('ownCards');
  return (
    <>
      {words.stands[row.stands]}
      {row.stands === 'none' ? null : wait ? (
        <span className={cx(styles.said, table.outside)}>
          {`${wait.says} `}
          <a className={styles.link} href={to}>
            {row.waits === 'remoteDeposit' ? 'Go to Fees and features' : row.waits === 'domesticWire' ? 'Go to domestic wires' : 'Go to own card issuing'}
          </a>
        </span>
      ) : null}
    </>
  );
}

/** Every service with its price, as the desk's price and the reduction have it. Pure, so that its words are tested. */
export function PriceList({ services }: { readonly services: readonly TreasuryServiceRow[] }) {
  return (
    <TableScroll label="Services and prices">
      <table className={cx(table.table, table.wrapHead)}>
        <thead>
          <tr>
            <th scope="col">Service</th>
            <th scope="col">Where it stands</th>
            <th scope="col" className={table.num}>
              Price
            </th>
            <th scope="col" className={table.num}>
              Costs the bank
            </th>
            <th scope="col">A small customer’s month</th>
            <th scope="col">Its last month</th>
          </tr>
        </thead>
        <tbody>
          {services.map((row) => (
            <tr key={row.name}>
              <th scope="row" className={table.lead}>
                <a className={styles.link} href={row.business !== null && row.stands !== 'none' ? pageLink(row.business) : catalogLink(row.name)}>
                  {lineName(row.name)}
                </a>
              </th>
              <td className={table.prose}>
                <Stands row={row} />
              </td>
              <td className={cx(table.num, table.figure)}>
                {itemPrice(row.price)}
                <span className={table.under}>{`a ${words.services[row.name].item}`.replace(/^a (item|account)/, (all) => all.replace(/^a/, 'an'))}</span>
              </td>
              <td className={table.num}>{itemPrice(row.cost)}</td>
              <td className={table.prose}>
                {short(monthly(row))}
                <span className={styles.what}>{usageText(row)}</span>
              </td>
              <td className={table.prose}>
                {row.last && row.last.items > 0 ? short(row.last.charged) : lastText(row)}
                {row.last && row.last.items > 0 ? <span className={styles.what}>{lastText(row)}</span> : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </TableScroll>
  );
}

/** The terms every client has. */
function TermsForm({ view, explain, onSigned }: { readonly view: TreasuryView; readonly explain: (topic: Topic) => void; readonly onSigned: () => void }) {
  const [draft, setDraft] = useState<ClientDraft>({});
  const { terms, problems } = draftTerms(view.terms, draft), changed = JSON.stringify(terms) !== JSON.stringify(draftTerms(view.terms, {}).terms);
  const put = (part: ClientDraft) => setDraft((all) => ({ ...all, ...part }));
  const figure = (field: ClientFigure) => (
    <div onFocusCapture={() => explain(field)}>
      <NumberField label={words.topics[field].label} suffix="%" value={draft[field] ?? typed(view.terms[field])} onChange={(text) => put({ [field]: text })} hint={boundText(field)} error={problems[field]} />
    </div>
  );
  const order: UndatedOrders | null = changed && Object.keys(problems).length === 0 ? { treasury: { action: 'terms', id: view.id, terms } } : null;
  return (
    <>
      <div className={styles.terms}>
        {figure('middle')}
        {figure('adoption')}
        {figure('concession')}
        <div onFocusCapture={() => explain('sweep')}>
          <Field label={words.topics.sweep.label} {...(view.sweeps ? {} : { hint: 'The sweep service is not at work, so nothing can be swept yet.' })}>
            {(control) => <Select {...control} value={terms.sweep} onValueChange={(sweep) => put({ sweep })} options={(['none', 'repo', 'mmf'] as const).map((value) => ({ value, label: words.sweeps[value], disabled: value !== 'none' && !view.sweeps }))} />}
          </Field>
        </div>
        {terms.sweep === 'none' ? null : (
          <>
            {figure('fraction')}
            {figure('spread')}
          </>
        )}
      </div>
      {termsNotes(terms).map((says) => (
        <p key={says} className={table.outside}>
          {says}
        </p>
      ))}
      <SignOrder order={order} sign={words.orders.terms.sign} onSigned={onSigned} />
    </>
  );
}

function HandoverForm({ view, explain, onSigned }: { readonly view: TreasuryView; readonly explain: (topic: Topic) => void; readonly onSigned: () => void }) {
  const companies = companiesLike(companyKey(`${words.handover.company} 1`)), [to, setTo] = useState(companies[0]?.value ?? ''), [paid, setPaid] = useState<string | null>(null);
  const usual = usualHandover(view.customers), { cents, problem } = readSum(paid, usual);
  return (
    <div onFocusCapture={() => explain('handover')} className={table.stack}>
      <div className={styles.terms}>
        <Field label="Company">{(control) => <Select {...control} value={to} onValueChange={setTo} options={companies} />}</Field>
        <NumberField label="Paid to it" prefix="$" value={paid ?? (usual / 100).toLocaleString('en-US')} onChange={setPaid} hint={`At least ${short(usual)}, what moving ${Math.ceil(view.customers).toLocaleString('en-US')} customers usually costs.`} error={problem} />
      </div>
      <SignOrder order={problem ? null : { treasury: { action: 'transfer', id: view.id, counterparty: to, cost: cents } }} sign={words.orders.handover.sign} onSigned={onSigned} />
    </div>
  );
}

const DeskLink = ({ id, children }: { readonly id: number; readonly children: ReactNode }) => (
  <a className={styles.link} href={pageLink(id)}>
    {children}
  </a>
);

export function TreasuryOrders({ business, now }: FamilyProps) {
  const view = useFamily('treasury', business.id), signed = useView((engine) => engine.signedOrders(), []);
  const [topic, setTopic] = useState<Topic>('middle');
  // A service of the desk is run on the desk's page.
  if (!view || view.service !== null) return null;
  const { terms, handover } = words.orders;
  return (
    <DeskOrders
      title="Orders for its clients" now={now} signed={Boolean(signed?.some((order) => order.key === 'treasury' && order.id === view.id))}
      orders={[
        { id: 'terms', name: terms.name, says: terms.says, topic: words.topics[topic === 'handover' ? 'middle' : topic], closed: view.termsClosed, body: (onSigned) => <TermsForm view={view} explain={setTopic} onSigned={onSigned} /> },
        { id: 'handover', name: handover.name, says: handover.says, topic: words.topics.handover, closed: view.handoverClosed, body: (onSigned) => <HandoverForm view={view} explain={setTopic} onSigned={onSigned} /> },
      ]}
    />
  );
}

/** On a service's page: what it does at the desk it is part of. */
export function ServicePart({ view }: { readonly view: TreasuryView }) {
  const row = view.services.find((one) => one.name === view.service);
  if (!row) return null;
  return (
    <Panel title="What it does at the treasury desk" flush>
      <PriceList services={[row]} />
      <p className={table.note}>
        Its price, its people and its terms for clients are the desk’s, and are set there. <DeskLink id={view.id}>Go to Treasury management</DeskLink>
      </p>
    </Panel>
  );
}

function TermsInForce({ view, now }: { readonly view: TreasuryView; readonly now: MonthRef }) {
  const { terms, ran, swept } = view, last = view.months.at(-1), ranOn = (field: 'middle' | 'adoption' | 'concession' | 'fraction') => (ran && ran[field] !== terms[field] ? `${share(ran[field], 1)} in the last month.` : '');
  return (
    <Panel title="Terms its clients have">
      <div className={table.stack}>
        {heldBack(view) ? <p className={table.outside}>{words.held}</p> : null}
        <Figures className={NOTED}>
          <Figure label={words.topics.middle.label} value={share(terms.middle, 1)}>
            {ranOn('middle')}
          </Figure>
          <Figure label={words.topics.adoption.label} value={share(terms.adoption, 1)}>
            {ranOn('adoption')}
          </Figure>
          <Figure label={words.topics.concession.label} value={share(terms.concession, 1)}>
            {ranOn('concession')}
          </Figure>
          <Figure label={words.topics.sweep.label} value={words.sweeps[terms.sweep]} />
          {terms.sweep === 'none' ? null : (
            <Figure label={words.topics.fraction.label} value={share(terms.fraction, 1)}>
              {ranOn('fraction')}
            </Figure>
          )}
          {terms.sweep !== 'none' && swept && last ? (
            <Figure label={`Swept in ${monthNameAt(now, last.month)}`} value={short(last.repo + last.fund)}>
              {`Of ${short(swept.requested)} customers asked for, paid ${rate(swept.rate)}${swept.pledge > 0 ? `, against ${short(swept.pledge)} of securities` : ''}.`}
            </Figure>
          ) : null}
        </Figures>
      </div>
    </Panel>
  );
}

export function TreasuryPanels({ business, now }: FamilyProps) {
  const view = useFamily('treasury', business.id), over = business.standing.finished;
  const reach = useAsk((engine) => engine.breakEvens(), view && view.service === null && !over ? `${String(business.id)}.${String(now.period)}` : '', 0).value;
  if (!view) return null;
  if (view.service !== null) return over ? null : <ServicePart view={view} />;
  const { months } = view, last = months.at(-1), year = months.slice(-12), pays = reach?.find((row) => row.id === business.id), far = pays ? distanceShort(pays) : null;
  return (
    <>
      {over ? null : (
        <Panel title="Services and prices" flush>
          <p className={table.note}>
            Prices are the usual ones, moved all together by the desk’s price under “Terms it works on” and by what is taken off for clients. No service has a price of its own to set.
          </p>
          <div className={styles.family}>
            <PriceList services={view.services} />
          </div>
        </Panel>
      )}
      {over || !view.services.some((row) => row.stands === 'working' || row.stands === 'stopped') ? null : <TermsInForce view={view} now={now} />}
      {last ? (
        <Panel title="Its figures" flush>
          <div className={table.noteBlock}>
            {far ? <p>{`Break-even: ${far.says}${far.unit ? `, in ${far.unit.replace(/^./, (first) => first.toLowerCase())}` : ''}.`}</p> : null}
            <FamilyTrend label="Fees, costs and what is left, month by month" now={now} months={months.map((m) => m.month)} series={[{ label: 'Fees', values: months.map((m) => m.fees) }, { label: 'Costs', values: months.map(costsOf) }, { label: 'Left before tax', values: months.map((m) => m.fees - costsOf(m)) }]} />
          </div>
          <FigureTable label="Its figures" last={monthNameAt(now, last.month)} year={year.length === 12 ? 'Last 12 months' : `Its ${String(year.length)} ${year.length === 1 ? 'month' : 'months'}`} rows={figureRows(months)} />
        </Panel>
      ) : null}
      {over ? null : (
        <Panel title="How it works">
          <dl className={cx(styles.facts, styles.agreed)}>
            {words.how.map(({ title, says }) => (
              <Fragment key={title}>
                <dt>{title}</dt>
                <dd>{says}</dd>
              </Fragment>
            ))}
          </dl>
          <p className={styles.links}>
            <a className={styles.link} href={`#${boxesPath}`}>
              Safe boxes are rented out by branch, under Network
            </a>
          </p>
        </Panel>
      )}
    </>
  );
}
