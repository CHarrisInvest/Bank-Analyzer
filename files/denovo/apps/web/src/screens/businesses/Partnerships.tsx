/** Businesses > Partnerships: every agreement with an outside company, the offers that wait for an answer, and the companies the bank relies on, with the agreement or the offer chosen in full beside the list. */
import { bankConfig, bidFor, declineProgram, partnershipsUi, renewAgreement, renewProgram } from '@denovo/config';
import type { AgreementRow, MonthRef, OfferRow, PartnershipsView, ProgramProposal } from '@denovo/sim';
import { Button, Panel, cx } from '@denovo/ui';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { NumberField, readPercent } from '../../components/NumberField';
import { SignedOrders, Withdrawn } from '../../components/SignedOrders';
import { termText } from '../../figures';
import { monthName } from '../../labels';
import { useGame } from '../../state/game';
import { useView } from '../../state/use-view';
import table from '../decision-table.module.css';
import styles from './Businesses.module.css';
import { SignOrder, TopicWords } from './Orders';
import {
  answeredText, businessesOf, companiesOf, earnedShort, earnedText, endText, failureText, feeText, forText, kindOf, nameOf, noticeText, nowText, offerText, partnershipsPath, percentText, programsPath, reliedText, renewalText, runsText, shareText,
  standsShort, standsText, subjectOf, untilShort, type Named,
} from './partnership-words';
import { rowId, useAsked, useChosen, useFromTop, useRowHeading } from './use-chosen';
import { catalogPath, dollars, pageLink, placeOf } from './words';

const words = partnershipsUi;
const wrong = (row: AgreementRow) => row.back !== null || row.failed || row.stage === 'stopped';

interface RowProps {
  readonly id: string;
  readonly name: string;
  readonly under: string;
  readonly chosen: boolean;
  readonly asked: boolean;
  readonly onChoose: (id: string) => void;
  readonly children: ReactNode;
}
function Row({ id, name, under, chosen, asked, onChoose, children }: RowProps) {
  const heading = useRowHeading(asked);
  return (
    <tr className={cx(chosen && styles.asked)}>
      <th scope="row" ref={heading} {...(asked ? { tabIndex: -1 } : {})} {...(chosen ? { 'aria-current': 'true' as const } : {})}>
        <button type="button" id={rowId(id)} className={styles.choose} aria-pressed={chosen} onClick={() => onChoose(id)}>
          {name}
        </button>
        <span className={styles.what}>{under}</span>
      </th>
      {children}
    </tr>
  );
}

/** Says that an order is signed, and takes the focus from the button that is gone with it. `stands`: whether the engine has it signed; once it is taken back, nothing says so any more. */
function useSaid(now: MonthRef, stands: boolean) {
  const [signed, setSigned] = useState<{ readonly period: number; readonly text: string } | null>(null);
  const said = useRef<HTMLParagraphElement>(null);
  const done = signed?.period === now.period ? signed.text : null;
  const stood = useRef(false);
  useEffect(() => {
    if (stood.current && !stands) setSigned(null);
    stood.current = stands;
  }, [stands]);
  return {
    done,
    say(text: string) {
      setSigned({ period: now.period, text: `Signed for ${monthName(now)}: ${text} It stands in the list of orders signed until the month is played.` });
      requestAnimationFrame(() => said.current?.focus());
    },
    line: (
      <p ref={said} tabIndex={-1} role="status" className={done === null ? 'sr-only' : undefined}>
        {done}
      </p>
    ),
  };
}

/** How many more months an agreement is to run. */
function Longer({ agreement, now, onSigned }: { readonly agreement: NonNullable<AgreementRow['renewal']['agreement']>; readonly now: MonthRef; readonly onSigned: () => void }) {
  const { order, least, most, proposed } = agreement;
  const [typed, setTyped] = useState(String(proposed - now.period));
  const [from, to] = [least - now.period, most - now.period];
  const months = Number(typed), holds = typed.trim() !== '' && Number.isInteger(months) && months >= from && months <= to;
  return (
    <>
      <TopicWords topic="partnerRenew" />
      <NumberField
        label="How long it runs from now"
        suffix="months"
        inputMode="numeric"
        value={typed}
        onChange={setTyped}
        hint={holds ? runsText(now, now.period + months) : `From ${String(from)} to ${String(to)} months.`}
        error={holds ? undefined : `Enter a whole number of months from ${String(from)} to ${String(to)}.`}
      />
      <SignOrder order={holds ? renewAgreement(order, now.period + months) : null} sign="Renew the agreement" onSigned={onSigned} />
    </>
  );
}

