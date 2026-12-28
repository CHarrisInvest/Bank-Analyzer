/**
 * Operations > Technology and systems, and Back office and outsourcing (13 §3, §4; 26 §2): the technology
 * and back office area. Each platform's tier, age and any conversion, the refreshes and upgrades ordered and
 * what they do; each back-office function bought or run in-house, and how well; who decides, and the
 * policy's refreshes and sourcing. The core's tier and a refresh named are the player's in every mode.
 */
import { TableScroll } from '../../components/TableScroll';
import { BACK_OFFICE_FUNCTIONS, PLATFORM_TIERS, PLATFORMS, SOURCINGS, type BackOfficeFunction, type ControlMode, type Platform, type PlatformTier, type Sourcing } from '@denovo/config';
import type { DecisionPatch, DecisionsView, OperationsView, TechnologyView } from '@denovo/sim';
import { Checkbox, Field, Figure, Figures, Panel, Select, cx, formatMoney } from '@denovo/ui';
import { useMemo } from 'react';
import { DecisionPage } from '../../components/DecisionPage';
import { ModeControl } from '../../components/ModeControl';
import { NOTED } from '../../components/noted';
import { PolicyPanel, RuleStatus } from '../../components/PolicyPanel';
import { monthNameAt, share } from '../../figures';
import { BACK_OFFICE_NAMES, LOAN_FAMILY_NAMES, PLATFORM_NAMES, STAFF_FUNCTION_NAMES, TIER_NAMES, timesText } from '../../labels';
import { useGame } from '../../state/game';
import { useDecision, useDraft, useTopics, useWhoDecides, type ModePatch } from '../../state/use-decision';
import { useView } from '../../state/use-view';
import table from '../decision-table.module.css';

type Rule = DecisionsView['policies']['technology']['rule'];
const TIER_OPTIONS = PLATFORM_TIERS.map((tier) => ({ value: tier, label: TIER_NAMES[tier] ?? tier }));
const platformName = (platform: string) => (PLATFORM_NAMES[platform] ?? platform).replace(/^./, (c) => c.toUpperCase());
const years = (months: number) => `${(months / 12).toFixed(1)} years`;

const TOPICS = {
  mode: 'Who decides technology and the back office',
  platformTier: 'A platform’s tier',
  platformRefresh: 'Refreshing a platform',
  upgrade: 'A system upgrade',
  technologyRule: 'The refresh policy',
} as const;

interface Draft {
  readonly mode: ControlMode | null;
  readonly tiers: Readonly<Partial<Record<Platform, PlatformTier>>>;
  readonly upgrades: Readonly<Record<string, boolean>>;
  readonly refresh: Readonly<Partial<Record<Platform, boolean>>>;
  readonly policy: string | null;
}
const EMPTY: Draft = { mode: null, tiers: {}, upgrades: {}, refresh: {}, policy: null };

