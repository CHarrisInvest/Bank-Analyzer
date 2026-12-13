import { Button, Seal, formatMonth } from '@denovo/ui';
import type { SaveInfo } from '../persist/db';
import styles from './SaveList.module.css';

const when = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'medium' });

function size(bytes: number): string {
  return bytes >= 1_048_576 ? `${(bytes / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export interface SaveListProps {
  readonly saves: readonly SaveInfo[];
  readonly onOpen: (save: SaveInfo) => void;
  readonly onDelete: (save: SaveInfo) => void;
  readonly busy?: boolean;
  readonly currentGame?: string | null;
}

/** Saved games, newest first. */
export function SaveList({ saves, onOpen, onDelete, busy, currentGame }: SaveListProps) {
  return (
    <table className={styles.table}>
      <thead>
        <tr>
          <th scope="col">Bank</th>
          <th scope="col">Month</th>
          <th scope="col">Save</th>
          <th scope="col">Saved</th>
          <th scope="col" className={styles.num}>
            Size
          </th>
          <th scope="col">
            <span className="sr-only">Actions</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {saves.map((save) => {
          const month = formatMonth({ year: save.year, month: save.monthOfYear });
          // Imported files can have exactly the same bank, month and time as the original.
          const label = save.kind === 'auto' ? 'Autosave' : save.name || 'Named save';
          const here = save.gameId === currentGame ? ' · This game' : '';
          const point = `${label} #${save.id}${here}`;
          return (
            <tr key={save.id}>
              <th scope="row">
                <span className={styles.bank}>
                  <Seal charter={save.charterNumber} size={20} />
                  {save.bankName}
                </span>
              </th>
              <td>{save.status === 'failed' ? `Closed, ${month}` : month}</td>
              <td>{point}</td>
              <td>{when.format(new Date(save.savedAt))}</td>
              <td className={styles.num}>{size(save.size)}</td>
              <td className={styles.actions}>
                <Button onClick={() => onOpen(save)} disabled={busy} aria-label={`Load ${save.bankName}, ${month}, ${save.kind === 'auto' ? 'autosave' : label} #${save.id}${here}`}>
                  Load
                </Button>
                <Button variant="quiet" onClick={() => onDelete(save)} disabled={busy} aria-label={`Delete the save of ${save.bankName}, ${month}, ${point}`}>
                  Delete
                </Button>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
