/** The trust department and its five services (12_business_lines.md §4.4; Stage 35, E7): whose assets are in its care, what moved them, its officer, its reviews and its months; the handing on of its clients; and what a launch costs. */
import { trustUi } from '@denovo/config';
import type { MonthRef, TrustView } from '@denovo/sim';
import { Figure, Figures, Panel, cx } from '@denovo/ui';
import { NOTED } from '../../../components/noted';
import { TableScroll } from '../../../components/TableScroll';
import { monthNameAt, share } from '../../../figures';
import table from '../../decision-table.module.css';
import styles from '../Businesses.module.css';
import type { FamilyProps } from '../families';
import { TermFields, type TermsProps } from '../TermFields';
import { useFamily } from '../use-family';
import { useFamilyTeam } from '../use-family-team';
import { lineName, pageLink } from '../words';
import { AgreementEnd, OwnRenewal } from './agreement';
import { ClientOrders, Flows, handingOrder, HowItWorks, Months } from './clients';
import { clientsText, hadClients, short } from './clients-words';
import { apartText, feesText, kindName, kindSays, officerText, reviewText, serviceText, trustTeamTexts } from './trust-words';

const words = trustUi;

/** The assets in its care by kind of client, and what each kind paid. */
export function Clients({ view, now }: { readonly view: Pick<TrustView, 'clients' | 'owed' | 'terms' | 'price' | 'months' | 'rests'>; readonly now: MonthRef }) {
  const { clients } = view, last = view.months.at(-1), sum = (f: (row: TrustView['clients'][number]) => number) => clients.reduce((all, row) => all + f(row), 0);
  return (
    <Panel title="Whose assets it looks after" flush>
      {clients.length === 0 ? (
        <p className={table.note}>{hadClients(view.months) ? words.gone : words.none}</p>
      ) : (
        <div className={styles.family}>
          <TableScroll label="Whose assets it looks after">
            <table className={cx(table.table, table.wrapHead)}>
              <thead>
                <tr>
                  <th scope="col">Kind of client</th>
                  <th scope="col" className={table.num}>
                    Clients
                  </th>
                  <th scope="col" className={table.num}>
                    Assets
                  </th>
                  <th scope="col" className={table.num}>
                    Brought by new ones
                  </th>
                  <th scope="col" className={table.num}>
                    Gone with those who left
                  </th>
                  <th scope="col" className={table.num}>
                    {last ? `Fees in ${monthNameAt(now, last.month)}` : 'Fees'}
                  </th>
                </tr>
              </thead>
              <tbody>
                {clients.map((row) => (
                  <tr key={row.kind}>
                    <th scope="row" className={table.lead}>
                      {kindName(row.kind)}
                      <span className={styles.what}>{kindSays(row)}</span>
                    </th>
                    <td className={table.num}>{clientsText(row.clients)}</td>
                    <td className={table.num}>{short(row.ending)}</td>
                    <td className={table.num}>{short(row.joined)}</td>
                    <td className={table.num}>{short(row.left)}</td>
                    <td className={table.num}>{short(row.fees)}</td>
                  </tr>
                ))}
                {clients.length > 1 ? (
                  <tr className={cx(table.sum)}>
                    <th scope="row">All of them</th>
                    <td className={table.num}>{clientsText(sum((row) => row.clients))}</td>
                    <td className={table.num}>{short(sum((row) => row.ending))}</td>
                    <td className={table.num}>{short(sum((row) => row.joined))}</td>
                    <td className={table.num}>{short(sum((row) => row.left))}</td>
                    <td className={table.num}>{short(sum((row) => row.fees))}</td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </TableScroll>
        </div>
      )}
      <p className={table.note}>{apartText(view)}</p>
      <p className={table.note}>{view.rests ? words.idle : feesText(view)}</p>
    </Panel>
  );
}

export function TrustOrders({ business, now }: FamilyProps) {
  const view = useFamily('trust', business.id);
  return view ? (
    <>
      <OwnRenewal business={business.id} now={now} />
      <ClientOrders business={business.id} now={now} orders={[handingOrder(business.id, now, view.handing, 'Trust company')]} />
    </>
  ) : null;
}

export function TrustPanels({ business, now }: FamilyProps) {
  const view = useFamily('trust', business.id), over = business.standing.finished;
  if (!view) return null;
  const { module, officer, review, funds, slump, services, atRisk, terms } = view, last = view.months.at(-1);
  return (
    <>
      {over && view.clients.length === 0 ? null : <Clients view={view} now={now} />}
      {view.flows ? <Flows flows={view.flows} months={view.months} now={now} /> : null}
      {module ? null : <Months business={business.id} months={view.months} over={over} now={now} />}
      {over ? null : module ? (
        <Panel title="The department it is part of">
          <div className={table.stack}>
            <p>
              Its clients, its people and its costs are the department’s, and so are its orders.{' '}
              <a className={styles.link} href={pageLink(view.host)}>{`Go to ${lineName('trust')}`}</a>
            </p>
            {module === 'collective' && funds ? <p>{`Its funds hold ${short(funds.held)} of clients’ money. ${words.funds.replace('{fees}', short(funds.fees))}`}</p> : null}
          </div>
        </Panel>
      ) : (
        <Panel title="Its officer, reviews and agreement">
          <Figures className={NOTED}>
            <Figure label="Trust officer" value={officer.there ? 'There' : 'None'}>
              {officerText(officer, now, view.winding)}
            </Figure>
            <Figure label="Next review" value={monthNameAt(now, review.next)}>
              {reviewText(view)}
            </Figure>
            {last ? (
              <Figure label="Clients about to leave" value={share(atRisk, 1)}>
                {words.risk[atRisk > 0 ? 'more' : 'usual']}
              </Figure>
            ) : null}
            {slump.loss > 0 ? (
              <Figure label="In a bad year" value={short(-slump.loss)}>
                {`${words.slump.replace('{fall}', share(slump.fall))} ${share(terms.equity)} of them are in shares.`}
              </Figure>
            ) : null}
            {funds ? (
              <Figure label="In funds of its own" value={short(funds.held)}>
                {words.funds.replace('{fees}', short(funds.fees))}
              </Figure>
            ) : null}
            <Figure label="Its agreement runs until" value={monthNameAt(now, terms.expires)}>
              <AgreementEnd business={business} />
            </Figure>
          </Figures>
        </Panel>
      )}
      {over || module ? null : (
        <Panel title="The services that work through it" flush>
          {services.length === 0 ? (
            <p className={table.note}>{words.services.none}</p>
          ) : (
            <table className={table.table}>
              <tbody>
                {services.map((service) => (
                  <tr key={service.id}>
                    <th scope="row" className={table.lead}>
                      <a className={styles.link} href={pageLink(service.id)}>
                        {lineName(service.name)}
                      </a>
                    </th>
                    <td className={cx(table.prose, !service.working && table.outside)}>{serviceText(service, now)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>
      )}
      {over ? null : <HowItWorks points={words.how[module ?? 'trust']} />}
    </>
  );
}

/** The agreement of a launch, with what the department's people cost and can do, or what the service adds to it. */
export function TrustTerms(props: TermsProps) {
  const team = useFamilyTeam('trust', props.terms);
  return (
    <div className={table.stack}>
      <TermFields {...props} />
      {team ? (
        <section aria-label="What the business takes on">
          <ul className={table.plainText}>
            {trustTeamTexts(team, props.terms.route.mode === 'partner').map((says) => (
              <li key={says}>{says}</li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
