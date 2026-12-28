/**
 * Marketing > Budget planner and Campaigns (11 §4.4; 26 §2): the advanced settings, line by line (a
 * channel, what it is aimed at, dollars a month, where and in which months), and each channel's creative:
 * how tired it is, and whether it is refreshed in the coming month.
 */
import { TableScroll } from '../../components/TableScroll';
import { MARKETING_CHANNELS, MARKETING_TARGETS, marketingConfig, type ControlMode, type MarketingChannel, type MarketingTarget } from '@denovo/config';
import type { DecisionPatch, DecisionsView, MarketingView } from '@denovo/sim';
import { Button, Checkbox, Figure, Figures, Panel, SegmentedControl, Select, TextField, cx, formatMoney } from '@denovo/ui';
import { useMemo } from 'react';
import { DecisionPage } from '../../components/DecisionPage';
import { ModeControl } from '../../components/ModeControl';
import { NOTED } from '../../components/noted';
import { RuleStatus } from '../../components/PolicyPanel';
import { useCountyNames } from '../../data/county-names';
import type { NetworkScreen } from '../../engine/api';
import { monthNameAt, share } from '../../figures';
import { MARKETING_CHANNEL_NAMES, MARKETING_ROLE_NAMES, MARKETING_TARGET_NAMES } from '../../labels';
import { useGame } from '../../state/game';
import { useDecision, useDraft, useTopics, useWhoDecides } from '../../state/use-decision';
import { useView } from '../../state/use-view';
import table from '../decision-table.module.css';

/** A line aimed at the bank's own customers: a retention channel's. */
const OWN = 'customers';
/** No bound on a line's months. */
const OPEN = '-1';
/** Months ahead a line can be bounded to. */
const AHEAD = 36;
const channelConfig = marketingConfig.channels as Record<MarketingChannel, (typeof marketingConfig.channels)[MarketingChannel]>;
const retention = (channel: MarketingChannel) => channelConfig[channel].role === 'retention';

interface LineDraft {
  readonly channel: MarketingChannel;
  readonly target: string;
  readonly monthly: string;
  readonly county: string;
  readonly from: string;
  readonly to: string;
}

type Line = DecisionsView['policies']['marketing']['own']['lines'][number];
const fromLine = (line: Line): LineDraft => ({ channel: line.channel, target: line.target ?? OWN, monthly: String(Math.round(line.monthly)), county: String(line.county), from: String(line.from), to: String(line.to) });

/** What a typed line is, as the engine takes it; null where something on it is wrong. */
function readLine(line: LineDraft): { readonly line: Line | null; readonly error: string | null } {
  const monthly = Number(line.monthly.trim());
  if (line.monthly.trim() === '' || !Number.isFinite(monthly) || monthly <= 0 || monthly > marketingConfig.advanced.mostMonthly) return { line: null, error: `Enter dollars a month above nothing and up to ${formatMoney(marketingConfig.advanced.mostMonthly)}.` };
  const from = Number(line.from);
  const to = Number(line.to);
  if (from >= 0 && to >= 0 && to < from) return { line: null, error: 'A line’s last month comes after its first.' };
  const target = line.target === OWN ? null : (line.target as MarketingTarget);
  return { line: { channel: line.channel, target, monthly, county: Number(line.county), from, to }, error: null };
}

const TOPICS = {
  mode: 'Who decides marketing',
  marketingSettings: 'Simple or advanced settings',
  marketingLine: 'A line of the marketing budget',
} as const;

interface PlannerDraft {
  readonly mode: ControlMode | null;
  readonly settings: 'simple' | 'advanced' | null;
  readonly lines: readonly LineDraft[] | null;
}
const EMPTY: PlannerDraft = { mode: null, settings: null, lines: null };

