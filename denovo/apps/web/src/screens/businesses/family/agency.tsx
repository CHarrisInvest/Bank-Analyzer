/** The insurance agencies (12_business_lines.md §4.5; Stage 35, E8): what each sells and for whom, its insurers, its license and the filing for a new one, what moved its premium, its months, and the handing on of its policies; and what a launch costs. */
import { agencyUi, bankConfig } from '@denovo/config';
import type { AgencyView, MonthRef } from '@denovo/sim';
import { Figure, Figures, Panel, cx } from '@denovo/ui';
import { useNavigate } from '@tanstack/react-router';
import { useEffect, useRef } from 'react';
import { NOTED } from '../../../components/noted';
import { TableScroll } from '../../../components/TableScroll';
import { monthNameAt, share } from '../../../figures';
import table from '../../decision-table.module.css';
import styles from '../Businesses.module.css';
import type { DeskOrder } from '../DeskOrders';
import type { FamilyProps } from '../families';
import { FigureTable } from '../FamilyFigures';
import { SignOrder } from '../Orders';
import { TermFields, type TermsProps } from '../TermFields';
import { center, useAsked } from '../use-chosen';
import { useFamily } from '../use-family';
import { useFamilyTeam } from '../use-family-team';
import { ClientOrders, handingOrder, HowItWorks, Months } from './clients';
import { headsText, short, spanText } from './clients-words';
import { agencyTeamTexts, apartText, insurerName, insurerText, licenseBar, licenseText, licenseTexts, loansText, noneText, placeText, policiesText, premiumRows, productName, scoreText, volumeText } from './agency-words';
import { endingText } from './trust-words';

const words = agencyUi;

