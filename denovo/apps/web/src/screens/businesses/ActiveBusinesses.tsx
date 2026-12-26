/** Businesses > Active businesses: each business of the bank and its group, where it stands and its next date. */
import { businessesUi } from '@denovo/config';
import { Panel } from '@denovo/ui';
import { monthNameAt } from '../../figures';
import { useGame } from '../../state/game';
import { useView } from '../../state/use-view';
import table from '../decision-table.module.css';
import styles from './Businesses.module.css';
import { catalogPath, lineName, nextOf, ownerOf, pageLink, stageOf, type Business, type BusinessesView } from './words';

function List({ title, view, cases }: { readonly title: string; readonly view: BusinessesView; readonly cases: readonly Business[] }) {
  const now = useGame((s) => s.shell)?.month;
  if (!now) return null;
  return (
    <Panel title={title} flush>
      <div className={table.scroll}>
        <table className={table.table}>
          <thead>
            <tr>
              <th scope="col">Business</th>
              <th scope="col">Who owns it</th>
              <th scope="col">Where it stands</th>
              <th scope="col">Next date</th>
            </tr>
          </thead>
          <tbody>
            {cases.map((c) => {
              const stage = stageOf(c);
              const next = nextOf(c, view.month);
              return (
                <tr key={c.id}>
                  <th scope="row" className={table.lead}>
                    <a className={styles.link} href={pageLink(c.id)}>
                      {lineName(c.terms.line)}
                    </a>
                  </th>
                  <td className={table.prose}>{businessesUi.owners[ownerOf(view, c.terms.line)].name}</td>
                  <td className={table.prose}>
                    {stage.name}
                    <span className={styles.what}>{stage.says}</span>
                  </td>
                  <td className={table.prose}>
                    {!next || next.month === null ? (
                      <span className={table.under}>None</span>
                    ) : (
                      <>
                        {monthNameAt(now, next.month)}
                        <span className={styles.what}>{next.what}</span>
                      </>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

function Businesses({ view }: { readonly view: BusinessesView }) {
  const now = view.cases.filter((c) => !c.standing.finished);
  const ended = view.cases.filter((c) => c.standing.finished);
  return (
    <>
      {now.length > 0 ? (
        <List title="The bank’s businesses" view={view} cases={now} />
      ) : (
        <Panel title="The bank’s businesses">
          <p className={table.muted}>
            {ended.length > 0 ? 'The bank has no other business now.' : 'The bank lends and takes deposits, and has no other business yet.'}{' '}
            <a className={styles.link} href={`#${catalogPath}`}>
              See the lines of business it could enter
            </a>
          </p>
        </Panel>
      )}
      {ended.length > 0 ? <List title="Closed, refused and withdrawn" view={view} cases={ended} /> : null}
    </>
  );
}

export function ActiveBusinessesScreen() {
  const view = useView((engine) => engine.businesses(), []);
  return <div className={styles.page}>{view ? <Businesses view={view} /> : <p role="status">Reading the bank’s businesses.</p>}</div>;
}
