/** Businesses > Catalog (17_lines_of_business.md): every line of business by family, who owns it, the ways into it and what the bank has of it. */
import { businessesUi } from '@denovo/config';
import { Panel, cx } from '@denovo/ui';
import { useRouterState } from '@tanstack/react-router';
import { useEffect, useRef } from 'react';
import { useView } from '../../state/use-view';
import table from '../decision-table.module.css';
import styles from './Businesses.module.css';
import { lineName, pageLink, stageOf, type Business, type BusinessesView, type Line } from './words';

const { families, lines, owners, routes } = businessesUi;

/** Brings a row to the middle of the panel it scrolls in, and moves nothing round that panel: `scrollIntoView` would shift the shell too. */
function center(row: HTMLElement) {
  let box = row.parentElement;
  while (box && !(box.scrollHeight > box.clientHeight && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
  box?.scrollBy({ top: row.getBoundingClientRect().top - box.getBoundingClientRect().top - (box.clientHeight - row.offsetHeight) / 2 });
}

/** The business the bank has in a line: the one at work or on its way, or none once it is refused, withdrawn or closed. */
const standingIn = (cases: readonly Business[], line: string) => cases.findLast((c) => c.terms.line === line && !c.standing.finished);

function Row({ line, own, asked }: { readonly line: Line; readonly own: Business | undefined; readonly asked: boolean }) {
  const heading = useRef<HTMLTableCellElement>(null);
  useEffect(() => {
    if (!asked) return;
    heading.current?.focus({ preventScroll: true });
    if (heading.current) center(heading.current);
  }, [asked]);
  return (
    <tr className={cx(asked && styles.asked)}>
      <th scope="row" ref={heading} className={cx(line.addonOf && styles.part)} {...(asked ? { tabIndex: -1, 'aria-current': 'true' as const } : {})}>
        {lineName(line.id)}
        <span className={styles.what}>{lines[line.id]?.what}</span>
      </th>
      <td className={table.prose}>{line.addonOf ? `Part of ${lineName(line.addonOf)}` : owners[line.entity].name}</td>
      <td className={table.prose}>
        {line.modes.map((mode) => (
          <div key={mode}>{routes[mode]}</div>
        ))}
      </td>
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

function Lines({ view, asked }: { readonly view: BusinessesView; readonly asked: string | null }) {
  const profiles = new Map(view.profiles.map((profile) => [profile.id, profile]));
  return (
    <Panel title="Lines of business" flush>
      <div className={table.scroll}>
        <table className={cx(table.table, table.wrapHead, styles.catalog)}>
          <thead>
            <tr>
              <th scope="col" className={styles.name}>
                Business
              </th>
              <th scope="col">Who owns it</th>
              <th scope="col">Ways into it</th>
              <th scope="col">What the bank has</th>
            </tr>
          </thead>
          {families.map((family) => (
            <tbody key={family.id}>
              <tr>
                <th scope="rowgroup" colSpan={4}>
                  {family.name}
                </th>
              </tr>
              {family.lines.map((id) => {
                const line = profiles.get(id);
                return line ? <Row key={id} line={line} own={standingIn(view.cases, id)} asked={asked === id} /> : null;
              })}
            </tbody>
          ))}
        </table>
      </div>
    </Panel>
  );
}

export function CatalogScreen() {
  const view = useView((engine) => engine.businesses(), []);
  const asked = useRouterState({ select: (s) => (s.location.search as { readonly line?: unknown }).line });
  return (
    <div className={styles.page}>
      <p className={table.muted}>Everything a bank or its group may do beside lending and taking deposits. Each line needs its approvals, the money to set it up and people to run it before it earns anything.</p>
      {view ? <Lines view={view} asked={typeof asked === 'string' ? asked : null} /> : <p role="status">Reading the catalog.</p>}
    </div>
  );
}
