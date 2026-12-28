/** The investment program, private banking and the registered advisers (12_business_lines.md §4.4; Stage 35, E7): whose clients they are, what moved their assets, the services of a program and their terms, its people and its months; the handing on of its clients; and what a launch costs. */
import { launchForm, wealthUi } from '@denovo/config';
import type { BrokerageView, DealerView, DeliveryView, MonthRef, WealthView } from '@denovo/sim';
import { Figure, Figures, Panel, cx, SubHeading } from '@denovo/ui';
import { useEffect, useState } from 'react';
import { NOTED } from '../../../components/noted';
import { TableScroll } from '../../../components/TableScroll';
import { monthNameAt, share } from '../../../figures';
import { useView } from '../../../state/use-view';
import table from '../../decision-table.module.css';
import styles from '../Businesses.module.css';
import type { DeskOrder } from '../DeskOrders';
import type { FamilyProps } from '../families';
import { useMonthAhead } from '../MonthOrder';
import { SignOrder } from '../Orders';
import { TermFields, type Changes, type TermsProps } from '../TermFields';
import { useFamily } from '../use-family';
import { useFamilyTeam } from '../use-family-team';
import type { Business } from '../words';
import { ClientOrders, Flows, handingOrder, HowItWorks, Months } from './clients';
import { clientsText, hadClients, headsText, short } from './clients-words';
import { capitalRows, comesText, deliveryBar, deliveryOrder, deliveryTexts, flowTexts, memberText, standingText } from './dealer-words';
import { AgreementEnd, OwnRenewal } from './agreement';
import {
  advisersText, apartText, feesText, fundsText, howOf, isServiceField, lookText, policyForm, productText, recordBar, recordTexts, runsText, scoreText, serviceFields, serviceHolds, serviceName, serviceState, wealthTeamTexts,
} from './wealth-words';

const words = wealthUi;

