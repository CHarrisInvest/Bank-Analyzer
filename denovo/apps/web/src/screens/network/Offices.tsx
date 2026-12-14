/**
 * Network > Branches and offices (05 §9; 13 §7; 26 §2): the branch network area. Each office, how it is
 * had, what it holds and what it earns and costs a year after transfer pricing, and what may be done with it
 * (closed, sold with its deposits, moved, remodelled, converted: the player's in every mode); who decides; and
 * the policy that remodels worn offices and flags branches that contribute too little.
 */
import { officesConfig, type ControlMode, type OfficeAction, type Tenure } from '@denovo/config';
import type { ApplicationsView, DecisionPatch, DecisionsView, OfficeActionOrder } from '@denovo/sim';
import { Figure, Figures, Panel, Select, cx, formatMoney, formatMoneyFull } from '@denovo/ui';
import { useMemo } from 'react';
import { DecisionPage } from '../../components/DecisionPage';
import { ModeControl } from '../../components/ModeControl';
import { NOTED } from '../../components/noted';
import { NumberField } from '../../components/NumberField';
import { PolicyPanel, RuleStatus } from '../../components/PolicyPanel';
import type { NetworkScreen } from '../../engine/api';
import { monthNameAt, share } from '../../figures';
import { OFFICE_ACTION_NAMES, TENURE_NAMES } from '../../labels';
import { useGame } from '../../state/game';
import { useAsk } from '../../state/use-ask';
import { useDecision, useDraft, useTopics, useWhoDecides, type ModePatch } from '../../state/use-decision';
import { useView } from '../../state/use-view';
import table from '../decision-table.module.css';

export const KIND_NAMES = Object.fromEntries(Object.entries(officesConfig.kinds).map(([kind, entry]) => [kind, entry.name])) as Record<string, string>;
/** No action on an office. */
const NONE = 'none';
const TOPICS = {
  mode: 'Who decides the branch network',
  officeAction: 'Closing, selling, moving or remodelling an office',
  networkRule: 'The branch network policy',
} as const;

interface ActionDraft {
  readonly action: string;
  readonly tenure: Tenure;
}
interface Draft {
  readonly mode: ControlMode | null;
  /** By office id: what is to be done with it, where chosen here. */
  readonly actions: Readonly<Record<number, ActionDraft>>;
  readonly minimum: string | null;
  readonly remodelAt: string | null;
}
const EMPTY: Draft = { mode: null, actions: {}, minimum: null, remodelAt: null };

/** What an action does, in a sentence. */
function actionNote(action: string): string {
  const { closing, sale, remodel, conversion, relocation } = officesConfig;
  if (action === 'close') return `Notice is given and it closes in ${String(closing.noticeMonths)} months: the rest of a lease is bought out at ${share(closing.leaseBuyout)}, a building sold at ${share(closing.saleValue)} of its value, its people let go, and some of its customers leave for the county’s other banks.`;
  if (action === 'sell') return `Sold with its deposits and people to the largest bank in its county, for a premium of ${share(sale.lowest)} to ${share(sale.highest)} of the deposits that moves with rates.`;
  if (action === 'relocate') return `Moved to a new site in its county, fitted out anew; about ${share(relocation.depositLoss)} of its depositors do not follow.`;
  if (action === 'remodel') return `Remodelled over ${String(remodel.months)} months for ${share(remodel.costShare)} of a fit-out, its appeal to customers as new again.`;
  if (action === 'convert') return `Converted to a full-service branch over ${String(conversion.months)} months, with the regulator’s approval, for ${share(conversion.costShare)} of a branch’s fit-out.`;
  return '';
}

