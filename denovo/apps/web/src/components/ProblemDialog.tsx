import { Button, Dialog } from '@denovo/ui';
import { useGame } from '../state/game';

/** Tells the player when something failed, on whichever screen they are. */
export function ProblemDialog() {
  const problem = useGame((s) => s.problem);
  const dismissProblem = useGame((s) => s.dismissProblem);
  return (
    <Dialog open={problem !== null} onOpenChange={(open) => (open ? undefined : dismissProblem())} title={problem?.startsWith('The change was not accepted.') ? 'Decision declined' : 'Something went wrong'} footer={<Button onClick={dismissProblem}>Close</Button>}>
      <p>{problem}</p>
    </Dialog>
  );
}
