import { DECISION_AREAS, MANAGEMENT_STYLES, playerDefaults, type ControlMode, type DecisionArea, type ManagementStyle } from '@denovo/config';
import type { DecisionPatch, DecisionsView } from '@denovo/sim';
import { Panel, SegmentedControl, Select, cx } from '@denovo/ui';
import { useMemo } from 'react';
import { ChangeList } from '../components/ChangeList';
import { DecisionPage } from '../components/DecisionPage';
import { AREA_NAMES, monthName, STYLE_NAMES, STYLE_NOTES } from '../labels';
import { useGame } from '../state/game';
import { useDecision, useDraft } from '../state/use-decision';
import { useView } from '../state/use-view';
import table from './decision-table.module.css';

const MODES = [
  { value: 'manual', label: 'Manual' },
  { value: 'policy', label: 'Policy' },
  { value: 'delegated', label: 'Delegated' },
] as const;

const AREA_PAGES: Record<DecisionArea, { href: string; covers: string }> = {
  depositPricing: { href: '#/play/deposits/rates', covers: 'The rate paid on every deposit account, placed among what the banks of its markets pay. The fees on its accounts are an area of their own.' },
  loanPricing: { href: '#/play/lending/pricing', covers: 'Pricing against other lenders, credit standards, the term sheet and the most taken of each credit tier, by loan type.' },
  securities: { href: '#/play/treasury/securities', covers: 'What spare cash is invested in, inside the investment policy.' },
  funding: { href: '#/play/treasury/funding', covers: 'The least cash the bank keeps, what spare cash does, the order it turns to its lenders in, and what is done to stay inside the board’s limits on liquidity.' },
  rateRisk: { href: '#/play/treasury/rate-risk', covers: 'The swaps written and closed to stay inside the board’s limits on interest-rate risk.' },
  creditAdministration: { href: '#/play/lending/workouts', covers: 'The program offered to borrowers who fall behind, and how property taken is sold.' },
  materialLoans: { href: '#/play/lending/material-loans', covers: 'The review of the large loans kept one by one, and what is done about a loan by its grade.' },
  mortgageSales: { href: '#/play/lending/sales', covers: 'How much of the mortgages the bank makes is made to be sold, and how much of that is sold forward.' },
  allowance: { href: '#/play/lending/credit-quality', covers: 'The forecast the allowance for credit losses is reckoned on, and what is added to it.' },
  compliance: { href: '#/play/risk/compliance', covers: 'What each compliance program is run at against what the bank’s size and complexity call for, and outreach and community development under the Community Reinvestment Act.' },
  // Until the screens stage builds Marketing and Operations, their rows lead to the income statement, where what they spend shows.
  marketing: { href: '#/play/bank/income-statement', covers: 'The marketing budget and where it goes: held back while a customer won at the margin pays back slower than the ceiling, and moved toward what pays best when delegated.' },
  staffing: { href: '#/play/bank/income-statement', covers: 'Each function’s posture and the hiring freeze; past the de novo years, every function but lending runs lean while the bank loses money. Lenders held by number are yours by hand.' },
  fees: { href: '#/play/deposits/fees', covers: 'The fee schedules and the digital features: a policy lowers fees while customers’ satisfaction stands under its floor; a department head keeps the house’s preset and tells you when satisfaction nears it.' },
  branchNetwork: { href: '#/play/network/offices', covers: 'Remodelling worn offices, the head office’s growth, and a flag on branches that contribute too little. Opening, closing, selling or moving an office and buying or building premises are always yours.' },
  technology: { href: '#/play/bank/income-statement', covers: 'Refreshing the platforms, the back office bought or run in-house, and, when delegated, better tiers and upgrades as the bank grows. The core’s tier is always yours.' },
};

const CUSTOM = 'custom';

/** The preset whose modes match, if any. */
function styleOf(modes: Readonly<Record<DecisionArea, ControlMode>>): ManagementStyle | null {
  return MANAGEMENT_STYLES.find((style) => DECISION_AREAS.every((area) => playerDefaults.styles[style][area] === modes[area])) ?? null;
}

/** By area: who is to decide it, where that has been chosen here and not yet applied. */
const EMPTY: Partial<Record<DecisionArea, ControlMode>> = {};

function Editor({ view }: { readonly view: DecisionsView }) {
  const shell = useGame((s) => s.shell);
  const [draft, setDraft, reset] = useDraft(EMPTY);
  const modes = { ...view.modes, ...draft };
  const style = styleOf(modes);
  const patch = useMemo<DecisionPatch | null>(() => {
    const changed = Object.fromEntries(DECISION_AREAS.filter((area) => draft[area] !== undefined && draft[area] !== view.modes[area]).map((area) => [area, draft[area] as ControlMode]));
    return Object.keys(changed).length > 0 ? { modes: changed } : null;
  }, [draft, view.modes]);
  const decision = useDecision(patch, reset);
  if (!shell) return null;
  const automated = shell.changes.filter((c) => c.mode !== 'manual');

  return (
    <DecisionPage topic="mode" topicLabel="Control modes" {...decision} applyLabel="Set control modes">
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
