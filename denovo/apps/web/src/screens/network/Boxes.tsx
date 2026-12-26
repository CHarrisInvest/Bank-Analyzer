/** Network > Safe boxes (12_business_lines.md §4.1; Stage 35, E1): the boxes each full branch rents out, how many are let and what they leave, and the order that sets one branch's. */
import { treasuryUi, type ControlMode } from '@denovo/config';
import type { BoxOffice, MonthRef } from '@denovo/sim';
import { Field, Panel, Select, cx } from '@denovo/ui';
import { useMemo, useState } from 'react';
import { DecisionPage } from '../../components/DecisionPage';
import { ModeControl } from '../../components/ModeControl';
import { NumberField } from '../../components/NumberField';
import { SignedOrders } from '../../components/SignedOrders';
import { TableScroll } from '../../components/TableScroll';
import { useGame } from '../../state/game';
import { useSigned } from '../../state/signed';
import { useDecision, useDraft } from '../../state/use-decision';
import { useView } from '../../state/use-view';
import { boxesText, count, draftBoxes, letInTime, short, type BoxDraft } from '../businesses/family/treasury-words';
import table from '../decision-table.module.css';

const words = treasuryUi.boxes;
const EMPTY: BoxDraft = {};

export function BoxTable({ rows, names, now }: { readonly rows: readonly BoxOffice[]; readonly names: ReadonlyMap<number, string>; readonly now: MonthRef }) {
  return (
    <TableScroll label="Boxes by branch">
      <table className={table.table}>
        <thead>
          <tr>
            <th scope="col">Branch</th>
            <th scope="col">Boxes</th>
            <th scope="col" className={table.num}>
              Rent charged
            </th>
            <th scope="col" className={table.num}>
              Rent last month
            </th>
            <th scope="col" className={table.num}>
              Its costs
            </th>
            <th scope="col" className={table.num}>
              Left in 12 months
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const last = row.months.at(-1);
            return (
              <tr key={row.office}>
                <th scope="row" className={table.wrap}>
                  {names.get(row.office) ?? 'A branch'}
                </th>
                <td className={table.prose}>{boxesText(row, now)}</td>
                <td className={table.num}>{last ? short(last.rent) : row.terms ? short(row.terms.rent) : ''}</td>
                <td className={table.num}>{last ? short(last.income) : ''}</td>
                <td className={table.num}>{last ? short(last.cost) : ''}</td>
                <td className={table.num}>{last ? short(row.months.reduce((sum, month) => sum + month.income - month.cost, 0)) : ''}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </TableScroll>
  );
}

function Editor({ rows, names, now }: { readonly rows: readonly BoxOffice[]; readonly names: ReadonlyMap<number, string>; readonly now: MonthRef }) {
  const signed = useSigned(), [office, setOffice] = useState(rows.find((row) => row.closed === null)?.office ?? rows[0]?.office ?? 0), [draft, setDraft, reset] = useDraft<BoxDraft>(EMPTY);
  const [topic, setTopic] = useState<keyof typeof words.topics>('capacity');
  const row = rows.find((one) => one.office === office) ?? (rows[0] as BoxOffice), { terms, problems } = draftBoxes(row, draft), key = JSON.stringify(terms);
  const problem = Object.values(problems)[0] ?? null, drafted = Object.keys(draft).length > 0, changed = drafted && key !== JSON.stringify(row.terms);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const patch = useMemo(() => (changed && row.closed === null ? signed({ treasury: { action: 'boxes', terms } }) : null), [signed, changed, key, row.closed]);
  const decision = useDecision(patch, reset, { problem: row.closed === null ? problem : null });
  const put = (part: BoxDraft) => setDraft((all) => ({ ...all, ...part })), then = letInTime(terms);
  return (
    <DecisionPage {...decision} topic={topic} topicLabel={words.topics[topic].label} guidance={words.topics[topic]} applyLabel={words.sign}>
      <Panel title="Boxes by branch" flush>
        <p className={table.note}>{`${words.what} ${words.says}`}</p>
        <BoxTable rows={rows} names={names} now={now} />
      </Panel>
      <Panel title="Set the boxes of a branch">
        <div className={table.stack}>
          <div className={table.inlineField} onFocusCapture={() => setTopic('capacity')}>
            <Field label="Branch">
              {(control) => <Select {...control} value={String(row.office)} onValueChange={(next) => { reset(); setOffice(Number(next)); }} options={rows.map((one) => ({ value: String(one.office), label: names.get(one.office) ?? 'A branch' }))} />}
            </Field>
          </div>
          {row.closed !== null ? (
            <p>{row.closed}</p>
          ) : (
            <>
              <div className={table.fields}>
                <div onFocusCapture={() => setTopic('capacity')}>
                  <NumberField label={words.topics.capacity.label} inputMode="numeric" value={draft.capacity ?? String(terms.capacity)} onChange={(capacity) => put({ capacity })} hint={row.terms ? `${String(row.occupied)} are let now.` : 'It has none yet.'} error={problems.capacity} />
                </div>
                <div onFocusCapture={() => setTopic('rent')}>
                  <NumberField label={words.topics.rent.label} prefix="$" value={draft.rent ?? (terms.rent / 100).toFixed(2)} onChange={(rent) => put({ rent })} hint="For each box." error={problems.rent} />
                </div>
              </div>
              <ModeControl area="on the rent of its boxes" saved={row.terms?.mode ?? terms.mode} value={terms.mode} onChange={(mode: ControlMode) => put({ mode })} notes={words.modes} onFocus={() => setTopic('mode')} />
              <p role="status" className={cx(table.muted)}>{`At that rent about ${count(then.boxes)} are let in time, and leave ${short(then.left)} a month after their costs.`}</p>
            </>
          )}
        </div>
      </Panel>
    </DecisionPage>
  );
}

export function BoxesScreen() {
  const rows = useView((engine) => engine.boxOffices(), []), network = useView((engine) => engine.network(), []), now = useGame((s) => s.shell)?.month;
  if (!rows || !now) return <p role="status">Reading the branches.</p>;
  const names = new Map((network?.offices ?? []).map((office) => [office.id, office.main ? `Main office, ${office.label}` : office.label]));
  if (rows.length === 0)
    return (
      <Panel title="Safe boxes">
        <p>{`${words.what} The bank has no full branch open yet.`}</p>
      </Panel>
    );
  return (
    <div className={table.stack}>
      <SignedOrders only="treasury" />
      <Editor rows={rows} names={names} now={now} />
    </div>
  );
}