function TechnologyEditor({ view, operations, decisions }: { readonly view: TechnologyView; readonly operations: OperationsView; readonly decisions: DecisionsView }) {
  const shell = useGame((s) => s.shell);
  const [draft, setDraft, reset] = useDraft(EMPTY);
  const [guide, setTopic] = useTopics(TOPICS, 'platformTier');
  const who = useWhoDecides('technology', decisions.modes, draft.mode);
  const { mode } = who;
  const policy = decisions.policies.technology;
  const delegated = mode === 'delegated';
  const queued = new Set(policy.queuedRefresh);
  // The core's tier is the player's in every mode; the others, but under a department head. Taken back, a tier starts from the one in force (26 §1).
  const mine = (platform: Platform) => platform === 'core' || !delegated;
  const tierOf = (entry: TechnologyView['platforms'][number]) => draft.tiers[entry.id] ?? (who.takenBack && entry.id !== 'core' ? (entry.converting ?? entry.tier) : entry.ownTier);
  const refreshOn = (platform: Platform) => draft.refresh[platform] ?? queued.has(platform);
  const upgradeOn = (upgrade: TechnologyView['upgrades'][number]) => draft.upgrades[upgrade.id] ?? (who.takenBack ? upgrade.status !== 'none' : upgrade.own);
  const refreshPolicy = draft.policy ?? policy.rule.refresh;

  const patch = useMemo<DecisionPatch | null>(() => {
    const next: ModePatch & { platformTiers?: Partial<Record<Platform, PlatformTier>>; upgrades?: Record<string, boolean>; platformRefresh?: Platform[]; technologyPolicy?: { refresh: Rule['refresh'] } } = { ...who.patch };
    const tiers = Object.fromEntries(view.platforms.filter((entry) => mine(entry.id) && draft.tiers[entry.id] !== undefined && draft.tiers[entry.id] !== entry.ownTier).map((entry) => [entry.id, draft.tiers[entry.id] as PlatformTier]));
    if (Object.keys(tiers).length > 0) next.platformTiers = tiers;
    if (!delegated) {
      const upgrades = Object.fromEntries(view.upgrades.filter((u) => draft.upgrades[u.id] !== undefined && draft.upgrades[u.id] !== u.own).map((u) => [u.id, draft.upgrades[u.id] as boolean]));
      if (Object.keys(upgrades).length > 0) next.upgrades = upgrades;
    }
    const refresh = PLATFORMS.filter((p) => draft.refresh[p] ?? queued.has(p));
    if (refresh.length !== queued.size || refresh.some((p) => !queued.has(p))) next.platformRefresh = refresh;
    if (mode === 'policy' && draft.policy !== null && draft.policy !== policy.rule.refresh) next.technologyPolicy = { refresh: draft.policy as Rule['refresh'] };
    return Object.keys(next).length > 0 ? next : null;
    // `mine` and `queued` follow the mode and the decisions, which are listed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, who.patch, mode, delegated, view, policy]);
  const decision = useDecision(patch, reset);

  const house = policy.refreshPolicies.find((entry) => entry.id === policy.house.refresh);
  const modeNotes: Record<ControlMode, string> = {
    manual: 'Every platform is on the tier you set, every upgrade is yours, and a platform is refreshed only when you say so.',
    policy: 'Your tiers and upgrades are kept, and your policy refreshes a platform as it ages. Converting the core is always yours.',
    delegated: `The head of technology keeps the tiers in force, refreshes on the house’s schedule (${(house?.label ?? '').toLowerCase()}), and moves digital banking and loan origination up a tier and buys upgrades as the bank grows into them, while it earns money. The core’s tier is yours.`,
  };
  const now = shell?.month ?? { period: 0, year: 2026, monthOfYear: 7 };
  const order = policy.order;
  const status =
    mode === 'manual' || !who.inForce
      ? null
      : [
          policy.refreshes.length > 0 ? `For the coming month the ${mode === 'policy' ? 'policy' : 'head of technology'} refreshes the ${policy.refreshes.map((p) => PLATFORM_NAMES[p] ?? p).join(' and the ')}.` : null,
          order ? (order.kind === 'tier' ? `As the bank has grown past ${formatMoney(order.size)}, the head of technology moves the ${PLATFORM_NAMES[order.platform] ?? order.platform} to ${(TIER_NAMES[order.tier] ?? order.tier).toLowerCase()}.` : `As the bank has grown past ${formatMoney(order.size)}, the head of technology orders ${(view.upgrades.find((u) => u.id === order.upgrade)?.name ?? order.upgrade).toLowerCase()}.`) : null,
        ]
          .filter((text) => text !== null)
          .join(' ') || 'Nothing is refreshed or ordered for the coming month.';
  const at = (platform: Platform) => PLATFORMS.indexOf(platform);

  return (
    <DecisionPage {...guide} {...decision} applyLabel="Set technology">
      <ModeControl saved={who.saved} area="technology and the back office" value={mode} notes={modeNotes} onChange={(next) => setDraft((d) => ({ ...d, mode: next }))} onFocus={() => setTopic('mode')} />
      <PolicyPanel who={who} title="Your technology policy">
        <div className={table.fields} onFocus={() => setTopic('technologyRule')}>
          <Field label="Refreshes" hint={policy.refreshPolicies.find((entry) => entry.id === refreshPolicy)?.what}>
            {(control) => <Select {...control} value={refreshPolicy} onValueChange={(value) => setDraft((d) => ({ ...d, policy: value }))} options={policy.refreshPolicies.map((entry) => ({ value: entry.id, label: entry.label }))} />}
          </Field>
        </div>
      </PolicyPanel>
      <RuleStatus>{status}</RuleStatus>

      <Panel title="The platforms" flush>
        <TableScroll>
          <table className={cx(table.table, table.wrapHead)}>
            <thead>
              <tr>
                <th scope="col">Platform</th>
                <th scope="col">Tier</th>
                <th scope="col" className={table.num}>
                  Age
                </th>
                {PLATFORM_TIERS.map((tier) => (
                  <th key={tier} scope="col" className={table.num}>
                    {`${TIER_NAMES[tier] ?? tier}, a year`}
                  </th>
                ))}
                <th scope="col" className={table.num}>
                  Converting costs once
                </th>
                <th scope="col">Refresh</th>
              </tr>
            </thead>
            <tbody>
              {view.platforms.map((entry) => {
                const fees = operations.platforms.byTier[at(entry.id)] ?? [];
                const name = platformName(entry.id);
                return (
                  <tr key={entry.id}>
                    <th scope="row" className={table.lead}>
                      {name}
                      <div className={table.under}>{entry.converting ? `Being converted to ${(TIER_NAMES[entry.converting] ?? entry.converting).toLowerCase()}, live ${entry.ready === null ? '' : monthNameAt(now, entry.ready)}` : `On ${(TIER_NAMES[entry.tier] ?? entry.tier).toLowerCase()}`}</div>
                    </th>
                    <td className={table.controls} onFocus={() => setTopic('platformTier')}>
                      {mine(entry.id) ? <Select className={cx(table.select)} aria-label={`${name}: tier`} value={tierOf(entry)} onValueChange={(value) => setDraft((d) => ({ ...d, tiers: { ...d.tiers, [entry.id]: value } }))} options={TIER_OPTIONS} /> : <span>{TIER_NAMES[entry.converting ?? entry.tier]}</span>}
                    </td>
                    <td className={cx(table.num, table.figure, entry.agingCost > 1.001 && table.outside)}>
                      {years(entry.ageMonths)}
                      {entry.agingCost > 1.001 ? <span className={table.under}>{`fees ${timesText(entry.agingCost)}, outages ${timesText(entry.agingHazard)}`}</span> : null}
                    </td>
                    {PLATFORM_TIERS.map((tier, t) => (
                      <td key={tier} className={table.num}>
                        {formatMoney(fees[t] ?? 0)}
                      </td>
                    ))}
                    <td className={cx(table.num, table.figure)}>
                      {formatMoney(entry.conversion.cost)}
                      <span className={table.under}>{`${String(entry.conversion.months)} months`}</span>
                    </td>
                    <td className={table.figure} onFocus={() => setTopic('platformRefresh')}>
                      <Checkbox
                        checked={refreshOn(entry.id)}
                        onCheckedChange={(checked) => setDraft((d) => ({ ...d, refresh: { ...d.refresh, [entry.id]: checked } }))}
                        label={
                          <>
                            Refresh<span className="sr-only">{` the ${PLATFORM_NAMES[entry.id] ?? entry.id}`}</span>
                          </>
                        }
                      />
                      <span className={table.under}>{`${formatMoney(entry.refresh.cost)}, ${String(entry.refresh.months)} ${entry.refresh.months === 1 ? 'month' : 'months'}`}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableScroll>
        <p className={table.note}>
          A tier changed is converted over its months at the cost shown, capitalized and amortized; the odds of an outage are higher while it runs. A platform past five years costs more each year and fails more often until it is refreshed at its tier, for half a conversion, or converted. Each year’s fees are at the bank’s
          accounts, users and applications now.
        </p>
      </Panel>

      <Panel title="System upgrades" flush>
        <TableScroll>
          <table className={cx(table.table, table.wrapHead)}>
            <thead>
              <tr>
                <th scope="col">Upgrade</th>
                <th scope="col">Where it stands</th>
                <th scope="col" className={table.num}>
                  Costs once
                </th>
                <th scope="col" className={table.num}>
                  A year
                </th>
                <th scope="col" className={table.num}>
                  Takes
                </th>
              </tr>
            </thead>
            <tbody>
              {view.upgrades.map((upgrade) => (
                <tr key={upgrade.id}>
                  <th scope="row" className={table.prose} onFocus={() => setTopic('upgrade')}>
                    {delegated ? <span>{upgrade.name}</span> : <Checkbox checked={upgradeOn(upgrade)} onCheckedChange={(checked) => setDraft((d) => ({ ...d, upgrades: { ...d.upgrades, [upgrade.id]: checked } }))} label={`Buy ${upgrade.name.toLowerCase()}`} />}
                    <div className={table.under}>{upgrade.description}</div>
                  </th>
                  <td>{upgrade.status === 'live' ? `Live since ${upgrade.liveAt === null ? '' : monthNameAt(now, upgrade.liveAt)}` : upgrade.status === 'ordered' ? `Being put in, live ${upgrade.liveAt === null ? '' : monthNameAt(now, upgrade.liveAt)}` : 'Not bought'}</td>
                  <td className={table.num}>{formatMoney(upgrade.oneTime)}</td>
                  <td className={table.num}>{formatMoney(upgrade.yearly)}</td>
                  <td className={table.num}>{`${String(upgrade.months)} months`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
      </Panel>

      <Panel title="What the platforms and upgrades do">
        <Figures className={NOTED}>
          {view.effects.staff.map((entry) => (
            <Figure key={entry.id} label={`What ${(STAFF_FUNCTION_NAMES[entry.id] ?? entry.id).toLowerCase()}’ work calls for`} value={timesText(entry.multiple)} />
          ))}
          {view.effects.lenders
            .filter((entry) => Math.abs(entry.closes - 1) > 0.001 || Math.abs(entry.pullThrough - 1) > 0.001)
            .map((entry) => (
              <Figure key={entry.family} label={`What a lender of ${((LOAN_FAMILY_NAMES as Record<string, string>)[entry.family] ?? entry.family).toLowerCase()} closes`} value={timesText(entry.closes)}>
                <span>{`and ${timesText(entry.pullThrough)} of approved loans close`}</span>
              </Figure>
            ))}
          <Figure label="Cross-sell" value={timesText(view.effects.crossSell)} />
          <Figure label="The pull on households’ new money" value={timesText(view.effects.retailAppeal)} />
          <Figure label="The odds of an outage" value={timesText(view.effects.outage)} />
          <Figure label="The odds of a cyber incident" value={timesText(view.effects.cyber)} />
          <Figure label="Fraud" value={timesText(view.effects.fraud)} />
          <Figure label="Errors and base operational losses" value={timesText(view.effects.errors)} />
          <Figure label="What marketing sees of its results" value={view.effects.incremental ? 'The true incremental view' : `By last touch, within ${share(0.15 * view.effects.measurement)}`} />
        </Figures>
      </Panel>
    </DecisionPage>
  );
}

export function TechnologyScreen() {
  const view = useView((engine) => engine.technology(), []);
  const operations = useView((engine) => engine.operations(), []);
  const decisions = useView((engine) => engine.decisions(), []);
  return view && operations && decisions ? <TechnologyEditor view={view} operations={operations} decisions={decisions} /> : null;
}

const SOURCING_NAMES: Record<Sourcing, string> = { outsourced: 'Bought from a vendor', inHouse: 'Run in-house' };
const BACK_TOPICS = {
  mode: 'Who decides technology and the back office',
  backOfficeSourcing: 'A back-office function bought or run in-house',
  sourcingRule: 'The sourcing policy',
} as const;

interface BackDraft {
  readonly mode: ControlMode | null;
  readonly sourcing: Readonly<Partial<Record<BackOfficeFunction, Sourcing>>>;
  readonly policy: string | null;
}
const NO_BACK: BackDraft = { mode: null, sourcing: {}, policy: null };

function BackOfficeEditor({ view, decisions }: { readonly view: OperationsView; readonly decisions: DecisionsView }) {
  const [draft, setDraft, reset] = useDraft(NO_BACK);
  const [guide, setTopic] = useTopics(BACK_TOPICS, 'backOfficeSourcing');
  const who = useWhoDecides('technology', decisions.modes, draft.mode);
  const { mode } = who;
  const policy = decisions.policies.technology;
  const rule = draft.policy ?? policy.rule.sourcing;
  // The player's own sourcing runs by hand, and in Policy where the preference is to source as set.
  const mine = mode === 'manual' || (mode === 'policy' && rule === 'asSet');
  const sourcingOf = (id: BackOfficeFunction) => draft.sourcing[id] ?? (who.takenBack ? policy.backOffice[id].inForce : policy.backOffice[id].own);
  const patch = useMemo<DecisionPatch | null>(() => {
    const next: ModePatch & { backOffice?: Partial<Record<BackOfficeFunction, Sourcing>>; technologyPolicy?: { sourcing: Rule['sourcing'] } } = { ...who.patch };
    if (mode !== 'delegated') {
      const changed = Object.fromEntries(BACK_OFFICE_FUNCTIONS.filter((id) => draft.sourcing[id] !== undefined && draft.sourcing[id] !== policy.backOffice[id].own).map((id) => [id, draft.sourcing[id] as Sourcing]));
      if (Object.keys(changed).length > 0) next.backOffice = changed;
    }
    if (mode === 'policy' && draft.policy !== null && draft.policy !== policy.rule.sourcing) next.technologyPolicy = { sourcing: draft.policy as Rule['sourcing'] };
    return Object.keys(next).length > 0 ? next : null;
  }, [draft, who.patch, mode, policy]);
  const decision = useDecision(patch, reset);
  const house = policy.sourcings.find((entry) => entry.id === policy.house.sourcing);
  const modeNotes: Record<ControlMode, string> = {
    manual: 'Each function is bought or run in-house as you set it.',
    policy: 'Your sourcing preference decides: everything bought, each brought in-house once the bank does it as well as a vendor, or each as you set it.',
    delegated: `The head of technology sources by the house’s preference: ${(house?.what ?? '').replace(/^./, (c) => c.toLowerCase())}`,
  };
  const changed = BACK_OFFICE_FUNCTIONS.filter((id) => policy.backOffice[id].inForce !== policy.backOffice[id].own);
  const status = mode === 'manual' || !who.inForce ? null : changed.length > 0 ? `For the coming month ${changed.map((id) => `${(BACK_OFFICE_NAMES[id] ?? id).toLowerCase()} is ${policy.backOffice[id].inForce === 'inHouse' ? 'run in-house' : 'bought'}`).join(', ')}, against your own setting.` : 'Every function is sourced as you have it for the coming month.';
  return (
    <DecisionPage {...guide} {...decision} applyLabel="Set the back office">
      <ModeControl saved={who.saved} area="technology and the back office" value={mode} notes={modeNotes} onChange={(next) => setDraft((d) => ({ ...d, mode: next }))} onFocus={() => setTopic('mode')} />
      <PolicyPanel who={who} title="Your sourcing policy">
        <div className={table.fields} onFocus={() => setTopic('sourcingRule')}>
          <Field label="Sourcing" hint={policy.sourcings.find((entry) => entry.id === rule)?.what}>
            {(control) => <Select {...control} value={rule} onValueChange={(value) => setDraft((d) => ({ ...d, policy: value }))} options={policy.sourcings.map((entry) => ({ value: entry.id, label: entry.label }))} />}
          </Field>
        </div>
      </PolicyPanel>
      <RuleStatus>{status}</RuleStatus>
      <Panel title="The back office" flush>
        <TableScroll>
          <table className={cx(table.table, table.wrapHead)}>
            <thead>
              <tr>
                <th scope="col">Function</th>
                <th scope="col">How it is done</th>
                <th scope="col" className={table.num}>
                  A year
                </th>
                <th scope="col" className={table.num}>
                  In-house staffing, FTE
                </th>
                <th scope="col" className={table.num}>
                  Quality now
                </th>
                <th scope="col" className={table.num}>
                  In-house at the bank’s size
                </th>
                <th scope="col" className={table.num}>
                  A vendor’s
                </th>
              </tr>
            </thead>
            <tbody>
              {view.backOffice.map((entry) => {
                const name = BACK_OFFICE_NAMES[entry.id] ?? entry.name;
                const quality = policy.backOffice[entry.id];
                return (
                  <tr key={entry.id}>
                    <th scope="row">{name}</th>
                    <td className={table.controls} onFocus={() => setTopic('backOfficeSourcing')}>
                      {mine ? (
                        <Select className={cx(table.select)} aria-label={`${name}: how it is done`} value={sourcingOf(entry.id)} onValueChange={(value) => setDraft((d) => ({ ...d, sourcing: { ...d.sourcing, [entry.id]: value } }))} options={SOURCINGS.map((s) => ({ value: s, label: SOURCING_NAMES[s] }))} />
                      ) : (
                        <span>{SOURCING_NAMES[quality.inForce]}</span>
                      )}
                    </td>
                    <td className={table.num}>{formatMoney(entry.annual)}</td>
                    <td className={table.num}>{entry.people > 0.005 ? entry.people.toFixed(1) : ''}</td>
                    <td className={table.num}>{share(entry.quality)}</td>
                    <td className={table.num}>{share(quality.inHouse)}</td>
                    <td className={table.num}>{share(quality.vendor)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableScroll>
        <p className={table.note}>
          Run in-house, a function is people of the bank’s own, hired as staff are, and the tools beside them; bought, a vendor’s fee. A small bank does most of these less well than a vendor, which examiners read as weaker controls and which makes incidents likelier; a larger one can do them as well, for less.
        </p>
      </Panel>
      <Panel title="The board">
        <Figures className={NOTED}>
          <Figure label="Directors" value={String(view.board.directors)} />
          <Figure label="Their fees, a year" value={formatMoney(view.board.annual)} />
        </Figures>
      </Panel>
    </DecisionPage>
  );
}

export function BackOfficeScreen() {
  const view = useView((engine) => engine.operations(), []);
  const decisions = useView((engine) => engine.decisions(), []);
  return view && decisions ? <BackOfficeEditor view={view} decisions={decisions} /> : null;
}
