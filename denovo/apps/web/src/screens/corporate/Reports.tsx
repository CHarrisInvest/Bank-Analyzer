/** Reports > Financial statements (20_reports_metrics_analytics.md §§1 to 3): the statements of the company, of the bank, of its holding company and of each company of the group, their tax returns, the results of the lines and what they report beside the accounts. */
import { reportsUi } from '@denovo/config';
import type { MonthRef, PerformanceBooks, PerformanceGap, PerformanceView } from '@denovo/sim';
import { Panel } from '@denovo/ui';
import { useEffect, useRef, useState } from 'react';
import { MORE_ACROSS } from '../../components/TableScroll';
import { monthNameAt } from '../../figures';
import { useGame } from '../../state/game';
import { useAsk } from '../../state/use-ask';
import { performancePath } from '../businesses/performance-words';
import { Await, cash, css, Facts, Grid, Pick as Choice, useDate } from './display';
import {
  balanceTables, commonTables, companiesOf, entityText, equityTables, flowTables, formSays, formTables, incomeTables, lineTables, measureTables, ofCompany, ofWhole, pagesOf, returnsSay, returnTables, scheduleTables, supervisionTables, uncountedSays,
  type Page, type Report, type ReportTable, type Scope, type Span, type Statements,
} from './report-words';

const words = reportsUi;
const SPANS = (Object.keys(words.spans) as Span[]).map((span) => [span, words.spans[span]] as const);
const NONE: readonly PerformanceBooks[] = [];

export function Reports() {
  const now = useGame((s) => s.shell?.month);
  const [scope, change] = useState<Scope>('company'), [span, period] = useState<Span>('month'), [chosen, page] = useState<Page>('balance'), [offset, set] = useState(0);
  const last = (now?.period ?? 0) - 1, to = Math.max(0, last - offset), at = useDate();
  const org = useAsk((c) => c.organization(), 'organization', 0);
  // Which companies there are is no matter of the months shown.
  const asked = useAsk<PerformanceView | PerformanceGap>(async (c) => c.performance({ cut: 'entity', span: 'month', books: 'company' }), String(last), 0), held = useRef(NONE);
  if (asked.value) held.current = asked.value.companies;
  const all = held.current, companies = now ? companiesOf(all, now) : [], company = typeof scope === 'number' ? companies.find((one) => one.id === scope) : undefined;
  const since = typeof scope === 'number' ? (company?.since ?? 0) : scope === 'parent' || scope === 'consolidated' ? (org.value?.entities[1]?.since ?? Infinity) : 0;
  const pages = pagesOf(scope), view = pages.includes(chosen) ? chosen : 'balance';
  const data = useAsk<{ readonly current: Statements; readonly previous: Statements | null }>(
    async (c) => {
      const read = async (until: number): Promise<Statements> => (typeof scope === 'number' ? ofCompany(await c.entityStatements(scope, span, until)) : ofWhole(await c.statements({ scope, span, to: until, shareDate: to })));
      const current = await read(to);
      return { current, previous: current.from > since ? await read(current.from - 1) : null };
    },
    last >= 0 && to >= since ? [scope, span, to, since].join('/') : '', 0,
  );
  if (!now) return null;
  return (
    <div className={css.page}>
      <Panel title="Financial statements">
        <div className={css.stack}>
          <div className={css.fields}>
            <Choice label="Reporting scope" value={String(scope)} options={[...(Object.keys(words.scopes) as (keyof typeof words.scopes)[]).map((id) => [id as string, words.scopes[id]] as const), ...companies.map((one) => [String(one.id), one.name] as const)]} onChange={(value) => change(value in words.scopes ? (value as keyof typeof words.scopes) : Number(value))} />
            <Choice label="Period" value={span} options={SPANS} onChange={period} />
            {last >= 0 ? <Choice label="Through" value={String(Math.min(offset, last))} options={Array.from({ length: last + 1 }, (_, i) => [String(i), at(last - i)] as const)} onChange={(v) => set(Number(v))} /> : null}
            <Choice label="Statement" value={view} options={pages.map((id) => [id, words.pages[id]] as const)} onChange={page} />
          </div>
          <p className={css.muted}>{words.scopeSays[typeof scope === 'number' ? 'child' : scope]}</p>
          {last < 0 ? (
            <p>{words.gaps.first}</p>
          ) : to < since ? (
            <p role="status">{typeof scope === 'number' ? words.gaps.child.replace('{month}', monthNameAt(now, since)) : words.gaps.parent}</p>
          ) : (
            <Await answer={data}>{({ current, previous }) => <Statement key={`${view}/${String(scope)}`} r={current} b={previous} view={view} scope={scope} span={span} all={all} now={now} />}</Await>
          )}
        </div>
      </Panel>
    </div>
  );
}

