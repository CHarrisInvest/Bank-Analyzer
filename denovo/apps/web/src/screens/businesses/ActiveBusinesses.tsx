/** Businesses > Active businesses: each business of the bank and its group, where it stands, what it earns and the terms it works on, with one change of terms made to several of them at once (26_automation_and_delegation.md §8). */
import { businessesUi, businessOrdersUi, type ControlMode, type ServicePolicy } from '@denovo/config';
import type { ChangedLine, DeskTerms, LineResult, MonthRef, TermsChange } from '@denovo/sim';
import { DataTable, formatMoney, formatMoneyFull, Panel, Select, Sparkline, cx, type DataColumn, type SelectOption } from '@denovo/ui';
import { useCallback, useMemo, useState } from 'react';
import { DecisionPage } from '../../components/DecisionPage';
import { NumberField } from '../../components/NumberField';
import { monthNameAt } from '../../figures';
import { useGame } from '../../state/game';
import { useAsk } from '../../state/use-ask';
import { useDecision, useDraft, useTopics } from '../../state/use-decision';
import { useView } from '../../state/use-view';
import { TableScroll } from '../../components/TableScroll';
import table from '../decision-table.module.css';
import styles from './Businesses.module.css';
import { officeOwnText } from './performance-words';
import { changeText, decidedBy, forceText, keptText, MODE_OPTIONS, POSTURE_OPTIONS, PRICE_OPTIONS } from './terms-words';
import { answersOf, catalogPath, dollars, lineName, nextOf, ownerOf, pageLink, stageOf, type Business, type BusinessesView } from './words';

const words = businessOrdersUi;

