/** Businesses > Catalog (12_business_lines.md §§1, 3): every line of business by family, who owns it and whether the bank may enter it now, with the one chosen in full beside the list. */
import { businessCatalogUi, businessesUi } from '@denovo/config';
import type { CatalogLine, LineCatalog, MonthRef } from '@denovo/sim';
import { Button, Checkbox, Field, Panel, Select, cx } from '@denovo/ui';
import { useNavigate, useRouterState } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import { useGame } from '../../state/game';
import { useView } from '../../state/use-view';
import table from '../decision-table.module.css';
import styles from './Businesses.module.css';
import { ALL, NO_FILTERS, ownerText, shownLines, standingIn, type Filters } from './catalog-words';
import { LineDetail } from './LineDetail';
import { catalogPath, lineName, pageLink, stageOf, type Business, type BusinessesView, type Line } from './words';

const { families, lines, owners } = businessesUi;

/** The panel something scrolls in. Only it is moved: `scrollIntoView` would shift the shell round it too. */
function scrollerOf(of: HTMLElement) {
  let box = of.parentElement;
  while (box && !(box.scrollHeight > box.clientHeight && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
  return box;
}
/** Brings the line chosen into view where it stands over the list, on a narrow screen. Beside the list it is in view already. */
function show(detail: HTMLElement) {
  const box = scrollerOf(detail);
  const away = box ? detail.getBoundingClientRect().top - box.getBoundingClientRect().top : 0;
  if (box && (away < 0 || away > box.clientHeight / 2)) box.scrollBy({ top: away });
}
/** Brings a row to the middle of the panel it scrolls in. */
function center(row: HTMLElement) {
  const box = scrollerOf(row);
  box?.scrollBy({ top: row.getBoundingClientRect().top - box.getBoundingClientRect().top - (box.clientHeight - row.offsetHeight) / 2 });
}

const nameId = (line: string) => `line-${line}`;

interface RowProps {
  readonly line: Line;
  readonly state: CatalogLine | undefined;
  readonly own: Business | undefined;
  readonly chosen: boolean;
  /** Another screen led to this line. */
  readonly asked: boolean;
  readonly onChoose: (line: string) => void;
}
function Row({ line, state, own, chosen, asked, onChoose }: RowProps) {
  const heading = useRef<HTMLTableCellElement>(null);
  useEffect(() => {
    if (!asked) return;
    heading.current?.focus({ preventScroll: true });
    if (heading.current) center(heading.current);
  }, [asked]);
  return (
    <tr className={cx(chosen && styles.asked)}>
      <th scope="row" ref={heading} className={cx(line.addonOf && styles.part)} {...(asked ? { tabIndex: -1 } : {})} {...(chosen ? { 'aria-current': 'true' as const } : {})}>
        <button type="button" id={nameId(line.id)} className={styles.choose} aria-pressed={chosen} onClick={() => onChoose(line.id)}>
          {lineName(line.id)}
        </button>
        <span className={styles.what}>{lines[line.id]?.what}</span>
      </th>
      <td className={table.prose}>{ownerText(line)}</td>
      <td className={table.prose}>{own ? 'Entered' : state?.open ? 'Yes' : 'No'}</td>
      <td className={table.prose}>
        {own ? (
          <a className={styles.link} href={pageLink(own.id)}>
            {stageOf(own).name}
            <span className="sr-only">{`, ${lineName(line.id)}`}</span>
          </a>
        ) : (
          <span className={table.under}>None</span>
        )}
      </td>
    </tr>
  );
}

const FAMILIES = [{ value: ALL, label: 'Every family' }, ...families.map(({ id, name }) => ({ value: id, label: name }))];
const OWNERS = [{ value: ALL, label: 'Any owner' }, ...Object.entries(owners).map(([value, { name }]) => ({ value, label: name }))];

function Finder({ filters, onChange, shown }: { readonly filters: Filters; readonly onChange: (next: Filters) => void; readonly shown: number }) {
  return (
    <div className={styles.finder}>
      <Field label="Family">{(control) => <Select {...control} value={filters.family} onValueChange={(family) => onChange({ ...filters, family })} options={FAMILIES} />}</Field>
      <Field label="Who may own it">{(control) => <Select {...control} value={filters.owner} onValueChange={(owner) => onChange({ ...filters, owner })} options={OWNERS} />}</Field>
      <Checkbox checked={filters.openOnly} onCheckedChange={(openOnly) => onChange({ ...filters, openOnly })} label="Only those open to the bank now" />
      <p role="status" className={styles.count}>{`${String(shown)} of ${String(Object.keys(lines).length)} lines`}</p>
    </div>
  );
}

function Lines({ view, catalog, asked, now }: { readonly view: BusinessesView; readonly catalog: LineCatalog; readonly asked: string | null; readonly now: MonthRef }) {
  const [filters, setFilters] = useState(NO_FILTERS);
  const navigate = useNavigate();
  // The address names the line chosen. One a link led to is found in the whole list and takes the focus; one picked here does not.
  const picked = useRef<string | null>(null);
  const [led, setLed] = useState<string | null>(null);
  useEffect(() => {
    if (asked === null || picked.current === asked) return;
    picked.current = null;
    setFilters(NO_FILTERS);
    setLed(asked);
  }, [asked]);
  const profiles = new Map(view.profiles.map((profile) => [profile.id, profile]));
  const states = new Map(catalog.lines.map((line) => [line.id, line]));
  const shown = shownLines(catalog, view.profiles, filters);
  const ids = shown.flatMap((family) => family.lines);
  // The line chosen stays beside the list while the filter still shows it; otherwise the first that is shown.
  const chosen = asked !== null && ids.includes(asked) ? asked : (ids[0] ?? null);
  const studied = useView(async (engine) => (chosen ? { line: chosen, ways: await engine.businessStudies(chosen) } : null), [chosen]);
  const beside = useRef<HTMLDivElement>(null);
  // Another line is read from its beginning.
  useEffect(() => {
    if (beside.current) beside.current.scrollTop = 0;
  }, [chosen]);
  const choose = (line: string) => {
    picked.current = line;
    setLed(null);
    void navigate({ to: catalogPath, search: { line }, replace: true });
    beside.current?.focus({ preventScroll: true });
    if (beside.current) show(beside.current);
  };
  const profile = chosen ? profiles.get(chosen) : undefined;
  const state = chosen ? states.get(chosen) : undefined;
  return (
    <div className={styles.beside}>
      <Panel title="Lines of business" flush>
        <Finder filters={filters} onChange={setFilters} shown={ids.length} />
        {ids.length === 0 ? (
          <p className={table.note}>
            No line of business fits.{' '}
            <Button onClick={() => setFilters(NO_FILTERS)}>
              Show every line
            </Button>
          </p>
        ) : (
          <div className={table.scroll}>
            <table className={cx(table.table, table.wrapHead, styles.catalog)}>
              <thead>
                <tr>
                  <th scope="col" className={styles.name}>
                    Business
                  </th>
                  <th scope="col">Who owns it</th>
                  <th scope="col" className={styles.open}>
                    Open now
                  </th>
                  <th scope="col">What the bank has</th>
                </tr>
              </thead>
              {shown.map((family) => (
                <tbody key={family.id}>
                  <tr>
                    <th scope="rowgroup" colSpan={4}>
                      {family.name}
                    </th>
                  </tr>
                  {family.lines.map((id) => {
                    const line = profiles.get(id);
                    return line ? <Row key={id} line={line} state={states.get(id)} own={standingIn(view.cases, id)} chosen={chosen === id} asked={led === id} onChoose={choose} /> : null;
                  })}
                </tbody>
              ))}
            </table>
          </div>
        )}
      </Panel>
      {/* Choosing a line moves the reader here; "Back to the list" returns to its row. */}
      <div className={styles.chosen} ref={beside} tabIndex={-1}>
        {profile && state ? (
          <LineDetail
            view={catalog}
            profile={profile}
            line={state}
            own={standingIn(view.cases, state.id)}
            studies={studied?.line === state.id ? studied.ways : null}
            now={now}
            onBack={() => {
              const button = document.getElementById(nameId(state.id));
              button?.focus({ preventScroll: true });
              if (button) center(button);
            }}
          />
        ) : null}
      </div>
    </div>
  );
}

/** What a bank does from its first day: no line of the catalog, and run on screens of its own. */
function Books() {
  return (
    <Panel title="What the bank does from its first day" flush>
      <table className={cx(table.table, styles.books)}>
        <thead className="sr-only">
          <tr>
            <th scope="col">Business</th>
            <th scope="col">What it is</th>
            <th scope="col">Where it is run</th>
          </tr>
        </thead>
        <tbody>
          {businessCatalogUi.books.map(({ name, what, to }) => (
            <tr key={name}>
              <th scope="row">{name}</th>
              <td className={table.prose}>{what}</td>
              <td>
                <a className={styles.link} href={`#${to}`} aria-label={`Go to it: ${name}`}>
                  Go to it
                </a>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}

export function CatalogScreen() {
  const view = useView((engine) => engine.businesses(), []);
  const catalog = useView((engine) => engine.businessCatalog(), []);
  const now = useGame((s) => s.shell)?.month;
  const asked = useRouterState({ select: (s) => (s.location.search as { readonly line?: unknown }).line });
  return (
    <div className={styles.page}>
      <p className={table.muted}>Everything a bank or its group may do beside lending and taking deposits, which stand after the list. Each line needs its approvals, the money to set it up and people to run it before it earns anything.</p>
      {view && catalog && now ? <Lines view={view} catalog={catalog} asked={typeof asked === 'string' ? asked : null} now={now} /> : <p role="status">Reading the catalog.</p>}
      <Books />
    </div>
  );
}
