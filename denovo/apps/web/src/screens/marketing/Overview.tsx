/**
 * Marketing > Overview (11 §4.4, §4.5; 26 §2): the marketing area. The simple settings (a year's budget
 * over assets and an emphasis), the counties marketing reaches beside the bank's own, who decides, and the
 * ceiling a policy holds the budget to on what a customer won at the margin takes to pay back.
 */
import { TableScroll } from '../../components/TableScroll';
import { MARKETING_EMPHASES, marketingConfig, type ControlMode, type MarketingEmphasis } from '@denovo/config';
import type { DecisionPatch, DecisionsView, MarketingView } from '@denovo/sim';
import { Button, Field, Figure, Figures, Panel, SegmentedControl, Select, cx, formatMoney } from '@denovo/ui';
import { useMemo, useState } from 'react';
import { DecisionPage } from '../../components/DecisionPage';
import { ModeControl } from '../../components/ModeControl';
import { NOTED } from '../../components/noted';
import { NumberField, asPercent, heldShare, readPercent } from '../../components/NumberField';
import { PolicyPanel, RuleStatus } from '../../components/PolicyPanel';
import { useCountyNames } from '../../data/county-names';
import { useGameData } from '../../data/use-game-data';
import type { NetworkScreen } from '../../engine/api';
import { share } from '../../figures';
import { MARKETING_EMPHASIS_NAMES, MARKETING_EMPHASIS_NOTES, MARKETING_TARGET_NAMES } from '../../labels';
import { useGame } from '../../state/game';
import { useDecision, useDraft, useTopics, useWhoDecides, type ModePatch } from '../../state/use-decision';
import { useView } from '../../state/use-view';
import table from '../decision-table.module.css';

const TOPICS = {
  mode: 'Who decides marketing',
  marketingSettings: 'Simple or advanced settings',
  marketingBudget: 'The marketing budget',
  marketingEmphasis: 'Where the budget goes',
  marketingFocus: 'Counties marketing reaches',
  marketingRule: 'The ceiling on payback',
} as const;

interface Draft {
  readonly mode: ControlMode | null;
  readonly settings: 'simple' | 'advanced' | null;
  readonly budget: string | null;
  readonly emphasis: MarketingEmphasis | null;
  readonly focus: readonly number[] | null;
  readonly ceiling: string | null;
}
const EMPTY: Draft = { mode: null, settings: null, budget: null, emphasis: null, focus: null, ceiling: null };
/** The county list with none chosen. */
const NONE = 'none';
const NOWHERE: readonly number[] = [];
const { lowest, highest } = marketingConfig.budget;
/** A budget over assets as a field shows it: 0.0015 as "0.15". */
const asBudget = (value: number) => String(Math.round(value * 10_000) / 100);
const months = (value: number | null) => (value === null ? 'Nothing to measure yet' : `${value.toFixed(1)} months`);