function PlannerEditor({ decisions, network }: { readonly decisions: DecisionsView; readonly network: NetworkScreen | null }) {
  const shell = useGame((s) => s.shell);
  const countyName = useCountyNames();
  const [draft, setDraft, reset] = useDraft(EMPTY);
  const [guide, setTopic] = useTopics(TOPICS, 'marketingLine');
  const who = useWhoDecides('marketing', decisions.modes, draft.mode);
  const policy = decisions.policies.marketing;
  const own = policy.own;
  const byHand = who.mode === 'manual';
  // Taken back by hand, marketing starts from what was in force: the simple settings, with these lines kept (26 §1).
  const settings = draft.settings ?? (!who.takenBack && own.mode === 'advanced' ? 'advanced' : 'simple');
  const lines = draft.lines ?? own.lines.map(fromLine);
  const read = lines.map(readLine);
  const bad = read.findIndex((entry) => entry.error !== null);
  const problem = byHand && bad >= 0 ? `Line ${String(bad + 1)}: ${read[bad]?.error ?? ''}` : null;
  const now = shell?.month ?? { period: 0, year: 2026, monthOfYear: 7 };
  const assets = shell?.totalAssets ?? 0;
  const patch = useMemo<DecisionPatch | null>(() => {
    const marketing: { mode?: 'simple' | 'advanced'; lines?: Line[] } = {};
    if (byHand && (who.takenBack || settings !== own.mode)) marketing.mode = settings;
    if (who.takenBack) marketing.lines = [...own.lines];
    if (byHand && draft.lines !== null && bad < 0) {
      const next = read.map((entry) => entry.line as Line);
      if (JSON.stringify(next) !== JSON.stringify(own.lines)) marketing.lines = next;
    }
    const next: DecisionPatch = { ...who.patch, ...(Object.keys(marketing).length > 0 ? { marketing } : {}) };
    return Object.keys(next).length > 0 ? next : null;
    // `read` follows the draft's lines, which are listed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [who.patch, who.takenBack, byHand, settings, draft.lines, bad, own]);
  const decision = useDecision(patch, reset, { problem });

  const setLine = (at: number, change: Partial<LineDraft>) => setDraft((d) => ({ ...d, lines: lines.map((line, i) => (i === at ? { ...line, ...change } : line)) }));
  const counties = [...new Set([...(network?.counties.map((c) => c.county) ?? []), ...own.focus, ...own.lines.map((line) => line.county).filter((county) => county >= 0)])];
  const monthOptions = (open: string) => [{ value: OPEN, label: open }, ...Array.from({ length: AHEAD }, (_, k) => ({ value: String(now.period + k), label: monthNameAt(now, now.period + k) }))];
  const monthly = read.reduce((total, entry) => total + (entry.line?.monthly ?? 0), 0);
  /** Lines that spend the simple settings' budget as its emphasis would: each channel of it aimed at what it fits best. */
  const fromSimple = (): LineDraft[] => {
    const emphasis = marketingConfig.emphases[who.takenBack ? policy.emphasisInForce : own.emphasis];
    const budget = ((who.takenBack ? policy.budget.inForce : own.budget) * assets) / 12;
    return Object.entries(emphasis.channels).map(([id, weight]) => {
      const channel = id as MarketingChannel;
      const fit = channelConfig[channel].fit as Record<string, number>;
      const best = retention(channel) ? OWN : (Object.entries(emphasis.targets).sort((a, b) => (fit[b[0]] ?? 0) * b[1] - (fit[a[0]] ?? 0) * a[1])[0]?.[0] ?? 'checking');
      return { channel, target: best, monthly: String(Math.max(1, Math.round(budget * (weight ?? 0)))), county: '-1', from: OPEN, to: OPEN };
    });
  };
  const modeNotes: Record<ControlMode, string> = {
    manual: 'The lines below are spent as you set them, once the advanced settings are chosen.',
    policy: 'Your policy runs the simple settings: the budget, emphasis and counties of the Overview. These lines are kept, and not spent.',
    delegated: 'The head of marketing runs the simple settings for a bank like yours. These lines are kept, and not spent.',
  };

  return (
    <DecisionPage {...guide} {...decision} applyLabel="Set the marketing budget">
      <ModeControl saved={who.saved} area="marketing" value={who.mode} notes={modeNotes} onChange={(next) => setDraft((d) => ({ ...d, mode: next }))} onFocus={() => setTopic('mode')} />
      {byHand ? (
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
          <p className={table.muted}>{settings === 'advanced' ? 'The lines below are what marketing spends.' : 'The simple settings of the Overview are in force: these lines are kept and not spent until the advanced settings are chosen.'}</p>
        </div>
      ) : null}
      <Panel
        title="Budget lines"
        flush
        actions={
          byHand ? (
            <div className={table.bulk}>
              <Button onClick={() => setDraft((d) => ({ ...d, lines: fromSimple(), settings: 'advanced' }))}>Start from the simple settings</Button>
              <Button
                disabled={lines.length >= marketingConfig.advanced.lines}
                onClick={() => setDraft((d) => ({ ...d, lines: [...lines, { channel: 'search', target: 'checking', monthly: '1000', county: '-1', from: OPEN, to: OPEN }] }))}
              >
                Add a line
              </Button>
            </div>
          ) : undefined
        }
      >
        {lines.length === 0 ? (
          <p className={table.note}>No line is set. Add one, or start from the simple settings: each channel of the emphasis, aimed at what it suits best, at its share of the budget.</p>
        ) : (
          <TableScroll>
            <table className={cx(table.table, table.wrapHead)}>
              <thead>
                <tr>
                  <th scope="col">Channel</th>
                  <th scope="col">Aimed at</th>
                  <th scope="col" className={table.num}>
                    Dollars a month
                  </th>
                  <th scope="col">Where</th>
                  <th scope="col">From</th>
                  <th scope="col">Until</th>
                  <th scope="col">
                    <span className="sr-only">Remove</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {lines.map((line, i) => {
                  const n = `Line ${String(i + 1)}`;
                  const invalid = byHand && read[i]?.error !== null;
                  return (
                    <tr key={i} onFocus={() => setTopic('marketingLine')}>
                      <td>
                        {byHand ? (
                          <Select aria-label={`${n}: channel`} value={line.channel} onValueChange={(channel) => setLine(i, { channel, target: retention(channel) ? OWN : line.target === OWN ? 'checking' : line.target })} options={MARKETING_CHANNELS.map((c) => ({ value: c, label: MARKETING_CHANNEL_NAMES[c] ?? c }))} />
                        ) : (
                          MARKETING_CHANNEL_NAMES[line.channel]
                        )}
                      </td>
                      <td>
                        {byHand && !retention(line.channel) ? (
                          <Select aria-label={`${n}: aimed at`} value={line.target} onValueChange={(target) => setLine(i, { target })} options={MARKETING_TARGETS.map((t) => ({ value: t, label: MARKETING_TARGET_NAMES[t] ?? t }))} />
                        ) : line.target === OWN ? (
                          'The bank’s own customers'
                        ) : (
                          MARKETING_TARGET_NAMES[line.target]
                        )}
                      </td>
                      <td className={table.num}>
                        {byHand ? <TextField numeric inputMode="numeric" prefix="$" className={table.bulkInput} aria-label={`${n}: dollars a month`} aria-invalid={invalid ? true : undefined} value={line.monthly} onChange={(e) => setLine(i, { monthly: e.target.value })} /> : formatMoney(Number(line.monthly))}
                      </td>
                      <td>
                        {byHand ? (
                          <Select aria-label={`${n}: where`} value={line.county} onValueChange={(county) => setLine(i, { county })} options={[{ value: '-1', label: 'Everywhere it reaches' }, ...counties.map((c) => ({ value: String(c), label: countyName(c) }))]} />
                        ) : line.county === '-1' ? (
                          'Everywhere it reaches'
                        ) : (
                          countyName(Number(line.county))
                        )}
                      </td>
                      <td>{byHand ? <Select aria-label={`${n}: first month`} value={line.from} onValueChange={(from) => setLine(i, { from })} options={monthOptions('Now')} /> : line.from === OPEN ? 'Now' : monthNameAt(now, Number(line.from))}</td>
                      <td>{byHand ? <Select aria-label={`${n}: last month`} value={line.to} onValueChange={(to) => setLine(i, { to })} options={monthOptions('No end')} /> : line.to === OPEN ? 'No end' : monthNameAt(now, Number(line.to))}</td>
                      <td>
                        {byHand ? (
                          <Button variant="quiet" aria-label={`Remove line ${String(i + 1)}`} onClick={() => setDraft((d) => ({ ...d, lines: lines.filter((_, at) => at !== i) }))}>
                            Remove
                          </Button>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableScroll>
        )}
        {lines.length > 0 ? <p className={table.note}>
          {`These lines come to ${formatMoney(monthly)} a month, ${formatMoney(monthly * 12)} a year${assets > 0 ? `, ${share((monthly * 12) / assets, 2)} of today’s assets` : ''}. A line runs in its months alone, so a campaign is a line with a first and a last month. Dollars are at each month’s prices; a channel’s price in a market rises as every bank spends more there.`}
        </p> : null}
      </Panel>
    </DecisionPage>
  );
}

export function BudgetPlannerScreen() {
  const decisions = useView((engine) => engine.decisions(), []);
  const network = useView((engine) => engine.network().then((value) => ({ value })), []);
  return decisions && network ? <PlannerEditor decisions={decisions} network={network.value} /> : null;
}

const CAMPAIGN_TOPICS = {
  mode: 'Who decides marketing',
  creativeRefresh: 'Refreshing a channel’s creative',
} as const;

interface CampaignDraft {
  readonly mode: ControlMode | null;
  readonly refresh: Readonly<Record<string, boolean>>;
}
const NO_CAMPAIGNS: CampaignDraft = { mode: null, refresh: {} };

function CampaignsEditor({ view, decisions }: { readonly view: MarketingView; readonly decisions: DecisionsView }) {
  const shell = useGame((s) => s.shell);
  const [draft, setDraft, reset] = useDraft(NO_CAMPAIGNS);
  const [guide, setTopic] = useTopics(CAMPAIGN_TOPICS, 'creativeRefresh');
  const who = useWhoDecides('marketing', decisions.modes, draft.mode);
  const policy = decisions.policies.marketing;
  const queued = new Set(policy.own.creativeRefresh);
  const on = (channel: string) => draft.refresh[channel] ?? queued.has(channel);
  const patch = useMemo<DecisionPatch | null>(() => {
    const chosen = MARKETING_CHANNELS.filter((channel) => draft.refresh[channel] ?? queued.has(channel));
    const changed = chosen.length !== queued.size || chosen.some((channel) => !queued.has(channel));
    const next: DecisionPatch = { ...who.patch, ...(changed ? { creativeRefresh: chosen } : {}) };
    return Object.keys(next).length > 0 ? next : null;
    // `queued` is read from the decisions, which are listed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [who.patch, draft.refresh, policy.own.creativeRefresh]);
  const decision = useDecision(patch, reset);
  const now = shell?.month ?? { period: 0, year: 2026, monthOfYear: 7 };
  const cost = marketingConfig.fatigue.refreshCost;
  const modeNotes: Record<ControlMode, string> = {
    manual: 'Creative is refreshed when you say so: tick a channel below.',
    policy: 'Creative is refreshed when you say so: tick a channel below. Your policy holds the budget, not the creative.',
    delegated: 'The head of marketing also refreshes a channel’s creative once what its tiredness costs in a year comes to more than a refresh.',
  };
  const campaigns = policy.own.lines.filter((line) => line.from >= 0 || line.to >= 0);
  return (
    <DecisionPage {...guide} {...decision} applyLabel="Set the creative">
      <ModeControl saved={who.saved} area="marketing" value={who.mode} notes={modeNotes} onChange={(next) => setDraft((d) => ({ ...d, mode: next }))} onFocus={() => setTopic('mode')} />
      <RuleStatus>{who.mode === 'delegated' && who.inForce ? (policy.refreshes.length > 0 ? `For the coming month the head of marketing refreshes ${policy.refreshes.map((c) => (MARKETING_CHANNEL_NAMES[c] ?? c).toLowerCase()).join(', ')}.` : 'No channel’s creative is tired enough for the head of marketing to refresh it in the coming month.') : null}</RuleStatus>
      <Panel title="Each channel’s creative" flush>
        <TableScroll>
          <table className={cx(table.table, table.wrapHead)}>
            <thead>
              <tr>
                <th scope="col">Channel</th>
                <th scope="col" className={table.num}>
                  Spent last month
                </th>
                <th scope="col" className={table.num}>
                  Still working
                </th>
                <th scope="col" className={table.num}>
                  Effect left in the creative
                </th>
                <th scope="col" className={table.num}>
                  Running
                </th>
                <th scope="col" className={table.num}>
                  Price against the nation’s
                </th>
                <th scope="col">Refresh it</th>
              </tr>
            </thead>
            <tbody>
              {view.channels.map((channel) => {
                const prices = channel.prices.filter((p) => p.index > 0);
                const index = prices.length > 0 ? prices.reduce((total, p) => total + p.index, 0) / prices.length : null;
                return (
                  <tr key={channel.id}>
                    <th scope="row" className={table.lead}>
                      {MARKETING_CHANNEL_NAMES[channel.id] ?? channel.id}
                      <div className={table.under}>{MARKETING_ROLE_NAMES[channel.role] ?? channel.role}</div>
                    </th>
                    <td className={table.num}>{formatMoney(channel.spent)}</td>
                    <td className={table.num}>{formatMoney(channel.working)}</td>
                    <td className={table.num}>{share(channel.fatigue)}</td>
                    <td className={table.num}>{`${String(channel.monthsRunning)} months`}</td>
                    <td className={table.num}>{index === null ? '' : index.toFixed(2)}</td>
                    <td onFocus={() => setTopic('creativeRefresh')}>
                      <Checkbox checked={on(channel.id)} onCheckedChange={(checked) => setDraft((d) => ({ ...d, refresh: { ...d.refresh, [channel.id]: checked } }))} label={
                          <>
                            Refresh<span className="sr-only">{` ${MARKETING_CHANNEL_NAMES[channel.id] ?? channel.id}`}</span>
                          </>
                        }
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableScroll>
        <p className={table.note}>
          {`Creative tires: what a channel brings falls ${share(marketingConfig.fatigue.perMonth)} a month it runs unrefreshed, to ${share(marketingConfig.fatigue.least)} of fresh. A refresh costs about ${formatMoney(cost)} at today’s prices and runs fresh from the coming month. What is still working is spend carried over from the months before, which fades by each channel’s carryover.`}
        </p>
      </Panel>
      <Panel title="Campaigns">
        {campaigns.length > 0 ? (
          <Figures className={NOTED}>
            {campaigns.map((line, i) => (
              <Figure key={i} label={`${MARKETING_CHANNEL_NAMES[line.channel] ?? line.channel}, ${line.target ? (MARKETING_TARGET_NAMES[line.target] ?? line.target).toLowerCase() : 'the bank’s own customers'}`} value={`${formatMoney(line.monthly)} a month`}>
                <span>{`${line.from >= 0 ? monthNameAt(now, line.from) : 'Now'} to ${line.to >= 0 ? monthNameAt(now, line.to) : 'no end'}`}</span>
              </Figure>
            ))}
          </Figures>
        ) : (
          <p className={table.muted}>
            No campaign is set. A campaign is a line of the <a href="#/play/marketing/planner">Budget planner</a> with a first and a last month.
          </p>
        )}
      </Panel>
    </DecisionPage>
  );
}

export function CampaignsScreen() {
  const view = useView((engine) => engine.marketing(), []);
  const decisions = useView((engine) => engine.decisions(), []);
  return view && decisions ? <CampaignsEditor view={view} decisions={decisions} /> : null;
}
