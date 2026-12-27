/** What storms and failed companies still do to the bank (04 §5; Stage 33; Stage 35, F2): the counties struck with what is still to come, the offices shut, who is down, and what the player must start again. */
import { businessesUi, riskLinesUi } from '@denovo/config';
import type { MonthRef, PartnershipsView, ShocksView } from '@denovo/sim';
import { Panel, cx, formatMoney } from '@denovo/ui';
import type { Place } from '../../data/assets';
import type { NetworkScreen } from '../../engine/api';
import { monthNameAt, share } from '../../figures';
import { aidText, askRows, nationText, rebuildingText } from '../../risk-lines';
import { Relied } from '../businesses/Partnerships';
import { lineName, pageLink } from '../businesses/words';
import { KIND_NAMES } from '../network/Offices';
import { TableScroll } from '../../components/TableScroll';
import table from '../decision-table.module.css';
import styles from './Economy.module.css';
import { hazardName } from './hazards';

const words = riskLinesUi;

function Struck({ shocks, places, now }: { readonly shocks: ShocksView; readonly places: readonly Place[]; readonly now: MonthRef }) {
  const say = words.storms, { own } = shocks, nation = shocks.drawn ? nationText(shocks, now) : null;
  return (
    <Panel title={say.title} flush>
      {own.length === 0 ? null : (
        <TableScroll plain label={`${say.title}, sideways`}>
          <table className={cx(table.table, table.wrapHead)} aria-label={say.title}>
            <thead>
              <tr>
                <th scope="col">County and storm</th>
                <th scope="col" className={table.num}>Destroyed</th>
                <th scope="col">Insurers’ and federal money to accounts</th>
                <th scope="col">Loans to rebuild</th>
              </tr>
            </thead>
            <tbody>
              {own.map((row) => {
                const place = places[row.county];
                return (
                  <tr key={`${String(row.month)}.${String(row.county)}`}>
                    <th scope="row" className={table.lead}>
                      {place ? `${place.name}, ${place.state}` : 'A county of the bank’s'}
                      <div className={table.under}>{`${row.hazards.map((id, i) => (i === 0 ? hazardName(id) : hazardName(id).toLowerCase())).join(' and ')}, ${monthNameAt(now, row.month)}`}</div>
                    </th>
                    <td className={table.num}>
                      {row.destroyed > 0 ? formatMoney(row.destroyed) : say.unknownValue}
                      <div className={table.under}>{`${share(row.damage, 1)} of its buildings`}</div>
                    </td>
                    <td className={table.prose}>{row.aid > 0 ? `${formatMoney(row.aid)} in all. ${aidText(row, now)}` : say.unknownValue}</td>
                    <td className={table.prose}>{row.rebuilding > 0 ? `${formatMoney(row.rebuilding)} in all. ${rebuildingText(row, now)}` : say.unknownValue}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableScroll>
      )}
      <p className={table.note}>{own.length > 0 ? say.note : shocks.drawn ? say.none : say.undrawn}</p>
      {nation ? <p className={table.note}>{nation}</p> : null}
    </Panel>
  );
}

function Shut({ shocks, offices, now }: { readonly shocks: ShocksView; readonly offices: NetworkScreen['offices']; readonly now: MonthRef }) {
  const say = words.shut, shut = shocks.shut.flatMap(({ office, opens }) => { const found = offices.find((one) => one.id === office); return found ? [{ ...found, opens }] : []; });
  return (
    <Panel title={say.title} flush>
      {shut.length === 0 ? null : (
        <TableScroll plain label={`${say.title}, sideways`}>
          <table className={cx(table.table, table.wrapHead)} aria-label={say.title}>
            <thead>
              <tr>
                <th scope="col">Office</th>
                <th scope="col">Until</th>
              </tr>
            </thead>
            <tbody>
              {shut.map((one) => (
                <tr key={one.id}>
                  <th scope="row" className={table.lead}>
                    {`${KIND_NAMES[one.kind] ?? 'Office'} in ${one.label}`}
                    {one.main ? <div className={table.under}>The main office</div> : null}
                  </th>
                  <td className={cx(table.prose, table.outside)}>{say.opens.replace('{month}', monthNameAt(now, one.opens))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
      )}
      {shocks.headOffice !== null ? <p className={cx(table.note, table.outside)}>{say.main.replace('{month}', monthNameAt(now, shocks.headOffice))}</p> : null}
      <p className={table.note}>{shut.length === 0 ? say.none : say.note}</p>
      {shocks.officeCost > 0 ? <p className={table.note}>{say.cost.replace('{amount}', formatMoney(shocks.officeCost))}</p> : null}
    </Panel>
  );
}

function Asks({ partnerships, headOffice, now }: { readonly headOffice: number | null; readonly partnerships: Pick<PartnershipsView, 'relied' | 'businesses'>; readonly now: MonthRef }) {
  const say = words.asks, rows = askRows(partnerships, headOffice, now), down = partnerships.businesses.length > 0 && (headOffice !== null || partnerships.relied.some((row) => row.back !== null && row.stops.length > 0)), others = partnerships.businesses.length > rows.length;
  return (
    <Panel title={say.title} flush>
      {rows.length === 0 ? null : (
        <TableScroll plain label={`${say.title}, sideways`}>
          <table className={cx(table.table, table.wrapHead)} aria-label={say.title}>
            <thead>
              <tr>
                <th scope="col">Business</th>
                <th scope="col">What it waits for</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <th scope="row"><a href={pageLink(row.id)}>{lineName(row.line)}</a></th>
                  <td className={cx(table.prose, table.outside)}>{row.says}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
      )}
      {rows.length === 0 ? <p className={table.note}>{say.none}</p> : null}
      {down && others ? <p className={table.note}>{rows.length === 0 ? businessesUi.headOffice.alone : say.noteDown}</p> : null}
    </Panel>
  );
}

export interface StormsProps {
  readonly shocks: ShocksView;
  readonly partnerships: PartnershipsView;
  readonly offices: NetworkScreen['offices'];
  readonly places: readonly Place[];
  readonly now: MonthRef;
}
export function Storms({ shocks, partnerships, offices, places, now }: StormsProps) {
  return (
    <>
      <Struck shocks={shocks} places={places} now={now} />
      <div className={styles.pair}>
        <Shut shocks={shocks} offices={offices} now={now} />
        <Asks partnerships={partnerships} headOffice={shocks.headOffice} now={now} />
      </div>
      <Relied view={partnerships} now={now} />
    </>
  );
}