function Editor({ view, decisions, applications }: { readonly view: NetworkScreen; readonly decisions: DecisionsView; readonly applications: ApplicationsView }) {
  const shell = useGame((s) => s.shell);
  const now = shell?.month ?? { period: 0, year: 2026, monthOfYear: 7 };
  const [draft, setDraft, reset] = useDraft(EMPTY);
  const [guide, setTopic] = useTopics(TOPICS, 'officeAction');
  const who = useWhoDecides('branchNetwork', decisions.modes, draft.mode);
  const { mode } = who;
  const policy = decisions.policies.branchNetwork;
  const queued = new Map(policy.queued.map((entry) => [entry.office, entry]));
  const actionOf = (id: number): ActionDraft => draft.actions[id] ?? { action: queued.get(id)?.action ?? NONE, tenure: queued.get(id)?.tenure ?? 'lease' };
  const orders = useMemo<OfficeActionOrder[]>(
    () => view.offices.flatMap((office) => {
      const chosen = draft.actions[office.id] ?? { action: queued.get(office.id)?.action ?? NONE, tenure: queued.get(office.id)?.tenure ?? 'lease' };
      return chosen.action === NONE ? [] : [{ office: office.id, action: chosen.action as OfficeAction, ...(chosen.action === 'relocate' && chosen.tenure !== 'lease' ? { tenure: chosen.tenure } : {}) }];
    }),
    // `queued` is read from the decisions, which are listed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [draft.actions, view.offices, policy.queued],
  );
  const own = policy.queued.filter((entry) => !entry.ruled);
  const actionsChanged = JSON.stringify(orders) !== JSON.stringify(own.map(({ office, action, tenure }) => ({ office, action, ...(tenure && tenure !== 'lease' ? { tenure } : {}) })));
  const minimumText = draft.minimum ?? String(Math.round(policy.rule.minimumContribution));
  const remodelText = draft.remodelAt ?? String(Math.round(policy.rule.remodelAt * 100));
  const minimum = minimumText.trim() !== '' && Number.isFinite(Number(minimumText)) && Number(minimumText) >= policy.contributionRange.lowest && Number(minimumText) <= policy.contributionRange.highest ? Number(minimumText) : null;
  const remodelAt = /^\d+$/.test(remodelText.trim()) && Number(remodelText) <= 100 ? Number(remodelText) / 100 : null;
  const minimumError = mode === 'policy' && minimum === null ? `Enter dollars a year from ${formatMoney(policy.contributionRange.lowest)} to ${formatMoney(policy.contributionRange.highest)}.` : undefined;
  const remodelError = mode === 'policy' && remodelAt === null ? 'Enter a share from 0% (never) to 100% of new.' : undefined;
  const patch = useMemo<DecisionPatch | null>(() => {
    const next: ModePatch & { officeActions?: OfficeActionOrder[]; networkPolicy?: { minimumContribution?: number; remodelAt?: number } } = { ...who.patch };
    if (actionsChanged) next.officeActions = orders;
    if (mode === 'policy') {
      const rule = { ...(minimum !== null && minimum !== policy.rule.minimumContribution ? { minimumContribution: minimum } : {}), ...(remodelAt !== null && Math.abs(remodelAt - policy.rule.remodelAt) > 1e-9 ? { remodelAt } : {}) };
      if (Object.keys(rule).length > 0) next.networkPolicy = rule;
    }
    return Object.keys(next).length > 0 ? next : null;
  }, [who.patch, actionsChanged, orders, mode, minimum, remodelAt, policy.rule]);
  const plan = useAsk((client) => client.officeActionPlan(orders, patch ?? {}), actionsChanged && !minimumError && !remodelError ? JSON.stringify(patch) : '');
  const refused = plan.value && plan.value.issues.length > 0 ? 'One of the things chosen cannot be done with its office this month. Choose another, or none.' : null;
  const problem = minimumError ?? remodelError ?? refused;

  const decision = useDecision(actionsChanged ? null : patch, reset, { problem });

  const rule = policy.inForce ?? policy.house;
  const modeNotes: Record<ControlMode, string> = {
    manual: 'Nothing is done to an office unless you order it here.',
    policy: 'Your policy remodels an office once its appeal falls under your level, and flags each quarter a branch open a year that contributes less than your minimum. Closing, selling, moving and opening offices stay yours.',
    delegated: `The head of the network remodels offices worn under ${share(policy.house.remodelAt)} of new, grows the head office by lease, and flags each quarter a branch open a year that contributes less than ${formatMoney(policy.house.minimumContribution)}. Closing, selling, moving and opening offices stay yours.`,
  };
  const flagged = mode === 'manual' ? [] : view.offices.filter((office) => office.kind !== 'lpo' && office.kind !== 'atm' && now.period - office.opened >= policy.openMonths && office.contribution < rule.minimumContribution);
  const status =
    mode === 'manual' || !who.inForce
      ? null
      : [
          policy.remodels.length > 0 ? `For the coming month the ${mode === 'policy' ? 'policy' : 'head of the network'} remodels ${policy.remodels.map((id) => view.offices.find((office) => office.id === id)?.label ?? `office ${String(id)}`).join(', ')}.` : 'No office is worn enough to be remodelled in the coming month.',
          flagged.length > 0 ? `${flagged.map((office) => `${KIND_NAMES[office.kind] ?? office.kind} in ${office.label}`).join(', ')} ${flagged.length === 1 ? 'contributes' : 'contribute'} less than the minimum.` : null,
        ]
          .filter((text) => text !== null)
          .join(' ');

  return (
    <DecisionPage {...guide} {...decision} impact={actionsChanged ? { view: plan.value?.impact ?? null, pending: plan.pending } : decision.impact} dirty={actionsChanged || decision.dirty} applyLabel="Set the branch network" onApply={() => {
      if (!patch) return;
      void useGame.getState().submit(patch).then((result) => (result.ok ? reset() : undefined));
    }}>
      <Panel title="The network">
        <Figures className={NOTED}>
          <Figure label="Offices" value={String(view.offices.length)}>
            <span>{`${[view.branches > 0 ? `${String(view.branches)} full-service` : '', view.limited > 0 ? `${String(view.limited)} limited` : '', view.loanOffices > 0 ? `${String(view.loanOffices)} loan production` : '', view.atms > 0 ? `${String(view.atms)} ATM ${view.atms === 1 ? 'site' : 'sites'}` : ''].filter((part) => part !== '').join(', ')}, in ${String(view.states)} ${view.states === 1 ? 'state' : 'states'}`}</span>
          </Figure>
          <Figure label="Their space and upkeep, a year" value={formatMoney(view.annualCost)} title={formatMoneyFull(view.annualCost, { cents: false })}>
            <span>their people are paid with the staff</span>
          </Figure>
          <Figure label="Premises on the books, net" value={formatMoney(view.books.premisesNet)}>
            <span>{`of ${formatMoney(view.books.premises)} at cost, depreciated ${formatMoney(view.books.depreciation)} a year`}</span>
          </Figure>
          {view.margin ? <Figure label="What a dollar of deposits earns over its transfer price, a year" value={share(view.margin.spread, 2)}>{<span>{`and ${share(view.margin.fees, 2)} in fees`}</span>}</Figure> : null}
        </Figures>
      </Panel>

      <ModeControl saved={who.saved} area="the branch network" value={mode} notes={modeNotes} onChange={(next) => setDraft((d) => ({ ...d, mode: next }))} onFocus={() => setTopic('mode')} />
      <PolicyPanel who={who} title="Your branch network policy">
        <div className={table.fields} onFocus={() => setTopic('networkRule')}>
          <NumberField label="The least a branch should contribute a year" hint="After transfer pricing. A branch open a year that contributes less is flagged each quarter." error={minimumError} prefix="$" value={minimumText} onChange={(text) => setDraft((d) => ({ ...d, minimum: text }))} />
          <NumberField label="Remodel an office once its appeal falls to" hint="Of a new office’s. 0 never remodels." error={remodelError} suffix="%" inputMode="numeric" value={remodelText} onChange={(text) => setDraft((d) => ({ ...d, remodelAt: text }))} />
        </div>
      </PolicyPanel>
      <RuleStatus>{status}</RuleStatus>

      <Panel title="Offices" flush>
        <div className={table.scroll}>
          <table className={cx(table.table, table.wrapHead)}>
            <thead>
              <tr>
                <th scope="col">Office</th>
                <th scope="col" className={table.num}>
                  Deposits
                </th>
                <th scope="col" className={table.num}>
                  Loans
                </th>
                <th scope="col" className={table.num}>
                  Contributes a year
                </th>
                <th scope="col" className={table.num}>
                  Breaks even at
                </th>
                <th scope="col">This month</th>
              </tr>
            </thead>
            <tbody>
              {view.offices.map((office) => {
                const chosen = actionOf(office.id);
                const ruled = policy.remodels.includes(office.id) && who.inForce;
                const busy = office.closes !== null ? `Closes ${monthNameAt(now, office.closes)}` : office.remodelDone !== null ? `Remodelled by ${monthNameAt(now, office.remodelDone)}` : office.replacing ? 'Being moved or converted' : null;
                const name = `${KIND_NAMES[office.kind] ?? office.kind} in ${office.label}`;
                return (
                  <tr key={office.id}>
                    <th scope="row" className={table.lead}>
                      {KIND_NAMES[office.kind] ?? office.kind}
                      <div className={table.under}>{`${office.label}${office.main ? ', the main office' : ''}; opened ${monthNameAt(now, office.opened)}, ${share(office.condition)} of new`}</div>
                      <div className={table.under}>{office.leaseEnds !== null ? `Leased to ${monthNameAt(now, office.leaseEnds)}` : `Owned, ${formatMoney(office.bookValue)} on the books`}</div>
                    </th>
                    <td className={cx(table.num, table.figure)}>
                      {formatMoney(office.deposits)}
                      {office.depositShare !== null ? <span className={table.under}>{`${share(office.depositShare, 1)} of the county’s`}</span> : null}
                    </td>
                    <td className={table.num}>{formatMoney(office.loans)}</td>
                    <td className={cx(table.num, table.figure, office.contribution < 0 && table.outside)}>
                      {formatMoney(office.contribution)}
                      <span className={table.under}>{`earns ${formatMoney(office.margin + office.fees)}, costs ${formatMoney(office.staff + office.occupancy + office.accountCosts)}`}</span>
                    </td>
                    <td className={table.num}>{office.breakEven === null ? '' : formatMoney(office.breakEven)}</td>
                    <td className={table.controls} onFocus={() => setTopic('officeAction')}>
                      {busy ? (
                        <span>{busy}</span>
                      ) : (
                        <div className={table.stacked}>
                          <Select
                            className={cx(table.select)}
                            aria-label={`${name}: this month`}
                            value={chosen.action}
                            onValueChange={(action) => setDraft((d) => ({ ...d, actions: { ...d.actions, [office.id]: { ...chosen, action } } }))}
                            options={[{ value: NONE, label: ruled ? 'Remodel, by the rule' : 'Nothing' }, ...office.actions.map((action) => ({ value: action, label: OFFICE_ACTION_NAMES[action] ?? action }))]}
                          />
                          {chosen.action === 'relocate' && office.kind === 'branch' ? (
                            <Select className={cx(table.select)} aria-label={`${name}: the new site`} value={chosen.tenure} onValueChange={(tenure) => setDraft((d) => ({ ...d, actions: { ...d.actions, [office.id]: { ...chosen, tenure: tenure as Tenure } } }))} options={Object.keys(officesConfig.kinds.branch.tenures).map((tenure) => ({ value: tenure, label: `${TENURE_NAMES[tenure] ?? tenure} site` }))} />
                          ) : null}
                          {chosen.action !== NONE ? <span className={table.under}>{actionNote(chosen.action)}</span> : null}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className={table.note}>
          Each office is credited its deposits at a transfer price by kind (what the bank would pay for the same money in the market), with their fees, and charged its people, its space (rent, or an owned building’s carrying and depreciation, with upkeep and ATMs) and its accounts’ platforms. Nothing of the head office is
          charged to it. Break-even is the deposits at which it covers what it costs at the bank’s own margins.
        </p>
      </Panel>

      {view.opening.length > 0 ? (
        <Panel title="Being opened" flush>
          <div className={table.scroll}>
            <table className={table.table}>
              <thead>
                <tr>
                  <th scope="col">Office</th>
                  <th scope="col">County</th>
                  <th scope="col">Opens</th>
                  <th scope="col">The regulator’s approval</th>
                </tr>
              </thead>
              <tbody>
                {view.opening.map((office, i) => {
                  const pending = applications.pending.find((entry) => entry.kind === 'branch' && entry.target === String(office.county));
                  return (
                    <tr key={i}>
                      <th scope="row">{`${KIND_NAMES[office.kind] ?? office.kind}, ${(TENURE_NAMES[office.tenure] ?? office.tenure).toLowerCase()}`}</th>
                      <td>{office.label}</td>
                      <td>{monthNameAt(now, office.opens)}</td>
                      <td>{office.kind === 'lpo' || office.kind === 'atm' ? 'None needed' : pending ? `Awaiting it: decided ${monthNameAt(now, pending.decides)}` : 'Approved'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>
      ) : null}
      {view.past.length > 0 ? (
        <Panel title="Offices closed, sold, moved or converted" flush>
          <div className={table.scroll}>
            <table className={table.table}>
              <thead>
                <tr>
                  <th scope="col">Office</th>
                  <th scope="col">Month</th>
                  <th scope="col">What was done</th>
                  <th scope="col" className={table.num}>
                    Deposits then
                  </th>
                  <th scope="col" className={table.num}>
                    Gain or loss
                  </th>
                </tr>
              </thead>
              <tbody>
                {view.past.map((office) => (
                  <tr key={`${String(office.id)}-${String(office.month)}`}>
                    <th scope="row">{`${KIND_NAMES[office.kind] ?? office.kind} in ${office.label}`}</th>
                    <td>{monthNameAt(now, office.month)}</td>
                    <td>{OFFICE_ACTION_NAMES[office.how] ?? office.how}</td>
                    <td className={table.num}>{formatMoney(office.deposits)}</td>
                    <td className={table.num}>{formatMoney(office.gain, { signed: true })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      ) : null}
    </DecisionPage>
  );
}

export function OfficesScreen() {
  const network = useView((engine) => engine.network().then((value) => ({ value })), []);
  const decisions = useView((engine) => engine.decisions(), []);
  const applications = useView((engine) => engine.applications(), []);
  if (network && !network.value) {
    return (
      <Panel title="Offices">
        <p className={table.muted}>This game was started without the other banks and the county markets, so the bank has its one office and takes a share of its county by rule. Offices can be opened, closed and sold in a game founded with the full data set.</p>
      </Panel>
    );
  }
  return network?.value && decisions && applications ? <Editor view={network.value} decisions={decisions} applications={applications} /> : null;
}
