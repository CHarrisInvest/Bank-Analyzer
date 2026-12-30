import { Button, Dialog } from '@denovo/ui';
import { savedMonth } from '../figures';
import { useGame } from '../state/game';
import { DownloadSave } from './DownloadSave';

/** Tells the player when something failed, on whichever screen they are. */
export function ProblemDialog() {
  const problem = useGame((s) => s.problem);
  const offer = useGame((s) => s.offer);
  const broken = useGame((s) => s.broken);
  const held = useGame((s) => s.heldMonth !== null);
  const dismissProblem = useGame((s) => s.dismissProblem);
  return (
    <Dialog open={problem !== null} onOpenChange={(open) => (open ? undefined : dismissProblem())} title={problem?.startsWith('The change was not accepted.') ? 'Decision declined' : 'Something went wrong'} footer={
      <>
        <Button onClick={dismissProblem}>Close</Button>
        {held ? <DownloadSave variant="primary" /> : null}
        {offer ? (
          <Button variant="primary" onClick={() => void useGame.getState().takeOffer()}>
            {broken ? 'Open the save of' : 'Go back to'} {savedMonth(offer)}
          </Button>
        ) : null}
      </>
    }>
      <p>{problem}</p>
    </Dialog>
  );
}
