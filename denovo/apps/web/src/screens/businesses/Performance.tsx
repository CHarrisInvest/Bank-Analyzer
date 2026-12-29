/** Businesses > Performance (12_business_lines.md §6, 20_reports_metrics_analytics.md §5): what each part of the company earned over a span of closed months, in the cut the player chooses, down to how each figure was reckoned. The parts add up to the income statement; where they do not, the page says so and shows none. */
import { performanceUi } from '@denovo/config';
import type { MonthRef, PerformanceCut, PerformanceGap, PerformanceRequest, PerformanceRow, PerformanceSpan, PerformanceView, ServicesPart } from '@denovo/sim';
import { Button, cx, DataTable, EMPTY_VIEW, Field, Figure, Figures, formatMoney, formatPercent, Panel, Select, TimeSeriesChart, type DataColumn, type TableView } from '@denovo/ui';
import { useCallback, useMemo, useRef, useState } from 'react';
import { NOTED } from '../../components/noted';
import { monthNameAt } from '../../figures';
import { useGame } from '../../state/game';
import { useAsk } from '../../state/use-ask';
import { TableScroll } from '../../components/TableScroll';
import { Whole } from '../../components/Whole';
import table from '../decision-table.module.css';
import styles from './Businesses.module.css';
import { Kept } from './Kept';
import { booksName, countText, exact, figureLines, gapText, kindText, methodText, missingText, officeOwnText, officesIn, officeTexts, periodText, pointsText, priceText, returnText, rowNames, seenText, unavailableText } from './performance-words';
import { center, show } from './use-chosen';
import { lineName, pageLink } from './words';

const words = performanceUi;
const CUTS = (Object.keys(words.cuts) as PerformanceCut[]).map((value) => ({ value, label: words.cuts[value].name }));
const SPANS = (Object.keys(words.spans) as PerformanceSpan[]).map((value) => ({ value, label: words.spans[value] }));

interface Named extends PerformanceRow {
  readonly name: string;
}
type Money = 'interestIncome' | 'interestExpense' | 'fees' | 'gains' | 'ftp' | 'revenue' | 'provision' | 'direct' | 'allocated' | 'overhead' | 'pretax' | 'tax' | 'net' | 'capital' | 'averageBalance' | 'originations';
type Ratio = 'roe' | 'raroc' | 'spread' | 'realizedRate' | 'price';
/** Hidden until asked for: what the detail of a row also tells, and the revenue by type. */
const HIDDEN = ['kind', 'interestIncome', 'interestExpense', 'fees', 'gains', 'tax', 'averageBalance', 'realizedRate', 'transactions', 'price', 'originations', 'seen'];
export const FIRST_VIEW: TableView = { ...EMPTY_VIEW, hidden: HIDDEN };

/** The columns for one answer. A ratio is not added up: under every row it is the whole company's, and under some of them it is nobody's. */
export function columnsOf(view: Pick<PerformanceView, 'cut' | 'coe' | 'rows' | 'totals' | 'from' | 'to'>): DataColumn<Named>[] {
  const { cut, coe, rows, totals } = view;
  const money = (id: Money, header: string, width: number, description: string): DataColumn<Named> => ({
    id, header, width, description, kind: 'number', value: (row) => row.figures[id] / 100, total: 'sum',
    format: (value) => formatMoney(value as number), title: (value) => exact(Number(value) * 100), ...(id === 'net' ? { tone: (value) => (Number(value) < 0 ? 'negative' : undefined) } : {}),
  });
  const ratio = (id: Ratio, header: string, width: number, description: string, text: (value: number) => string): DataColumn<Named> => ({
    id, header, width, description, kind: 'number', value: (row) => row.figures[id], total: (shown) => (shown.length === rows.length ? totals[id] : NaN),
    format: (value) => (value === null ? missingText(id, totals) : Number.isNaN(value) ? words.missing.partial : text(Number(value))),
    title: (value) => (typeof value === 'number' && id !== 'price' ? formatPercent(value) : undefined),
    render: (row) => <span className={styles.whole}>{row.figures[id] === null ? missingText(id, row.figures) : text(row.figures[id])}</span>,
    exportValue: (row) => row.figures[id] ?? missingText(id, row.figures),
  });
  return [
    { id: 'name', header: words.cuts[cut].name, value: (row) => row.name, width: 256 },
    { id: 'kind', header: 'What it is', value: (row) => kindText(row, cut), width: 170 },
    money('interestIncome', 'Interest earned', 125, words.how.interestIncome),
    money('interestExpense', 'Interest paid', 115, words.how.interestExpense),
    money('fees', 'Fees', 95, words.how.fees),
    money('gains', 'Gains', 90, words.how.gains),
    money('ftp', 'Funds transfer', 122, words.how.ftp),
    money('revenue', 'Revenue', 84, words.how.revenue),
    money('direct', 'Direct costs', 108, words.how.direct),
    money('allocated', 'Shared costs', 114, words.how.allocated),
    money('overhead', 'Overhead', 86, words.how.overhead),
    money('provision', 'Provision', 86, words.how.provision),
    money('pretax', 'Before tax', 98, words.how.pretax),
    money('tax', 'Tax', 90, 'Its part of the income tax'),
    money('net', 'Net income', 102, words.how.net),
    money('capital', 'Capital', 82, 'The average over the months of the capital held for it'),
    ratio('roe', 'ROE', 166, `Return on equity. ${words.how.roe}`, returnText),
    ratio('raroc', 'RAROC', 128, `Return on risk-adjusted capital. ${words.how.raroc}`, returnText),
    ratio('spread', 'Against cost of equity', 175, coe === null ? words.missing.noCoe : words.how.spread.replace('{coe}', formatPercent(coe, { kind: 'ratio' })), (value) => returnText(value, pointsText)),
    money('averageBalance', 'Average balance', 130, words.how.averageBalance),
    ratio('realizedRate', 'Rate on the balance', 145, words.how.realizedRate, (value) => formatPercent(value)),
    { id: 'transactions', header: 'Work done', kind: 'number', value: (row) => row.figures.transactions, format: (value) => (value === 0 ? words.missing.noCount : countText(Number(value))), width: 130, description: words.how.transactions },
    ratio('price', 'Fees for each', 130, words.how.price, priceText),
    money('originations', 'New loans', 105, words.how.originations),
    { id: 'seen', header: 'Months there', kind: 'number', value: (row) => row.seen, format: (value) => `${String(value)} of ${String(view.to - view.from + 1)}`, width: 120, description: 'The months of the period in which it was on the books at all' },
  ];
}