const LEAST_FEE = bankConfig.baas.fees.discount;
/** The fee and the partner's part, within what the partner has said it takes. */
function ProgramForm({ proposal, sign, onSigned, draw }: { readonly proposal: ProgramProposal; readonly sign: string; readonly onSigned: () => void; readonly draw: typeof bidFor | typeof renewProgram }) {
  const { proposed, ceiling, minimum, order } = proposal;
  const [fee, setFee] = useState((proposed.fee / 100).toFixed(2));
  const [part, setPart] = useState(String(Math.round(proposed.share * 10_000) / 100));
  const cents = Math.round(Number(fee.replace(/[\s$]/g, '')) * 100), feeHolds = fee.trim() !== '' && Number.isFinite(cents) && cents >= LEAST_FEE && cents <= ceiling;
  const share = readPercent(part, { min: Math.round(minimum * 10_000) / 100, max: 100 });
  const feeRange = `${feeText(LEAST_FEE)} to ${feeText(ceiling)}`, partRange = `${percentText(minimum)} to 100%`;
  return (
    <>
      <div className={styles.terms}>
        <NumberField label="Fee for each active account a month" prefix="$" value={fee} onChange={setFee} hint={`From ${feeRange}, the most it pays.`} error={feeHolds ? undefined : `Enter an amount from ${feeRange}.`} />
        <NumberField label="The partner’s part of the fees" suffix="%" value={part} onChange={setPart} hint={`From ${partRange}. It asks for no more than the least.`} error={share === null ? `Enter a figure from ${partRange}.` : undefined} />
      </div>
      <SignOrder order={feeHolds && share !== null ? draw(order, { fee: cents, share }) : null} sign={sign} onSigned={onSigned} />
    </>
  );
}

/** What an agreement says, one line to a term: some of it is a sentence, which `Figures` would not wrap. */
const Facts = ({ label, children }: { readonly label: string; readonly children: ReactNode }) => (
  <dl className={cx(styles.facts, styles.agreed)} aria-label={label}>
    {children}
  </dl>
);
const Fact = ({ name, children }: { readonly name: string; readonly children: ReactNode }) => (
  <>
    <dt>{name}</dt>
    <dd>{children}</dd>
  </>
);

function Lead({ href, children }: { readonly href: string; readonly children: ReactNode }) {
  return (
    <li>
      <a className={styles.link} href={href}>
        {children}
      </a>
    </li>
  );
}
const Back = ({ onBack }: { readonly onBack: () => void }) => (
  <Button variant="quiet" onClick={onBack}>
    Back to the list
  </Button>
);

