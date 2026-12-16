import { Button, Seal } from '@denovo/ui';
import { useState } from 'react';
import { saveMonth } from '../figures';
import { monthName } from '../labels';
import { readSave } from '../persist/db';
import { downloadBytes } from '../persist/download';
import type { SaveInfo } from '../persist/db';
import styles from './SaveList.module.css';

const when = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'medium' });

function size(bytes: number): string {
  return bytes >= 1_048_576 ? `${(bytes / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export interface SaveListProps {
  readonly saves: readonly (SaveInfo & { compatibility?: string })[];
  readonly onOpen: (save: SaveInfo) => void;
  readonly onDelete: (save: SaveInfo) => void;
  readonly busy?: boolean;
  readonly currentGame?: string | null;
}

/** Saved games, newest first. */
export function SaveList({ saves, onOpen, onDelete, busy, currentGame }: SaveListProps) {
  const [problem, setProblem] = useState('');
  const download = async (id: number) => {
    setProblem('');
    try {
      const slot = await readSave(id);
      if (!slot) throw new Error();
      downloadBytes(`save-${id}.denovo`, slot.bytes);
    } catch {
      setProblem('This save could not be downloaded. Check browser storage and try again.');
    }
  };
  return <>
    {problem && <p role="alert">{problem}</p>}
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
          const month = monthName(saveMonth({ year: save.year, monthOfYear: save.monthOfYear, period: save.monthIndex }, save.status));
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
              <td>{save.status === 'removed' ? `CEO removed, ${month}` : save.status === 'failed' ? `Closed, ${month}` : month}</td>
              <td>{point}{save.compatibility && <div>{save.compatibility}</div>}</td>
              <td>{when.format(new Date(save.savedAt))}</td>
              <td className={styles.num}>{size(save.size)}</td>
              <td className={styles.actions} onFocus={({ target }) => {
                // Native tabbing can leave a partially visible action clipped at 200% text.
                if (target.matches(':focus-visible')) target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
              }}>
                <Button onClick={() => onOpen(save)} disabled={busy} aria-label={`Load ${save.bankName}, ${month}, ${save.kind === 'auto' ? 'autosave' : label} #${save.id}${here}`}>
                  Load
                </Button>
                <Button variant="quiet" disabled={busy} onClick={() => void download(save.id)} aria-label={`Export ${save.bankName}, ${point}`}>Export</Button>
                <Button variant="quiet" onClick={() => onDelete(save)} disabled={busy} aria-label={`Delete the save of ${save.bankName}, ${month}, ${point}`}>
                  Delete
                </Button>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  </>;
}
