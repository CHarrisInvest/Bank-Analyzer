/** The lines of business on the Risk screens (10 §§3, 12; 12_business_lines.md; Stage 35, F2): what each is held to and has at risk, its reviews, and its license. */
import { riskLinesUi } from '@denovo/config';
import type { LineRules, MonthRef } from '@denovo/sim';
import { Panel, cx, formatMoney } from '@denovo/ui';
import { dollarsOf, monthNameAt, share } from '../../figures';
import { limitBasis, limitName, limitStanding, licenseText, reviewRows } from '../../risk-lines';
import { useGame } from '../../state/game';
import { useView } from '../../state/use-view';
import { lineName, pageLink, type BusinessesView } from '../businesses/words';
import { TableScroll } from '../../components/TableScroll';
import table from '../decision-table.module.css';

const words = riskLinesUi;
const cents = (value: number) => formatMoney(dollarsOf(value));
const Line = ({ id, line }: { readonly id: number; readonly line: string }) => <a href={pageLink(id)}>{lineName(line)}</a>;

/** Each limit of a business with where it stands. */
export function LineLimitsPanel({ rules }: { readonly rules: Pick<LineRules, 'limits'> }) {
  const { limits } = rules;
  return (
    <Panel title="The businesses" flush>
      {limits.length === 0 ? null : (
        <TableScroll plain label="The businesses, sideways">
          <table className={cx(table.table, table.wrapHead)} aria-label="Limits of the businesses">
            <thead>
              <tr>
                <th scope="col">Business and limit</th>
                <th scope="col" className={table.num}>At most</th>
                <th scope="col" className={table.num}>It has</th>
                <th scope="col">Standing</th>
              </tr>
            </thead>
            <tbody>
              {limits.map((one) => {
                const { says, inside } = limitStanding(one);
                return (
                  <tr key={`${String(one.id)}.${one.kind}`}>
                    <th scope="row" className={table.lead}>
                      <Line {...one} />
                      <div className={table.under}>{`${limitName(one)}. ${limitBasis(one)}`}</div>
                    </th>
                    <td className={table.num}>{cents(one.limit)}</td>
                    <td className={table.num}>{cents(one.stands)}</td>
                    <td className={cx(table.prose, inside === false && table.outside)}>{says}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableScroll>
      )}
      <p className={table.note}>{limits.length === 0 ? words.noLimits : words.limitsNote}</p>
    </Panel>
  );
}

/** What each business has at risk, beside the bank's capital. `totalCapital`: dollars; nothing before it is measured. */
export function LineConcentrationsPanel({ rules, totalCapital }: { readonly rules: Pick<LineRules, 'limits'>; readonly totalCapital: number }) {
  // What is no exposure of the bank's (swaps signed in a year) is told among the limits alone.
  const held = rules.limits.map((one) => ({ ...one, risk: one.atRisk ?? one.stands })).filter((one) => one.kind !== 'swapsYear' && one.risk > 0);
  return (
    <Panel title="What the businesses have at risk" flush>
      {held.length === 0 ? null : (
        <TableScroll plain label="What the businesses have at risk, sideways">
          <table className={cx(table.table, table.wrapHead)} aria-label="What the businesses have at risk">
            <thead>
              <tr>
                <th scope="col">Business</th>
                <th scope="col" className={table.num}>At risk</th>
                <th scope="col" className={table.num}>Of the bank’s total capital</th>
                <th scope="col" className={table.num}>Of its limit</th>
              </tr>
            </thead>
            <tbody>
              {held.map((one) => (
                <tr key={`${String(one.id)}.${one.kind}`}>
                  <th scope="row" className={table.lead}>
                    <Line {...one} />
                    <div className={table.under}>{limitName(one)}</div>
                  </th>
                  <td className={table.num}>{cents(one.risk)}</td>
                  <td className={table.num}>{totalCapital > 0 ? share(dollarsOf(one.risk) / totalCapital) : ''}</td>
                  <td className={cx(table.num, !one.closing && one.stands > one.limit && table.outside)}>{one.limit > 0 ? share(one.stands / one.limit) : 'Past it: the limit is nothing now'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
      )}
      <p className={table.note}>{held.length === 0 ? 'No business of the bank’s has money at risk under a limit of its own.' : words.concentrationsNote}</p>
    </Panel>
  );
}

/** The reviews and licenses of the businesses, beside the bank's own applications. */
export function LineReviews({ cases, rules, now }: { readonly cases: BusinessesView['cases']; readonly rules: Pick<LineRules, 'licenses'>; readonly now: MonthRef }) {
  const rows = reviewRows(cases, now), queued = cases.filter((one) => one.status === 'queued'), { licenses } = rules, say = words.reviews;
  return (
    <>
      <Panel title="Reviews of the businesses" flush>
        {rows.length + queued.length === 0 ? null : (
          <TableScroll plain label="Reviews of the businesses, sideways">
            <table className={cx(table.table, table.wrapHead)} aria-label="Reviews of the businesses">
              <thead>
                <tr>
                  <th scope="col">Business and review</th>
                  <th scope="col">Filed</th>
                  <th scope="col">Decided</th>
                  <th scope="col" className={table.num}>Cost</th>
                </tr>
              </thead>
              <tbody>
                {queued.map((one) => (
                  <tr key={`queued.${String(one.id)}`}>
                    <th scope="row" className={table.lead}><Line id={one.id} line={one.terms.line} /></th>
                    <td colSpan={3} className={table.prose}>{say.unfiled}</td>
                  </tr>
                ))}
                {rows.map((one) => (
                  <tr key={one.key}>
                    <th scope="row" className={table.lead}>
                      <Line {...one} />
                      <div className={table.under}>{one.what}</div>
                    </th>
                    <td>{one.filed === null ? '' : monthNameAt(now, one.filed)}</td>
                    <td className={cx(table.prose, one.refused && table.outside)}>{one.says}</td>
                    <td className={table.num}>{one.cost > 0 ? formatMoney(one.cost) : 'Nothing'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
        )}
        <p className={table.note}>{rows.length + queued.length === 0 ? say.none : say.note}</p>
      </Panel>
      <Panel title={words.licenses.title} flush>
        {licenses.length === 0 ? null : (
          <TableScroll plain label={`${words.licenses.title}, sideways`}>
            <table className={cx(table.table, table.wrapHead)} aria-label={words.licenses.title}>
              <thead>
                <tr>
                  <th scope="col">Business</th>
                  <th scope="col">State</th>
                  <th scope="col">Its license</th>
                </tr>
              </thead>
              <tbody>
                {licenses.map((one) => {
                  const { says, due } = licenseText(one, cases.some((x) => x.id === one.id && (x.status === 'runoff' || x.standing.seized)), now);
                  return (
                    <tr key={`${String(one.id)}.${one.state}.${String(one.until)}`}>
                      <th scope="row"><Line {...one} /></th>
                      <td>{one.state}</td>
                      <td className={cx(table.prose, due && table.outside)}>{says}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableScroll>
        )}
        <p className={table.note}>{licenses.length === 0 ? words.licenses.none : words.licenses.note}</p>
      </Panel>
    </>
  );
}
/** The same with what it reads. */
export function LineReviewsOfGame() {
  const view = useView(async (engine) => ({ cases: (await engine.businesses()).cases, rules: await engine.lineRules() }), []), now = useGame((s) => s.shell)?.month;
  return view && now ? <LineReviews {...view} now={now} /> : null;
}
