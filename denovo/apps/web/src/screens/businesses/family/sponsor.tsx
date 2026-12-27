/** The sponsor lines and correspondent banking (12_business_lines.md §4.3, §4.4; Stage 35, E3): the outside companies' programs with their accounts, deposits and oversight, and the client banks with what each keeps, places and borrows, each with its orders and its figures. */
import { bidFor, companiesLike, companyKey, declineProgram, partnershipsUi, renewProgram, sponsorUi } from '@denovo/config';
import type { ClientBank, CorrespondentView, MonthRef, SponsoredProgram, SponsorView } from '@denovo/sim';
import { Field, Figure, Figures, formatMoneyFull, Panel, Select, cx } from '@denovo/ui';
import { Fragment, useState } from 'react';
import { NOTED } from '../../../components/noted';
import { NumberField } from '../../../components/NumberField';
import { TableScroll } from '../../../components/TableScroll';
import { monthNameAt, rate, share } from '../../../figures';
import { limitName, limitText, unmeasured } from '../../../risk-lines';
import type { UndatedOrders } from '../../../state/signed';
import { useView } from '../../../state/use-view';
import table from '../../decision-table.module.css';
import styles from '../Businesses.module.css';
import { DeskOrders, type DeskOrder } from '../DeskOrders';
import type { FamilyProps } from '../families';
import { FiguresPanel } from '../FamilyFigures';
import { SignOrder } from '../Orders';
import { ProgramForm } from '../Partnerships';
import { feeText, nameOf, offerText, partnershipsPath, percentText, subjectOf, untilShort } from '../partnership-words';
import { useFamily } from '../use-family';
import { dollars } from '../words';
import { count, short } from './rows';
import { bankCosts, bankIncome, bankName, bankRows, bankStands, partnerOf, programName, bringsOf, programStands, readSearch, sponsorCosts, sponsorIncome, sponsorRows } from './sponsor-words';

const words = sponsorUi, { orders: named, topics, none } = words;
const partners = `#${partnershipsPath}`, compliancePath = '#/play/risk/compliance';

/** Gives an order for one program of those it is open for, and to a company where one is named. */
function OneProgram({ programs, companies, order, sign, says, onSigned }: {
  readonly programs: readonly SponsoredProgram[]; readonly companies?: ReturnType<typeof companiesLike>; readonly order: (program: SponsoredProgram, company: string) => UndatedOrders; readonly sign: string; readonly says?: (program: SponsoredProgram) => string; readonly onSigned: () => void;
}) {
  const [chosen, setChosen] = useState(String(programs[0]?.id)), [to, setTo] = useState(companies?.[0]?.value ?? ''), program = programs.find((one) => String(one.id) === chosen) ?? programs[0];
  if (!program) return null;
  return (
    <div className={table.stack}>
      <div className={styles.terms}>
        {programs.length > 1 ? <Field label="Program">{(control) => <Select {...control} value={String(program.id)} onValueChange={setChosen} options={programs.map((one) => ({ value: String(one.id), label: programName(one) }))} />}</Field> : <p>{`${programName(program)}.`}</p>}
        {companies ? <Field label="Company">{(control) => <Select {...control} value={to} onValueChange={setTo} options={companies} />}</Field> : null}
      </div>
      {says ? <p>{says(program)}</p> : null}
      <SignOrder order={order(program, to)} sign={sign} onSigned={onSigned} />
    </div>
  );
}
function SearchForm({ view, order, onSigned }: { readonly view: SponsorView; readonly order: (cents: number) => UndatedOrders; readonly onSigned: () => void }) {
  const [typed, setTyped] = useState((view.search / 100).toLocaleString('en-US')), { cents, problem } = readSearch(typed);
  return (
    <>
      <div className={styles.terms}>
        <NumberField label="Spent a month" prefix="$" value={typed} onChange={setTyped} hint={words.searchHint.replace('{amount}', formatMoneyFull(words.searchMost / 100, { cents: false }))} error={problem} />
      </div>
      <SignOrder order={problem || cents === view.search ? null : order(cents)} sign={named.search.sign} onSigned={onSigned} />
    </>
  );
}