export function Clients({ view, now }: { readonly view: Pick<WealthView, 'clients' | 'owed' | 'partner' | 'terms' | 'price' | 'brokerage' | 'dealer' | 'months' | 'large' | 'rests'>; readonly now: MonthRef }) {
  const { clients, partner } = view, last = view.months.at(-1);
  return (
    <Panel title="Whose clients they are" flush>
      {clients.length === 0 ? (
        <p className={table.note}>{hadClients(view.months) ? words.gone : words.none}</p>
      ) : (
        <div className={styles.family}>
          <TableScroll label="Whose clients they are">
            <table className={cx(table.table, table.wrapHead)}>
              <thead>
                <tr>
                  <th scope="col">Clients of</th>
                  <th scope="col" className={table.num}>
                    Clients
                  </th>
                  <th scope="col" className={table.num}>
                    Assets
                  </th>
                  <th scope="col" className={table.num}>
                    {last ? `Paid in ${monthNameAt(now, last.month)}` : 'Paid'}
                  </th>
                </tr>
              </thead>
              <tbody>
                {clients.map((row) => {
                  const { name, says } = productText(row.product, partner !== null);
                  return (
                    <tr key={row.product}>
                      <th scope="row" className={table.lead}>
                        {name}
                        <span className={styles.what}>{says}</span>
                      </th>
                      <td className={table.num}>{clientsText(row.clients)}</td>
                      <td className={table.num}>{short(row.held)}</td>
                      <td className={table.num}>{short(row.fees)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableScroll>
        </div>
      )}
      <p className={table.note}>{apartText(view)}</p>
      <p className={table.note}>{`${view.rests ? words.idle : feesText(view)}${view.large > 0 ? ` The largest clients have ${share(view.large)} of the assets.` : ''}`}</p>
    </Panel>
  );
}

/** Each service of its agreement: whether it is offered, who takes it up, and what it came to. */
export function Services({ brokerage, now }: { readonly brokerage: BrokerageView; readonly now: MonthRef }) {
  const { services, book, sweepOpen } = brokerage, sweeps = services.some((one) => one.service === 'sweep');
  return (
    <Panel title={words.services.title} flush>
      {services.length === 0 ? (
        <p className={table.note}>{words.services.none}</p>
      ) : (
        <div className={styles.family}><TableScroll label={words.services.title}>
          <table className={cx(table.table, table.wrapHead)}>
            <thead>
              <tr>
                <th scope="col">Service</th>
                <th scope="col">Now</th>
                <th scope="col" className={table.num}>
                  Clients who take it up
                </th>
                <th scope="col">At the last close</th>
              </tr>
            </thead>
            <tbody>
              {services.map((one) => (
                <tr key={one.service}>
                  <th scope="row" className={table.wrap}>
                    {serviceName(one.service)}
                  </th>
                  <td>{serviceState(one, brokerage, now)}</td>
                  <td className={table.num}>{share(one.adoption)}</td>
                  <td className={table.prose}>{serviceHolds(one, brokerage)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll></div>
      )}
      {sweeps && !sweepOpen ? <p className={cx(table.note, table.outside)}>{words.services.shut}</p> : null}
      {book && book.uninsured > 0 ? <p className={table.note}>{words.services.uninsured.replace('{amount}', short(book.uninsured))}</p> : null}
      {book && book.calls > 0 ? <p className={cx(table.note, table.outside)}>{words.services.calls}</p> : null}
    </Panel>
  );
}

interface FormProps {
  readonly business: Business;
  readonly brokerage: BrokerageView;
  readonly now: MonthRef;
  readonly onSigned: () => void;
}
/** Every order of a service desk carries the terms the desk works on by itself, as they stand. */
const useStandingTerms = (id: number) => useView((engine) => engine.deskTerms(), [])?.find((row) => row.id === id)?.service?.policy ?? null;

function PolicyForm({ business, brokerage, now, onSigned }: FormProps) {
  const [changes, setChanges] = useState<Changes>({}), [told, setTold] = useState<string | null>(null), standing = useStandingTerms(business.id);
  useEffect(() => setChanges({}), [now.period]);
  const { terms, fields, policy, problems, beyond } = policyForm(business.terms, brokerage, changes, now.period), changed = JSON.stringify(policy) !== JSON.stringify(brokerage.policy);
  const order = standing && changed && !beyond && Object.keys(problems).length === 0 ? { service: { lines: [{ id: business.id, policy: standing, brokerage: policy }] as const } } : null;
  const runs = useMonthAhead(business.id, order as Parameters<typeof useMonthAhead>[1]).value?.month?.service?.wealth?.broker?.policy, field = fields.find((one) => one.path === told);
  return (
    <>
      <TermFields terms={terms} fields={fields} changes={changes} problems={problems} now={now.period} set={(path, value) => setChanges((all) => ({ ...all, [path]: value }))} explain={({ path }) => setTold(path)} />
      {field ? <p className={table.muted}>{`${field.label}. ${field.what} ${field.risks ?? ''}`.trim()}</p> : null}
      {beyond ? (
        <p role="alert" className={table.outside}>
          {launchForm.beyond}
        </p>
      ) : null}
      <p role="status" className={table.muted}>
        {order === null ? 'Nothing is changed.' : runs ? runsText(policy, runs, brokerage.services.map((one) => one.service)) : 'Being worked out'}
      </p>
      <SignOrder order={order as Parameters<typeof SignOrder>[0]['order']} sign={words.orders.policy.sign} onSigned={onSigned} />
    </>
  );
}
function RecordForm({ business, brokerage, now, onSigned }: FormProps) {
  const standing = useStandingTerms(business.id), { holds } = brokerage.linked, { linked } = words;
  const order = standing && holds !== null ? ({ service: { lines: [{ id: business.id, policy: standing, linkedDeposits: holds }] as const } } as unknown as Parameters<typeof SignOrder>[0]['order']) : null;
  const book = (ahead: ReturnType<typeof useMonthAhead>['value']) => ahead?.month?.service?.wealth?.broker, less = book(useMonthAhead(business.id, null).value), more = book(useMonthAhead(business.id, order).value);
  return (
    <>
      <ul className={table.plainText}>
        {recordTexts(brokerage).map((says) => (
          <li key={says}>{says}</li>
        ))}
      </ul>
      <p role="status">{less && more ? linked.ahead.replace('{insured}', short(more.insured)).replace('{sweep}', short(more.sweep)).replace('{month}', monthNameAt(now, now.period)).replace('{less}', short(less.insured)) : 'Being worked out'}</p>
      <SignOrder order={order} sign={words.orders.linked.sign} onSigned={onSigned} />
    </>
  );
}
/** The orders of its services: their terms, and the month's record of clients who bank here too. Nothing for a business without any. */
export function serviceOrders(business: Business, view: Pick<WealthView, 'brokerage' | 'winding'>, now: MonthRef): DeskOrder[] {
  const { brokerage, winding } = view, { orders, topics, shut } = words;
  if (!brokerage) return [];
  const settable = brokerage.services.some((one) => ['sweep', 'research', 'credit'].includes(one.service));
  return [
    { id: 'policy', name: orders.policy.name, says: orders.policy.says, topic: topics.policy, closed: winding ? shut.closing : settable ? null : shut.plain, body: (onSigned) => <PolicyForm business={business} brokerage={brokerage} now={now} onSigned={onSigned} /> },
    { id: 'linked', name: orders.linked.name, says: orders.linked.says, topic: topics.linked, closed: recordBar(brokerage, now), body: (onSigned) => <RecordForm business={business} brokerage={brokerage} now={now} onSigned={onSigned} /> },
  ];
}

/** Bringing accounts over from the bank's investment program to the group's own broker-dealer. */
function deliveryAct(business: Business, delivery: DeliveryView, now: MonthRef): DeskOrder {
  return { id: 'delivery', name: words.delivery.name, says: words.delivery.says, topic: words.topics.delivery, closed: deliveryBar(delivery), body: (onSigned) => <DeliveryForm business={business} delivery={delivery} now={now} onSigned={onSigned} /> };
}
function DeliveryForm({ business, delivery, now, onSigned }: { readonly business: Business; readonly delivery: DeliveryView; readonly now: MonthRef; readonly onSigned: () => void }) {
  const standing = useStandingTerms(business.id), moves = deliveryOrder(delivery), order = standing && moves ? ({ service: { lines: [{ id: business.id, policy: standing, delivery: moves }] } } as unknown as Parameters<typeof SignOrder>[0]['order']) : null;
  const comes = comesText(useMonthAhead(business.id, order).value, delivery.stop, now);
  return (
    <>
      <ul className={table.plainText}>
        {deliveryTexts(delivery).map((says) => (
          <li key={says}>{says}</li>
        ))}
      </ul>
      <p role="status" className={comes && !comes.comes ? table.outside : undefined}>
        {comes ? comes.says : 'Being worked out'}
      </p>
      <SignOrder order={order} sign={words.delivery.sign} onSigned={onSigned} />
    </>
  );
}
/** The company's own net capital, and clients' money apart from it. */
export function NetCapital({ dealer, now }: { readonly dealer: DealerView; readonly now: MonthRef }) {
  const { capital } = dealer;
  return (
    <Panel title="Its net capital, and clients’ money" flush>
      {capital ? (
        <div className={styles.family}>
          <TableScroll label="Its net capital">
            <table className={table.table}>
              <thead>
                <tr>
                  <th scope="col">Net capital</th>
                  <th scope="col" className={table.num}>
                    At the last close
                  </th>
                </tr>
              </thead>
              <tbody>
                {capitalRows(capital).map((row) => (
                  <tr key={row.name} {...(row.sum ? { className: cx(table.sum) } : {})}>
                    <th scope="row" className={table.wrap}>
                      {row.name}
                    </th>
                    <td className={cx(table.num, row.bad && table.outside)}>{row.amount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
        </div>
      ) : null}
      {capital ? <p className={cx(table.note, capital.excess < 0 && table.outside)}>{standingText(capital)}</p> : null}
      {[...flowTexts(dealer), ...(dealer.membership?.granted ? [`Its membership review: ${memberText(dealer.membership, now) ?? ''}`] : [])].map((says) => (
        <p key={says} className={table.note}>
          {says}
        </p>
      ))}
    </Panel>
  );
}

export function WealthOrders({ business, now }: FamilyProps) {
  const view = useFamily('wealth', business.id);
  return view ? (
    <>
      <OwnRenewal business={business.id} now={now} />
      <ClientOrders business={business.id} now={now} orders={[...serviceOrders(business, view, now), ...(view.dealer ? [deliveryAct(business, view.dealer.delivery, now)] : []), handingOrder(business.id, now, view.handing, ['networking', 'brokerDealer'].includes(view.line) ? 'Broker' : 'Investment adviser', view.partner?.name ?? null)]} />
    </>
  ) : null;
}

export function WealthPanels({ business, now }: FamilyProps) {
  const view = useFamily('wealth', business.id), over = business.standing.finished;
  if (!view) return null;
  const { partner, brokerage, score, slump, look, advisers, terms, atRisk } = view, last = view.months.at(-1);
  return (
    <>
      {over && view.clients.length === 0 ? null : <Clients view={view} now={now} />}
      {view.dealer && !over ? <NetCapital dealer={view.dealer} now={now} /> : null}
      {brokerage && !over ? <Services brokerage={brokerage} now={now} /> : null}
      {view.flows ? <Flows flows={view.flows} months={view.months} now={now} /> : null}
      <Months business={business.id} months={view.months} over={over} now={now} />
      {over ? null : (
        <Panel title="Its people, its clients and its agreement">
          <Figures className={NOTED}>
            <Figure label="Advisers" value={partner && !brokerage ? 'None of the bank’s' : headsText(advisers.there, 'adviser')}>
              {advisersText(view, now)}
            </Figure>
            {score ? (
              <Figure label="What clients think of it" value={score.now.toFixed(1)}>
                {scoreText(score)}
              </Figure>
            ) : null}
            {last ? (
              <Figure label="Clients about to leave" value={share(atRisk, 1)}>
                {words.risk[atRisk > 0 ? 'more' : 'usual']}
              </Figure>
            ) : null}
            {slump.loss > 0 ? (
              <Figure label="In a bad year" value={short(-slump.loss)}>
                {words.slump.replace('{fall}', share(slump.fall))}
              </Figure>
            ) : null}
            {partner ? (
              <Figure label="Its part of what clients pay" value={share(partner.share, 1)}>
                The outside broker keeps the rest.
              </Figure>
            ) : null}
            {['ria', 'advisory'].includes(view.line) ? (
              <Figure label="Funds and models of its own" value={terms.fund + terms.model > 0 ? share(terms.fund + terms.model) : 'None'}>
                {fundsText(view, now)}
              </Figure>
            ) : null}
            {look ? (
              <Figure label="The broker’s review" value={monthNameAt(now, look.month)}>
                {lookText(look, now)}
              </Figure>
            ) : null}
            <Figure label="Its agreement runs until" value={monthNameAt(now, terms.expires)}>
              <AgreementEnd business={business} />
            </Figure>
          </Figures>
        </Panel>
      )}
      {over ? null : <HowItWorks points={howOf(view)} />}
    </>
  );
}

/** The agreement of a launch, the services it may offer by themselves, and what its people cost and can do on the terms as they are drafted. */
export function WealthTerms(props: TermsProps) {
  const { terms, fields } = props, team = useFamilyTeam('wealth', terms), plain = fields.filter((field) => !isServiceField(field)), services = serviceFields(fields, terms), network = terms.route.mode === 'partner';
  return (
    <div className={table.stack}>
      <TermFields {...props} fields={plain} />
      {services.length > 0 ? (
        <section aria-label="Services beside plain trading" className={table.stack}>
          <SubHeading>Services beside plain trading</SubHeading>
          <p className={table.muted}>{words.launch.broker}</p>
          <TermFields {...props} fields={services} />
        </section>
      ) : null}
      {team ? (
        <section aria-label="What the business takes on">
          <ul className={table.plainText}>
            {wealthTeamTexts(team, network, !!terms.wealth?.dealer).map((says) => (
              <li key={says}>{says}</li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