/** What a row is that is no part by itself. */
const noteOf = (kind: PerformanceRow['kind'], cut: PerformanceCut): string | null =>
  kind === 'eliminated' || kind === 'shared' || (kind === 'unassigned' && cut !== 'channel' && cut !== 'partner') ? words.notes[kind] : null;

/** One part, or all of them together: every figure, how it is reckoned and with what, and its months beside each other. */
export function PartDetail({ row, view, now, onBack }: { readonly row: Named | null; readonly view: PerformanceView; readonly now: MonthRef; readonly onBack: (() => void) | null }) {
  const lines = figureLines(row?.figures ?? view.totals, view), months = row?.months ?? view.months, name = row?.name ?? 'All of them together';
  const seen = row ? seenText(row, view, now) : null, business = row?.business ?? null;
  const about = row === null ? null : noteOf(row.kind, view.cut);
  return (
    <Panel
      title={name} flush
      actions={onBack ? <Button variant="quiet" onClick={onBack}>Back to the list</Button> : undefined}
    >
      {row ? (
        <div className={table.noteBlock}>
          <p>{[`${kindText(row, view.cut)}.`, seen, about].filter(Boolean).join(' ')}</p>
          {officeTexts(row, view).map((says) => (
            <p key={says}>
              <Kept text={says} />
            </p>
          ))}
          {business !== null && row.line !== null ? (
            <p>
              <a className={styles.link} href={pageLink(business)}>
                {`Go to ${lineName(row.line)}`}
              </a>
            </p>
          ) : null}
          {officesIn(row, view).map((one) => (
            <p key={one.id}>
              <a className={styles.link} href={pageLink(one.id)}>
                {`Go to ${lineName(one.line)}`}
              </a>
            </p>
          ))}
        </div>
      ) : null}
      <div className={table.noteBlock}>
        {months.length > 1 ? (
          <TimeSeriesChart
            label={`${name}, month by month`}
            x={months.map((month) => monthNameAt(now, month.month))}
            series={[
              { label: 'Revenue', slot: 0, values: months.map((month) => month.revenue / 100) },
              { label: 'Net income', slot: 1, values: months.map((month) => month.net / 100) },
            ]}
            format={(value) => formatMoney(value)}
            baseline={0}
            height={200}
          />
        ) : (
          <p className={table.muted}>A trend needs two months or more: choose a longer period to see one.</p>
        )}
      </div>
      <TableScroll plain label="Each figure and how it is reckoned, sideways">
        <table className={cx(table.table, styles.reckoned)}>
          <caption className="sr-only">{`${name}: each figure and how it is reckoned`}</caption>
          <thead>
            <tr>
              <th scope="col">Figure</th>
              <th scope="col" className={table.num}>
                Amount
              </th>
              <th scope="col">How it is reckoned, and with what</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line) => (
              <tr key={line.id} {...(['revenue', 'pretax', 'net'].includes(line.id) ? { className: cx(table.sum) } : {})}>
                <th scope="row">{line.label}</th>
                <td className={table.num}>{line.value}</td>
                <td className={cx(table.prose, styles.prose)}>
                  <span>{line.how}</span>
                  {line.inputs ? <span className={styles.what}>{line.inputs}</span> : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableScroll>
    </Panel>
  );
}

/** What outside clients pay a processor, and what the bank charges it, which its line's fees hold together. */
export function ServicesApart({ parts, whole }: { readonly parts: readonly ServicesPart[]; /** Whether the books shown hold both sides of the charge: the company's do, the bank's have the charge alone, the processor's what clients pay. */ readonly whole: boolean }) {
  const { services } = words;
  return (
    <Panel title="What clients pay a processor, and what the bank charges it">
      <div className={table.stack}>
        <p>{whole ? `${services.says} ${services.both}` : services.says}</p>
        {parts.map((part) => (
          <Figures key={part.id} className={NOTED} label={lineName(part.line)}>
            <Figure label="Clients pay" value={exact(part.clients)}>
              <span>{services.clients}</span>
            </Figure>
            <Figure label="Clients pay for each transaction" value={part.transactions > 0 ? priceText(part.clients / part.transactions) : words.missing.noCount}>
              <span>{part.transactions > 0 ? `${countText(part.transactions)} transactions.` : ''}</span>
            </Figure>
            <Figure label="Left before the bank’s charge" value={exact(part.margin)}>
              <span>{services.margin}</span>
            </Figure>
            <Figure label="The bank’s charge" value={exact(part.charge)}>
              <span>{services.charge}</span>
            </Figure>
            {whole ? (
              <Figure label="Fees of its line" value={exact(part.clients + part.charge)}>
                <span>What clients pay and the bank’s charge together.</span>
              </Figure>
            ) : null}
          </Figures>
        ))}
      </div>
    </Panel>
  );
}

/** The company beside whole banks, the one thing there is to compare; and what the accounts keep together. */
export function Beside({ view, now }: { readonly view: Pick<PerformanceView, 'peer' | 'roa' | 'unavailable' | 'companies'> & { readonly alone: boolean }; readonly now: MonthRef }) {
  const { peer, roa, alone } = view, { peers } = words;
  return (
    <Panel title="Other banks, and what is not told apart">
      <div className={table.stack}>
        <p>{peers.whole}</p>
        {alone ? (
          <p>{peers.books}</p>
        ) : peer === null || peer.medianRoa === null ? (
          <p>{peers.none}</p>
        ) : (
          <Figures className={NOTED} label="Return on assets">
            <Figure label="Return on assets, these books" value={roa === null ? 'No assets' : formatPercent(roa)}>
              <span>For the months shown, as a year.</span>
            </Figure>
            <Figure label="The middle bank of its size" value={formatPercent(peer.medianRoa)}>
              <span>{`${peer.count === 1 ? 'One bank' : `${countText(peer.count)} banks`} of its size, over the year to ${monthNameAt(now, peer.through)}, as published in ${monthNameAt(now, peer.published)}.`}</span>
            </Figure>
          </Figures>
        )}
        <div>
          <p className={table.muted}>The books keep these together, so no figure of them is given:</p>
          <ul className={table.plainText}>
            {unavailableText(view.unavailable).map((says) => (
              <li key={says}>{says}</li>
            ))}
          </ul>
        </div>
      </div>
    </Panel>
  );
}

function Parts({ view, now, books, period, arranged, onArrange }: { readonly view: PerformanceView; readonly now: MonthRef; readonly books: PerformanceRequest['books']; readonly period: string; readonly arranged: TableView; readonly onArrange: (next: TableView) => void }) {
  const [chosen, setChosen] = useState<string | null>(null);
  const list = useRef<HTMLDivElement>(null), detail = useRef<HTMLDivElement>(null);
  const rows = useMemo(() => {
    const names = rowNames(view, now);
    return view.rows.map((row, i): Named => ({ ...row, name: names[i] ?? '' }));
  }, [view, now]);
  const columns = useMemo(() => columnsOf(view), [view]);
  const rowId = useCallback((row: Named) => row.key, []);
  const row = rows.find((one) => one.key === chosen) ?? null;
  const has = (kind: PerformanceRow['kind']) => rows.some((one) => one.kind === kind);
  const choose = (id: string) => {
    setChosen(id);
    requestAnimationFrame(() => {
      detail.current?.focus({ preventScroll: true });
      if (detail.current) show(detail.current);
    });
  };
  const back = () => {
    const cell = list.current?.querySelector<HTMLElement>('[role="grid"] [data-row][tabindex="0"]');
    cell?.focus({ preventScroll: true });
    if (cell) center(cell);
  };
  const alone = books === 'parent' || typeof books === 'number';
  return (
    <>
      <div ref={list}>
        <Panel title="What each part earned" flush>
          <div className={table.noteBlock}>
            <p role="status">
              <Whole>{`${period} The parts add up to a net income of ${exact(view.statement)}, as the income statement of the same books and months has it.`}</Whole>
            </p>
            <p className={table.muted}>{[words.cuts[view.cut].says, books === 'company' ? null : words.alone[typeof books === 'number' ? 'company' : books]].filter(Boolean).join(' ')}</p>
          </div>
          <DataTable
            label="What each part earned" rows={rows} columns={columns} rowId={rowId} selectedId={chosen} onSelect={choose} view={arranged} onViewChange={onArrange}
            height="auto" exportName={`performance-${view.cut}`} filterPlaceholder="Filter the parts" emptyText="No part matches."
          />
          <ul className={cx(table.noteBlock, styles.notes)}>
            {[
              'Choose a row with a click or Enter to see how each of its figures is reckoned. Returns on capital are at the right end of the table. Columns shows more of them: revenue by type, balances, volumes and prices.',
              ...(['shared', 'unassigned', 'eliminated'] as const).map((kind) => (has(kind) ? noteOf(kind, view.cut) : null)),
              alone ? null : methodText(view.methods), alone ? null : words.notes.taxed,
              ...new Set(view.offices.map(officeOwnText)),
            ].filter((says) => says !== null).map((says) => (
              <li key={says}>{says}</li>
            ))}
          </ul>
        </Panel>
      </div>
      {/* Choosing a row moves the reader here; "Back to the list" returns to it. */}
      <div ref={detail} tabIndex={-1} className={styles.told}>
        <PartDetail key={row?.key ?? ''} row={row} view={view} now={now} onBack={row ? back : null} />
      </div>
      {view.services.length > 0 ? <ServicesApart parts={view.services} whole={books === 'company'} /> : null}
      <Beside view={{ ...view, alone }} now={now} />
    </>
  );
}

export function PerformanceScreen() {
  const now = useGame((s) => s.shell)?.month;
  const [cut, setCut] = useState<PerformanceCut>('line');
  const [span, setSpan] = useState<PerformanceSpan>('month');
  const [books, setBooks] = useState<PerformanceRequest['books']>('company');
  // Months back from the last one closed, so that the last one stays the last as the game goes on.
  const [offset, setOffset] = useState(0);
  const [arranged, setArranged] = useState(FIRST_VIEW);
  const last = (now?.period ?? 0) - 1, to = Math.max(0, last - offset);
  const answer = useAsk<PerformanceView | PerformanceGap>(async (engine) => engine.performance({ cut, span, books, ...(last < 0 ? {} : { to }) }), now ? JSON.stringify([cut, span, books, to]) : '', 0);
  // Which companies there are is no matter of the period: the choice stays while another answer is on its way.
  const companies = useRef<PerformanceView['companies']>([]);
  if (answer.value) companies.current = answer.value.companies;
  if (!now) return null;
  const view = answer.value;
  const options = [
    { value: 'company', label: words.books.company },
    { value: 'bank', label: words.books.bank },
    ...companies.current.map((one) => (one.entity === 2 ? { value: 'parent', label: words.books.parent } : { value: String(one.entity), label: booksName(one, companies.current, now) })),
  ];
  return (
    <div className={styles.page}>
      <Panel title="Performance" flush>
        <div className={styles.finder}>
          <Field label="Rows">{(control) => <Select {...control} value={cut} onValueChange={setCut} options={CUTS} />}</Field>
          <Field label="Books of">{(control) => <Select {...control} value={String(books)} onValueChange={(value) => setBooks(value === 'company' || value === 'bank' || value === 'parent' ? value : Number(value))} options={options} />}</Field>
          <Field label="Period">{(control) => <Select {...control} value={span} onValueChange={setSpan} options={SPANS} />}</Field>
          {last >= 0 ? (
            <Field label="Up to and with">{(control) => <Select {...control} value={String(Math.min(offset, last))} onValueChange={(value) => setOffset(Number(value))} options={Array.from({ length: last + 1 }, (_, back) => ({ value: String(back), label: monthNameAt(now, last - back) }))} />}</Field>
          ) : null}
        </div>
        {answer.failed ? (
          <p role="alert" className={table.note}>
            The figures could not be read from the game. <Button onClick={answer.retry}>Try again</Button>
          </p>
        ) : view === null ? (
          <p role="status" className={table.note}>
            Adding up the books
          </p>
        ) : view.why !== null ? (
          <p role="status" className={cx(table.note, view.why === 'untied' && table.outside)}>
            {gapText(view, now)}
          </p>
        ) : null}
      </Panel>
      {view !== null && view.why === null ? <Parts view={view} now={now} books={books} period={periodText(view, span, now)} arranged={arranged} onArrange={setArranged} /> : null}
    </div>
  );
}
