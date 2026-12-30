import { savedMonth, saveMonth } from '../figures';
import { Button, Dialog, Field, Panel, TextField } from '@denovo/ui';
import { useNavigate } from '@tanstack/react-router';
import { useRef, useState } from 'react';
import { OpenElsewhere } from '../components/OtherTab';
import { SaveList } from '../components/SaveList';
import { LOAD_PROBLEMS, monthName } from '../labels';
import type { SaveInfo } from '../persist/db';
import { useGame } from '../state/game';
import { useSaves } from '../state/use-saves';
import styles from './Settings.module.css';

import { downloadBytes } from '../persist/download';

export function SavesScreen() {
  const gameId = useGame((s) => s.gameId);
  const shell = useGame((s) => s.shell);
  const autosave = useGame((s) => s.autosave);
  const broken = useGame((s) => s.broken);
  const taken = useGame((s) => s.taken);
  const saved = useGame((s) => s.savedId !== null);
  const heldMonth = useGame((s) => s.heldMonth);
  const engineGone = useGame((s) => s.engineGone);
  const watched = useGame((s) => s.watched);
  const lastGood = useGame((s) => s.lastGood);
  const { save, open, importFile, exportFile, close } = useGame.getState();
  const { saves, failed, refresh, remove } = useSaves();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<SaveInfo | null>(null);
  /** What opened a game another tab has: it has the focus again if the player leaves it there. */
  const pressed = useRef<HTMLElement | null>(null);
  const [elsewhere, setElsewhere] = useState<SaveInfo | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [leaveFailed, setLeaveFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const savesList = useRef<HTMLDivElement>(null);

  if (!shell) return null;

  const defaultName = monthName(saveMonth(shell.month, shell.status));
  const saveNamed = async () => {
    const label = name.trim() || defaultName;
    const ok = await save('manual', label);
    setMessage(ok ? `Saved as "${label}".` : taken ? 'This game goes on in another tab, so it is not saved here. Keep a copy first.' : useGame.getState().autosave === 'unsavable' ? 'This position cannot be saved, so nothing was written.' : 'The game could not be saved. The browser may be out of storage or in private browsing.');
    if (ok) setName('');
  };
  /** One load at a time, with any failure put into words. */
  const guarded = async (run: () => Promise<void>) => {
    if (busy) return;
    if (document.activeElement instanceof HTMLElement && document.activeElement !== document.body) pressed.current = document.activeElement;
    setBusy(true);
    setMessage(null);
    try {
      await run();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'That could not be done.');
    } finally {
      setBusy(false);
      refresh();
    }
  };
  const load = (target: SaveInfo, discard = false, how?: 'take' | 'copy') =>
    guarded(async () => {
      const problem = await open(target.id, { discard, ...(how ? { elsewhere: how } : {}) });
      if (problem === 'elsewhere') return setElsewhere(target);
      setMessage(problem ? LOAD_PROBLEMS[problem] : `Loaded ${target.bankName}.`);
      if (!problem) void navigate({ to: '/play/home' });
    });
  const onFile = (file: File | undefined) =>
    guarded(async () => {
      if (!file) return;
      const problem = await importFile(file);
      setMessage(problem ? LOAD_PROBLEMS[problem] : `Opened ${file.name}.`);
      if (!problem) void navigate({ to: '/play/home' });
    });
  const download = () =>
    guarded(async () => {
      const { bytes, fileName } = await exportFile();
      downloadBytes(fileName, bytes);
    });
  const leave = (discard: boolean) =>
    guarded(async () => {
      if (await close(discard)) await navigate({ to: '/' });
      else setLeaveFailed(true);
    });
  const closeLeaving = () => {
    setLeaving(false);
    setLeaveFailed(false);
  };

  return (
    <div className={styles.page}>
      <Panel title="Save this game">
        <div className={styles.saveRow}>
          <Field label="Name for the save" hint="Applied changes and months save automatically. Wait for Saved before closing. The last three autosaves of what you are playing are kept. Opening an older save starts another line of play, and the newest autosave of each line you left stays until you delete it.">
            {(control) => <TextField {...control} className="full-width" value={name} maxLength={60} placeholder={defaultName} onChange={(e) => setName(e.target.value)} />}
          </Field>
          <Button variant="primary" disabled={busy} onClick={() => void guarded(saveNamed)}>
            Save game
          </Button>
        </div>
        {watched ? null : <p className={styles.message}>This browser cannot tell when a game is open in another tab. Play it in one tab at a time, or each saves over the other.</p>}
        <p className={styles.message} role="status">
          {message}
        </p>
      </Panel>

      <Panel title="Saved games" flush>
        {broken ? (
          <p className={styles.padded} role="status">{heldMonth !== null ? `The game engine stopped twice. This page still holds the game as it was in ${heldMonth}, and the browser has not kept it. Download it as a save file below, then reload the page and open the file.` : engineGone ? 'The game engine stopped twice. Reload the page, then open one of your saves.' : 'This game stopped part-way, and its line of play has no save to go back to. It is neither played on nor saved. Open another save, or return to the title screen.'}</p>
        ) : taken ? (
          <p className={styles.padded} role="status">This game goes on in another tab. {saved ? 'The position here is among these saves.' : 'The position here is not saved: keep a copy, or download a save file below.'}</p>
        ) : autosave === 'unsavable' ? (
          <div className={styles.padded}>
            <p role="status">This position cannot be saved: the game could not open a save of it again. Nothing was written, and your earlier saves are as they were.</p>
            {lastGood ? (
              <div className={styles.buttons}>
                <Button disabled={busy} onClick={() => void load(lastGood, true)}>
                  Go back to {savedMonth(lastGood)}
                </Button>
              </div>
            ) : null}
          </div>
        ) : failed || autosave === 'failed' || autosave === 'deleted' ? (
          <div className={styles.padded}>
            <p role="status">{autosave === 'deleted' ? 'You deleted the save for the current position.' : 'Browser storage may be full or unavailable.'} Download a save file below to keep the game.</p>
            <div className={styles.buttons}>
              <Button disabled={busy} onClick={() => void guarded(async () => {
                if (!(await save('auto'))) setMessage('Autosave failed. Download a save file to keep your changes.');
              })}>Retry autosave</Button>
            </div>
          </div>
        ) : null}
        {failed ? null : saves && saves.length > 0 ? (
          <div className={`focus-target ${styles.saves}`} ref={savesList} tabIndex={-1}>
            <SaveList saves={saves} currentGame={gameId} onOpen={(s) => void load(s)} onDelete={setToDelete} busy={busy} />
          </div>
        ) : (
          <p className={styles.padded}>{saves ? 'No saved games yet.' : 'Reading saved games'}</p>
        )}
      </Panel>

      <Panel title="Save files">
        <p className={styles.muted}>A save file holds the whole game. Keep one as a backup, or move a game to another browser.</p>
        <div className={styles.buttons}>
          <Button onClick={() => void download()} disabled={busy}>
            Download a save file
          </Button>
          <Button onClick={() => fileInput.current?.click()} disabled={busy}>
            Open a save file
          </Button>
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
          <Button disabled={busy} onClick={() => setLeaving(true)}>Return to the title screen</Button>
        </div>
      </Panel>

      <Dialog
        open={toDelete !== null}
        onOpenChange={(isOpen) => (isOpen ? undefined : setToDelete(null))}
        title="Delete this save"
        description={toDelete ? `${toDelete.bankName}, ${toDelete.kind === 'auto' ? 'autosave' : toDelete.name} #${toDelete.id}. This cannot be undone.` : ''}
        width="narrow"
        footer={
          <>
            <Button onClick={() => setToDelete(null)}>Keep the save</Button>
            <Button
              variant="primary"
              onClick={() => {
                // The button that opened this is about to go with its row: focus moves to the list.
                if (toDelete) void remove(toDelete.id).then(() => savesList.current?.focus());
                setToDelete(null);
              }}
            >
              Delete save
            </Button>
          </>
        }
      />
      <OpenElsewhere save={elsewhere} returnTo={pressed} onChoose={(save, how) => void load(save, false, how)} onCancel={() => setElsewhere(null)} />
      <Dialog
        open={leaving}
        onOpenChange={(isOpen) => (isOpen ? setLeaving(true) : closeLeaving())}
        title="Return to the title screen"
        description={taken ? (saved ? 'This game goes on in another tab. The position here is among your saves.' : 'This game goes on in another tab, and the position here is not saved. Download a save file to keep it, or leave without it.') : leaveFailed ? autosave === 'unsavable' ? 'This position cannot be saved. Leaving now goes back to your last save.' : 'The game could not be saved in this browser. Download a save file to keep it, or leave without saving.' : 'The game will be saved as it stands.'}
        width="narrow"
        footer={
          leaveFailed || (taken && !saved) ? (
            <>
              <Button onClick={closeLeaving}>Stay in the game</Button>
              <Button disabled={busy} onClick={() => void leave(true)}>Leave without saving</Button>
              {autosave === 'unsavable' ? null : (
                <Button variant="primary" onClick={() => void download()}>
                  Download a save file
                </Button>
              )}
            </>
          ) : (
            <>
              <Button onClick={closeLeaving}>Stay in the game</Button>
              <Button variant="primary" disabled={busy} onClick={() => void leave(false)}>
                {taken ? 'Leave' : 'Save and leave'}
              </Button>
            </>
          )
        }
      />
    </div>
  );
}
