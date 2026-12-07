import { DECISION_AREAS, MANAGEMENT_STYLES, playerDefaults, type ControlMode, type DecisionArea, type ManagementStyle } from '@denovo/config';
import type { DecisionPatch, DecisionsView } from '@denovo/sim';
import { Panel, SegmentedControl, Select, cx } from '@denovo/ui';
import { useMemo, useState } from 'react';
import { ChangeList } from '../components/ChangeList';
import { DecisionPage } from '../components/DecisionPage';
import { AREA_NAMES, monthName, STYLE_NAMES, STYLE_NOTES } from '../labels';
import { useGame } from '../state/game';
import { useImpact } from '../state/use-impact';
import { useView } from '../state/use-view';
import table from './decision-table.module.css';

const MODES = [
  { value: 'manual', label: 'Manual' },
  { value: 'policy', label: 'Policy' },
  { value: 'delegated', label: 'Delegated' },
] as const;

const AREA_PAGES: Record<DecisionArea, { href: string; covers: string }> = {
  depositPricing: { href: '#/play/deposits/rates', covers: 'The rate paid on every deposit account.' },
  loanPricing: { href: '#/play/lending/pricing', covers: 'Pricing against other lenders, credit standards, the term sheet and the most taken of each credit tier, by loan type.' },
  securities: { href: '#/play/treasury/securities', covers: 'What spare cash is invested in.' },
  funding: { href: '#/play/treasury/funding', covers: 'The least cash the bank keeps.' },
  creditAdministration: { href: '#/play/lending/workouts', covers: 'The program offered to borrowers who fall behind, and how property taken is sold.' },
  materialLoans: { href: '#/play/lending/material-loans', covers: 'The review of the large loans kept one by one, and what is done about a loan by its grade.' },
  mortgageSales: { href: '#/play/lending/sales', covers: 'How much of the mortgages the bank makes is made to be sold.' },
  allowance: { href: '#/play/lending/credit-quality', covers: 'The forecast the allowance for credit losses is reckoned on, and what is added to it.' },
};

const CUSTOM = 'custom';

/** The preset whose modes match, if any. */
function styleOf(modes: Readonly<Record<DecisionArea, ControlMode>>): ManagementStyle | null {
  return MANAGEMENT_STYLES.find((style) => DECISION_AREAS.every((area) => playerDefaults.styles[style][area] === modes[area])) ?? null;
}

function Editor({ view }: { readonly view: DecisionsView }) {
  const shell = useGame((s) => s.shell);
  const submit = useGame((s) => s.submit);
  const [draft, setDraft] = useState<Partial<Record<DecisionArea, ControlMode>>>({});
  const modes = { ...view.modes, ...draft };
  const style = styleOf(modes);
  const patch = useMemo<DecisionPatch | null>(() => {
    const changed = Object.fromEntries(DECISION_AREAS.filter((area) => draft[area] !== undefined && draft[area] !== view.modes[area]).map((area) => [area, draft[area] as ControlMode]));
    return Object.keys(changed).length > 0 ? { modes: changed } : null;
  }, [draft, view.modes]);
  const impact = useImpact(patch);
  if (!shell) return null;
  const automated = shell.changes.filter((c) => c.mode !== 'manual');

  return (
    <DecisionPage
      topic="mode"
      topicLabel="Control modes"
      impact={impact}
      dirty={patch !== null}
      applyLabel="Set control modes"
      onApply={() => {
        if (patch) void submit(patch).then((result) => (result.ok ? setDraft({}) : undefined));
      }}
      onReset={() => setDraft({})}
    >
      <Panel title="Management style">
        <div className={table.stack}>
          <Select
            aria-label="Management style"
            className={cx(table.select)}
            value={style ?? CUSTOM}
            onValueChange={(next) => (next === CUSTOM ? undefined : setDraft({ ...playerDefaults.styles[next] }))}
            options={[...MANAGEMENT_STYLES.map((s) => ({ value: s, label: STYLE_NAMES[s] })), ...(style ? [] : [{ value: CUSTOM as ManagementStyle, label: 'Your own mix' }])] as { value: ManagementStyle; label: string }[]}
          />
          <p className={table.muted}>{style ? STYLE_NOTES[style] : 'A mix of modes you have chosen area by area.'}</p>
        </div>
      </Panel>
      <Panel title="Who decides each area" flush>
        <div className={table.scroll}>
          <table className={table.table}>
            <thead>
              <tr>
                <th scope="col">Area</th>
                <th scope="col">What it covers</th>
                <th scope="col">Decided by</th>
              </tr>
            </thead>
            <tbody>
              {DECISION_AREAS.map((area) => (
                <tr key={area}>
                  <th scope="row">
                    <a href={AREA_PAGES[area].href}>{AREA_NAMES[area]}</a>
                  </th>
                  <td className={table.prose}>{AREA_PAGES[area].covers}</td>
                  <td>
                    <SegmentedControl label={`Who decides ${AREA_NAMES[area].toLowerCase()}`} value={modes[area]} onValueChange={(mode) => setDraft((d) => ({ ...d, [area]: mode }))} options={MODES} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
      <Panel title={shell.lastMonth ? `Done for you in ${monthName(shell.lastMonth.month)}` : 'Done for you'}>
        <ChangeList changes={automated} emptyText={shell.lastMonth ? 'Your policies and department heads changed nothing this month.' : 'After each month, this lists what your policies and department heads did.'} />
      </Panel>
    </DecisionPage>
  );
}

export function DelegationScreen() {
  const view = useView((engine) => engine.decisions(), []);
  return view ? <Editor view={view} /> : null;
}