export function SponsorOrders({ business, now }: FamilyProps) {
  const { id } = business, view = useFamily('sponsor', id), signed = useView((engine) => engine.signedOrders(), []), agreements = useView((engine) => engine.partnerships(), []);
  if (!view || !agreements) return null;
  const { programs, policy, closed } = view, line = (order: object): UndatedOrders => ({ service: { lines: [{ id, policy, ...order }] } });
  const offer = agreements.offers.find((one) => one.business === id && one.kind === 'program'), asks = offer?.program ?? null;
  const ending = agreements.agreements.find((row) => row.business === id && row.kind === 'program' && row.until === now.period)?.renewal, next = Math.min(...programs.filter((p) => !p.leaving && p.end > now.period).map((p) => p.end));
  const open = (bar: 'checkClosed' | 'endClosed' | 'handoverClosed') => programs.filter((p) => p[bar] === null), bar = (key: 'checkClosed' | 'endClosed' | 'handoverClosed') => (open(key).length > 0 ? null : (closed ?? programs[0]?.[key] ?? none.programs));
  const says = (key: 'bid' | 'decline') => [named[key].says, ...(offer ? [`${nameOf(offer.company)} asks, and waits until ${untilShort(offer, now)}.`] : [])].join(' ');
  const unanswered = closed ?? (asks ? (offer?.why ?? null) : view.winding ? 'It is winding down and answers no new program.' : none.offer);
  const orders: DeskOrder[] = [
    { id: 'bid', name: named.bid.name, says: says('bid'), topic: words.answers.bid, closed: unanswered, body: (onSigned) => offer && asks ? (
      <>
        <p>{offerText(offer).join(' ')}</p>
        <p>{words.linked}</p>
        {offer.doubt ? <p className={table.outside}>{partnershipsUi.offer.doubts[offer.doubt]}</p> : null}
        <ProgramForm proposal={asks} draw={bidFor} sign={named.bid.sign} onSigned={onSigned} />
      </>
    ) : null },
    { id: 'decline', name: named.decline.name, says: says('decline'), topic: words.answers.decline, closed: unanswered, body: (onSigned) => (asks ? <SignOrder order={declineProgram(asks.order)} sign={named.decline.sign} onSigned={onSigned} /> : null) },
    { id: 'renew', name: named.renew.name, says: named.renew.says, topic: words.answers.renew, closed: closed ?? (ending?.program ? ending.why : Number.isFinite(next) && !view.winding ? none.ends.replace('{month}', monthNameAt(now, next)) : none.endsNever), body: (onSigned) => (ending?.program ? <ProgramForm proposal={ending.program} draw={renewProgram} sign={named.renew.sign} onSigned={onSigned} /> : null) },
    { id: 'check', name: named.check.name, says: named.check.says, topic: topics.check, closed: bar('checkClosed'), body: (onSigned) => (
      <OneProgram programs={open('checkClosed')} sign={named.check.sign} onSigned={onSigned} says={(p) => `The bank counts ${count(p.registered)} ${p.registered === 1 ? 'account' : 'accounts'} with ${formatMoneyFull(p.balance / 100)} in them. ${words.linked}`}
        order={(p) => line({ program: { action: 'verify', id: p.id, statement: p.balance, owners: p.registered, linked: p.linked ?? 0, independent: true } })} />
    ) },
    { id: 'search', name: named.search.name, says: named.search.says, topic: topics.search, closed: view.searchClosed, body: (onSigned) => <SearchForm view={view} order={(digital) => line({ digital })} onSigned={onSigned} /> },
    { id: 'end', name: named.end.name, says: named.end.says, topic: topics.end, closed: bar('endClosed'), body: (onSigned) => <OneProgram programs={open('endClosed')} sign={named.end.sign} onSigned={onSigned} says={(p) => `${short(p.balance)} of deposits would leave with it.`} order={(p) => line({ program: { action: 'terminate', id: p.id } })} /> },
    { id: 'handover', name: named.handover.name, says: named.handover.says, topic: topics.handover, closed: bar('handoverClosed'), body: (onSigned) => (
      <OneProgram programs={open('handoverClosed')} companies={companiesLike(companyKey(`${words.companies.program} 1`))} sign={named.handover.sign} onSigned={onSigned} says={(p) => `${short(p.balance)} of deposits would leave in the month.`} order={(p, successor) => line({ program: { action: 'transfer', id: p.id, successor, consent: true } })} />
    ) },
  ];
  return <DeskOrders title="Orders for its programs" now={now} signed={Boolean(signed?.some((order) => order.id === id && order.key === 'service'))} orders={orders} />;
}

