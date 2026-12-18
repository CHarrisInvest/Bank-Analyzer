import { Panel } from '@denovo/ui';
import { useState } from 'react';
import { useGame } from '../../state/game';
import { useAsk } from '../../state/use-ask';
import { Await, cash, css, Detail, entityName, Facts, Grid, pct, Pick, useDate, words, type View } from './display';

type Report = View<'statements'>;
const scopes = { company: 'Continuing company', bank: 'Bank', parent: 'Parent only', consolidated: 'Consolidated' };
const periods = { month: 'Month', quarter: 'Quarter', ytd: 'Year to date', year: 'Year' };
const pages = {
  balance: 'Balance sheet',
  income: 'Income and OCI',
  equity: 'Changes in equity',
  flows: 'Cash flows',
  returns: 'Tax returns',
  common: 'Per share',
  forms: 'Regulatory schedules',
  metrics: 'Performance',
};
function choose<T extends string>(obj: Record<T, string>) {
  return (Object.keys(obj) as T[]).map((k) => [k, obj[k]] as const);
}

export function Reports() {
  const [scope, change] = useState<keyof typeof scopes>('company');
  const [span, period] = useState<keyof typeof periods>('month');
  const [view, page] = useState<keyof typeof pages>('balance');
  const [offset, set] = useState(0);
  const at = useDate();
  const last = useGame((s) => (s.shell?.month.period ?? 0) - 1);
  const org = useAsk((c) => c.organization(), 'organization', 0);
  const to = last - offset;
  const since = scope === 'parent' || scope === 'consolidated' ? (org.value?.entities[1]?.since ?? Infinity) : 0;
  const data = useAsk(
    async (c) => {
      const current = await c.statements({ scope, span, to });
      const previous =
        current.from > since ? await c.statements({ scope, span, to: current.from - 1, shareDate: to }) : null;
      return { current, previous };
    },
    to >= since ? [scope, span, to].join('/') : '',
    0,
  );
  return (
    <div className={css.page}>
      <Panel title="Financial statements">
        <div className={css.stack}>
          <div className={css.fields}>
            <Pick label="Reporting scope" value={scope} options={choose(scopes)} onChange={change} />
            <Pick label="Period" value={span} options={choose(periods)} onChange={period} />
            {last >= 0 ? (
              <Pick
                label="Through"
                value={String(offset)}
                options={Array.from({ length: last + 1 }, (_, i) => [String(i), at(last - i)] as const)}
                onChange={(v) => set(Number(v))}
              />
            ) : null}
            <Pick label="Statement" value={view} options={choose(pages)} onChange={page} />
          </div>
          <p className={css.muted}>
            The continuing company follows the bank into consolidation at formation. The parent carries the bank by the
            equity method. Consolidation removes intercompany balances and income.
          </p>
          {last < 0 ? (
            <p>Play the first month to create statements.</p>
          ) : to < since ? (
            <p role="status">No parent for this close. Select the bank or a date after formation.</p>
          ) : (
            <Await answer={data}>
              {({ current: r, previous: b }) => (
                <>
                  <p>
                    {scopes[scope]} from {at(r.from)} – {at(r.to)}
                    {r.partial ? ' (partial)' : ''}.{' '}
                    {b ? 'Compare ' + at(b.from) + ' – ' + at(b.to) : 'First available period'}
                  </p>
                  <Facts
                    items={{
                      Assets: cash(r.balance.totalAssets),
                      Liabilities: cash(r.balance.totalLiabilities),
                      Equity: cash(r.balance.totalEquity),
                      'Net income': cash(r.income.totals.netIncome),
                      'Comprehensive income': cash(r.comprehensiveIncome),
                      'Closing cash': cash(r.cashFlow.closing),
                    }}
                  />
                  <Statement key={view + scope} r={r} b={b} view={view} />
                </>
              )}
            </Await>
          )}
        </div>
      </Panel>
    </div>
  );
}

