/** The desks that lend against collateral (12_business_lines.md §4.3; Stage 35, E5): fund finance, asset-based lending and mortgage warehouse, in one shape. Each borrower's line with what stands behind it, the orders of the month for all of them at once, the desk's limits and its figures. */
import { companiesLike, companyKey, filesUi } from '@denovo/config';
import type { FileAct, FileRow, FilesView, MonthRef } from '@denovo/sim';
import { Button, Field, Figure, Figures, Panel, Select, cx } from '@denovo/ui';
import { Fragment, useState } from 'react';
import { NOTED } from '../../../components/noted';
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
import { useMonthAhead } from '../MonthOrder';
import { SignOrder } from '../Orders';
import { nameOf } from '../partnership-words';
import { useFamily } from '../use-family';
import { actName, actsOpen, behindText, fileName, filesCosts, filesIncome, filesOrder, filesRows, fileStands, planText, setAll, withOrder, type Draft } from './files-words';
import { short } from './rows';

const words = filesUi, { orders: named, topics, none } = words;
const NOTHING = 'nothing', LINES = { ndfi: 'fund_finance', abl: 'abl', warehouse: 'warehouse_lending' } as const;

/** One order for each borrower that has one open, all signed together; with what the coming month would make of the renewals among them. */
function FilesForm({ view, onAct, onSigned }: { readonly view: FilesView; readonly onAct: (act: FileAct) => void; readonly onSigned: () => void }) {
  const [draft, setDraft] = useState<Draft>({}), { id, pool, policy } = view, files = view.files.filter((f) => f.acts.length > 0);
  const order = filesOrder(id, pool, policy, draft, files) as UndatedOrders | null, ahead = useMonthAhead(id, order).value, renewals = Object.values(draft).filter((act) => act === 'renew').length;
  const renewed = order && ahead?.why === null ? ahead.month?.service?.[pool]?.renewed : undefined, refused = renewed === undefined ? 0 : renewals - renewed;
  return (
    <>
      <div className={styles.terms}>
        {actsOpen(files).map((act) => (
          <Button key={act} variant="secondary" onClick={() => { setDraft((was) => setAll(was, files, act)); onAct(act); }}>
            {words.acts[act].all}
          </Button>
        ))}
      </div>
      <div className={styles.family}>
        <TableScroll label="Orders by borrower">
          <table className={cx(table.table, table.wrapHead)}>
            <thead>
              <tr>
                <th scope="col">Borrower</th>
                <th scope="col" className={table.num}>
                  Drawn
                </th>
                <th scope="col">What is ordered</th>
              </tr>
            </thead>
            <tbody>
              {files.map((f) => (
                <tr key={f.id}>
                  <th scope="row">{fileName(f)}</th>
                  <td className={table.num}>{short(f.drawn)}</td>
                  <td>
                    <Select
                      aria-label={`Order for ${fileName(f).replace(/^./, (first) => first.toLowerCase())}`} value={draft[f.id] ?? NOTHING} options={[{ value: NOTHING, label: 'Nothing' }, ...f.acts.map((one) => ({ value: one.act, label: actName(one, f) }))]}
                      onValueChange={(value) => {
                        setDraft((was) => withOrder(was, f.id, value === NOTHING ? null : (value as FileAct)));
                        if (value !== NOTHING) onAct(value as FileAct);
                      }}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
      </div>
      <p role="status">{planText(draft, files)}</p>
      {refused > 0 ? <p className={table.outside}>{none.ahead.replace('{count}', String(refused))}</p> : null}
      <SignOrder order={order} sign={named.files.sign} onSigned={onSigned} />
    </>
  );
}
function HandoverService({ view, onSigned }: { readonly view: FilesView; readonly onSigned: () => void }) {
  const companies = companiesLike(companyKey(`${words.company} 1`)), [to, setTo] = useState(companies[0]?.value ?? '');
  return (
    <>
      <div className={styles.terms}>
        <Field label="Company">{(control) => <Select {...control} value={to} onValueChange={setTo} options={companies} />}</Field>
      </div>
      <SignOrder order={{ service: { lines: [{ id: view.id, policy: view.policy, [view.pool]: { notices: [], successor: { name: to, accepted: true, consent: true } } }] } } as UndatedOrders} sign={named.handover.sign} onSigned={onSigned} />
    </>
  );
}
export function FilesOrders({ business, now }: FamilyProps) {
  const { id } = business, view = useFamily('files', id), signed = useView((engine) => engine.signedOrders(), []), [act, setAct] = useState<FileAct | null>(null);
  if (!view) return null;
  const orders: DeskOrder[] = [
    { id: 'files', name: named.files.name, says: named.files.says, topic: topics[act ?? 'files'], closed: view.closed ?? (view.files.some((f) => f.acts.length > 0) ? null : view.files.length === 0 ? none.files : none.acts), body: (onSigned) => <FilesForm view={view} onAct={setAct} onSigned={onSigned} /> },
    { id: 'handover', name: named.handover.name, says: named.handover.says, topic: topics.handover, closed: view.handoverClosed, body: (onSigned) => <HandoverService view={view} onSigned={onSigned} /> },
  ];
  return <DeskOrders title="Orders for its borrowers" now={now} signed={Boolean(signed?.some((order) => order.id === id && order.key === 'service'))} orders={orders} />;
}

/** The lines on the books, those with something wrong first and then by the month they end. */
export function Files({ files, now }: { readonly files: readonly FileRow[]; readonly now: MonthRef }) {
  const bad = (f: FileRow) => (f.failed !== null ? 0 : f.late > 0 ? 1 : f.short > 0 ? 2 : 3), sorted = [...files].sort((a, b) => bad(a) - bad(b) || a.expires - b.expires || a.id - b.id);
  return (
    <div className={styles.family}>
      <TableScroll label="Its borrowers">
        <table className={cx(table.table, table.wrapHead)}>
          <thead>
            <tr>
              {['Borrower', 'Where it stands', 'What stands behind it'].map((head) => (
                <th key={head} scope="col">
                  {head}
                </th>
              ))}
              {['Drawn', 'Of its line', 'Its collateral carries', 'Drawn over that', 'Its line ends'].map((head) => (
                <th key={head} scope="col" className={table.num}>
                  {head}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.map((f) => (
              <tr key={f.id}>
                <th scope="row">
                  {fileName(f)}
                  {f.sponsor === null ? null : <span className={styles.what}>{`Of house ${String(f.sponsor)}`}</span>}
                </th>
                <td className={bad(f) < 3 ? table.outside : undefined}>
                  {fileStands(f, now)}
                  {f.claim > 0 ? <span className={styles.what}>{`${short(f.claim)} written off, before what a sale brings`}</span> : null}
                  {f.waiting > 0 ? <span className={styles.what}>{`${short(f.waiting)} that it asked to draw is not paid out yet`}</span> : null}
                </td>
                <td className={table.prose}>{behindText(f, now)}</td>
                <td className={table.num}>{short(f.drawn)}</td>
                <td className={table.num}>{short(f.limit)}</td>
                <td className={table.num}>{short(f.carried)}</td>
                <td className={table.num}>{short(f.short)}</td>
                <td className={table.num}>{monthNameAt(now, f.expires)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableScroll>
    </div>
  );
}
/** What the agreement and the bank's capital allow, and what the desk counts against it. */
export function FilesLimits({ view, now }: { readonly view: Omit<FilesView, 'files'>; readonly now: MonthRef }) {
  const { pool } = view, measured = view.months.length > 0;
  const limit = (kind: 'promisedOne' | 'promisedAll', has: number, most: number) => {
    const one = { kind, line: LINES[pool] };
    return <Figure label={limitName(one)} value={measured ? short(has) : unmeasured}>{measured ? limitText(one, short(most)) : ''}</Figure>;
  };
  return (
    <Panel title="Its agreement and limits">
      <Figures className={NOTED}>
        <Figure label="Largest line" value={short(view.limit)} />
        <Figure label={{ ndfi: 'Lent against investors’ promises', abl: 'Lent against customers’ bills', warehouse: 'Lent against each home loan' }[pool]} value={share(view.advance)} />
        {view.stock === null ? null : <Figure label="Lent against goods" value={share(view.stock)} />}
        {view.winding ? null : <Figure label="Interest on a new line" value={measured ? rate(view.rate) : unmeasured}>{measured ? 'At the price the desk asks now.' : ''}</Figure>}
        {limit('promisedOne', view.largest, view.single)}
        {limit('promisedAll', view.counted, view.aggregate)}
        <Figure label="New lines and renewals" value={view.winding ? 'None' : !view.eligible ? 'Stopped' : view.cause === null ? 'Open' : 'Renewals alone'}>{view.winding ? 'It is winding down.' : view.eligible ? (view.cause ?? '') : view.cause ?? 'What was in the way last month is cleared.'}</Figure>
        <Figure label="It runs until" value={monthNameAt(now, view.expires)}>
          {view.winding ? 'Its lines end by their own dates.' : 'No order makes it longer: see it under Partnerships.'}
        </Figure>
        {view.successor === null ? null : <Figure label="Served by" value={nameOf(view.successor)}>The loans stay with this bank.</Figure>}
      </Figures>
    </Panel>
  );
}
export function FilesPanels({ business, now }: FamilyProps) {
  const view = useFamily('files', business.id), over = business.standing.finished;
  if (!view) return null;
  const { months, files, pool } = view;
  return (
    <>
      {over ? null : <FilesLimits view={view} now={now} />}
      {over ? null : (
        <Panel title="Its borrowers" flush>
          {files.length === 0 ? <p className={table.noteBlock}>{none.files}</p> : <Files files={files} now={now} />}
        </Panel>
      )}
      <FiguresPanel business={business.id} now={now} months={months.map((m) => m.month)} income={months.map(filesIncome)} costs={months.map(filesCosts)} rows={filesRows(months, pool)} over={over} />
      {over ? null : (
        <Panel title="How it works">
          <dl className={cx(styles.facts, styles.agreed)}>
            {words.how[pool].map(({ title, says }) => (
              <Fragment key={title}>
                <dt>{title}</dt>
                <dd>{says}</dd>
              </Fragment>
            ))}
          </dl>
        </Panel>
      )}
    </>
  );
}
