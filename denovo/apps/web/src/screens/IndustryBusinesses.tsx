/** Industry > Businesses: what the other banks' own businesses bring them, how many start and close one, whose clients they win, and what of it is estimated (14 §§4.1 to 4.5; Stage 35, F3). */
import { businessesUi, linesBeyondUi, performanceUi } from '@denovo/config';
import type { IndustryBusinessesView } from '@denovo/sim';
import { Panel, cx, formatMoney, formatNumber } from '@denovo/ui';
import { change, share } from '../figures';
import { useView } from '../state/use-view';
import { TableScroll } from '../components/TableScroll';
import table from './decision-table.module.css';
import styles from './Markets.module.css';

const words = linesBeyondUi.industry;
type Family = IndustryBusinessesView['families'][number];
/** What is left of a dollar earned after what it costs, as the family's costs are reckoned; null for one that shows no cost of its own, or earns nothing. */
export const leftOf = ({ income, paid, people }: Pick<Family, 'income' | 'paid' | 'people'>): number | null => (income > 0 && paid + people > 0 ? (income - paid - people) / income : null);
/** The names of a line of the spec's list: those the player knows it by, where it is a line of the catalog or a book of the bank's. */
export const namesOf = ({ id, line }: Pick<IndustryBusinessesView['catalog'][number], 'id' | 'line'>): readonly string[] =>
  words.named[String(id)]?.map((one) => businessesUi.lines[one]?.name ?? performanceUi.lines[one as keyof typeof performanceUi.lines] ?? line) ?? [line];
/** A share of a whole that is neither none of it nor all of it. */
const roughly = (part: number) => (part > 0 && part < 0.01 ? 'under 1%' : part < 1 && part > 0.99 ? 'over 99%' : share(part));
/** Whose clients a family wins, in sentences; nothing for one that nobody is won for. */
export function clientTexts({ family, moves, share: part }: Pick<Family, 'family' | 'moves' | 'share'>): string[] {
  if (moves === null) return [];
  const loans = family === 'mortgageBanking';
  return [
    (loans ? words.movesLoans : words.moves).replace('{moves}', share(moves)).replace('{whom}', part === null ? words.alone : words.among),
    ...(part === null ? [] : [words.share.replace('{share}', roughly(part)).replace('{rest}', roughly(1 - part))]),
    loans ? words.yoursLoans : words.yours,
  ];
}

export function IndustryBusinesses({ view }: { readonly view: IndustryBusinessesView }) {
  const { families, catalog, rest } = view, name = (row: Family) => words.families[row.family].name;
  const contested = families.filter((row) => row.moves !== null), apart = catalog.filter((one) => one.family === null);
  return (
    <div className={styles.page}>
      <Panel title={words.title} flush>
        <TableScroll plain label={`${words.title}, sideways`}>
          <table className={cx(table.table, table.wrapHead)} aria-label={words.title}>
            <thead>
              <tr>
                <th scope="col">Business</th>
                <th scope="col" className={table.num}>Banks that have it</th>
                <th scope="col" className={table.num}>Income, a year</th>
                <th scope="col" className={table.num}>Since it was filed</th>
                <th scope="col" className={table.num}>Left after its costs</th>
              </tr>
            </thead>
            <tbody>
              {families.map((row) => {
                const left = leftOf(row);
                return (
                  <tr key={row.family}>
                    <th scope="row" className={table.lead}>
                      {name(row)}
                      <div className={table.under}>{words.families[row.family].says}</div>
                    </th>
                    <td className={table.num}>{formatNumber(row.banks)}</td>
                    <td className={table.num}>{formatMoney(row.income)}</td>
                    <td className={table.num}>{row.filed > 0 ? change(row.income / row.filed - 1) : 'Nothing filed'}</td>
                    <td className={table.num}>{left === null ? 'Not reckoned' : share(left)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableScroll>
        <p className={table.note}>{words.note}</p>
      </Panel>

      <Panel title={words.ways} flush>
        <TableScroll plain label={`${words.ways}, sideways`}>
          <table className={cx(table.table, table.wrapHead)} aria-label={words.ways}>
            <thead>
              <tr>
                <th scope="col">Business</th>
                <th scope="col" className={table.num}>Growing a new one</th>
                <th scope="col" className={table.num}>Lost money last year, still open</th>
                <th scope="col" className={table.num}>Closing theirs</th>
              </tr>
            </thead>
            <tbody>
              {families.map((row) => (
                <tr key={row.family}>
                  <th scope="row">{name(row)}</th>
                  {row.moves === null ? (
                    <td colSpan={3} className={table.prose}>{words.never}</td>
                  ) : (
                    [row.starting, row.losing, row.closing].map((banks, i) => (
                      <td key={i} className={table.num}>{banks > 0 ? formatNumber(banks) : 'None'}</td>
                    ))
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
        <p className={table.note}>{words.waysNote}</p>
      </Panel>

      <Panel title={words.clients}>
        <div className={table.stack}>
          {contested.map((row) => (
            <section key={row.family} aria-label={name(row)}>
              <h3>{name(row)}</h3>
              <p>{clientTexts(row).join(' ')}</p>
            </section>
          ))}
        </div>
      </Panel>

      <Panel title={words.estimated}>
        <div className={table.stack}>
          <p>{words.known}</p>
          <p>{words.costs}</p>
          {families.map((row) => (
            <p key={row.family}>{`${name(row)}. ${words.covers} ${catalog.filter((one) => one.family === row.family).flatMap(namesOf).join('; ') || 'what each bank filed as trading revenue'}.`}</p>
          ))}
          <p>{words.restSays.replace('{rest}', formatMoney(rest))}</p>
          <details>
            <summary>{words.restLines}</summary>
            <ul className={table.plainText}>
              {apart.flatMap(namesOf).map((name) => (
                <li key={name}>{name}</li>
              ))}
            </ul>
          </details>
        </div>
      </Panel>
    </div>
  );
}

/** `banks`: whether the game has other banks at all: their businesses are there from the first month played. */
export function WithoutBusinesses({ banks }: { readonly banks: boolean }) {
  return (
    <Panel title="Industry">
      <p className={table.muted}>{banks ? words.early : 'This game was started without the other banks, so there is no industry to show. A game founded with the full data set has every bank in it.'}</p>
    </Panel>
  );
}
export function IndustryBusinessesScreen() {
  const answer = useView(async (engine) => ({ view: await engine.industryBusinesses(), peers: await engine.peers() }), []);
  if (!answer) return null;
  return answer.view ? <IndustryBusinesses view={answer.view} /> : <WithoutBusinesses banks={answer.peers !== null} />;
}