function Editor({ view, decisions, network }: { readonly view: MarketingView; readonly decisions: DecisionsView; readonly network: NetworkScreen | null }) {
  const shell = useGame((s) => s.shell);
  const data = useGameData();
  const countyName = useCountyNames();
  const [draft, setDraft, reset] = useDraft(EMPTY);
  const [guide, setTopic] = useTopics(TOPICS, 'marketingBudget');
  const who = useWhoDecides('marketing', decisions.modes, draft.mode);
  const { mode } = who;
  const policy = decisions.policies.marketing;
  const own = policy.own;
  const [adding, setAdding] = useState<string>(NONE);
  // Taken back by hand, the budget starts from what was in force (26 §1: no reset).
  const budgetBase = who.takenBack ? policy.budget.inForce : own.budget;
  const budgetText = draft.budget ?? asPercent(budgetBase);
  const budget = heldShare(readPercent(budgetText, { min: lowest * 100, max: highest * 100 }), budgetBase);
  const emphasis = draft.emphasis ?? (who.takenBack ? policy.emphasisInForce : own.emphasis);
  // A policy and a department head run the simple settings alone, and a department head reaches no county beside the bank's own.
  const settings = draft.settings ?? (!who.takenBack && own.mode === 'advanced' ? 'advanced' : 'simple');
  const focus = mode === 'delegated' ? NOWHERE : (draft.focus ?? (who.takenBack && who.saved === 'delegated' ? NOWHERE : own.focus));
  const ceilingText = draft.ceiling ?? String(policy.rule.paybackCeiling);
  const ceiling = /^\d+$/.test(ceilingText.trim()) && Number(ceilingText) >= policy.ceilingRange.lowest && Number(ceilingText) <= policy.ceilingRange.highest ? Number(ceilingText) : null;
  const hand = mode !== 'delegated';
  const simple = mode !== 'manual' || settings === 'simple';
  const budgetError = hand && simple && budget === null ? `Enter a budget from ${asBudget(lowest)}% to ${asBudget(highest)}% of the bank’s assets a year.` : undefined;
  const ceilingError = mode === 'policy' && ceiling === null ? `Enter whole months from ${String(policy.ceilingRange.lowest)} to ${String(policy.ceilingRange.highest)}.` : undefined;
  const problem = budgetError ?? ceilingError ?? null;

  const patch = useMemo<DecisionPatch | null>(() => {
    const next: ModePatch & { marketing?: { mode?: 'simple' | 'advanced'; budget?: number; emphasis?: MarketingEmphasis; focus?: readonly number[]; lines?: typeof own.lines }; marketingPolicy?: { paybackCeiling: number } } = { ...who.patch };
    if (hand) {
      const marketing: NonNullable<typeof next.marketing> = {
        // Taken back, all of it is sent as shown, and the lines as they are kept: the last month's may be others (26 §1).
        ...(who.takenBack || (mode === 'manual' && settings !== own.mode) ? { mode: settings } : {}),
        ...(who.takenBack ? { lines: own.lines } : {}),
        ...(budget !== null && (who.takenBack || Math.abs(budget - own.budget) > 1e-12) ? { budget } : {}),
        ...(who.takenBack || emphasis !== own.emphasis ? { emphasis } : {}),
        ...(who.takenBack || JSON.stringify(focus) !== JSON.stringify(own.focus) ? { focus } : {}),
      };
      if (Object.keys(marketing).length > 0) next.marketing = marketing;
    }
    if (mode === 'policy' && ceiling !== null && ceiling !== policy.rule.paybackCeiling) next.marketingPolicy = { paybackCeiling: ceiling };
    return Object.keys(next).length > 0 ? next : null;
  }, [who.patch, who.takenBack, hand, mode, settings, own, budget, emphasis, focus, ceiling, policy.rule.paybackCeiling]);
  const decision = useDecision(patch, reset, { problem });

  const house = policy.house;
  const modeNotes: Record<ControlMode, string> = {
    manual: 'Marketing spends what you set, as you set it: the simple budget and emphasis, or the lines of the budget planner.',
    policy: 'Your budget, emphasis and counties run as the simple settings. Your policy holds the budget back while a customer won at the margin takes longer than your ceiling to pay back what it cost, and gives it back as that shortens.',
    delegated: `The head of marketing spends ${asBudget(house.budget)}% of assets a year with a ${(MARKETING_EMPHASIS_NAMES[house.emphasis] ?? house.emphasis).toLowerCase()} emphasis, holds it to a payback of ${String(house.paybackCeiling)} months at the margin, moves spend toward the customers worth most for their cost, and refreshes tired creative.`,
  };
  const tilted = Object.entries(policy.weights).filter(([, weight]) => Math.abs(weight - 1) > 0.01);
  const status =
    mode === 'manual' || !who.inForce
      ? null
      : `For the coming month the ${mode === 'policy' ? 'policy' : 'head of marketing'} spends ${share(policy.budget.share)} of the budget set${policy.payback !== null ? `, a customer won at the margin paying back in ${policy.payback.toFixed(1)} months` : ''}.${tilted.length > 0 ? ` Spend is weighted toward ${tilted.filter(([, w]) => w > 1).map(([t]) => (MARKETING_TARGET_NAMES[t] ?? t).toLowerCase()).join(', ') || 'none'} and away from ${tilted.filter(([, w]) => w < 1).map(([t]) => (MARKETING_TARGET_NAMES[t] ?? t).toLowerCase()).join(', ') || 'none'}.` : ''}`;
  const observed = view.targets.reduce((total, target) => total + target.observed, 0);
  const assets = shell?.totalAssets ?? 0;
  const ownCounties = new Set(network?.counties.map((c) => c.county) ?? []);
  // Counties beside the bank's own are named from the states it has offices in.
  const ownStates = new Set(data.status === 'ready' ? data.data.counties.filter((c) => ownCounties.has(c.idx)).map((c) => c.state) : []);
  const candidates = data.status === 'ready' ? data.data.counties.filter((c) => ownStates.has(c.state) && !ownCounties.has(c.idx) && !focus.includes(c.idx)).sort((a, b) => a.name.localeCompare(b.name)) : [];
  const most = marketingConfig.advanced.focusCounties;

  return (
    <DecisionPage {...guide} {...decision} applyLabel="Set marketing">
      <Panel title="Marketing, last month">
        <Figures className={NOTED}>
          <Figure label="Spent, at a year’s pace" value={formatMoney(view.spentYear)}>
            <span>{`${share(view.spentShare, 2)} of assets`}</span>
          </Figure>
          {view.peers ? <Figure label="Banks of its size spend, of their assets" value={share(view.peers.median, 2)}>{<span>{`a quarter of them under ${share(view.peers.p25, 2)}, a quarter over ${share(view.peers.p75, 2)}`}</span>}</Figure> : null}
          <Figure label="New customers credited to marketing" value={String(Math.round(observed))}>
            <span>by the last campaign each one touched</span>
          </Figure>
          <Figure label="A customer won with more spend would pay back in" value={months(policy.payback)} />
        </Figures>
      </Panel>

      <ModeControl saved={who.saved} area="marketing" value={mode} notes={modeNotes} onChange={(next) => setDraft((d) => ({ ...d, mode: next }))} onFocus={() => setTopic('mode')} />
      <PolicyPanel who={who} title="Your marketing policy">
        <div className={table.fields} onFocus={() => setTopic('marketingRule')}>
          <NumberField label="The most months a customer won at the margin may take to pay back" hint="What a customer won with a tenth more spend costs, over its margin a month." error={ceilingError} suffix="months" inputMode="numeric" value={ceilingText} onChange={(text) => setDraft((d) => ({ ...d, ceiling: text }))} />
        </div>
      </PolicyPanel>
      <RuleStatus>{status}</RuleStatus>

      <Panel title="The budget">
        {hand ? (
          <div className={table.stack}>
            {mode === 'manual' ? (
              <div onFocus={() => setTopic('marketingSettings')}>
                <SegmentedControl
                  label="Marketing settings"
                  value={settings}
                  onValueChange={(next) => setDraft((d) => ({ ...d, settings: next }))}
                  options={[
                    { value: 'simple', label: 'Simple' },
                    { value: 'advanced', label: 'Advanced' },
                  ]}
                />
                <p className={table.muted}>{settings === 'simple' ? 'A budget and an emphasis: the channels and what they are aimed at follow from the emphasis.' : 'The budget line by line on the Budget planner: a channel, what it is aimed at, dollars a month, where and when.'}</p>
              </div>
            ) : null}
            {simple ? (
              <div className={table.fields}>
                <div onFocus={() => setTopic('marketingBudget')}>
                  <NumberField label="A year’s budget, of the bank’s assets" hint={budget !== null ? `About ${formatMoney(budget * assets)} a year at today’s size.` : undefined} error={budgetError} suffix="%" value={budgetText} onChange={(text) => setDraft((d) => ({ ...d, budget: text }))} />
                </div>
                <div onFocus={() => setTopic('marketingEmphasis')}>
                  <Field label="Emphasis" hint={MARKETING_EMPHASIS_NOTES[emphasis]}>
                    {(control) => <Select {...control} value={emphasis} onValueChange={(next) => setDraft((d) => ({ ...d, emphasis: next }))} options={MARKETING_EMPHASES.map((id) => ({ value: id, label: MARKETING_EMPHASIS_NAMES[id] ?? id }))} />}
                  </Field>
                </div>
              </div>
            ) : (
              <p className={table.muted}>
                The budget is set line by line on <a href="#/play/marketing/planner">the Budget planner</a>.
              </p>
            )}
          </div>
        ) : (
          <Figures className={NOTED}>
            <Figure label="A year’s budget, of the bank’s assets" value={`${asBudget(policy.budget.inForce)}%`} />
            <Figure label="Emphasis" value={MARKETING_EMPHASIS_NAMES[policy.emphasisInForce] ?? policy.emphasisInForce}>
              <span>{MARKETING_EMPHASIS_NOTES[policy.emphasisInForce]}</span>
            </Figure>
          </Figures>
        )}
      </Panel>

      {network ? (
        <Panel title="Where it reaches">
          <div className={table.stack} onFocus={() => setTopic('marketingFocus')}>
            <p className={table.muted}>
              Marketing reaches the households and businesses near the bank’s offices in {[...ownCounties].map(countyName).join(', ') || 'its counties'}. Deposit accounts are won only where there is a branch; a county named here is reached for loans until an office opens in it.
            </p>
            {focus.length > 0 ? (
              <table className={table.table}>
                <tbody>
                  {focus.map((county) => (
                    <tr key={county}>
                      <th scope="row">{countyName(county)}</th>
                      <td>
                        {hand ? (
                          <Button variant="quiet" aria-label={`Stop reaching ${countyName(county)}`} onClick={() => setDraft((d) => ({ ...d, focus: focus.filter((c) => c !== county) }))}>
                            Remove
                          </Button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}
            {hand ? (
              <div className={table.addCounty}>
                <Select aria-label="A county to reach beside the bank’s own" value={adding} onValueChange={setAdding} options={[{ value: NONE, label: 'Choose a county' }, ...candidates.map((c) => ({ value: String(c.idx), label: `${c.name}, ${c.state}` }))]} />
                <Button
                  disabled={adding === NONE || focus.length >= most}
                  onClick={() => {
                    setDraft((d) => ({ ...d, focus: [...focus, Number(adding)] }));
                    setAdding(NONE);
                  }}
                >
                  Reach this county too
                </Button>
              </div>
            ) : null}
          </div>
        </Panel>
      ) : (
        <p className={table.muted}>This game was started without the county markets: marketing is paid for and wins no one, since there are no markets for its customers to come from.</p>
      )}

      <Panel title="By what it is aimed at, last month" flush>
        <TableScroll>
          <table className={cx(table.table, table.wrapHead)}>
            <thead>
              <tr>
                <th scope="col">Aimed at</th>
                <th scope="col" className={table.num}>
                  Spent
                </th>
                <th scope="col" className={table.num}>
                  Customers credited
                </th>
                <th scope="col" className={table.num}>
                  Cost each, over the last year
                </th>
                <th scope="col" className={table.num}>
                  Months to pay back
                </th>
              </tr>
            </thead>
            <tbody>
              {view.targets
                .filter((target) => target.spent > 0.5 || target.yearSpent > 0.5)
                .map((target) => (
                  <tr key={target.id}>
                    <th scope="row">{MARKETING_TARGET_NAMES[target.id] ?? target.id}</th>
                    <td className={table.num}>{formatMoney(target.spent)}</td>
                    <td className={table.num}>{target.observed.toFixed(1)}</td>
                    <td className={table.num}>{target.observedCac === null ? '' : formatMoney(target.observedCac)}</td>
                    <td className={table.num}>{target.observedPaybackMonths === null ? '' : target.observedPaybackMonths.toFixed(1)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </TableScroll>
        <p className={table.note}>Each new customer is credited to the last campaign it touched, which flatters the channels that close a sale and claims some who would have come anyway: Results and attribution has the rest.</p>
      </Panel>
    </DecisionPage>
  );
}

export function MarketingOverviewScreen() {
  const view = useView((engine) => engine.marketing(), []);
  const decisions = useView((engine) => engine.decisions(), []);
  const network = useView((engine) => engine.network().then((value) => ({ value })), []);
  return view && decisions && network ? <Editor view={view} decisions={decisions} network={network.value} /> : null;
}
