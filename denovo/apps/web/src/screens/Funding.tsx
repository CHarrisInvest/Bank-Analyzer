import { playerDefaults, type ControlMode } from '@denovo/config';
import type { DecisionPatch, DecisionsView } from '@denovo/sim';
import { Checkbox, Field, Panel, TextField, formatPercent } from '@denovo/ui';
import { useMemo, useState } from 'react';
import { DecisionPage } from '../components/DecisionPage';
import { ModeControl } from '../components/ModeControl';
import { useGame } from '../state/game';
import { useImpact } from '../state/use-impact';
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
  const submit = useGame((s) => s.submit);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [topic, setTopic] = useState<{ id: string; label: string }>({ id: 'minimumCashShareOfDeposits', label: 'Minimum cash' });
  const mode = draft.mode ?? view.modes.funding;
  const text = draft.minimum ?? (view.minimumCashShareOfDeposits * 100).toFixed(1);
  const minimum = text.trim() !== '' && Number.isFinite(Number(text)) ? Number(text) / 100 : null;
  const cblr = draft.cblr ?? view.cblrElected;
  const error = mode !== 'delegated' && (minimum === null || minimum < 0 || minimum > 1) ? 'Enter a share between 0% and 100%.' : undefined;

  const patch = useMemo<DecisionPatch | null>(() => {
    const next: { modes?: { funding: ControlMode }; minimumCashShareOfDeposits?: number; cblrElected?: boolean } = {};
    if (mode !== view.modes.funding) next.modes = { funding: mode };
    if (mode !== 'delegated' && minimum !== null && Math.abs(minimum - view.minimumCashShareOfDeposits) > 1e-9) next.minimumCashShareOfDeposits = minimum;
    if (cblr !== view.cblrElected) next.cblrElected = cblr;
    return Object.keys(next).length > 0 ? next : null;
  }, [mode, minimum, cblr, view.modes.funding, view.minimumCashShareOfDeposits, view.cblrElected]);
  const impact = useImpact(error ? null : patch);

  return (
    <DecisionPage
      topic={topic.id}
      topicLabel={topic.label}
      impact={impact}
      dirty={patch !== null || error !== undefined}
      problem={error ?? null}
      applyLabel="Set funding policy"
      onApply={() => {
        if (patch) void submit(patch).then((result) => (result.ok ? setDraft(EMPTY) : undefined));
      }}
      onReset={() => setDraft(EMPTY)}
    >
      <ModeControl area="funding" value={mode} notes={MODE_NOTES} onChange={(next) => setDraft((d) => ({ ...d, mode: next }))} onFocus={() => setTopic({ id: 'mode', label: 'Who decides funding' })} />
      <Panel title="Operating cash">
        <div className={table.inlineField} onFocus={() => setTopic({ id: 'minimumCashShareOfDeposits', label: 'Minimum cash' })}>
          {mode === 'delegated' ? (
            <p className={table.muted}>Set by the treasurer while funding is delegated.</p>
          ) : (
            <Field label="Minimum cash, share of deposits" hint="When cash ends a month below this, the bank borrows overnight, then sells available-for-sale securities." error={error}>
              {(control) => <TextField {...control} numeric suffix="%" inputMode="decimal" value={text} onChange={(e) => setDraft((d) => ({ ...d, minimum: e.target.value }))} />}
            </Field>
          )}
        </div>
      </Panel>
      <Panel title="Capital framework">
        <div className={table.stack} onFocus={() => setTopic({ id: 'cblrElected', label: 'Community bank leverage ratio' })}>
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