/** One agreement in full. The words of the panel are pure but for the form that renews it. */
export function AgreementDetail({ row, now, onBack }: { readonly row: AgreementRow; readonly now: MonthRef; readonly onBack: () => void }) {
  const { renewal, business } = row, { done, say, line } = useSaid(now, renewal.signed !== null), company = nameOf(row.companies[0] ?? ''), subject = subjectOf(row);
  const { earned } = row, figures = earned && earned.basis !== 'lent';
  const sayRenewed = () => say('its renewal.');
  return (
    <Panel title={`${company}, ${forText(row).replace(/^Lending t/, 'lending t')}`} actions={<Back onBack={onBack} />}>
      <div className={table.stack}>
        <p>{kindOf(row).does}</p>
        <p {...(wrong(row) ? { className: table.outside } : {})}>
          <strong>{`${standsShort(row, now)}.`}</strong> {standsText(row, now)}
        </p>
        {line}
        <Facts label="The agreement">
          <Fact name="For">{subject ?? forText(row)}</Fact>
          {row.companies.length > 1 ? <Fact name="With">{companiesOf(row)}</Fact> : null}
          <Fact name="Share">{shareText(row)}</Fact>
          <Fact name="Runs until">{untilShort(row, now)}</Fact>
          <Fact name="Notice">{noticeText(row, now)}</Fact>
          {figures ? <Fact name="Earned last month">{dollars(earned.last)}</Fact> : null}
          {figures ? <Fact name="Earned in 12 months">{dollars(earned.year ?? 0)}</Fact> : null}
          <Fact name={figures ? 'What is counted' : 'Earned'}>{earnedText(row)}</Fact>
        </Facts>
        <div className={styles.block}>
          <h4 className={styles.caption}>When it ends</h4>
          <p>{[endText(row, now), ...renewalText(row)].join(' ')}</p>
        </div>
        {renewal.signed !== null ? (
          done === null ? <p role="status">{`Its renewal is signed for ${monthName(now)}. ${runsText(now, renewal.signed)}`}</p> : null
        ) : renewal.how === 'order' || renewal.how === 'atEnd' ? (
          <section className={styles.block} aria-label="Renew it">
            <h4 className={styles.caption}>Renew it</h4>
            {renewal.why !== null ? (
              <p>{`Not now. ${renewal.why}`}</p>
            ) : renewal.agreement ? (
              <Longer agreement={renewal.agreement} now={now} onSigned={sayRenewed} />
            ) : renewal.program ? (
              <>
                <TopicWords topic="programRenew" />
                <ProgramForm proposal={renewal.program} draw={renewProgram} sign="Renew the program" onSigned={sayRenewed} />
              </>
            ) : null}
          </section>
        ) : null}
        <div className={styles.block}>
          <h4 className={styles.caption}>If the company fails</h4>
          <p>{failureText(row).join(' ')}</p>
        </div>
        <ul className={styles.leads}>
          {business === null ? <Lead href={`#${programsPath}`}>{`Go to ${placeOf(programsPath)}`}</Lead> : <Lead href={pageLink(business)}>{`Go to ${forText(row)}`}</Lead>}
        </ul>
      </div>
    </Panel>
  );
}

