import { Button, Dialog } from '@denovo/ui';
import { useNavigate } from '@tanstack/react-router';
import { useEffect, useState, type RefObject } from 'react';
import { savedMonth } from '../figures';
import type { SaveInfo } from '../persist/db';
import { askStanding, type Standing } from '../persist/writer';
import { useGame } from '../state/game';
import { DownloadSave } from './DownloadSave';
import styles from './OtherTab.module.css';

/** What opening this save would leave behind in the other tab, where that is not the same position. */
function compared(save: SaveInfo, other: Standing | null): string {
  const mine = savedMonth(save);
  if (!other) return `You are opening ${mine}. The other tab does not say where it stands: it may have been played on since.`;
  if (other.month !== mine) return `You are opening ${mine}. The other tab stands at ${other.month}.`;
  return other.stateHash === save.stateHash ? `Both stand at ${mine}.` : `Both stand at ${mine}, but not at the same position: other changes have been made in the other tab.`;
}

/** Asks what to do with a save of a game that another tab has open. */
export function OpenElsewhere({ save, returnTo, onChoose, onCancel }: { readonly save: SaveInfo | null; readonly returnTo: RefObject<HTMLElement | null>; readonly onChoose: (save: SaveInfo, how: 'take' | 'copy') => void; readonly onCancel: () => void }) {
  const [answer, setAnswer] = useState<{ readonly of: SaveInfo; readonly other: Standing | null } | null>(null);
  useEffect(() => {
    if (!save) return undefined;
    let current = true;
    void askStanding(save.gameId).then((other) => { if (current) setAnswer({ of: save, other }); });
    return () => { current = false; };
  }, [save]);
  const known = save !== null && answer?.of === save;
  const choose = (how: 'take' | 'copy') => {
    onCancel();
    if (save) onChoose(save, how);
  };
  return (
    <Dialog
      open={save !== null}
      onOpenChange={(open) => (open ? undefined : onCancel())}
      returnTo={returnTo}
      title="This game is open in another tab"
      description="Two tabs that play one game would save over each other. Take it over here, and the other tab stops where it is. Or open this save as a copy, which is a game of its own."
      width="narrow"
      footer={
        <>
          <Button onClick={onCancel}>Cancel</Button>
          <Button onClick={() => choose('copy')}>Open a copy</Button>
          <Button variant="primary" disabled={!known} onClick={() => choose('take')}>
            Take it over
          </Button>
        </>
      }
    >
      <p role="status">{known ? compared(save, answer.other) : 'Asking the other tab where it stands'}</p>
    </Dialog>
  );
}

/**
 * Stands in the place of Saved once another tab has taken the game over: the game can be looked at,
 * left, or gone on with as a copy. Whether its position is in the browser is looked up as saves
 * change, and the player is asked again once it is not.
 */
export function TakenOver() {
  const taken = useGame((s) => s.taken);
  const saved = useGame((s) => s.savedId !== null);
  const switching = useGame((s) => s.switching);
  const navigate = useNavigate();
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (!saved) setSeen(false);
  }, [saved]);
  if (!taken) return null;
  const leave = async () => {
    if (await useGame.getState().close(true)) await navigate({ to: '/' });
  };
  return (
    <>
      <span className={styles.state}>{saved ? 'Taken over by another tab' : 'Taken over, and not saved'}</span>
      <Button onClick={() => setSeen(false)}>What you can do</Button>
      <Dialog
        open={!seen}
        onOpenChange={(open) => setSeen(!open)}
        title="This game goes on in another tab"
        description={`It was taken over there, so nothing more is played or saved in this tab. ${saved ? 'The position you see here is in your saved games now. The other tab’s saves can take its place as it plays on, and you are told here if they do.' : 'The position you see here is not in your saved games: this page alone has it. Keep a copy, which is a game of its own, or download a file, or it goes with the page.'}`}
        footer={
          <>
            <Button disabled={switching} onClick={() => void leave()}>
              {saved ? 'Return to the title screen' : 'Leave without it'}
            </Button>
            {saved ? null : <DownloadSave />}
            <Button variant="primary" disabled={switching} onClick={() => void useGame.getState().keepCopy()}>
              Keep a copy
            </Button>
          </>
        }
      />
    </>
  );
}
