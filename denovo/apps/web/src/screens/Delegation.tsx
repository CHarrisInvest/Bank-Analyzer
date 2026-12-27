import { Briefing } from './corporate/Briefing';
import { TableScroll } from '../components/TableScroll';
import { DECISION_AREAS, homeUi, MANAGEMENT_STYLES, playerDefaults, type ControlMode, type DecisionArea, type ManagementStyle } from '@denovo/config';
import type { DecisionPatch, DecisionsView, DeskTerms } from '@denovo/sim';
import { Button, Panel, SegmentedControl, Select, cx } from '@denovo/ui';
import { useCallback, useMemo } from 'react';
import { joinPlans, MODE_LABELS, modeRows, modesAsked, type BusinessModes } from '../home-words';
import { ChangeList } from '../components/ChangeList';
import { DecisionPage } from '../components/DecisionPage';
import { AREA_NAMES, monthName, STYLE_NAMES, STYLE_NOTES } from '../labels';
import { useGame } from '../state/game';
import { useAsk } from '../state/use-ask';
import { useDecision, useDraft } from '../state/use-decision';
import { useView } from '../state/use-view';
import business from './businesses/Businesses.module.css';
import type { BusinessesView } from './businesses/words';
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
  marketing: { href: '#/play/marketing/overview', covers: 'The marketing budget and where it goes: held back while a customer won at the margin pays back slower than the ceiling, and moved toward what pays best when delegated.' },
  staffing: { href: '#/play/operations/staffing', covers: 'Each function’s posture and the hiring freeze; past the de novo years, every function but lending runs lean while the bank loses money. Lenders held by number are yours by hand.' },
  fees: { href: '#/play/customers/fees', covers: 'The fee schedules and the digital features: a policy lowers fees while customers’ satisfaction stands under its floor; a department head keeps the house’s preset and tells you when satisfaction nears it.' },
  branchNetwork: { href: '#/play/network/offices', covers: 'Remodelling worn offices, the head office’s growth, and a flag on branches that contribute too little. Opening, closing, selling or moving an office and buying or building premises are always yours.' },
  technology: { href: '#/play/operations/technology', covers: 'Refreshing the platforms, the back office bought or run in-house, and, when delegated, better tiers and upgrades as the bank grows. The core’s tier is always yours.' },
};

const CUSTOM = 'custom';

/** The preset whose modes match, if any. */
function styleOf(modes: Readonly<Record<DecisionArea, ControlMode>>): ManagementStyle | null {
  return MANAGEMENT_STYLES.find((style) => DECISION_AREAS.every((area) => playerDefaults.styles[style][area] === modes[area])) ?? null;
}

/** By area: who is to decide it, where that has been chosen here and not yet applied. */
const EMPTY: Partial<Record<DecisionArea, ControlMode>> = {};

const NONE: BusinessModes = {};
const STAFFING_FOLLOWS: Readonly<Record<'loanPricing' | 'mortgageSales', string>> = { loanPricing: AREA_PAGES.loanPricing.href, mortgageSales: AREA_PAGES.mortgageSales.href };

