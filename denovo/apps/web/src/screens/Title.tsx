import { Button, Dialog, Panel, formatMonth } from '@denovo/ui';
import { useNavigate } from '@tanstack/react-router';
import { useRef, useState } from 'react';
import { OpenElsewhere } from '../components/OtherTab';
import { SaveList } from '../components/SaveList';
import { LOAD_PROBLEMS } from '../labels';
import type { SaveInfo } from '../persist/db';
import { useGame } from '../state/game';
import { useSaves } from '../state/use-saves';
import { DisplayControls } from './Display';
import styles from './Title.module.css';

export function TitleScreen() {
  const navigate = useNavigate();
  const current = useGame((s) => s.shell);
  const { saves, failed, remove } = useSaves();
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [toDelete, setToDelete] = useState<SaveInfo | null>(null);
  const [displayOpen, setDisplayOpen] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const savesList = useRef<HTMLDivElement>(null);
  const latest = saves?.find((s) => s.status === 'active' && s.compatibility === 'Compatible');

  /** What opened a game another tab has: it has the focus again if the player leaves it there. */
  const pressed = useRef<HTMLElement | null>(null);
  const [elsewhere, setElsewhere] = useState<SaveInfo | null>(null);

  const load = async (run: () => Promise<keyof typeof LOAD_PROBLEMS | null>, save: SaveInfo | null = null) => {
    if (document.activeElement instanceof HTMLElement && document.activeElement !== document.body) pressed.current = document.activeElement;
    setBusy(true);
    setProblem(null);
    try {
      const failure = await run();
      if (failure === 'elsewhere') setElsewhere(save);
      else if (failure) setProblem(LOAD_PROBLEMS[failure]);
      else await navigate({ to: '/play/home' });
    } catch (error) {
      setProblem(`The game could not be opened. ${error instanceof Error ? error.message : ''}`.trim());
    } finally {
      setBusy(false);
    }
  };
  const open = (save: SaveInfo, how?: 'take' | 'copy') => void load(() => useGame.getState().open(save.id, how ? { elsewhere: how } : {}), save);
  const onFile = (file: File | undefined) => {
    if (file) void load(async () => useGame.getState().importFile(file));
  };

  return (
    <div className={styles.page}>
      <main className={styles.column}>
        <header className={styles.masthead}>
          <h1>De Novo</h1>
          <p>Found a bank on July 1, 2026. Run it one month at a time.</p>
        </header>

        <div className={styles.actions}>
          <Button variant="primary" onClick={() => void navigate({ to: '/new' })} disabled={busy}>
            Found a new bank
          </Button>
          {current ? (
            <Button onClick={() => void navigate({ to: '/play/settings/saves' })} disabled={busy}>Return to {current.bankName} and saves</Button>
          ) : null}
          {latest ? (
            <Button onClick={() => open(latest)} disabled={busy}>
              Continue {latest.bankName}, {formatMonth({ year: latest.year, month: latest.monthOfYear })}
            </Button>
          ) : null}
          <Button onClick={() => fileInput.current?.click()} disabled={busy}>
            Open a save file
          </Button>
          <Button variant="quiet" onClick={() => setDisplayOpen(true)}>
            Display settings
          </Button>
          <input
            ref={fileInput}
            type="file"
            accept=".denovo,application/octet-stream"
            className="sr-only"
            tabIndex={-1}
            aria-hidden
            onChange={(e) => {
              onFile(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </div>
        {problem ? (
          <p className={styles.problem} role="alert">
            {problem}
          </p>
        ) : null}

        {failed ? <p className={styles.note}>This browser is not letting the game store saves. A game can still be played and kept as a save file.</p> : null}
        {saves && saves.length > 0 ? (
          <Panel title="Saved games" flush>
            <div className={`${styles.saves} focus-target`} ref={savesList} tabIndex={-1}>
              <SaveList saves={saves} onOpen={(save) => open(save)} onDelete={setToDelete} busy={busy} />
            </div>
          </Panel>
        ) : null}
      </main>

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
      <OpenElsewhere save={elsewhere} returnTo={pressed} onChoose={open} onCancel={() => setElsewhere(null)} />
      <Dialog open={displayOpen} onOpenChange={setDisplayOpen} title="Display settings" width="narrow" footer={<Button onClick={() => setDisplayOpen(false)}>Close</Button>}>
        <DisplayControls />
      </Dialog>
    </div>
  );
}
