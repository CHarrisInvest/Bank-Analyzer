import type { ChangeEntry } from '@denovo/sim';
import { ModeBadge } from '@denovo/ui';
import { AREA_NAMES, changeLine } from '../labels';
import { levelName, nameOf } from '../names';
import styles from './ChangeList.module.css';

/** The month change list: what changed, from what to what, and who changed it. */
export function ChangeList({ changes, emptyText }: { readonly changes: readonly ChangeEntry[]; readonly emptyText: string }) {
  if (changes.length === 0) return <p className={styles.empty}>{emptyText}</p>;
  return (
    <table className={styles.table}>
      <thead>
        <tr>
          <th scope="col">Area</th>
          <th scope="col">Change</th>
          <th scope="col">From</th>
          <th scope="col">To</th>
          <th scope="col">Made by</th>
        </tr>
      </thead>
      <tbody>
        {changes.map((change, i) => {
          const line = changeLine(change, nameOf, levelName);
          return (
            <tr key={i}>
              <td>{AREA_NAMES[change.area]}</td>
              <th scope="row">{line.what}</th>
              <td>{line.from ?? ''}</td>
              <td>{line.to}</td>
              <td>
                <ModeBadge mode={change.mode} />
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
