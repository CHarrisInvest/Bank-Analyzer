/**
 * The Marketing screens that show and do not decide (11 §4.5, §5): brand by county, media market and
 * nation, and what marketing brought, as the bank measures it by last touch and, once its data warehouse
 * is live, as it truly was; with the compliance overlay and what is spent on the bank's own customers.
 */
import { TableScroll } from '../../components/TableScroll';
import { MARKETING_TARGETS, marketingConfig } from '@denovo/config';
import type { MarketingView } from '@denovo/sim';
import { Figure, Figures, Panel, cx, formatMoney } from '@denovo/ui';
import { NOTED } from '../../components/noted';
import { useCountyNames } from '../../data/county-names';
import { share } from '../../figures';
import { MARKETING_CHANNEL_NAMES, MARKETING_TARGET_NAMES, timesText } from '../../labels';
import { useView } from '../../state/use-view';
import table from '../decision-table.module.css';
import styles from '../Markets.module.css';

const money = (value: number | null) => (value === null ? '' : formatMoney(value));
const tenth = (value: number | null) => (value === null ? '' : value.toFixed(1));

function Brand({ view }: { readonly view: MarketingView }) {
  const countyName = useCountyNames();
  const { brand } = view;
  return (
    <div className={styles.page}>
      <Panel title="How well the bank is known">
        <div className={table.stack}>
          <Figures className={NOTED}>
            {brand.counties[0] ? (
              <Figure label={`In ${countyName(brand.counties[0].county)}`} value={share(brand.counties[0].awareness)}>
                <span>{`of households know the bank; its offices alone would make ${share(brand.counties[0].presence)} know it`}</span>
              </Figure>
            ) : null}
            <Figure label="Across the nation" value={share(brand.national, 2)} />
          </Figures>
          <p className={table.muted}>
            Brand is a stock: each month it moves {share(marketingConfig.brand.decay, 1)} of the way toward what holds it up (the bank’s offices, what it spends on brand and its presence, and how satisfied its customers are), so it is built slowly and fades slowly. Brand multiplies what performance
            channels bring, and what is built beyond what the offices alone make known draws customers to the bank.
          </p>
        </div>
      </Panel>
      <Panel title="By county" flush>
        {brand.counties.length > 0 ? (
          <TableScroll>
            <table className={cx(table.table, table.wrapHead)}>
              <thead>
                <tr>
                  <th scope="col">County</th>
                  <th scope="col" className={table.num}>
                    Know the bank
                  </th>
                  <th scope="col" className={table.num}>
                    From its offices alone
                  </th>
                  <th scope="col" className={table.num}>
                    Built in the county
                  </th>
                  <th scope="col" className={table.num}>
                    In its media market
                  </th>
                </tr>
              </thead>
              <tbody>
                {brand.counties.map((county) => (
                  <tr key={county.county}>
                    <th scope="row">{countyName(county.county)}</th>
                    <td className={table.num}>{share(county.awareness)}</td>
                    <td className={table.num}>{share(county.presence)}</td>
                    <td className={table.num}>{share(county.local)}</td>
                    <td className={table.num}>{share(county.market)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
        ) : (
          <p className={table.note}>The bank is in no county market, so no brand is measured for it.</p>
        )}
        <p className={table.note}>A media market is a county’s metropolitan area, or the county where it is in none: television, radio and display are bought there, and reach every county in it.</p>
      </Panel>
    </div>
  );
}

export function BrandScreen() {
  const view = useView((engine) => engine.marketing(), []);
  return view ? <Brand view={view} /> : null;
}

function Results({ view }: { readonly view: MarketingView }) {
  const targets = view.targets.filter((target) => target.yearSpent > 0.5 || target.spent > 0.5);
  const incremental = view.incremental;
  const spentChannels = view.channels.filter((channel) => channel.spent > 0.5);
  const cell = (channel: string, target: string) => view.cells.find((c) => c.channel === channel && c.target === target);
  const { compliance, retention } = view;
  return (
    <div className={styles.page}>
      <Panel title="What marketing brought, as measured" flush>
        <TableScroll>
          <table className={cx(table.table, table.wrapHead)}>
            <thead>
              <tr>
                <th scope="col">Aimed at</th>
                <th scope="col" className={table.num}>
                  Spent, last year
                </th>
                <th scope="col" className={table.num}>
                  Customers credited by last touch
                </th>
                <th scope="col" className={table.num}>
                  Cost each, as measured
                </th>
                <th scope="col" className={table.num}>
                  Cost each of a tenth more spent
                </th>
                <th scope="col" className={table.num}>
                  A customer is worth
                </th>
                <th scope="col" className={table.num}>
                  Months to pay back
                </th>
              </tr>
            </thead>
            <tbody>
              {targets.map((target) => (
                <tr key={target.id}>
                  <th scope="row">{MARKETING_TARGET_NAMES[target.id] ?? target.id}</th>
                  <td className={table.num}>{formatMoney(target.yearSpent)}</td>
                  <td className={table.num}>{Math.round(target.yearObserved).toString()}</td>
                  <td className={table.num}>{money(target.observedCac)}</td>
                  <td className={table.num}>{money(target.marginalCac)}</td>
                  <td className={table.num}>{money(target.value)}</td>
                  <td className={table.num}>{tenth(target.observedPaybackMonths)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
        <p className={table.note}>
          Each customer who comes is credited to the last campaign that touched it, as the bank’s own systems count, and within about {share(marketingConfig.measurement.noise)} of the count: performance channels are credited more than their share, brand less, and some who would have come anyway are
          claimed. A customer’s worth is its margin over the years a customer of its kind stays; the months to pay back are what it cost, as measured, over its margin a month.
        </p>
      </Panel>
      {incremental ? (
        <Panel title="What it truly brought" flush>
          <TableScroll>
            <table className={cx(table.table, table.wrapHead)}>
              <thead>
                <tr>
                  <th scope="col">Aimed at</th>
                  <th scope="col" className={table.num}>
                    Won by marketing, last year
                  </th>
                  <th scope="col" className={table.num}>
                    Came of themselves
                  </th>
                  <th scope="col" className={table.num}>
                    Marketing’s lift
                  </th>
                  <th scope="col" className={table.num}>
                    Cost each
                  </th>
                  <th scope="col" className={table.num}>
                    Cost each of a tenth more
                  </th>
                </tr>
              </thead>
              <tbody>
                {incremental.targets
                  .filter((target) => targets.some((t) => t.id === target.id))
                  .map((target) => (
                    <tr key={target.id}>
                      <th scope="row">{MARKETING_TARGET_NAMES[target.id] ?? target.id}</th>
                      <td className={table.num}>{Math.round(target.yearWon).toString()}</td>
                      <td className={table.num}>{Math.round(target.yearOrganic).toString()}</td>
                      <td className={table.num}>{target.lift === null ? '' : share(target.lift)}</td>
                      <td className={table.num}>{money(target.cac)}</td>
                      <td className={table.num}>{money(target.marginalCac)}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </TableScroll>
          <p className={table.note}>The data warehouse matches every account opened to every campaign and to those who came without one: what marketing won beyond those who would have come anyway.</p>
        </Panel>
      ) : (
        <Panel title="What it truly brought">
          <p className={table.muted}>
            Without a data warehouse the bank cannot tell those marketing won from those who would have come anyway. It is an upgrade on <a href="#/play/operations/technology">Operations, Technology and systems</a>.
          </p>
        </Panel>
      )}
      {spentChannels.length > 0 ? (
        <Panel title="Last month by channel" flush>
          <TableScroll>
            <table className={cx(table.table, table.wrapHead)}>
              <thead>
                <tr>
                  <th scope="col">Channel</th>
                  <th scope="col" className={table.num}>
                    Spent
                  </th>
                  {MARKETING_TARGETS.filter((t) => targets.some((target) => target.id === t)).map((t) => (
                    <th key={t} scope="col" className={table.num}>
                      {MARKETING_TARGET_NAMES[t] ?? t}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {spentChannels.map((channel) => (
                  <tr key={channel.id}>
                    <th scope="row">{MARKETING_CHANNEL_NAMES[channel.id] ?? channel.id}</th>
                    <td className={table.num}>{formatMoney(channel.spent)}</td>
                    {MARKETING_TARGETS.filter((t) => targets.some((target) => target.id === t)).map((t) => {
                      const entry = cell(channel.id, t);
                      return (
                        <td key={t} className={table.num}>
                          {entry && entry.spent > 0.5 ? entry.observed.toFixed(1) : ''}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
          <p className={table.note}>Customers credited to each channel last month, by what it was aimed at.</p>
        </Panel>
      ) : null}
      <Panel title="The bank’s own customers, and compliance">
        <Figures className={NOTED}>
          <Figure label="Spent on each customer the bank has, last month" value={formatMoney(retention.perCustomer, { decimals: 2 })}>
            <span>{`email, CRM and in-app: cross-sell ${timesText(retention.crossSell)}, attrition ${timesText(retention.attrition)}`}</span>
          </Figure>
          <Figure label="Disclosure reviews, last month" value={formatMoney(compliance.disclosure)} />
          <Figure label="Lending marketing’s reach into low- and moderate-income counties" value={share(compliance.lowModerate)}>
            <span>{compliance.flagged ? 'of the area’s: under what fair lending expects, flagged' : 'of the area’s'}</span>
          </Figure>
          <Figure label="Spent on teaser offers" value={share(compliance.teaser)} />
          <Figure label="The odds of a consumer compliance finding" value={timesText(compliance.odds)} />
        </Figures>
      </Panel>
    </div>
  );
}

export function ResultsScreen() {
  const view = useView((engine) => engine.marketing(), []);
  return view ? <Results view={view} /> : null;
}