/** Those that are over: refused, withdrawn or wound down. */
function Ended({ view, cases }: { readonly view: BusinessesView; readonly cases: readonly Business[] }) {
  return (
    <Panel title="Closed, refused and withdrawn" flush>
      <TableScroll plain label="Closed, refused and withdrawn, sideways">
        <table className={table.table}>
          <thead>
            <tr>
              <th scope="col">Business</th>
              <th scope="col">Who owns it</th>
              <th scope="col">Where it stands</th>
            </tr>
          </thead>
          <tbody>
            {cases.map((c) => {
              const stage = stageOf(c), left = c.standing.seized ? 0 : (c.entity?.cash ?? 0);
              return (
                <tr key={c.id}>
                  <th scope="row" className={table.lead}>
                    <a className={styles.link} href={pageLink(c.id)}>
                      {lineName(c.terms.line)}
                    </a>
                  </th>
                  <td className={table.prose}>{businessesUi.owners[ownerOf(view, c.terms.line)].name}</td>
                  <td className={table.prose}>
                    {stage.name}
                    <span className={styles.what}>{stage.says}</span>
                    {left > 0 ? <span className={styles.what}>{`It still holds ${dollars(left)}. Its page says how that goes home.`}</span> : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </TableScroll>
    </Panel>
  );
}

const LACKS = { Allowed: 'approval', Funded: 'money', Staffed: 'people', Working: 'work', 'Room for more': 'room' } as const;
/** What a business lacks, in a word for each of the five questions its page answers: "People, room". */
export function lacksText(view: Pick<BusinessesView, 'cases' | 'profiles'>, business: Business): string {
  const missing = answersOf(view, business).filter((row) => row.answer !== 'Yes').map((row) => LACKS[row.asks]);
  // Room is told only where nothing else explains it.
  const first = missing.filter((what) => what !== 'room'), said = (first.length > 0 ? first : missing).join(', ');
  return said ? said.replace(/^./, (letter) => letter.toUpperCase()) : 'Nothing';
}

export interface BusinessRow {
  readonly id: string;
  readonly name: string;
  readonly owner: string;
  readonly stage: string;
  readonly next: string;
  readonly nextMonth: number | null;
  readonly lacks: string;
  /** Dollars after tax; null where it has no figure of its own. */
  readonly month: number | null;
  readonly year: number | null;
  readonly trend: number | null;
  readonly path: readonly number[];
  readonly terms: DeskTerms | undefined;
  /** Where its result stands, if not with its own line. */
  readonly within: string | null;
}
/** The list as it is shown. An add-on’s figures are with the business it is part of. */
export function rowsOf(view: BusinessesView, terms: readonly DeskTerms[], results: readonly LineResult[], now: MonthRef): BusinessRow[] {
  return view.cases.filter((c) => !c.standing.finished).map((c) => {
    const next = nextOf(c, view.month), line = c.terms.line, close = c.standing.close;
    // From the month it is paid for: Performance and Reports count what setting it up cost, before a month of it at work has closed.
    const result = (close !== null || c.standing.opened) && c.standing.host === null ? results.find((one) => one.line === line) : undefined;
    const path = (result?.months ?? []).map((month) => month.net / 100), last = path.at(-1) ?? null, before = path.at(-2) ?? null;
    return {
      id: String(c.id), name: lineName(line), owner: businessesUi.owners[ownerOf(view, line)].name, stage: stageOf(c).name,
      next: !next || next.month === null ? 'None' : `${monthNameAt(now, next.month)}: ${next.what.replace(/^./, (first) => first.toLowerCase())}`, nextMonth: next?.month ?? null,
      lacks: lacksText(view, c), month: last, year: result && path.length > 0 ? result.net / 100 : null, trend: last !== null && before !== null ? last - before : null, path,
      terms: terms.find((one) => one.id === c.id), within: result?.within ? officeOwnText({ line, row: result.within }) : null,
    };
  });
}

/** What to add under a list of businesses whose results do not all stand with their own line. */
export const withinTexts = (rows: readonly Pick<BusinessRow, 'within'>[]): string => [...new Set(rows.flatMap((row) => row.within ?? []))].map((says) => ` ${says}`).join('');
const amount = (value: unknown) => (typeof value === 'number' ? formatMoney(value) : '—');
const full = (value: unknown) => (typeof value === 'number' ? formatMoneyFull(value, { cents: false }) : undefined);
/** Pixels for the longest name, beside the box its row is chosen by. */
export const nameWidth = (rows: readonly Pick<BusinessRow, 'name'>[]): number => Math.max(180, ...rows.map((row) => Math.ceil(row.name.length * 7.4) + 58));
const COLUMNS: readonly DataColumn<BusinessRow>[] = [
  { id: 'name', header: 'Business', value: (row) => row.name, width: 220, render: (row) => <a className={cx(styles.link, styles.whole)} href={pageLink(Number(row.id))}>{row.name}</a> },
  { id: 'stage', header: 'Where it stands', value: (row) => row.stage, width: 180 },
  { id: 'month', header: 'Last month', unit: '$', description: 'What its line earned after tax in the month last closed, with its share of the bank’s common costs', kind: 'number', width: 135, value: (row) => row.month, format: amount, title: full },
  { id: 'year', header: '12 months', unit: '$', description: 'The same over the last 12 months, or since it opened', kind: 'number', width: 135, value: (row) => row.year, format: amount, title: full },
  {
    id: 'trend', header: 'Trend', description: 'The last month against the one before, beside the months of the last year', kind: 'number', value: (row) => row.trend, format: (value) => (typeof value === 'number' ? formatMoney(value, { signed: true }) : '—'), title: full, width: 160,
    render: (row) => (
      <span className={styles.trend}>
        {row.path.length > 1 ? <Sparkline values={row.path} baseline={0} width={64} /> : null}
        <span>{row.trend === null ? '—' : formatMoney(row.trend, { signed: true })}</span>
      </span>
    ),
  },
  { id: 'mode', header: 'Decided by', value: (row) => decidedBy(row.terms) || '—', width: 150 },
  { id: 'pricing', header: 'Price', value: (row) => forceText('pricing', row.terms) || '—', width: 210 },
  { id: 'growth', header: 'New a month', description: 'The most new customers it takes in a month, each kind of business in its own count', value: (row) => forceText('growth', row.terms) || '—', width: 140 },
  { id: 'posture', header: 'People kept', value: (row) => forceText('posture', row.terms) || '—', width: 180 },
  { id: 'lacks', header: 'What it lacks', value: (row) => row.lacks, width: 200 },
  { id: 'next', header: 'Next date', value: (row) => row.next, width: 290 },
  { id: 'owner', header: 'Who owns it', value: (row) => row.owner, width: 260 },
];

const TOPICS = { businessMode: 'Who decides', businessPrice: 'Price', businessGrowth: 'Most new customers a month', businessPosture: 'People kept' } as const;
interface Draft {
  readonly mode?: ControlMode;
  readonly pricing?: ServicePolicy['pricing'];
  readonly posture?: ServicePolicy['posture'];
  readonly growth?: 'none' | 'to' | 'by';
  readonly figure?: string;
}
const EMPTY: Draft = {};
const KEEP = 'keep' as const;
const kept = <T extends string>(options: readonly SelectOption<T>[]): SelectOption<T | typeof KEEP>[] => [{ value: KEEP, label: 'Leave as it is' }, ...options];
const GROWTH: SelectOption<'keep' | 'none' | 'to' | 'by'>[] = [
  { value: KEEP, label: 'Leave as it is' },
  { value: 'none', label: 'Take nobody new' },
  { value: 'to', label: 'Set to a number' },
  { value: 'by', label: 'Change by a percent' },
];

/** What the draft asks of each business, or what is wrong with it. */
export function askedOf({ mode, pricing, posture, growth, figure = '' }: Draft): { readonly change: TermsChange | null; readonly problem: string | null } {
  const value = Number(figure.replace(/[\s,%]/g, '').replace('−', '-')), typed = figure.trim() !== '' && Number.isFinite(value);
  if (growth === 'to' && !(typed && Number.isInteger(value) && value >= 0 && value <= 1_000_000)) return { change: null, problem: 'Enter a whole number of new customers up to 1,000,000.' };
  if (growth === 'by' && !(typed && value >= -100 && value <= 1000)) return { change: null, problem: 'Enter a percent from −100 to 1,000.' };
  const change: TermsChange = {
    ...(mode ? { mode } : {}), ...(pricing ? { pricing } : {}), ...(posture ? { posture } : {}),
    ...(growth === 'none' ? { growth: { to: 0 } } : growth === 'to' ? { growth: { to: value } } : growth === 'by' ? { growth: { times: 1 + value / 100 } } : {}),
  };
  return { change: Object.keys(change).length > 0 ? change : null, problem: null };
}

/** What one change would do to each business chosen, and what each cannot take and why, before any of it is applied. */
export function ChangePlan({ lines }: { readonly lines: readonly ChangedLine[] }) {
  return (
    <table className={table.table}>
      <thead>
        <tr>
          <th scope="col">Business</th>
          <th scope="col">What changes</th>
          <th scope="col">What it cannot take, and why</th>
        </tr>
      </thead>
      <tbody>
        {lines.map(({ id, line, changes, kept, mode, cannot }) => {
          const reasons = [...new Set(cannot.map((one) => one.why))];
          return (
            <tr key={id}>
              <th scope="row" className={table.lead}>
                {lineName(line)}
              </th>
              <td className={cx(table.prose, table.controls)}>
                {changes.map((change) => (
                  <span key={change.what} className={styles.changing}>
                    {changeText(change, mode)}
                  </span>
                ))}
                {kept.map((term) => (
                  <span key={term.what} className={styles.changing}>
                    {keptText(term, mode)}
                  </span>
                ))}
                {changes.length + kept.length > 0 ? null : <span className={styles.unstated}>{cannot.length > 0 ? 'Nothing' : 'Nothing: it has these terms already'}</span>}
              </td>
              <td className={table.prose}>
                {reasons.map((why) => (
                  <span key={why} className={styles.changing}>{`${cannot.filter((one) => one.why === why).map(({ what }, i) => (i === 0 ? words.terms[what] : words.terms[what].replace(/^./, (first) => first.toLowerCase()))).join(', ')}: ${why.replace(/^./, (first) => first.toLowerCase())}`}</span>
                ))}
                {reasons.length > 0 ? null : <span className={styles.unstated}>Nothing is refused</span>}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function List({ view, now }: { readonly view: BusinessesView; readonly now: MonthRef }) {
  const terms = useView((engine) => engine.deskTerms(), []);
  const results = useView((engine) => engine.lineResults(), []);
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const [draft, setDraft, reset] = useDraft<Draft>(EMPTY);
  const [guide, setTopic] = useTopics(TOPICS, 'businessMode');
  const rows = useMemo(() => rowsOf(view, terms ?? [], results ?? [], now), [view, terms, results, now]);
  // The first column is as wide as the longest name in it: a name is never cut, and the rest begin as near as they can.
  const columns = useMemo(() => COLUMNS.map((column) => (column.id === 'name' ? { ...column, width: nameWidth(rows) } : column)), [rows]);
  // One that has ended since it was chosen is chosen no longer.
  const ids = useMemo(() => rows.filter((row) => chosen.has(row.id)).map((row) => Number(row.id)), [rows, chosen]);
  const { change, problem: wrong } = askedOf(draft);
  const asked = ids.length > 0 && change !== null;
  const plan = useAsk((engine) => engine.changeTerms(ids, change ?? {}), asked ? JSON.stringify([ids, change]) : '');
  const patch = plan.value?.patch ?? null;
  const drafted = draft !== EMPTY && (change !== null || wrong !== null);
  const problem = !drafted ? null : wrong ?? (ids.length === 0 ? 'Choose the businesses to change in the list.' : plan.failed ? 'What would change could not be read. Choose again.' : plan.pending ? 'Asking each business what it can take.' : plan.value && !patch ? 'Nothing would change: see why beside each business.' : null);
  const decision = useDecision(patch, reset, { problem, dirty: drafted, fiveYears: true });
  const put = (part: { readonly [K in keyof Draft]?: Draft[K] | undefined }) => setDraft((all) => {
    const next = Object.fromEntries(Object.entries({ ...all, ...part }).filter(([, value]) => value !== undefined)) as Draft;
    return Object.keys(next).length === 0 || (next.figure !== undefined && Object.keys(next).length === 1) ? EMPTY : next;
  });
  const rowId = useCallback((row: BusinessRow) => row.id, []);
  const picked = <T extends string>(value: T | typeof KEEP): T | undefined => (value === KEEP ? undefined : value);
  return (
    <DecisionPage {...guide} {...decision} applyLabel="Change their terms">
      <Panel title="The bank’s businesses" flush>
        <DataTable
          label="The bank’s businesses" rows={rows} columns={columns} rowId={rowId} chosen={chosen} onChoose={setChosen}
          onSelect={(id) => {
            location.hash = pageLink(Number(id));
          }}
          height="auto" exportName="businesses" filterPlaceholder="Filter businesses" emptyText="No business matches."
        />
        <p className={table.note}>More columns stand to the right: who decides, price, new customers, people kept, what it lacks, next date and owner. Scroll sideways, or move there with the arrow keys; Columns hides those you do not need. Choose rows with a click or the space bar to change their terms together below. Enter or a business’s name opens its page. Results are by line of business; those of a service that is part of another business are with that one.{withinTexts(rows)}</p>
      </Panel>
      <Panel title="Change those chosen" flush>
        <div className={table.noteBlock}>
          <p className={table.muted}>{ids.length === 0 ? 'No business is chosen yet.' : `${ids.length === 1 ? 'One business is' : `${ids.length} businesses are`} chosen. What is left as it is stays as each has it.`}</p>
          <div className={styles.change}>
            <div onFocus={() => setTopic('businessMode')}>
              <span className={table.fieldLabel}>{words.terms.mode}</span>
              <Select aria-label={words.terms.mode} className={cx(table.select)} value={draft.mode ?? KEEP} onValueChange={(value) => put({ mode: picked(value) })} options={kept(MODE_OPTIONS)} />
            </div>
            <div onFocus={() => setTopic('businessPrice')}>
              <span className={table.fieldLabel}>{words.terms.pricing}</span>
              <Select aria-label={words.terms.pricing} className={cx(table.select)} value={draft.pricing ?? KEEP} onValueChange={(value) => put({ pricing: picked(value) })} options={kept(PRICE_OPTIONS)} />
            </div>
            <div onFocus={() => setTopic('businessGrowth')} className={table.stack}>
              <div>
                <span className={table.fieldLabel}>{words.terms.growth}</span>
                <Select aria-label={words.terms.growth} className={cx(table.select)} value={draft.growth ?? KEEP} onValueChange={(value) => put({ growth: picked(value), figure: undefined })} options={GROWTH} />
              </div>
              {draft.growth === 'to' || draft.growth === 'by' ? (
                <NumberField label={draft.growth === 'to' ? 'New customers a month' : 'Change in percent'} {...(draft.growth === 'by' ? { suffix: '%' } : {})} inputMode={draft.growth === 'to' ? 'numeric' : 'decimal'} value={draft.figure ?? ''} onChange={(figure) => put({ figure })} error={draft.figure !== undefined && wrong ? wrong : undefined} />
              ) : null}
            </div>
            <div onFocus={() => setTopic('businessPosture')}>
              <span className={table.fieldLabel}>{words.terms.posture}</span>
              <Select aria-label={words.terms.posture} className={cx(table.select)} value={draft.posture ?? KEEP} onValueChange={(value) => put({ posture: picked(value) })} options={kept(POSTURE_OPTIONS)} />
            </div>
          </div>
        </div>
        {asked ? (
          plan.value ? (
            <div role="region" aria-label="What would change">
              <TableScroll plain label="What would change, sideways">
                <ChangePlan lines={plan.value.lines} />
              </TableScroll>
            </div>
          ) : (
            <p className={table.note} role="status">
              {plan.pending ? 'Asking each business what it can take.' : ''}
            </p>
          )
        ) : null}
      </Panel>
    </DecisionPage>
  );
}

function Businesses({ view }: { readonly view: BusinessesView }) {
  const now = useGame((s) => s.shell)?.month;
  const ended = view.cases.filter((c) => c.standing.finished);
  if (!now) return null;
  return (
    <>
      {ended.length < view.cases.length ? (
        <List view={view} now={now} />
      ) : (
        <Panel title="The bank’s businesses">
          <p className={table.muted}>
            {ended.length > 0 ? 'The bank has no other business now.' : 'The bank lends and takes deposits, and has no other business yet.'}{' '}
            <a className={styles.link} href={`#${catalogPath}`}>
              See the lines of business it could enter
            </a>
          </p>
        </Panel>
      )}
      {ended.length > 0 ? <Ended view={view} cases={ended} /> : null}
    </>
  );
}

export function ActiveBusinessesScreen() {
  const view = useView((engine) => engine.businesses(), []);
  return <div className={styles.page}>{view ? <Businesses view={view} /> : <p role="status">Reading the bank’s businesses.</p>}</div>;
}
