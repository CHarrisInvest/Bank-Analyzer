import { Button, Dialog } from '@denovo/ui';
import { saveMonth } from '../figures';
import { monthName } from '../labels';
import { useGame } from '../state/game';

/** Tells the player when something failed, on whichever screen they are. */
export function ProblemDialog() {
  const problem = useGame((s) => s.problem);
  const offer = useGame((s) => s.offer);
  const broken = useGame((s) => s.broken);
  const dismissProblem = useGame((s) => s.dismissProblem);
  return (
    <Dialog open={problem !== null} onOpenChange={(open) => (open ? undefined : dismissProblem())} title={problem?.startsWith('The change was not accepted.') ? 'Decision declined' : 'Something went wrong'} footer={
      <>
        <Button onClick={dismissProblem}>Close</Button>
        {offer ? (
          <Button variant="primary" onClick={() => void useGame.getState().takeOffer()}>
            {broken ? 'Open the save of' : 'Go back to'} {monthName(saveMonth({ period: offer.monthIndex, year: offer.year, monthOfYear: offer.monthOfYear }, offer.status))}
          </Button>
        ) : null}
      </>
    }>
      <p>{problem}</p>
    </Dialog>
  );
}
