/** Corporate > Structure: the companies of the group with what each has and owes, what holds the group's money back, what the holding company owes past its date and how it is paid, and the money orders of a month in one (Stage 35, F1b). */
import { groupMoneyUi, guidanceConfig } from '@denovo/config';
import type { GroupCompany, GroupMoney, MoneyAct, MonthRef, OwnerWay } from '@denovo/sim';
import { Panel, Select, TextField, cx } from '@denovo/ui';
import { useRouterState } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import { SignedOrders } from '../../components/SignedOrders';
import { TableScroll } from '../../components/TableScroll';
import { about, actName, barTexts, batchOf, exactly, lostTexts, NOTHING, owedTexts, owesText, ownerName, ownerOwes, roomTexts, shortText, signedTexts, spareTexts, sumOf, waitTexts, wayName, wayTexts, type Drafted } from '../../group-words';
import { useGame } from '../../state/game';
import { useAsk, useKept } from '../../state/use-ask';
import { useView } from '../../state/use-view';
import { SignOrder } from '../businesses/Orders';
import { useSaid } from '../businesses/use-said';
import { companyName, pageLink, stageOf, type Business, type BusinessesView } from '../businesses/words';
import table from '../decision-table.module.css';
import { Await, css } from './display';
import { Ticket } from './Ticket';
import type { Org } from './Workspace';

const words = groupMoneyUi;
const NONE = 'none';