/** Rows a table shows whole: a year's months and some. A longer one scrolls. */
const WHOLE = 24;
/** Columns of names longer than most, in px. */
const WIDE = { Company: 270, Business: 270, 'Balances in it': 310, 'Accumulated other comprehensive income': 316, 'Net income for common stock': 233, 'Tangible book value per share': 233, 'Paid out of earnings': 170, 'Ratio since January': 166 };
/** One table, whole where it is short, and with a word for the columns that stand past its edge. */
function Shown({ title, rows, units, totals = [] }: ReportTable) {
  const box = useRef<HTMLElement>(null), [wide, setWide] = useState(false);
  useEffect(() => {
    const grid = box.current?.querySelector('[role="grid"]');
    if (!grid) return;
    const observer = new ResizeObserver(() => setWide(grid.scrollWidth > grid.clientWidth + 1));
    observer.observe(grid);
    for (const part of grid.children) observer.observe(part);
    return () => observer.disconnect();
  }, []);
  return (
    <section aria-label={title} className={css.stack} ref={box}>
      <h3>{title}</h3>
      {wide ? <p className={css.muted}>{MORE_ACROSS}</p> : null}
      <Grid title={title} rows={[...rows]} units={{ ...units }} totals={[...totals]} most={WHOLE} wide={WIDE} />
    </section>
  );
}
const Tables = ({ tables }: { readonly tables: readonly ReportTable[] }) => (
  <>
    {tables.map((one) => (
      <Shown key={`${one.title}${String(one.rows.length > 0)}`} {...one} />
    ))}
  </>
);

interface PageProps {
  readonly r: Statements;
  readonly b: Statements | null;
  readonly view: Page;
  readonly scope: Scope;
  readonly span: Span;
  readonly all: readonly PerformanceBooks[];
  readonly now: MonthRef;
}
function Statement({ r, b, view, scope, span, all, now }: PageProps) {
  const at = useDate(), { balance, income, cashFlow, whole } = r;
  // One month is named once.
  const months = ({ from, to }: Pick<Statements, 'from' | 'to'>) => (from === to ? at(to) : `${at(from)} to ${at(to)}`);
  return (
    <>
      <p>
        {`${months(r)}${whole?.partial ? ', not a whole period' : ''}. ${b ? `Beside it stands ${months(b)}.` : 'There is no period before it.'}`}
      </p>
      <Facts items={{ Assets: cash(balance.totalAssets), Liabilities: cash(balance.totalLiabilities), Equity: cash(balance.totalEquity), 'Net income': cash(income.totals.netIncome), 'Comprehensive income': cash(income.totals.comprehensiveIncome), 'Closing cash': cash(cashFlow.closing) }} />
      <Page r={r} b={b} view={view} scope={scope} span={span} all={all} now={now} />
    </>
  );
}

function Page({ r, b, view, scope, span, all, now }: PageProps) {
  const at = useDate(), { whole } = r, { notes } = words;
  switch (view) {
    case 'balance': return <><Tables tables={balanceTables(r, b)} /><p className={css.muted}>{notes.zero}</p></>;
    case 'income': return <><Tables tables={incomeTables(r, b)} /><p className={css.muted}>{notes.zero}</p></>;
    case 'equity': return <Tables tables={equityTables(r, b)} />;
    case 'flows': return <Tables tables={flowTables(r, b)} />;
    case 'returns': return <>{returnsSay(r).map((says) => <p key={says}>{says}</p>)}<Tables tables={returnTables(r, (entity) => entityText(entity, all, now))} /></>;
    case 'lines': return <Lines scope={scope} span={span} to={r.to} net={r.income.totals.netIncome} now={now} />;
    case 'businesses': {
      const tables = whole?.schedules ? scheduleTables(whole.schedules) : [];
      return tables.length > 0 ? <><p>{notes.businesses}</p><Tables tables={tables} /></> : <p>{notes.noBusinesses}</p>;
    }
    case 'common': return whole ? <><p>{notes.common} <a href="#/play/corporate/stock">See split-adjusted prices and distributions</a>.</p><Tables tables={commonTables(whole, b?.whole ?? null)} /></> : null;
    case 'forms': {
      if (!whole) return null;
      const says = formSays(whole, at);
      return (
        <>
          {says ? <p>{says}</p> : null}
          {whole.parent ? <p>{notes.parent}</p> : null}
          <Uncounted r={whole} />
          <Tables tables={[...formTables(whole), ...supervisionTables(whole, at)]} />
        </>
      );
    }
    case 'metrics': return whole ? <><Uncounted r={whole} /><Tables tables={measureTables(whole, b?.whole ?? null)} /></> : null;
  }
}

/** Said only where a company's loans are in none of the figures. */
export function Uncounted({ r }: { readonly r: Report }) {
  const says = uncountedSays(r);
  return says ? <p>{says}</p> : null;
}

/** What each line earned by the same books over the same months, down to the net income of the statement above. */
function Lines({ scope, span, to, net, now }: Pick<PageProps, 'scope' | 'span' | 'now'> & { readonly to: number; readonly net: number }) {
  const books = scope === 'consolidated' ? 'company' : scope;
  const answer = useAsk<PerformanceView | PerformanceGap>(async (c) => c.performance({ cut: 'line', span, books, to }), [books, span, to].join('/'), 0);
  return (
    <Await answer={answer}>
      {(view) =>
        view.why !== null ? (
          <p role="status">{view.why === 'untied' ? words.gaps.untied : words.gaps.first}</p>
        ) : view.statement !== net ? (
          <p role="status">{words.gaps.crossing}</p>
        ) : (
          <>
            <p>{words.notes.lines.replace('{net}', cash(net))}</p>
            <Tables tables={lineTables(view, now)} />
            <p>
              {words.notes.linesLink} <a href={`#${performancePath}`}>Go to Performance</a>.
            </p>
          </>
        )
      }
    </Await>
  );
}
