import { Button, Dialog } from '@denovo/ui';
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import type { SaveInfo } from '../persist/db';
import { useGame } from '../state/game';

/** Asks what to do with a save of a game that another tab has open. */
export function OpenElsewhere({ save, onChoose, onCancel }: { readonly save: SaveInfo | null; readonly onChoose: (save: SaveInfo, how: 'take' | 'copy') => void; readonly onCancel: () => void }) {
  const choose = (how: 'take' | 'copy') => {
    onCancel();
    if (save) onChoose(save, how);
  };
  return (
    <Dialog
      open={save !== null}
      onOpenChange={(open) => (open ? undefined : onCancel())}
      title="This game is open in another tab"
      description="Two tabs that play one game would save over each other. Take it over here, and the other tab stops where it is. Or open this save as a copy, which is a game of its own."
      width="narrow"
      footer={
        <>
          <Button onClick={onCancel}>Cancel</Button>
          <Button onClick={() => choose('copy')}>Open a copy</Button>
          <Button variant="primary" onClick={() => choose('take')}>
            Take it over
          </Button>
        </>
      }
    />
  );
}

/** Stands in the place of Saved once another tab has taken the game over: the game can be looked at, left, or gone on with as a copy. */
export function TakenOver() {
  const taken = useGame((s) => s.taken);
  const saved = useGame((s) => s.savedId !== null);
  const switching = useGame((s) => s.switching);
  const navigate = useNavigate();
  const [seen, setSeen] = useState(false);
  if (!taken) return null;
  const leave = async () => {
    if (await useGame.getState().close(true)) await navigate({ to: '/' });
  };
  return (
    <>
    <Button variant="quiet" onClick={() => setSeen(false)}>Open in another tab</Button>
    <Dialog
      open={!seen}
      onOpenChange={(open) => setSeen(!open)}
      title="This game goes on in another tab"
      description={`It was taken over there, so nothing more is played or saved in this tab. ${saved ? 'The position you see here was saved.' : 'What you did here since the last save is not in the other tab: keep a copy to hold on to it.'}`}
      width="narrow"
      footer={
        <>
          <Button disabled={switching} onClick={() => void leave()}>
            Return to the title screen
          </Button>
          <Button variant="primary" disabled={switching} onClick={() => void useGame.getState().keepCopy()}>
            Keep a copy
          </Button>
        </>
      }
    />
    </>
  );
}
