/** Plan > Forecast: what each line of business earns on the path, beside everything else the bank does, what becomes of it there, and what must still go well for one to open (20 §11; Stage 35, F3). */
import { linesBeyondUi } from '@denovo/config';
import type { ForecastView, LineForecast, LinesForecast, LineTurn, MonthRef } from '@denovo/sim';
import { Panel, cx, formatMoney } from '@denovo/ui';
import { aheadText } from '../components/BusinessEffect';
import { TableScroll } from '../components/TableScroll';
import { monthNameAt } from '../figures';
import { lineName, pageLink } from './businesses/words';
import table from './decision-table.module.css';

const words = linesBeyondUi.forecast;

/** What becomes of a business within the months of the forecast; nothing where it goes on as it is. */
export function turnTexts({ there, begins, ends, stops, closes, last }: LineTurn, now: MonthRef): string[] {
  if (!there && ends !== 'runoff') return [];
  const at = (text: string, month: number) => text.replace('{month}', monthNameAt(now, month));
  if (ends === 'runoff') return [...(closes !== null ? [at(words.closes, closes)] : []), ...(last !== null ? [at(words.ends, Math.max(last, now.period - 1))] : begins === 'runoff' ? [words.closing] : [])];
  return stops !== null ? [at(words.stops, stops)] : begins === 'suspended' && ends === 'suspended' ? [words.stopped] : [];
}
/** What a line shows for a period: its result, that it is over, or that it did nothing. `from`: the period's first month. */
export function periodText(period: LineForecast['periods'][number], over: number | null, from: number): string {
  if (period && (Math.abs(period.net) >= 0.5 || Math.abs(period.revenue) >= 0.5)) return formatMoney(period.net);
  return over !== null && from > over ? words.over : words.nothing;
}

export function ForecastLines({ lines: view, periods, now }: { readonly lines: LinesForecast; readonly periods: ForecastView['periods']; readonly now: MonthRef }) {
  const { lines, turns, ahead } = view, told = turns.map((turn) => ({ turn, says: turnTexts(turn, now) })).filter((one) => one.says.length > 0);
  // A period begins the month after the one before it ends.
  const from = periods.map((_, i) => (i === 0 ? now.period : (periods[i - 1]?.end.month.period ?? now.period) + 1));
  /** The month a line is over, where none of its businesses goes on. */
  const overOf = (line: string) => { const own = turns.filter((turn) => turn.line === line && turn.there); return own.length > 0 && own.every((turn) => turn.last !== null) ? Math.max(...own.map((turn) => Number(turn.last))) : null; };
  const row = (key: string, name: React.ReactNode, cells: readonly string[], strong = false) => (
    <tr key={key} {...(strong ? { className: table.sum } : {})}>
      <th scope="row">{name}</th>
      {cells.map((text, i) => (
        <td key={i} className={table.num}>{text}</td>
      ))}
    </tr>
  );
  return (
    <>
      <Panel title={words.title} flush>
        {lines.length === 0 ? null : (
          <TableScroll label={`${words.title}, sideways`}>
            <table className={cx(table.table, table.wrapHead)} aria-label={words.title}>
              <thead>
                <tr>
                  <th scope="col">Line</th>
                  {periods.map((period) => (
                    <th key={period.label} scope="col" className={table.num}>{period.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {lines.map((one) => row(one.line, lineName(one.line), one.periods.map((period, i) => periodText(period, overOf(one.line), from[i] ?? 0))))}
                {row('rest', words.rest, view.rest.map((net) => formatMoney(net)))}
                {row('whole', words.whole, view.whole.map((net) => formatMoney(net)), true)}
              </tbody>
            </table>
          </TableScroll>
        )}
        <p className={table.note}>{lines.length === 0 ? words.none : words.note}</p>
      </Panel>
      {told.length + ahead.length > 0 ? (
        <Panel title={told.length > 0 ? words.turns : words.ahead}>
          <div className={table.stack}>
            {told.length > 0 ? (
              <ul className={table.plainText}>
                {told.map(({ turn, says }) => (
                  <li key={turn.id}>
                    <a href={pageLink(turn.id)}>{lineName(turn.line)}</a>
                    {`: ${says.join(' ').replace(/^./, (letter) => letter.toLowerCase())}`}
                  </li>
                ))}
              </ul>
            ) : null}
            {told.length > 0 && ahead.length > 0 ? <h3>{words.ahead}</h3> : null}
            {ahead.length > 0 ? (
              <ul className={table.plainText}>
                {ahead.map((one) => (
                  <li key={one.id}>{aheadText(one)}</li>
                ))}
              </ul>
            ) : null}
          </div>
        </Panel>
      ) : null}
    </>
  );
}
