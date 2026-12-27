import type { ChangeEntry } from '@denovo/sim';
import { Button, ModeBadge } from '@denovo/ui';
import { isBusinessChange } from '../business-words';
import { AREA_NAMES, changeLine } from '../labels';
import { levelName, nameOf } from '../names';
import { useGame } from '../state/game';
import { useView } from '../state/use-view';
import { TableScroll } from './TableScroll';
import styles from './ChangeList.module.css';

/** Where each kind of product is priced. */
const PRICING_PAGE = { deposits: '#/play/deposits/rates', loans: '#/play/lending/pricing' } as const;

/**
 * The month change list: what changed, from what to what, and who changed it. What a policy or
 * a department head did carries its reason and estimated effect, and a pricing change can be
 * taken over: that one product is then priced by hand, and its screen opens.
 */
export function ChangeList({ changes, emptyText }: { readonly changes: readonly ChangeEntry[]; readonly emptyText: string }) {
  const submit = useGame((s) => s.submit);
  const active = useGame((s) => s.shell?.status === 'active');
  const businesses = changes.some(isBusinessChange), cases = useView(async (engine) => (businesses ? (await engine.businesses()).cases : null), [businesses]);
  if (changes.length === 0) return <p className={styles.empty}>{emptyText}</p>;
  const lines = changes.map((change) => changeLine(change, nameOf, levelName, (id) => cases?.find((one) => one.id === id)?.terms.line ?? null));
  const takeable = active && lines.some((line) => line.takeOver !== null);
  const takeOver = (line: (typeof lines)[number]) => {
    const target = line.takeOver;
    if (!target) return;
    void submit({ takeOver: { [target.kind]: { [target.id]: true } } }).then((result) => {
      if (result.ok) window.location.hash = PRICING_PAGE[target.kind];
    });
  };
  return (
    <TableScroll plain label="What changed, sideways">
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">Area</th>
            <th scope="col">Change</th>
            <th scope="col">From</th>
            <th scope="col">To</th>
            <th scope="col">Made by</th>
            {takeable ? (
              <th scope="col">
                <span className="sr-only">Take over</span>
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {changes.map((change, i) => {
            const line = lines[i] as (typeof lines)[number];
            // What a business did is told in sentences, which no narrow column holds: under its name.
            const told = isBusinessChange(change) && line.from === null;
            return (
              <tr key={i}>
                <td>{isBusinessChange(change) ? 'Businesses' : AREA_NAMES[change.area]}</td>
                <th scope="row">
                  {line.what}
                  {told ? <span className={styles.says}>{line.to}</span> : null}
                  {line.why ? <span className={styles.why}>{line.why}</span> : null}
                </th>
                <td>{line.from ?? ''}</td>
                <td>{told ? '' : line.to}</td>
                <td>
                  <ModeBadge mode={change.mode} />
                </td>
                {takeable ? (
                  <td>
                    {line.takeOver ? (
                      <Button variant="quiet" aria-label={`Take over ${line.what}`} onClick={() => takeOver(line)}>
                        Take over
                      </Button>
                    ) : null}
                  </td>
                ) : null}
              </tr>
            );
          })}
        </tbody>
      </table>
    </TableScroll>
  );
}
