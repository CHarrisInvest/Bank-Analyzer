import { Button, Dialog, Field, Panel, TextField } from '@denovo/ui';
import { useNavigate } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import { SaveList } from '../components/SaveList';
import { LOAD_PROBLEMS, monthName } from '../labels';
import type { SaveInfo } from '../persist/db';
import { useGame } from '../state/game';
import { useSaves } from '../state/use-saves';
import styles from './Settings.module.css';

/** Hands the browser a file to download. */
export function downloadBytes(fileName: string, bytes: Uint8Array): void {
  const url = URL.createObjectURL(new Blob([bytes.slice().buffer], { type: 'application/octet-stream' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

export function SavesScreen() {
  const shell = useGame((s) => s.shell);
  const revision = useGame((s) => s.revision);
  const autosave = useGame((s) => s.autosave);
  const { save, open, importFile, exportFile, close } = useGame.getState();
  const { saves, failed, refresh, remove } = useSaves();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<SaveInfo | null>(null);
  const [leaving, setLeaving] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  // An autosave is written after each month: keep the list in step.
  useEffect(refresh, [refresh, revision, autosave]);
  if (!shell) return null;

  const saveNamed = async () => {
    const label = name.trim() || monthName(shell.month);
    const ok = await save('manual', label);
    setMessage(ok ? `Saved as "${label}".` : 'The game could not be saved. The browser may be out of storage or in private browsing.');
    if (ok) setName('');
    refresh();
  };
  const load = async (target: SaveInfo) => {
    const problem = await open(target.id);
    setMessage(problem ? LOAD_PROBLEMS[problem] : `Loaded ${target.bankName}.`);
    if (!problem) void navigate({ to: '/play/home' });
  };
  const onFile = async (file: File | undefined) => {
    if (!file) return;
    const problem = await importFile(new Uint8Array(await file.arrayBuffer()));
    setMessage(problem ? LOAD_PROBLEMS[problem] : `Opened ${file.name}.`);
    if (!problem) void navigate({ to: '/play/home' });
    refresh();
  };

  return (
    <div className={styles.page}>
      <Panel title="Save this game">
        <div className={styles.saveRow}>
          <Field label="Name for the save" hint="Autosaves are made after every month. The three most recent are kept.">
            {(control) => <TextField {...control} className="full-width" value={name} maxLength={60} placeholder={monthName(shell.month)} onChange={(e) => setName(e.target.value)} />}
          </Field>
          <Button variant="primary" onClick={() => void saveNamed()}>
            Save game
          </Button>
        </div>
        <p className={styles.message} role="status">
          {message}
        </p>
      </Panel>

      <Panel title="Saved games" flush>
        {failed ? (
          <p className={styles.padded}>This browser is not letting the game store saves. Use a save file instead.</p>
        ) : saves && saves.length > 0 ? (
          <SaveList saves={saves} onOpen={(s) => void load(s)} onDelete={setToDelete} />
        ) : (
          <p className={styles.padded}>{saves ? 'No saved games yet.' : 'Reading saved games'}</p>
        )}
      </Panel>

      <Panel title="Save files">
        <p className={styles.muted}>A save file holds the whole game. Keep one as a backup, or move a game to another browser.</p>
        <div className={styles.buttons}>
          <Button onClick={() => void exportFile().then(({ bytes, fileName }) => downloadBytes(fileName, bytes))}>Download a save file</Button>
          <Button onClick={() => fileInput.current?.click()}>Open a save file</Button>
          <input
            ref={fileInput}
            type="file"
            accept=".denovo,application/octet-stream"
            className="sr-only"
            tabIndex={-1}
            aria-hidden
            onChange={(e) => {
              void onFile(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </div>
      </Panel>

      <Panel title="Leave this game">
        <p className={styles.muted}>The game is saved first. It can be loaded again from the title screen.</p>
        <div className={styles.buttons}>
          <Button onClick={() => setLeaving(true)}>Return to the title screen</Button>
        </div>
      </Panel>

      <Dialog
        open={toDelete !== null}
        onOpenChange={(isOpen) => (isOpen ? undefined : setToDelete(null))}
        title="Delete this save"
        description={toDelete ? `${toDelete.bankName}, ${toDelete.kind === 'auto' ? 'autosave' : toDelete.name}. This cannot be undone.` : ''}
        width="narrow"
        footer={
          <>
            <Button onClick={() => setToDelete(null)}>Keep the save</Button>
            <Button
              variant="primary"
              onClick={() => {
                if (toDelete) void remove(toDelete.id);
                setToDelete(null);
              }}
            >
              Delete save
            </Button>
          </>
        }
      />
      <Dialog
        open={leaving}
        onOpenChange={setLeaving}
        title="Return to the title screen"
        description="The game will be saved as it stands."
        width="narrow"
        footer={
          <>
            <Button onClick={() => setLeaving(false)}>Stay in the game</Button>
            <Button
              variant="primary"
              onClick={() => {
                void save('auto')
                  .then(() => close())
                  .then(() => navigate({ to: '/' }));
              }}
            >
              Save and leave
            </Button>
          </>
        }
      />
    </div>
  );
}
