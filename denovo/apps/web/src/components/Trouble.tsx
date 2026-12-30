import { Button, Panel } from '@denovo/ui';
import type { ErrorComponentProps } from '@tanstack/react-router';
import { Component, useState, type ReactNode } from 'react';
import { downloadBytes } from '../persist/download';
import table from '../screens/decision-table.module.css';
import { useGame } from '../state/game';
import styles from './Trouble.module.css';

/** Shows `fallback` in the place of what is inside it once that fails, and leaves the rest of the page as it is. */
export class Boundary extends Component<{ readonly fallback: ReactNode; readonly children: ReactNode }, { readonly failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/** Loads the page afresh when the player says so, with the game saved first: nothing refreshes by itself. */
export function RefreshPage() {
  const [problem, setProblem] = useState(false);
  const refresh = async () => {
    setProblem(false);
    const { shell, save } = useGame.getState();
    if (!shell || (await save('auto'))) window.location.reload();
    else setProblem(true);
  };
  return (
    <>
      <Button onClick={() => void refresh()}>Refresh the page</Button>
      {problem ? <p role="alert">The game could not be saved, so the page was not refreshed. Download a save file in Settings first.</p> : null}
    </>
  );
}

/** What a screen that fails is replaced by. The sections and the way to a save file stay. */
export function ScreenTrouble({ error, reset }: ErrorComponentProps) {
  const [problem, setProblem] = useState<string | null>(null);
  const open = useGame((s) => s.shell !== null);
  const download = async () => {
    setProblem(null);
    try {
      const { bytes, fileName } = await useGame.getState().exportFile();
      downloadBytes(fileName, bytes);
    } catch (failure) {
      setProblem(failure instanceof Error ? failure.message : 'The file could not be made.');
    }
  };
  return (
    <Panel title="This page could not be shown">
      <p className={table.muted}>Your game is still open, and the other pages work as before. {error instanceof Error && error.message ? `The page reported this: ${error.message}` : ''}</p>
      <div className={styles.buttons}>
        <Button variant="primary" onClick={reset}>Try again</Button>
        <RefreshPage />
        {open ? <Button onClick={() => void download()}>Download a save file</Button> : null}
      </div>
      {problem ? <p role="alert">{problem}</p> : null}
    </Panel>
  );
}
