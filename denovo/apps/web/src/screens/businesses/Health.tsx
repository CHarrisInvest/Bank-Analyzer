/** Businesses > Business health (12_business_lines.md §6): the lines by what they bring in or by their trend, what of a change came from volume and what from price, how far each business is from covering its costs, and the way overhead is shared among them, both ways beside each other before one is signed. */
import { businessHealthUi, performanceUi } from '@denovo/config';
import type { BreakEvenRow, HealthRow, HealthView, MonthRef, PerformanceGap } from '@denovo/sim';
import { Button, cx, Field, Figure, Figures, formatMoney, Panel, SegmentedControl, Select, SubHeading } from '@denovo/ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import { NOTED } from '../../components/noted';
import { SignedOrders } from '../../components/SignedOrders';
import { TableScroll } from '../../components/TableScroll';
import { monthName } from '../../labels';
import { useGame } from '../../state/game';
import { useAsk, type Answer } from '../../state/use-ask';
import table from '../decision-table.module.css';
import { countedText } from './family/capital-markets-words';
import styles from './Businesses.module.css';
import { Kept } from './Kept';
import { measureText } from './catalog-words';
import { againstText, cameOrWent, distanceShort, flipText, groupOf, isLine, moved, movedExact, paceText, readingOfRow, readingText, sorted, volumeLines, type HealthSpan, type Sharing, type Sorting } from './health-words';
import { SignOrder, TopicWords } from './Orders';
import { exact, gapText, kindText, officesIn, officeTexts, performancePath, rowNames } from './performance-words';
import { center, rowId, show } from './use-chosen';
import { lineName, pageLink } from './words';

const words = businessHealthUi;
const SPANS = (Object.keys(words.spans) as HealthSpan[]).map((value) => ({ value, label: words.spans[value] }));
const SORTS = (Object.keys(words.sorts) as Sorting[]).map((value) => ({ value, label: words.sorts[value] }));
const WAYS = (Object.keys(words.sharing.ways) as Sharing[]).map((value) => ({ value, label: words.sharing.ways[value].name }));

/** The answer of this month while the next is on its way: an order signed here changes the game, and the page stands where the reader is until its figures are read again. */
function useHeld<T>({ value, pending }: Answer<T>, period: number): T | null {
  const held = useRef<{ readonly period: number; readonly value: T } | null>(null);
  if (value !== null) held.current = { period, value };
  return value ?? (pending && held.current?.period === period ? held.current.value : null);
}

interface Named extends HealthRow {
  readonly name: string;
  readonly breakEven: BreakEvenRow | undefined;
}

const Money = ({ cents, signed }: { readonly cents: number; readonly signed?: boolean }) => (
  <td className={table.num} title={signed ? movedExact(cents) : exact(cents)}>
    {signed ? moved(cents) : formatMoney(cents / 100)}
  </td>
);
/** The change of a line and what of it is volume, price and neither. */
function Change({ row }: { readonly row: HealthRow }) {
  const { change } = row;
  if (!change) return <td colSpan={4} className={cx(table.prose, styles.unstated, styles.aside, styles.words)}>{words.change.none}</td>;
  return (
    <>
      <Money cents={change.pretax} signed />
      {change.volume === null || change.price === null ? (
        <td colSpan={2} className={cx(table.num, styles.unstated)}>
          {words.change.untold}
        </td>
      ) : (
        <>
          <Money cents={change.volume} signed />
          <Money cents={change.price} signed />
        </>
      )}
      <Money cents={change.pretax - (change.volume ?? 0) - (change.price ?? 0)} signed />
    </>
  );
}

