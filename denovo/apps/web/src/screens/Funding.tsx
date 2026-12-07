import { playerDefaults, type ControlMode } from '@denovo/config';
import type { DecisionPatch, DecisionsView } from '@denovo/sim';
import { Checkbox, Panel, formatPercent } from '@denovo/ui';
import { useMemo } from 'react';
import { DecisionPage } from '../components/DecisionPage';
import { ModeControl } from '../components/ModeControl';
import { NumberField, readPercent } from '../components/NumberField';
import { useDecision, useDraft, useTopic, useWhoDecides, type ModePatch } from '../state/use-decision';
import { useView } from '../state/use-view';
import table from './decision-table.module.css';

const MODE_NOTES: Record<ControlMode, string> = {
  manual: 'You set the least cash the bank keeps.',
  policy: 'The bank keeps the minimum you set, borrowing overnight and then selling securities when cash falls below it.',
  delegated: `The treasurer keeps cash at ${formatPercent(playerDefaults.minimumCashShareOfDeposits, { decimals: 0 })} of deposits or more.`,
};

interface Draft {
  readonly mode: ControlMode | null;
  readonly minimum: string | null;
  readonly cblr: boolean | null;
}

const EMPTY: Draft = { mode: null, minimum: null, cblr: null };

function Editor({ view }: { readonly view: DecisionsView }) {
  const [draft, setDraft, reset] = useDraft(EMPTY);
  const [guide, setTopic] = useTopic('minimumCashShareOfDeposits', 'Minimum cash');
  const who = useWhoDecides('funding', view.modes, draft.mode);
  const { mode } = who;
  const text = draft.minimum ?? (view.minimumCashShareOfDeposits * 100).toFixed(1);
  const minimum = readPercent(text);
  const cblr = draft.cblr ?? view.cblrElected;
  const error = mode !== 'delegated' && (minimum === null || minimum < 0 || minimum > 1) ? 'Enter a share between 0% and 100%.' : undefined;

  const patch = useMemo<DecisionPatch | null>(() => {
    const next: ModePatch & { minimumCashShareOfDeposits?: number; cblrElected?: boolean } = { ...who.patch };
    if (mode !== 'delegated' && minimum !== null && Math.abs(minimum - view.minimumCashShareOfDeposits) > 1e-9) next.minimumCashShareOfDeposits = minimum;
    if (cblr !== view.cblrElected) next.cblrElected = cblr;
    return Object.keys(next).length > 0 ? next : null;
  }, [mode, who.patch, minimum, cblr, view.minimumCashShareOfDeposits, view.cblrElected]);
  const decision = useDecision(patch, reset, { problem: error });

  return (
    <DecisionPage {...guide} {...decision} applyLabel="Set funding policy">
      <ModeControl area="funding" value={mode} notes={MODE_NOTES} onChange={(next) => setDraft((d) => ({ ...d, mode: next }))} onFocus={() => setTopic('mode', 'Who decides funding')} />
      <Panel title="Operating cash">
        <div className={table.inlineField} onFocus={() => setTopic('minimumCashShareOfDeposits', 'Minimum cash')}>
          {mode === 'delegated' ? (
            <p className={table.muted}>Set by the treasurer while funding is delegated.</p>
          ) : (
            <NumberField label="Minimum cash, share of deposits" hint="When cash ends a month below this, the bank borrows overnight, then sells available-for-sale securities." error={error} suffix="%" value={text} onChange={(minimum) => setDraft((d) => ({ ...d, minimum }))} />
          )}
        </div>
      </Panel>
      <Panel title="Capital framework">
        <div className={table.stack} onFocus={() => setTopic('cblrElected', 'Community bank leverage ratio')}>
          <Checkbox checked={cblr} onCheckedChange={(checked) => setDraft((d) => ({ ...d, cblr: checked }))} label="Elect the community bank leverage ratio framework" />
          <p className={table.muted}>The election is yours to make in every mode.</p>
        </div>
      </Panel>
    </DecisionPage>
  );
}

export function FundingScreen() {
  const view = useView((engine) => engine.decisions(), []);
  return view ? <Editor view={view} /> : null;
}