const How = ({ points }: { readonly points: (typeof words.how)['programs'] }) => (
  <Panel title="How it works">
    <dl className={cx(styles.facts, styles.agreed)}>
      {points.map(({ title, says }) => (
        <Fragment key={title}>
          <dt>{title}</dt>
          <dd>{says}</dd>
        </Fragment>
      ))}
    </dl>
  </Panel>
);

/** The programs the bank carries, one line to each. */
export function Programs({ view, now }: { readonly view: Pick<SponsorView, 'id' | 'programs'>; readonly now: MonthRef }) {
  const { id, programs } = view, all = programs.reduce((sum, p) => sum + p.balance, 0);
  if (programs.length === 0) return <p>{none.programs}</p>;
  return (
    <div className={styles.family}>
      <TableScroll label="Its programs">
        <table className={cx(table.table, table.wrapHead)}>
          <thead>
            <tr>
              {['Program', 'Where it stands'].map((head) => (
                <th key={head} scope="col">
                  {head}
                </th>
              ))}
              {['Accounts', 'Deposits', 'Of its deposits', 'Not insured', 'Fee a month', 'The company’s part', 'Runs until'].map((head) => (
                <th key={head} scope="col" className={table.num}>
                  {head}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {programs.map((p) => (
              <tr key={p.id}>
                <th scope="row">
                  <a className={styles.link} href={`${partners}?with=p${String(id)}.${String(p.id)}`}>
                    {partnerOf(p)}
                  </a>
                  <span className={styles.what}>{`${bringsOf(p)}${p.brokered ? '. Counted as brokered' : ''}`}</span>
                </th>
                <td className={p.held || p.failed ? table.outside : undefined}>{programStands(p, now)}</td>
                <td className={table.num}>{count(p.registered)}</td>
                <td className={table.num}>{short(p.balance)}</td>
                <td className={table.num}>{all > 0 ? share(p.balance / all) : 'None'}</td>
                <td className={table.num}>{short(p.uninsured)}</td>
                <td className={table.num}>{feeText(p.fee)}</td>
                <td className={table.num}>{percentText(p.share)}</td>
                <td className={table.num}>{monthNameAt(now, p.end)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableScroll>
    </div>
  );
}

export function SponsorPanels({ business, now }: FamilyProps) {
  const view = useFamily('sponsor', business.id), offers = useView((engine) => engine.partnerships(), [])?.offers, over = business.standing.finished;
  if (!view) return null;
  const { months, controls } = view, offer = offers?.find((one) => one.business === business.id && one.kind === 'program'), weak = Math.min(controls.bsaAml, controls.thirdParty) < controls.least;
  return (
    <>
      {over ? null : (
        <Panel title="Its programs" flush>
          <div className={table.noteBlock}>
            {offer ? <p>{`${nameOf(offer.company)} asks the bank to carry its program: ${(subjectOf(offer) ?? '').toLowerCase()}. It waits for an answer until ${untilShort(offer, now)}.`}</p> : null}
            {view.programs.length === 0 ? <p>{none.programs}</p> : null}
          </div>
          {view.programs.length > 0 ? <Programs view={view} now={now} /> : null}
        </Panel>
      )}
      {over ? null : (
        <Panel title="Its limits and oversight">
          <Figures className={NOTED}>
            <Figure label="Programs at once" value={`${String(view.programs.length)} of ${String(view.maximum)}`}>
              The most its agreement allows.
            </Figure>
            <Figure label="BSA/AML program" value={share(controls.bsaAml)}>
              Of what the bank’s size calls for.
            </Figure>
            <Figure label="Third-party risk program" value={share(controls.thirdParty)}>
              Of what the bank’s size calls for.
            </Figure>
            <Figure label="The least it needs of each" value={share(controls.least)}>
              {weak ? 'It takes nobody new until both are there.' : 'Under it the business takes nobody new.'}
            </Figure>
            <Figure label="Spent to find customers online" value={`${dollars(view.search)} a month`}>
              {`${dollars(view.searched)} in the last month.`}
            </Figure>
            <Figure label="Who runs the accounts" value={view.processor === null ? 'The bank itself' : nameOf(view.processor)}>
              {view.processor === null ? '' : `The bank keeps ${share(view.bankShare)} of what the programs’ companies leave.`}
            </Figure>
          </Figures>
          <p>
            The bank runs these two for all its business, and answers through them for its outside companies.{' '}
            <a className={styles.link} href={compliancePath}>
              Go to Compliance programs
            </a>
          </p>
        </Panel>
      )}
      <FiguresPanel business={business.id} now={now} months={months.map((m) => m.month)} income={months.map(sponsorIncome)} costs={months.map(sponsorCosts)} rows={sponsorRows(months, view.hsa, view.processor !== null, view.deposits)} over={over} />
      {over ? null : <How points={words.how[view.hsa ? 'health' : 'programs']} />}
    </>
  );
}

function HandBanks({ order, onSigned }: { readonly order: (name: string) => UndatedOrders; readonly onSigned: () => void }) {
  const companies = companiesLike(companyKey(`${words.companies.correspondent} 1`)), [to, setTo] = useState(companies[0]?.value ?? '');
  return (
    <>
      <div className={styles.terms}>
        <Field label="Company">{(control) => <Select {...control} value={to} onValueChange={setTo} options={companies} />}</Field>
      </div>
      <SignOrder order={order(to)} sign={named.handoverBanks.sign} onSigned={onSigned} />
    </>
  );
}
export function CorrespondentOrders({ business, now }: FamilyProps) {
  const { id } = business, view = useFamily('correspondent', id), signed = useView((engine) => engine.signedOrders(), []);
  if (!view) return null;
  const { policy, discharges } = view, banks = (order: object): UndatedOrders => ({ service: { lines: [{ id, policy, interbank: { notices: [], recall: false, ...order } }] } });
  const orders: DeskOrder[] = [
    { id: 'recall', name: named.recall.name, says: named.recall.says, topic: topics.recall, closed: view.recallClosed, body: (onSigned) => <SignOrder order={banks({ recall: true })} sign={named.recall.sign} onSigned={onSigned} /> },
    { id: 'discharge', name: named.discharge.name, says: named.discharge.says, topic: topics.discharge, closed: view.dischargeClosed, body: (onSigned) => (
      <>
        <ul className={table.plainText}>
          {discharges.map((one) => (
            <li key={one.id}>{`${bankName(one)} failed in ${monthNameAt(now, one.failed)} with ${formatMoneyFull(one.waiting / 100)} still to be paid.`}</li>
          ))}
        </ul>
        <SignOrder order={banks({ notices: discharges.map((one) => ({ id: one.id, status: 'discharge', chargedMonth: one.failed, verified: true })) })} sign={named.discharge.sign} onSigned={onSigned} />
      </>
    ) },
    { id: 'handover', name: named.handoverBanks.name, says: named.handoverBanks.says, topic: topics.handoverBanks, closed: view.handoverClosed, body: (onSigned) => <HandBanks order={(name) => banks({ successor: { name, accepted: true } })} onSigned={onSigned} /> },
  ];
  return <DeskOrders title="Orders for its client banks" now={now} signed={Boolean(signed?.some((order) => order.id === id && order.key === 'service'))} orders={orders} />;
}

export function ClientBanks({ banks, now }: { readonly banks: readonly ClientBank[]; readonly now: MonthRef }) {
  return (
    <div className={styles.family}>
      <TableScroll label="Its client banks">
        <table className={cx(table.table, table.wrapHead)}>
          <thead>
            <tr>
              {['Client bank', 'Where it stands'].map((head) => (
                <th key={head} scope="col">
                  {head}
                </th>
              ))}
              {['It keeps here', 'Placed with it', 'It has borrowed', 'It may borrow', 'Its line ends'].map((head) => (
                <th key={head} scope="col" className={table.num}>
                  {head}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {banks.map((bank) => (
              <tr key={bank.id}>
                <th scope="row">{bankName(bank)}</th>
                <td className={cx(table.prose, bank.failed !== null || bank.stage === 'late' ? table.outside : undefined)}>{bankStands(bank, now)}</td>
                <td className={table.num}>{short(bank.theirs)}</td>
                <td className={table.num}>{short(bank.ours)}</td>
                <td className={table.num}>{short(bank.lent)}</td>
                <td className={table.num}>{short(bank.limit)}</td>
                <td className={table.num}>{bank.expires === null ? 'No line' : monthNameAt(now, bank.expires)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableScroll>
    </div>
  );
}
/** What the bank may have at risk with client banks, and what it has. */
export function BankLimits({ view, now }: { readonly view: Pick<CorrespondentView, 'limit' | 'placement' | 'expires' | 'single' | 'aggregate' | 'largest' | 'exposed' | 'rates' | 'recalled' | 'months'>; readonly now: MonthRef }) {
  const { rates } = view, measured = view.months.length > 0;
  const limit = (kind: 'clientOne' | 'clientAll', has: number, most: number) => {
    const one = { kind, line: '' };
    return <Figure label={limitName(one)} value={measured ? short(has) : unmeasured}>{measured ? limitText(one, short(most)) : ''}</Figure>;
  };
  return (
    <Panel title="Its agreement and limits">
      <Figures className={NOTED}>
        <Figure label="Lent to each bank" value={`Up to ${short(view.limit)}`} />
        <Figure label="Placed with each bank" value={`Up to ${short(view.placement)}`}>{view.recalled > 0 ? `${short(view.recalled)} is called back and not returned yet.` : ''}</Figure>
        {limit('clientOne', view.largest, view.single)}
        {limit('clientAll', view.exposed, view.aggregate)}
        {rates ? <Figure label="Paid on what they keep here" value={rate(rates.paid)} /> : null}
        {rates ? <Figure label="Earned on loans to them" value={rate(rates.lent)} /> : null}
        {rates ? <Figure label="Earned on what is placed" value={rate(rates.placed)} /> : null}
        <Figure label="It runs until" value={monthNameAt(now, view.expires)}>
          No order makes it longer: see it under Partnerships.
        </Figure>
      </Figures>
    </Panel>
  );
}

export function CorrespondentPanels({ business, now }: FamilyProps) {
  const view = useFamily('correspondent', business.id), over = business.standing.finished;
  if (!view) return null;
  const { months, banks } = view;
  return (
    <>
      {over ? null : <BankLimits view={view} now={now} />}
      {over ? null : (
        <Panel title="Its client banks" flush>
          {banks.length === 0 ? <p className={table.noteBlock}>It serves no bank yet.</p> : <ClientBanks banks={banks} now={now} />}
        </Panel>
      )}
      <FiguresPanel business={business.id} now={now} months={months.map((m) => m.month)} income={months.map(bankIncome)} costs={months.map(bankCosts)} rows={bankRows(months)} over={over} />
      {over ? null : <How points={words.how.correspondent} />}
    </>
  );
}