/** Every line in the order asked for, each with how it does in a sentence. */
export function Lines({ view, rows, by, chosen, pending, onChoose }: { readonly view: HealthView; readonly rows: readonly Named[]; readonly by: Sorting; readonly chosen: string | null; /** Whether the break-evens are still being worked out. */ readonly pending: boolean; readonly onChoose: (key: string) => void }) {
  const { totals } = view, order = (one: Sorting) => (by === one ? { 'aria-sort': 'descending' as const } : {});
  return (
    <TableScroll label="The lines, sideways">
      <table aria-label="The lines and their results" className={cx(table.table, table.wrapHead, styles.catalog, styles.partners, styles.health)}>
        <thead>
          <tr>
            <th scope="col" className={styles.name}>Line</th>
            <th scope="col" className={table.num} {...order('contribution')}>Before tax</th>
            <th scope="col" className={table.num}>Net income</th>
            <th scope="col" className={table.num} {...order('trend')}>Change before tax</th>
            <th scope="col" className={table.num}>Of it volume</th>
            <th scope="col" className={table.num}>Of it price</th>
            <th scope="col" className={table.num}>Neither</th>
            <th scope="col" className={cx(styles.toGo, styles.aside)}>To cover its costs</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const { figures: f } = row, line = isLine(row), far = distanceShort(row.kind === 'book' ? undefined : row.breakEven);
            const office = view.offices.find((one) => one.line === row.line), inside = officesIn(row, { cut: 'line', offices: view.offices }).length > 0;
            return (
              <tr key={row.key} className={cx(chosen === row.key && styles.asked)}>
                <th scope="row" {...(chosen === row.key ? { 'aria-current': 'true' as const } : {})}>
                  <button type="button" id={rowId(row.key)} className={styles.choose} aria-pressed={chosen === row.key} onClick={() => onChoose(row.key)}>
                    {row.name}
                  </button>
                  <span className={styles.what}>{office ? performanceUi.offices.short.replace('{row}', lineName(office.row)) : line ? words.readings[readingOfRow(row)] : kindText(row, 'line')}</span>
                </th>
                <Money cents={f.pretax} />
                <Money cents={f.net} />
                <Change row={row} />
                <td className={cx(table.prose, styles.aside)}>
                  {!line ? '' : pending && row.kind === 'business' ? (
                    'Being worked out'
                  ) : row.kind === 'business' && !row.breakEven ? (
                    inside ? performanceUi.offices.far : words.breakEven.over.short
                  ) : (
                    <>
                      <span className={cx(row.kind === 'book' && styles.unstated)}>{far.says}</span>
                      {far.unit ? <span className={cx(styles.said, styles.unstated)}>{far.unit}</span> : null}
                    </>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr className={cx(table.sum)}>
            <th scope="row">The whole company</th>
            <Money cents={totals.pretax} />
            <Money cents={totals.net} />
            {totals.change ? (
              <>
                <Money cents={totals.change.pretax} signed />
                <Money cents={totals.change.volume ?? 0} signed />
                <Money cents={totals.change.price ?? 0} signed />
                <Money cents={totals.change.pretax - (totals.change.volume ?? 0) - (totals.change.price ?? 0)} signed />
              </>
            ) : (
              <td colSpan={4} className={cx(table.prose, styles.unstated, styles.aside, styles.words)}>{words.change.none}</td>
            )}
            <td />
          </tr>
        </tfoot>
      </table>
    </TableScroll>
  );
}

/** A business's own study: what it does now, what it must reach, and what lies between. */
function Distance({ row }: { readonly row: BreakEvenRow }) {
  const { breakEven, why } = words, { measure } = row;
  const pace = paceText(row), none = row.why === null ? '' : why[row.why].short;
  if (measure === null) return <p>{why[row.why ?? 'unknown'].says}</p>;
  return (
    <>
      <Figures className={NOTED} label="How far it is from covering its costs">
        <Figure label="It does now" value={volumeLines(row, row.now, '').join(', ')}>
          <span>{[`Counted in ${measureText(measure)}.`, pace].filter(Boolean).join(' ')}</span>
        </Figure>
        <Figure label="It covers its costs at" value={volumeLines(row, row.at, row.reached ? breakEven.reached : none).join(', ')}>
          <span>{row.why === null ? '' : why[row.why].says}</span>
        </Figure>
        {row.why === null ? (
          <Figure label="Still to go" value={row.reached ? 'Nothing' : volumeLines(row, row.distance, '').join(', ')} />
        ) : null}
        {row.most && row.why !== 'idle' ? (
          <Figure label="The most it can carry" value={volumeLines(row, row.most, '').join(', ')}>
            <span>{measure === 'closings' ? '' : breakEven.carry}</span>
          </Figure>
        ) : null}
      </Figures>
      {row.counted ? <p>{countedText(row.counted)}</p> : null}
    </>
  );
}

/** One line in full: how it does and on what sums, what its result changed by to the cent, and how far it is from covering its costs. */
export function LineHealth({ row, view, now, pending, onBack }: { readonly row: Named; readonly view: HealthView; readonly now: MonthRef; readonly pending: boolean; readonly onBack: () => void }) {
  const { change } = row, line = isLine(row), came = cameOrWent(row), business = row.breakEven?.id ?? row.business;
  const about = { cut: 'line' as const, offices: view.offices, rows: view.rows }, inside = officesIn(row, about), told = officeTexts(row, about), elsewhere = view.offices.find((one) => one.line === row.line);
  return (
    <Panel title={row.name} flush actions={<Button variant="quiet" onClick={onBack}>Back to the list</Button>}>
      <div className={cx(table.noteBlock, styles.reading)}>
        {elsewhere ? null : <p>{line ? <Kept text={readingText(row)} /> : `${kindText(row, 'line')}. It is no line of business, and stands here so that the lines add up to the company.`}</p>}
        {told.map((says) => (
          <p key={says}>
            <Kept text={says} />
          </p>
        ))}
        <p className={styles.links}>
          {business !== null && row.line !== null ? (
            <a className={styles.link} href={pageLink(business)}>
              {`Go to ${lineName(row.line)}`}
            </a>
          ) : null}
          {inside.map((one) => (
            <a key={one.id} className={styles.link} href={pageLink(one.id)}>
              {`Go to ${lineName(one.line)}`}
            </a>
          ))}
          <a className={styles.link} href={`#${performancePath}`}>
            See how each figure is reckoned under Performance
          </a>
        </p>
      </div>
      {elsewhere ? (
        <p className={table.note}>{performanceUi.offices.change.replace('{row}', lineName(elsewhere.row))}</p>
      ) : change ? (
        <>
          <TableScroll plain label="What its income changed by, sideways">
            <table className={cx(table.table, styles.reckoned)}>
              <caption className={cx(styles.caption, styles.inset)}>{`What its income before tax changed by: ${againstText(view, now)}`}</caption>
              <thead>
                <tr>
                  <th scope="col">What moved it</th>
                  <th scope="col">Kind</th>
                  <th scope="col" className={table.num}>
                    Amount
                  </th>
                  <th scope="col">What it is</th>
                </tr>
              </thead>
              <tbody>
                {change.parts.map((part) => (
                  <tr key={part.what}>
                    <th scope="row">{words.parts[part.what].name}</th>
                    <td>{groupOf(part.what)}</td>
                    <td className={table.num}>{movedExact(part.cents)}</td>
                    <td className={cx(table.prose, styles.prose)}>
                      <span>{words.parts[part.what].says}</span>
                    </td>
                  </tr>
                ))}
                <tr className={cx(table.sum)}>
                  <th scope="row">Change before tax</th>
                  <td />
                  <td className={table.num}>{movedExact(change.pretax)}</td>
                  <td className={cx(table.prose, styles.prose)}>
                    <span>{`After tax its income changed by ${movedExact(change.net)}.`}</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </TableScroll>
          {came || view.methods.length > 1 ? <p className={table.note}>{[came, view.methods.length > 1 && change.parts.some((part) => part.what === 'overhead') ? words.change.shared : null].filter(Boolean).join(' ')}</p> : null}
        </>
      ) : (
        <p className={table.note}>{againstText(view, now)}</p>
      )}
      {row.kind === 'business' ? (
        <div className={cx(table.noteBlock, styles.distance)}>
          <SubHeading className={styles.caption}>How far it is from covering its costs</SubHeading>
          {row.breakEven ? <Distance row={row.breakEven} /> : <p role="status">{pending ? 'Being worked out.' : inside.length > 0 ? performanceUi.offices.study : words.breakEven.over.says}</p>}
        </div>
      ) : null}
    </Panel>
  );
}

/** Every business at work or on its way, those that are part of another desk too, each in the measure its line is counted in. */
export function Distances({ rows }: { readonly rows: readonly BreakEvenRow[] }) {
  const { breakEven, why } = words;
  const cell = (lines: readonly string[]) => (
    <td className={cx(table.num, lines.every((text) => !/\d/.test(text)) && styles.wordy)}>
      {lines.map((text) => (
        <span key={text} className={styles.said}>
          {text}
        </span>
      ))}
    </td>
  );
  const served = rows.some((row) => row.host !== null);
  return (
    <Panel title="How far each business is from covering its costs" flush>
      <TableScroll label="How far each business is, sideways">
        <table aria-label="How far each business is from covering its costs" className={cx(table.table, table.wrapHead, styles.catalog, styles.partners, styles.health)}>
          <thead>
            <tr>
              <th scope="col" className={styles.name}>Business</th>
              <th scope="col" className={styles.counted}>Counted in</th>
              <th scope="col" className={table.num}>Now</th>
              <th scope="col" className={table.num}>Covers its costs at</th>
              <th scope="col" className={table.num}>Still to go</th>
              <th scope="col" className={table.num}>The most it can carry</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const pace = paceText(row), host = rows.find((one) => one.id === row.host);
              return (
                <tr key={row.id}>
                  <th scope="row">
                    <a className={styles.link} href={pageLink(row.id)}>
                      {lineName(row.line)}
                    </a>
                    {row.counted ? <span className={styles.what}>{countedText(row.counted)}</span> : null}
                    {host ? <span className={styles.what}>{`Part of ${lineName(host.line)}`}</span> : null}
                  </th>
                  {row.measure === null ? (
                    <td colSpan={5} className={table.prose}>{why[row.why ?? 'unknown'].says}</td>
                  ) : (
                    <>
                      <td className={table.prose}>
                        {measureText(row.measure)}
                        {pace ? <span className={cx(styles.said, styles.unstated)}>{pace}</span> : null}
                      </td>
                      {cell(volumeLines(row, row.now, ''))}
                      {row.why === null ? (
                        <>
                          {cell(volumeLines(row, row.at, breakEven.reached))}
                          {cell(row.reached ? [breakEven.reached] : volumeLines(row, row.distance, ''))}
                        </>
                      ) : (
                        <td colSpan={2} className={cx(table.prose, styles.aside)}>
                          {why[row.why].short}
                        </td>
                      )}
                      {cell(row.why === 'idle' ? ['Nothing now'] : volumeLines(row, row.most, 'As its limits allow'))}
                    </>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </TableScroll>
      <ul className={cx(table.noteBlock, styles.notes)}>
        {[breakEven.says, breakEven.before, breakEven.month, served ? breakEven.service : null, ...[...new Set(rows.flatMap((row) => (row.measure !== null && row.why !== null ? [row.why] : [])))].map((one) => `${why[one].short}: ${why[one].says.replace(/^./, (letter) => letter.toLowerCase())}`)]
          .filter((says) => says !== null)
          .map((says) => (
            <li key={says}>{says}</li>
          ))}
      </ul>
    </Panel>
  );
}

/** Both ways of sharing overhead beside each other, and the order that changes it: it moves no money. */
export function SharingOf({ view, rows, now, period }: { readonly view: HealthView; readonly rows: readonly Named[]; readonly now: MonthRef; readonly period: string }) {
  const { sharing } = words, { method, signed } = view, active = useGame((s) => s.shell)?.status === 'active';
  const [drafted, setDrafted] = useState<{ readonly period: number; readonly way: Sharing } | null>(null);
  const told = useRef<HTMLParagraphElement>(null), signing = useRef(false);
  // The button that signed it goes with the choice: the line that says so takes the focus once the game has it.
  useEffect(() => {
    if (signed !== null && signing.current) told.current?.focus();
    signing.current = false;
  }, [signed]);
  const way = signed ?? (drafted?.period === now.period ? drafted.way : method), draft = signed === null && way !== method;
  const other: Sharing = method === 'revenue' ? 'rwa' : 'revenue', shown = sorted(rows, 'contribution');
  const lower = (one: Sharing) => sharing.ways[one].name.replace(/^./, (letter) => letter.toLowerCase());
  return (
    <Panel title="How overhead is shared" flush>
      <div className={cx(table.noteBlock, styles.reading)}>
        <p>{sharing.says}</p>
        <p>
          <strong>{sharing.money}</strong>
        </p>
      </div>
      <TableScroll label="Both ways of sharing overhead, sideways">
        <table aria-label="Both ways of sharing overhead" className={cx(table.table, table.wrapHead, styles.catalog, styles.partners, styles.health)}>
          <caption className={cx(styles.caption, styles.inset)}>{`Income before tax, ${period}`}</caption>
          <thead>
            <tr>
              <th scope="col" className={styles.name}>Line</th>
              {([method, other] as const).map((one) => (
                <th key={one} scope="col" className={table.num}>
                  {sharing.ways[one].name}
                  <span className={styles.what}>{one === method ? 'In force' : signed === one ? `Signed for ${monthName(now)}` : 'The other way'}</span>
                </th>
              ))}
              <th scope="col" className={table.num}>The other way less this one</th>
              <th scope="col" className={styles.aside}>What would read otherwise</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((row) => (
              <tr key={row.key}>
                <th scope="row">{row.name}</th>
                <Money cents={row.either[method]} />
                <Money cents={row.either[other]} />
                <Money cents={row.either[other] - row.either[method]} signed />
                <td className={cx(table.prose, styles.aside)}>{isLine(row) ? (flipText(row, method, other) ?? <span className={styles.unstated}>Nothing</span>) : ''}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className={cx(table.sum)}>
              <th scope="row">The whole company</th>
              <Money cents={view.totals.pretax} />
              <Money cents={view.totals.pretax} />
              <Money cents={0} />
              <td className={cx(table.prose, styles.words, styles.aside)}>The same either way</td>
            </tr>
          </tfoot>
        </table>
      </TableScroll>
      <div className={cx(table.noteBlock, table.stack, styles.reading)}>
        {[...new Set(view.methods)].some((one) => one !== method) ? <p>{sharing.unshared}</p> : null}
        <TopicWords topic="businessAllocation" />
        {signed === null && active ? (
          <>
            <div>
              <span className={table.fieldLabel}>Share overhead</span>
              <SegmentedControl
                label="Share overhead"
                value={way}
                onValueChange={(next) => setDrafted({ period: now.period, way: next })}
                options={WAYS}
              />
            </div>
            <p className={table.muted}>{`${sharing.ways[way].says} ${sharing.when}`}</p>
            {draft ? (
              <SignOrder
                order={{ allocation: { method: way } }}
                sign="Share it this way"
                onSigned={() => {
                  signing.current = true;
                  setDrafted(null);
                }}
              />
            ) : (
              <p className={table.muted}>This is the way in force. Choose the other to see what it would do.</p>
            )}
          </>
        ) : null}
        <p ref={told} tabIndex={-1} role="status">
          {signed !== null ? sharing.signed.replace('{month}', monthName(now)).replace('{way}', lower(signed)) : null}
        </p>
      </div>
    </Panel>
  );
}

function Health({ view, now, by }: { readonly view: HealthView; readonly now: MonthRef; readonly by: Sorting }) {
  const studies = useAsk((engine) => engine.breakEvens(), 'breakEvens', 0), found = useHeld(studies, now.period), pending = found === null && studies.pending;
  const [chosen, setChosen] = useState<string | null>(null);
  const detail = useRef<HTMLDivElement>(null);
  const rows = useMemo(() => {
    const names = rowNames({ cut: 'line', companies: view.companies, rows: view.rows }, now);
    // A line entered again after it was closed has one row: the business that is there now is the one told.
    return view.rows.map((row, i): Named => ({ ...row, name: names[i] ?? '', breakEven: found?.findLast((one) => one.line === row.line) }));
  }, [view, now, found]);
  const shown = useMemo(() => sorted(rows, by), [rows, by]);
  const row = rows.find((one) => one.key === chosen);
  const against = againstText(view, now), period = (against.split(', against ')[0] ?? '').replace(/\.$/, '');
  return (
    <>
      <Panel title="The lines" flush>
        <div className={table.noteBlock}>
          <p role="status">{`${words.sorted[by]} ${view.before ? against : ''}`.trim()}</p>
          {view.before ? null : <p>{against}</p>}
        </div>
        <Lines
          view={view} rows={shown} by={by} chosen={row?.key ?? null} pending={pending}
          onChoose={(key) => {
            setChosen(key);
            requestAnimationFrame(() => {
              detail.current?.focus({ preventScroll: true });
              if (detail.current) show(detail.current);
            });
          }}
        />
        <ul className={cx(table.noteBlock, styles.notes)}>
          <li>Choose a line to see what moved its result, to the cent, and how far it is from covering its costs.</li>
          <li>{words.change.says}</li>
          {view.methods.length > 1 ? <li>{words.change.shared}</li> : null}
        </ul>
        {studies.failed ? (
          <p role="alert" className={table.note}>
            How far each is from covering its costs could not be worked out. <Button onClick={studies.retry}>Try again</Button>
          </p>
        ) : null}
      </Panel>
      {row ? (
        <div ref={detail} tabIndex={-1} className={styles.told}>
          <LineHealth
            key={row.key} row={row} view={view} now={now} pending={pending}
            onBack={() => {
              const button = document.getElementById(rowId(row.key));
              button?.focus({ preventScroll: true });
              if (button) center(button);
            }}
          />
        </div>
      ) : null}
      {found && found.length > 0 ? <Distances rows={found} /> : null}
      <SharingOf view={view} rows={rows} now={now} period={period} />
      <SignedOrders only="allocation" />
    </>
  );
}

export function HealthScreen() {
  const now = useGame((s) => s.shell)?.month;
  const [span, setSpan] = useState<HealthSpan>('month');
  const [by, setBy] = useState<Sorting>('contribution');
  const answer = useAsk<HealthView | PerformanceGap>((engine) => engine.businessHealth(span), now ? span : '', 0);
  const view = useHeld(answer, now?.period ?? 0);
  if (!now) return null;
  return (
    <div className={styles.page}>
      <Panel title="Business health" flush>
        <div className={styles.finder}>
          <Field label="Period">{(control) => <Select {...control} value={span} onValueChange={setSpan} options={SPANS} />}</Field>
          <div>
            <span className={table.fieldLabel}>Sort by</span>
            <SegmentedControl label="Sort by" value={by} onValueChange={setBy} options={SORTS} />
          </div>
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
      {view !== null && view.why === null ? <Health view={view} now={now} by={by} /> : null}
    </div>
  );
}