/** The bank, its holding company and every company of theirs, in one table: the drawing above it in figures. */
export function Companies({ org, view, cases }: { readonly org: Org; readonly view: GroupMoney; readonly cases: readonly Business[] }) {
  const { group: say } = words, { books } = org, own = view.companies.filter((one) => !one.desk);
  const sum = (value: number | null) => (value === null ? say.early : about(value));
  return (
    <Panel title={say.title} flush>
      <TableScroll label={`${say.title}, sideways`}>
        <table className={cx(table.table, table.wrapHead)} aria-label={say.title}>
          <thead>
            <tr>
              <th scope="col">Company</th>
              <th scope="col">Owner</th>
              <th scope="col">Stage</th>
              <th scope="col" className={table.num}>Cash</th>
              <th scope="col" className={table.num}>Capital</th>
              <th scope="col">Owes now</th>
              <th scope="col" className={table.num}>Last month</th>
              <th scope="col" className={table.num}>Last 12 months</th>
            </tr>
          </thead>
          <tbody>
            {org.issuer === 2 && books ? (
              <tr>
                <th scope="row">{say.parent}</th>
                <td>{say.holders}</td>
                <td>Open</td>
                <td className={table.num}>{about(books.parent.cash)}</td>
                <td className={table.num}>{about(books.parent.equity)}</td>
                <td className={cx(table.prose, view.owner && (view.owner.unpaid > 0 || view.owner.missed.length > 0) && table.outside)}>{ownerOwes(view.owner)}</td>
                <td className={table.num}>{about(books.parent.netIncome)}</td>
                <td className={table.num}><a href="#/play/reports/statements">In Reports</a></td>
              </tr>
            ) : null}
            <tr>
              <th scope="row">{org.bankName}</th>
              <td>{org.issuer === 2 ? say.parent : say.holders}</td>
              <td>Open</td>
              <td className={table.num}>{books ? about(books.bank.cash) : <a href="#/play/bank/balance-sheet">{say.bankOwes}</a>}</td>
              <td className={table.num}>{books ? about(books.bank.equity) : ''}</td>
              <td><a href="#/play/bank/balance-sheet">{say.bankOwes}</a></td>
              <td className={table.num}>{books ? about(books.bank.netIncome) : ''}</td>
              <td className={table.num}><a href="#/play/reports/statements">In Reports</a></td>
            </tr>
            {own.map((one) => {
              const found = cases.find((x) => x.id === one.id);
              return (
                <tr key={one.id}>
                  <th scope="row"><a href={pageLink(one.id)}>{companyName(cases, one)}</a></th>
                  <td>{ownerName(one)}</td>
                  <td>{one.formed ? (found ? stageOf(found).name : '') : say.unformed}</td>
                  <td className={table.num}>{one.formed ? about(one.cash) : ''}</td>
                  <td className={table.num}>{one.formed ? about(one.equity) : ''}</td>
                  <td className={cx(table.prose, one.bills > 0 && table.outside)}>{one.formed ? owesText(one) : ''}</td>
                  <td className={table.num}>{one.formed ? sum(one.last) : ''}</td>
                  <td className={table.num}>{one.formed ? sum(one.year) : ''}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </TableScroll>
      <p className={table.note}>{own.length === 0 ? say.none : say.says}</p>
    </Panel>
  );
}

/** What holds money back between the owners and their companies, what waits for it, and a standing the group has lost. Nothing where nothing does. */
export function HeldBack({ org, view, needing, now }: { readonly org: Org; readonly view: GroupMoney; readonly needing: readonly string[]; readonly now: MonthRef }) {
  const bars = barTexts(view), waits = waitTexts(view), lost = lostTexts(org, needing, now);
  if (bars.length + waits.length + lost.length === 0) return null;
  return (
    <Panel title={words.standing.title}>
      <div className={table.stack}>
        {bars.length > 0 ? (
          <>
            <p>{words.standing.says}</p>
            <ul className={table.plainText}>{bars.map((says) => <li key={says} className={table.outside}>{says}</li>)}</ul>
          </>
        ) : null}
        {[...waits, ...lost].map((says) => <p key={says}>{says}</p>)}
      </div>
    </Panel>
  );
}

const keyOf = ({ way, id }: OwnerWay) => `${way}.${String(id)}`;
/** The debts of the holding company past their date, and the orders that bring it the cash that pays them. */
export function Owed({ view, active, now, reset }: { readonly view: GroupMoney; readonly active: boolean; readonly now: MonthRef; readonly reset: () => void }) {
  const { owner } = view, { owed: say } = words, [picked, pick] = useState<string>(NONE), { line, say: sayDone } = useSaid(now, false), revision = useGame((s) => s.revision);
  // An order once taken, the choice begins anew.
  useEffect(() => { pick(NONE); }, [revision]);
  if (!owner) return null;
  const chosen = owner.ways.find((way) => keyOf(way) === picked && way.patch !== null), open = owner.ways.filter((way) => way.patch !== null);
  return (
    <>
      <Panel title={say.title}>
        <div className={table.stack}>
          {line}
          {owedTexts(owner, now).map((says) => <p key={says}>{says}</p>)}
          {signedTexts(owner, view.companies, now).map((says) => <p key={says}>{says}</p>)}
          {owner.ways.length === 0 ? null : (
            <ul className={table.plainText} aria-label={say.choose}>
              {owner.ways.map((way) => (
                <li key={keyOf(way)}><strong>{`${wayName(way, view.companies)}.`}</strong> {wayTexts(way, owner.followed, now, owner.signed.length > 0).join(' ')}</li>
              ))}
            </ul>
          )}
          {owner.ways.length > 0 && open.length === 0 ? <p>{say.none}</p> : null}
          {active && open.length > 0 ? (
            <Select aria-label={say.choose} value={picked} onValueChange={pick} options={[{ value: NONE, label: 'Choose a way' }, ...open.map((way) => ({ value: keyOf(way), label: wayName(way, view.companies) }))]} />
          ) : null}
          {chosen?.way === 'company' && chosen.id !== null ? (
            <SignOrder order={{ entityOrders: [{ id: chosen.id, action: 'distribute', amount: chosen.amount }] }} sign={say.ways.company.sign} onSigned={() => sayDone(`${wayName(chosen, view.companies)}.`)} />
          ) : null}
        </div>
      </Panel>
      {chosen?.patch && chosen.way !== 'company' ? (
        <Ticket title={wayName(chosen, view.companies)} topic={chosen.way === 'stock' ? 'Issue' : 'Dividend'} reset={reset} patch={chosen.patch}
          terms={chosen.way === 'stock' ? { Shares: (chosen.shares ?? 0).toLocaleString('en-US'), 'Price of each': exactly(chosen.amount / (chosen.shares ?? 1)), 'Before fees': about(chosen.amount) } : { From: 'The bank', To: 'The holding company', Amount: exactly(chosen.amount) }} />
      ) : null}
    </>
  );
}

function Row({ company, name, draft, put, asked }: { readonly company: GroupCompany; readonly name: string; readonly draft: Drafted; readonly put: (draft: Drafted) => void; readonly asked: boolean }) {
  const { money: say } = words, texts = roomTexts(company), open = texts.filter((one) => one.open), { text, wrong } = sumOf(company, draft), exact = draft.act ? company.orders[draft.act]?.exact : false, row = useRef<HTMLTableCellElement>(null);
  useEffect(() => { if (asked) row.current?.focus(); }, [asked]);
  return (
    <tr>
      <th scope="row" ref={row} tabIndex={-1} className={table.lead}>
        <a href={pageLink(company.id)}>{name}</a>
      </th>
      <td className={table.prose}>{shortText(company) ? <div>{shortText(company)}</div> : null}{texts.map(({ act, says, open: may }) => <div key={act} className={may ? undefined : table.under}>{says}</div>)}</td>
      <td>
        {open.length > 0 ? (
          <Select aria-label={say.label.replace('{business}', name)} value={draft.act ?? NONE} onValueChange={(act) => put({ act: act === NONE ? null : (act as MoneyAct), typed: null })} options={[{ value: NONE, label: say.acts.none }, ...open.map(({ act }) => ({ value: act, label: actName(act, company) }))]} />
        ) : null}
      </td>
      <td className={cx(table.num, table.figure)}>
        {draft.act === null ? null : exact ? text : <TextField numeric inputMode="decimal" prefix="$" className={table.bulkInput} aria-label={say.sum.replace('{business}', name)} aria-invalid={wrong !== null ? true : undefined} value={text} onChange={(event) => put({ ...draft, typed: event.target.value })} />}
        {wrong ? <div className={cx(table.under, table.outside)} role="alert">{wrong}</div> : null}
      </td>
    </tr>
  );
}

/** Every business that can be given money or give any, in one form: the orders of a month are one batch. */
export function MoneyForm({ view, cases, active, now }: { readonly view: GroupMoney; readonly cases: readonly Business[]; readonly active: boolean; readonly now: MonthRef }) {
  const { money: say } = words, [drafts, setDrafts] = useState<ReadonlyMap<number, Drafted>>(new Map()), asked = useRouterState({ select: (s) => (s.location.search as Readonly<Record<string, unknown>>)['with'] }), signed = view.signed.length > 0, { line, say: sayDone } = useSaid(now, signed), { orders, over } = batchOf(view, drafts), topic = guidanceConfig.controls['groupMoney'];
  return (
    <Panel title={say.title} flush>
      <div className={table.noteBlock}>
        {line}
        <p>{say.says}</p>
        <p>{say.aside}</p>
        {view.companies.length === 0 ? <p>{say.none}</p> : spareTexts(view).map((says) => <p key={says} className={table.muted}>{says}</p>)}
      </div>
      {signed ? (
        <div className={table.noteBlock}><p>{say.signed}</p></div>
      ) : view.companies.length === 0 ? null : (
        <TableScroll plain label={`${say.title}, sideways`}>
          <table className={cx(table.table, table.wrapHead)} aria-label={say.title}>
            <thead>
              <tr>
                <th scope="col">{say.column.business}</th>
                <th scope="col">{say.column.now}</th>
                <th scope="col">{say.column.order}</th>
                <th scope="col" className={table.num}>{say.column.amount}</th>
              </tr>
            </thead>
            <tbody>
              {view.companies.map((company) => (
                <Row key={company.id} company={company} name={companyName(cases, company)} asked={String(asked) === String(company.id)} draft={active ? (drafts.get(company.id) ?? NOTHING) : NOTHING} put={(draft) => setDrafts((all) => new Map(all).set(company.id, draft))} />
              ))}
            </tbody>
          </table>
        </TableScroll>
      )}
      {signed || !active ? null : (
        <div className={table.noteBlock}>
          {over.map((says) => <p key={says} role="alert" className={table.outside}>{says}</p>)}
          {topic ? <><p className={table.muted}>{`${topic.what} What it affects: ${topic.affects.map((one) => one.replace(/^./, (first) => first.toLowerCase())).join(', ')}.`}</p><p className={table.muted}>{`${topic.risks} ${topic.peers}`}</p></> : null}
          {view.companies.some((one) => Object.values(one.orders).some((room) => room.most > 0)) ? <SignOrder order={orders ? { entityOrders: [...orders] } : null} sign={say.sign} onSigned={() => { setDrafts(new Map()); sayDone('The orders for the group’s money.'); }} /> : null}
        </div>
      )}
    </Panel>
  );
}

/** Who owns whom, drawn: the table under it says the same with the figures. */
export function Chart({ org }: { readonly org: Org }) {
  const cases = useView((engine) => engine.businesses(), []), { group: say } = words;
  const formed = (cases?.cases ?? []).filter((one) => one.entity && !(one.standing.finished && one.entity.cash === 0)), under = (owner: number) => formed.filter((one) => one.entity?.owner === owner);
  const list = (all: readonly Business[]) => all.map((one) => <li key={one.id}>{companyName(cases?.cases ?? [], { id: one.id, line: one.terms.line })}</li>), bank = <li>{org.bankName}{under(1).length > 0 ? <ul>{list(under(1))}</ul> : null}</li>;
  return (
    <ul className={cx(table.plainText, css.tree)} aria-label="Who owns whom">
      <li>
        {say.holders}
        <ul>{org.issuer === 2 ? <li>{say.parent}<ul>{bank}{list(under(2))}</ul></li> : bank}</ul>
      </li>
    </ul>
  );
}

const STANDING = 'fhc_sub';
export function Group({ org, active, reset }: { readonly org: Org; readonly active: boolean; readonly reset: () => void }) {
  const money = useKept(useAsk((engine) => engine.groupMoney(), 'groupMoney', 0)), businesses: BusinessesView | null = useView((engine) => engine.businesses(), []), now = useGame((s) => s.shell)?.month;
  if (!businesses || !now) return null;
  const needing = businesses.cases.filter((one) => ['effective', 'suspended'].includes(one.status) && businesses.profiles.find((p) => p.id === one.terms.line)?.entity === STANDING).map((one) => one.terms.line);
  return (
    <Await answer={money}>
      {(view) => (
        <>
          <Companies org={org} view={view} cases={businesses.cases} />
          <HeldBack org={org} view={view} needing={needing} now={now} />
          <Owed view={view} active={active} now={now} reset={reset} />
          <SignedOrders only="entityOrders" />
          <MoneyForm view={view} cases={businesses.cases} active={active} now={now} />
        </>
      )}
    </Await>
  );
}