function Editor({ view, businesses, terms }: { readonly view: DecisionsView; readonly businesses: BusinessesView; readonly terms: readonly DeskTerms[] }) {
  const shell = useGame((s) => s.shell);
  const [draft, setDraft, resetAreas] = useDraft(EMPTY), [own, setOwn, resetOwn] = useDraft(NONE);
  const reset = useCallback(() => { resetAreas(); resetOwn(); }, [resetAreas, resetOwn]);
  const modes = { ...view.modes, ...draft };
  const style = styleOf(modes);
  const applied = styleOf(view.modes);
  const areas = useMemo<DecisionPatch | null>(() => {
    const changed = Object.fromEntries(DECISION_AREAS.filter((area) => draft[area] !== undefined && draft[area] !== view.modes[area]).map((area) => [area, draft[area] as ControlMode]));
    return Object.keys(changed).length > 0 ? { modes: changed } : null;
  }, [draft, view.modes]);
  // A business that follows staffing as it changes hands is not set by itself in the same step.
  const rows = modeRows(businesses, terms, own, view.modes, modes.staffing), asked = modesAsked(rows), key = asked.length > 0 ? JSON.stringify(asked) : '';
  const plan = useAsk(async (engine) => joinPlans(await Promise.all(asked.map(({ ids, mode }) => engine.changeTerms(ids, { mode })))), key, 0);
  const refused = key === '' ? [] : (plan.value?.refused ?? []), signed = key === '' ? null : (plan.value?.patch ?? null);
  const patch = useMemo<DecisionPatch | null>(() => (areas || signed ? { ...areas, ...signed } : null), [areas, signed]);
  const toldOf = ({ id, why }: { readonly id: number; readonly why: string }) => `${rows.find((row) => row.id === id)?.name ?? 'One business'}: ${why}`;
  const first = refused[0], wrong = key === '' ? null : plan.failed ? 'What would change could not be read. Choose again.' : plan.value === null ? homeUi.delegation.asking : signed === null && first ? toldOf(first) : null;
  const decision = useDecision(wrong ? null : patch, reset, { problem: wrong, dirty: patch !== null || key !== '' });
  if (!shell) return null;
  const automated = shell.changes.filter((c) => c.mode !== 'manual');

  return (
    <DecisionPage topic="mode" topicLabel="Control modes" {...decision} applyLabel="Set control modes">
      <Panel title="Management style">
        <div className={table.stack}>
          <p>A style sets all areas at once. Hands-on uses Manual throughout, Balanced combines policies and managers, and Chair delegates every area. You can change individual rows before applying.</p>
          <p>These modes apply only to the recurring areas below. Keep signed dividend terms or change them in <a href="#/play/corporate/dividends">Dividends</a>. Strategic instructions always require a separate decision.</p>
          <div role="group" aria-label="Set all recurring areas" className={table.moves}>
            {MODES.map(mode => <Button key={mode.value} onClick={() => setDraft(Object.fromEntries(DECISION_AREAS.map(area => [area, mode.value])))}>Set all to {mode.label}</Button>)}
          </div>
          <Select
            aria-label="Management style"
            className={cx(table.select)}
            value={style ?? CUSTOM}
            onValueChange={(next) => (next === CUSTOM ? undefined : setDraft({ ...playerDefaults.styles[next] }))}
            options={[...MANAGEMENT_STYLES.map((s) => ({ value: s, label: STYLE_NAMES[s] })), ...(style ? [] : [{ value: CUSTOM as ManagementStyle, label: 'Your own mix' }])] as { value: ManagementStyle; label: string }[]}
          />
          <p>In force now: {applied ? STYLE_NAMES[applied] : 'Your own mix'}. {patch ? 'The selections below are proposed.' : ''}</p>
          <p className={table.muted}>{style ? STYLE_NOTES[style] : 'A mix of modes you have chosen area by area.'}</p>
        </div>
      </Panel>
      <Panel title="Who decides each area" flush>
        <p className={table.note}>Rail badges show the applied mode for the section’s main area. M means you set controls manually. P follows your policy. D lets department heads use house rules. A section can cover several areas. Office openings and closures, core tier changes and regulatory responses stay with you.</p>
        <TableScroll label="Decision areas">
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
                  <td className={table.prose}>
                    {modes[area] !== view.modes[area] ? <p>{`${MODE_LABELS[view.modes[area]]} is in force until you apply this.`}</p> : null}
                    <SegmentedControl label={`Who decides ${AREA_NAMES[area].toLowerCase()}`} value={modes[area]} onValueChange={(mode) => setDraft((d) => ({ ...d, [area]: mode }))} options={MODES} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
      </Panel>
      <Panel title={homeUi.delegation.title} flush>
        {rows.length === 0 ? (
          <p className={table.note}>{homeUi.delegation.none}</p>
        ) : (
          <>
            <div className={table.noteBlock}>
              <p>{homeUi.delegation.says}</p>
              <div role="group" aria-label="Set every business" className={table.moves}>
                {MODES.map((mode) => (
                  <Button key={mode.value} disabled={!rows.some((row) => row.why === null)} onClick={() => setOwn(Object.fromEntries(rows.filter((row) => row.why === null).map((row) => [row.id, mode.value])))}>
                    {homeUi.delegation.all.replace('{mode}', mode.label)}
                  </Button>
                ))}
              </div>
            </div>
            {signed !== null && refused.length > 0 ? (
              <div className={table.noteBlock} role="status">
                <p>{homeUi.delegation.left}</p>
                {refused.map((one) => (
                  <p key={one.id} className={table.outside}>
                    {toldOf(one)}
                  </p>
                ))}
              </div>
            ) : null}
            <TableScroll label={homeUi.delegation.title}>
              <table className={table.table}>
                <thead>
                  <tr>
                    <th scope="col">Business</th>
                    <th scope="col">Decided by</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.id}>
                      <th scope="row" className={table.lead}>
                        <a className={business.link} href={row.link}>
                          {row.name}
                        </a>
                      </th>
                      <td className={table.prose}>
                        {row.why === null && row.mode !== null ? (
                          <>
                            {row.mode !== row.saved && row.saved !== null ? <p>{`${MODE_LABELS[row.saved]} is in force until you apply this.`}</p> : null}
                            <SegmentedControl label={`Who decides on ${row.name}`} value={row.mode} onValueChange={(mode) => setOwn((all) => ({ ...all, [row.id]: mode }))} options={MODES} />
                          </>
                        ) : (
                          <>
                            {row.mode !== null ? <p>{MODE_LABELS[row.mode]}</p> : null}
                            <p className={table.muted}>
                              {row.why} {row.area ? <a className={business.link} href={STAFFING_FOLLOWS[row.area]}>{`Go to ${AREA_NAMES[row.area].toLowerCase()}`}</a> : null}
                            </p>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableScroll>
          </>
        )}
      </Panel>
      <Panel title={shell.lastMonth ? `Done for you in ${monthName(shell.lastMonth.month)}` : 'Done for you'}>
        <Briefing />
        <ChangeList changes={automated} emptyText={shell.lastMonth ? 'Your policies and department heads changed nothing this month.' : 'After each month, this lists what your policies and department heads did.'} />
      </Panel>
    </DecisionPage>
  );
}

export function DelegationScreen() {
  const view = useView((engine) => engine.decisions(), []);
  const businesses = useView((engine) => engine.businesses(), []), terms = useView((engine) => engine.deskTerms(), []);
  return view && businesses && terms ? <Editor view={view} businesses={businesses} terms={terms} /> : null;
}