export function Policies({ view }: { readonly view: Pick<AgencyView, 'products' | 'owed' | 'months'> }) {
  const { products } = view, sold = products.filter((row) => row.premium > 0);
  return (
    <Panel title="What it sells" flush>
      <div className={styles.family}>
        <TableScroll label="What it sells">
          <table className={cx(table.table, table.wrapHead)}>
            <thead>
              <tr>
                <th scope="col">Kind of cover</th>
                <th scope="col" className={table.num}>
                  Policies
                </th>
                <th scope="col" className={table.num}>
                  Yearly premium
                </th>
                <th scope="col" className={table.num}>
                  Paid by insurers
                </th>
                <th scope="col" className={table.num}>
                  Part of new business
                </th>
              </tr>
            </thead>
            <tbody>
              {products.map((row) => (
                <tr key={row.product}>
                  <th scope="row" className={table.wrap}>
                    {productName(row.product)}
                  </th>
                  <td className={table.num}>{policiesText(row.policies)}</td>
                  <td className={table.num}>{short(row.premium)}</td>
                  <td className={table.num}>{share(row.rate, 1)}</td>
                  <td className={table.num}>{share(row.part)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
      </div>
      {sold.length === 0 ? <p className={table.note}>{noneText(view)}</p> : null}
      <p className={table.note}>{apartText(view)}</p>
    </Panel>
  );
}
export function Insurers({ view, now }: { readonly view: Pick<AgencyView, 'insurers'>; readonly now: MonthRef }) {
  return (
    <Panel title="The insurers it sells for" flush>
      <div className={styles.family}>
        <TableScroll label="The insurers it sells for">
          <table className={cx(table.table, table.wrapHead)}>
            <thead>
              <tr>
                <th scope="col">Insurer</th>
                <th scope="col">Its appointment</th>
                <th scope="col" className={table.num}>
                  Part of new policies
                </th>
                <th scope="col" className={table.num}>
                  Yearly premium with it
                </th>
              </tr>
            </thead>
            <tbody>
              {view.insurers.map((row) => (
                <tr key={row.name}>
                  <th scope="row" className={table.lead}>
                    {insurerName(row.name)}
                    <span className={styles.what}>{words.insurers[row.role]}</span>
                  </th>
                  <td className={cx(table.prose, (row.down || (row.until !== null && row.until <= now.period)) && table.outside)}>{insurerText(row, now)}</td>
                  <td className={table.num}>{share(row.part)}</td>
                  <td className={table.num}>{short(row.premium)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
      </div>
    </Panel>
  );
}

/** The filing for a new license: what it asks for is the old one's, and it runs as long as an agreement usually does. */
function licenseOrder(id: number, { license }: AgencyView, now: MonthRef): DeskOrder {
  const { license: order } = words.orders, { state, licenses, expires } = license.evidence, order_ = { business: { action: 'relicense', id, evidence: { state, licenses: [...licenses], expires } } } as unknown as Parameters<typeof SignOrder>[0]['order'];
  return {
    id: 'license', name: order.name, says: order.says, topic: words.topics.license, closed: license.open ? null : licenseBar(license, now),
    body: (onSigned) => (
      <>
        <ul className={table.plainText}>
          {licenseTexts(license, bankConfig.authority.licenseMonths, now).map((says) => (
            <li key={says}>{says}</li>
          ))}
        </ul>
        <SignOrder order={order_} sign={order.sign} onSigned={onSigned} />
      </>
    ),
  };
}
export function AgencyOrders({ business, now }: FamilyProps) {
  const view = useFamily('agency', business.id), asked = useAsked('order') === 'license' && view !== null, navigate = useNavigate(), box = useRef<HTMLDivElement>(null);
  // The reasons at the head of the page lead here: its order takes the focus, and the address is as it was, so that the link leads here again.
  useEffect(() => {
    if (!asked) return;
    const order = [...(box.current?.querySelectorAll<HTMLElement>('button[aria-expanded]') ?? [])].find((one) => one.textContent === words.orders.license.name);
    order?.focus({ preventScroll: true });
    if (order) center(order);
    void navigate({ to: '/play/businesses/line/$id', params: { id: String(business.id) }, replace: true });
  }, [asked, business.id, navigate]);
  return view ? <div ref={box}><ClientOrders business={business.id} now={now} orders={[licenseOrder(business.id, view, now), handingOrder(business.id, now, view.handing, 'Insurance agency', view.partner?.name ?? null)]} /></div> : null;
}

export function AgencyPanels({ business, now }: FamilyProps) {
  const view = useFamily('agency', business.id), over = business.standing.finished;
  if (!view) return null;
  const { license, volume, service, score, loans, place, partner, months, flows } = view, last = months.at(-1);
  return (
    <>
      <Policies view={view} />
      {over ? null : <Insurers view={view} now={now} />}
      {flows && last ? (
        <Panel title="What moved its premium" flush>
          <FigureTable label="What moved its premium" last={monthNameAt(now, last.month)} year={spanText(months)} rows={premiumRows(flows)} />
        </Panel>
      ) : null}
      <Months business={business.id} months={months} over={over} now={now} figures={words.figures} />
      {over ? null : (
        <Panel title="Its license, its customers and its agreement">
          <Figures className={NOTED}>
            <Figure label="Its license runs until" value={monthNameAt(now, license.expires)}>
              {licenseText(license, now, business.status === 'suspended')}
            </Figure>
            <Figure label={view.insurers.some((one) => one.role === 'second') ? 'Its last insurer appoints it until' : 'Its insurers appoint it until'} value={monthNameAt(now, view.expires)}>
              {endingText(business.terms)}
            </Figure>
            {partner ? (
              <Figure label="Its part of what insurers pay" value={share(partner.share, 1)}>
                {words.partner}
              </Figure>
            ) : null}
            <Figure label="Paid for volume" value={short(volume.paid)}>
              {volumeText(volume)}
            </Figure>
            {score ? (
              <Figure label="What customers think of it" value={score.now.toFixed(1)}>
                {`${scoreText(score)} ${service ? `${words.service.complaints.replace('{complaints}', headsText(service.complaints, '', '').trim())}.` : ''}`.trim()}
              </Figure>
            ) : null}
            {service && service.returned > 0 ? (
              <Figure label="Commission given back" value={short(-service.returned)}>
                {words.service.returned}
              </Figure>
            ) : null}
            {loans ? (
              <Figure label="Loans it may cover" value={String(loans.open)}>
                {loansText(loans)}
              </Figure>
            ) : null}
            {place ? (
              <Figure label="The place it is open in" value={place.people.toLocaleString('en-US')}>
                {placeText(place)}
              </Figure>
            ) : null}
          </Figures>
        </Panel>
      )}
      {over ? null : <HowItWorks points={words.how[loans ? 'tied' : 'open']} />}
    </>
  );
}

/** The agreement of a launch, with what its people cost and can do on the terms as they are drafted. */
export function AgencyTerms(props: TermsProps) {
  const team = useFamilyTeam('agency', props.terms);
  return (
    <div className={table.stack}>
      <TermFields {...props} />
      {team ? (
        <section aria-label="What the business takes on">
          <ul className={table.plainText}>
            {agencyTeamTexts(team, !!props.terms.agency?.loans).map((says) => (
              <li key={says}>{says}</li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