export function OfferDetail({ offer, now, onBack }: { readonly offer: OfferRow; readonly now: MonthRef; readonly onBack: () => void }) {
  const { program, signed, why, doubt, business } = offer, { done, say, line } = useSaid(now, signed !== null);
  const [chosen, setChosen] = useState<'bid' | 'decline' | null>(null);
  const acts = [
    { id: 'bid' as const, name: 'Bid for the program' },
    { id: 'decline' as const, name: 'Decline the offer' },
  ];
  return (
    <Panel title={`Offer of ${nameOf(offer.company)}`} actions={<Back onBack={onBack} />}>
      <div className={table.stack}>
        <p>
          <strong>{`${answeredText(offer)}.`}</strong> {`It can be answered until ${untilShort(offer, now)}, and then lapses.`}
        </p>
        {line}
        <Facts label="The offer">
          <Fact name="For">{forText(offer)}</Fact>
          <Fact name="Brings">{subjectOf(offer)}</Fact>
        </Facts>
        <p>{offerText(offer).join(' ')}</p>
        {program && signed === null ? (
          why !== null ? (
            <p>{`Not now. ${why}`}</p>
          ) : (
            <>
              {doubt ? <p className={table.outside}>{words.offer.doubts[doubt]}</p> : null}
              <ul className={cx(styles.acts, styles.answers)}>
                {acts.map((act) => (
                  <li key={act.id}>
                    <button type="button" className={styles.act} aria-expanded={chosen === act.id} onClick={() => setChosen(chosen === act.id ? null : act.id)}>
                      {act.name}
                    </button>
                    {chosen === act.id ? (
                      <div className={styles.actBody}>
                        <TopicWords topic={act.id === 'bid' ? 'programBid' : 'programDecline'} />
                        {act.id === 'bid' ? (
                          <>
                            <p>{words.offer.states}</p>
                            <ProgramForm proposal={program} draw={bidFor} sign="Bid for the program" onSigned={() => say('your bid.')} />
                          </>
                        ) : (
                          <SignOrder order={declineProgram(program.order)} sign="Decline the offer" onSigned={() => say('your answer that the bank does not carry it.')} />
                        )}
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            </>
          )
        ) : program && done === null ? (
          <p role="status">{`Your answer is signed for ${monthName(now)}.`}</p>
        ) : null}
        <ul className={styles.leads}>{business === null ? <Lead href={`#${programsPath}`}>{`Answer it on ${placeOf(programsPath)}`}</Lead> : <Lead href={pageLink(business)}>{`Go to ${forText(offer)}`}</Lead>}</ul>
      </div>
    </Panel>
  );
}

const Names = ({ list }: { readonly list: readonly Named[] }) => (
  <>
    {list.map(({ id, name, href }, i) => (
      <span key={id}>
        {i > 0 ? ', ' : ''}
        <a className={styles.link} href={href}>
          {name}
        </a>
      </span>
    ))}
  </>
);
/** The companies the bank relies on: what stops where one fails, and what the player must then start again. */
export function Relied({ view, now }: { readonly view: Pick<PartnershipsView, 'relied' | 'businesses'>; readonly now: MonthRef }) {
  const { suppliers } = bankConfig.shocks;
  return (
    <Panel title="Companies the bank relies on" flush>
      <p className={table.note}>
        {`About ${percentText(suppliers.annual)} of these companies fail in a year. The work of one that does stops from the month after for ${String(suppliers.months[0])} to ${termText(suppliers.months[1])}, and another company takes over its agreement on the same terms.`}
      </p>
      <div className={table.scroll}>
        <table className={cx(table.table, table.wrapHead)}>
          <thead>
            <tr>
              <th scope="col">Company</th>
              <th scope="col">Now</th>
              <th scope="col">Stops while it is down</th>
              <th scope="col">Then to be started again</th>
              <th scope="col" className={table.num}>
                A failure costs
              </th>
            </tr>
          </thead>
          <tbody>
            {view.relied.map((row) => {
              const [stops, restarts, waiting] = [row.stops, row.restarts, row.waiting].map((ids) => businessesOf(ids, view.businesses)) as [Named[], Named[], Named[]], runs = reliedText(row);
              return (
                <tr key={row.name}>
                  <th scope="row" className={table.lead}>
                    <div>{nameOf(row.name)}</div>
                    {runs ? <div className={table.under}>{runs}</div> : null}
                  </th>
                  <td className={cx(table.prose, row.back !== null && table.outside)}>{nowText(row, now)}</td>
                  <td className={table.prose}>{stops.length > 0 ? <Names list={stops} /> : 'No business of the bank'}</td>
                  <td className={table.prose}>
                    {restarts.length > 0 ? <Names list={restarts} /> : stops.length > 0 ? 'None: they go on by themselves' : 'None'}
                    {waiting.length > 0 ? (
                      <span className={cx(styles.said, table.outside)}>
                        {row.back === null ? 'Stopped now: ' : 'Stopped until it is back and you start it: '}
                        <Names list={waiting} />
                      </span>
                    ) : null}
                  </td>
                  <td className={table.num}>{row.cost > 0 ? dollars(row.cost) : 'Nothing'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className={table.note}>What a failure costs is paid once, for working round it and moving the work. Where only companies of the group rely on a company, the bank pays nothing.</p>
    </Panel>
  );
}

/** Those with an end first, the soonest at the top. */
const byEnd = (rows: readonly AgreementRow[]) => [...rows].sort((a, b) => (a.until ?? Infinity) - (b.until ?? Infinity) || 0);

function Agreements({ view, asked, now }: { readonly view: PartnershipsView; readonly asked: string | null; readonly now: MonthRef }) {
  const { led, beside, choose, back } = useChosen(asked, () => undefined);
  const rows = byEnd(view.agreements), offer = view.offers.find((one) => one.key === asked), row = offer ? undefined : (rows.find((one) => one.key === asked) ?? rows[0]);
  const shown = offer ?? row ?? view.offers[0], first = row === undefined && offer === undefined ? view.offers[0] : offer;
  const business = shown?.business ?? null;
  useFromTop(beside, shown?.key ?? null);
  // A proposal taken back here takes its agreement with it: what says so stands where that was, until another is chosen.
  const [taken, setTaken] = useState<{ readonly period: number; readonly business: number; readonly text: string } | null>(null);
  const gone = taken?.period === now.period && !view.agreements.some((one) => one.business === taken.business) ? taken.text : null;
  const pick = (id: string) => {
    setTaken(null);
    choose(partnershipsPath, { with: id }, id);
  };
  return (
    <div className={styles.beside}>
      <div className={styles.column}>
        {view.offers.length > 0 ? (
          <Panel title="Offers waiting for an answer" flush>
            <div className={table.scroll}>
              <table className={cx(table.table, table.wrapHead, styles.catalog, styles.partners)}>
                <thead>
                  <tr>
                    <th scope="col" className={styles.name}>
                      Company
                    </th>
                    <th scope="col">Answer by</th>
                    <th scope="col">Your answer</th>
                  </tr>
                </thead>
                <tbody>
                  {view.offers.map((one) => (
                    <Row key={one.key} id={one.key} name={nameOf(one.company)} under={`${subjectOf(one) ?? ''}, for ${forText(one).replace(/^Lending t/, 'lending t')}`} chosen={shown?.key === one.key} asked={led === one.key} onChoose={pick}>
                      <td className={table.prose}>{untilShort(one, now)}</td>
                      <td className={table.prose}>{answeredText(one)}</td>
                    </Row>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        ) : null}
        <Panel title="Agreements" flush>
          {rows.length === 0 ? (
            <p className={table.note}>
              The bank has no agreement of this kind yet. One is signed as a business is started with an outside company, or with one it relies on.{' '}
              <a className={styles.link} href={`#${catalogPath}`}>
                See the lines of business it could enter
              </a>
            </p>
          ) : (
            <div className={table.scroll}>
              <table className={cx(table.table, table.wrapHead, styles.catalog, styles.partners)}>
                <thead>
                  <tr>
                    <th scope="col" className={styles.name}>
                      Company
                    </th>
                    <th scope="col">Runs until</th>
                    <th scope="col" className={table.num}>
                      Earned last month
                    </th>
                    <th scope="col" className={table.num}>
                      Earned in 12 months
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((one) => (
                    <Row key={one.key} id={one.key} name={companiesOf(one)} under={`${kindOf(one).name}, ${forText(one).replace(/^Lending t/, 'lending t')}`} chosen={shown?.key === one.key} asked={led === one.key} onChoose={pick}>
                      <td className={table.prose}>
                        {untilShort(one, now)}
                        <span className={cx(styles.said, wrong(one) ? table.outside : styles.unstated)}>{standsShort(one, now)}</span>
                      </td>
                      <td className={table.num}>{earnedShort(one, 'last')}</td>
                      <td className={table.num}>{earnedShort(one, 'year')}</td>
                    </Row>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>
      {/* Choosing a row moves the reader here; "Back to the list" returns to it. */}
      <div className={cx(styles.chosen, styles.column)} ref={beside} tabIndex={-1}>
        {gone === null ? null : (
          <Withdrawn text={gone}>
            <p>Its agreement went with the proposal.</p>
          </Withdrawn>
        )}
        {row ? <AgreementDetail key={row.key} row={row} now={now} onBack={() => back(row.key)} /> : first ? <OfferDetail key={first.key} offer={first} now={now} onBack={() => back(first.key)} /> : null}
        {business === null ? null : <SignedOrders key={business} business={business} onWithdrawn={(text) => setTaken({ period: now.period, business, text })} />}
      </div>
    </div>
  );
}

export function PartnershipsScreen() {
  const view = useView((engine) => engine.partnerships(), []);
  const now = useGame((s) => s.shell)?.month;
  const asked = useAsked('with');
  return (
    <div className={styles.page}>
      <p className={table.muted}>Every agreement the bank and its companies have with an outside company: who it is, what share it takes, how long it runs, what it earned, and what follows when it ends or the company fails.</p>
      {view && now ? (
        <>
          <Agreements view={view} asked={asked} now={now} />
          <Relied view={view} now={now} />
        </>
      ) : (
        <p role="status">Reading the agreements.</p>
      )}
    </div>
  );
}