function Statement({ r, b, view }: { r: Report; b: Report | null; view: keyof typeof pages }) {
  const title = pages[view];
  const at = useDate();
  function compare(rows: { name: string; amount: number; code?: string }[], prior: typeof rows = []) {
    const values = new Map(prior.map((x) => [x.code ?? x.name, x.amount]));
    return (
      <Grid
        title={title}
        rows={rows.map((x) => ({
          Line: x.name,
          Account: x.code,
          Current: x.amount,
          Previous: values.get(x.code ?? x.name),
        }))}
        units={{ Current: 'money', Previous: 'money' }}
      />
    );
  }
  function moneyRows(values: Record<string, number>) {
    return Object.entries(values).map(([key, amount]) => ({ name: words(key), amount }));
  }
  if (view === 'balance') {
    const lines = (x: Report) => [...x.balance.assets, ...x.balance.liabilities, ...x.balance.equity];
    return compare(lines(r), b ? lines(b) : []);
  }
  if (view === 'income')
    return (
      <>
        {compare(moneyRows(r.income.totals), b ? moneyRows(b.income.totals) : [])}
        <Detail title="Income by account" data={r.income} />
      </>
    );
  if (view === 'flows') {
    const flows = ({ cashFlow: { opening, operating, investing, financing, closing } }: Report) =>
      moneyRows({ opening, operating, investing, financing, closing });
    return (
      <>
        {compare(flows(r), b ? flows(b) : [])}
        <Detail title="Operating adjustments, investing and financing detail" data={r.cashFlow.detail} />
      </>
    );
  }
  if (view === 'equity') {
    const equity = (x: Report) => x.equity.rows.map((row) => ({ name: words(row.key), amount: row.total }));
    return (
      <>
        {compare(equity(r), b ? equity(b) : [])}
        <Detail title="Equity accounts" data={r.equity} />
      </>
    );
  }
  if (view === 'returns')
    return (
      <>
        <p>
          Separate taxable bases · 21% federal and 6% modeled state rates. A release of a deferred allowance is nonrecurring.
        </p>
        <Grid
          title="Separate returns"
          rows={r.returns.map((t) => ({
            Entity: entityName(t.entity),
            Month: t.period,
            Current: t.current,
            Deferred: t.deferred,
            Reserved: t.reserved ? 'Yes' : 'No',
          }))}
          units={{ Month: 'date', Current: 'money', Deferred: 'money' }}
          totals={['Current', 'Deferred']}
        />
        <Detail title="Loss carryforwards, utilization and tax settlement" data={r.returns} />
      </>
    );
  if (view === 'common')
    return (
      <>
        <Grid
          title="Common earnings"
          rows={(b ? [r, b] : [r]).map((x) => ({
            Through: x.to,
            Available: x.availableToCommon,
            Preferred: x.preferred,
            Weighted: x.common.weighted,
            EPS: x.common.eps,
            TBVPS: x.common.tbvps,
            DPS: x.distributions.dps,
            Payout: x.distributions.payout,
            Retained: x.distributions.retained,
          }))}
          units={{
            Through: 'date',
            Available: 'money',
            Preferred: 'money',
            EPS: 'money',
            TBVPS: 'money',
            DPS: 'money',
            Payout: 'percent',
            Retained: 'money',
          }}
        />
        <p>
          Both periods use the selected close’s share units.{' '}
          <a href="#/play/corporate/stock">See split-adjusted prices and distributions</a>.
        </p>
        <Detail
          title="Corporate movements"
          data={{ common: r.common, distributions: r.distributions, instruments: r.instruments }}
        />
      </>
    );
  if (view === 'metrics')
    return (
      <>
        <Facts
          items={{
            'Return on equity': pct(r.measures.returnOnEquity),
            'Equity / assets': pct(r.measures.equityToAssets),
            'Loans / deposits': pct(r.measures.loansToDeposits),
            'Average equity': cash(r.measures.averageEquity),
            'Noncurrent share': pct(r.measures.noncurrentShare),
          }}
        />
        <Detail title="Performance measures" data={r.measures} />
      </>
    );
  const form = r.filed ?? r.schedules;
  return (
    <>
      {form ? (
        <>
          <p>
            {form.form === 'y9c' ? 'Y-9C' : 'Call Report'} ·{' '}
            {r.filed ? 'Quarter-end filing with year-to-date income' : 'Management schedule for selected span'} from{' '}
            {at(form.from)} – {at(form.to)}
          </p>
          <Grid
            title="Regulatory lines"
            rows={form.lines.map((x) => ({ Line: x.line, Amount: x.amount, MDRM: x.mdrm.join(', ') }))}
            units={{ Amount: 'money' }}
          />
          <Detail title="Bank capital · RC-R" data={form.bankCapital} />
          {form.holdingCapital ? <Detail title="Consolidated capital · HC-R" data={form.holdingCapital} /> : null}
          <Detail title="Supporting accounts, averages, credit and exposures" data={form} />
        </>
      ) : null}
      {r.parent ? (
        <>
          <Facts
            items={{
              Investment: cash(r.parent.investment),
              'Double leverage': pct(r.parent.doubleLeverage),
              Debt: cash(r.parent.debt),
              'Equity income': cash(r.parent.pickup),
            }}
          />
          <Detail title="Parent schedule and quarter-end filing" data={{ parent: r.parent, filing: r.parentFiled }} />
        </>
      ) : null}
      <Detail title="Supervisory reconciliation" data={r.supervision} />
    </>
  );
}
