import { TableScroll } from '../components/TableScroll';
import { borrowingConfig, depositProducts, runsConfig, wholesaleDepositsConfig, type FundingStep } from '@denovo/config';
import type { DecisionPatch, DecisionsView, FundingView, RunsView } from '@denovo/sim';
import { Button, Checkbox, Figure, Figures, Panel, cx, formatMoney } from '@denovo/ui';
import { useMemo } from 'react';
import { DecisionPage } from '../components/DecisionPage';
import { NumberField } from '../components/NumberField';
import { RuleStatus } from '../components/PolicyPanel';
import { rate, readWhole, share, termText } from '../figures';
import { FUNDING_STEP_NAMES } from '../labels';
import { useDecision, useDraft, useTopics } from '../state/use-decision';
import { useView } from '../state/use-view';
import table from './decision-table.module.css';
import { NOTED } from '../components/noted';

const TOPICS = {
  waterfall: 'The funding waterfall',
  fundingTerms: 'Terms of what the waterfall takes',
} as const;

interface Step {
  readonly step: FundingStep;
  readonly use: boolean;
}

interface Draft {
  readonly steps: readonly Step[] | null;
  readonly advance: string | null;
  readonly brokered: string | null;
}
const EMPTY: Draft = { steps: null, advance: null, brokered: null };

const CLOSED: Record<NonNullable<FundingView['waterfall'][number]['closed']>, string> = {
  rating: 'Closed on the published bank credit rating',
  notMember: 'The bank is not a member of the Federal Home Loan Bank',
  capital: 'Closed to the bank on its capital',
  unavailable: 'Not open to the bank',
};
const ADVANCE = borrowingConfig.homeLoanBank;
const BROKERED = wholesaleDepositsConfig.certificates.find((entry) => depositProducts.find((p) => p.id === entry.product)?.source === 'brokered');
const BROKERED_LONGEST = depositProducts.find((p) => p.id === BROKERED?.product)?.termMonths ?? 60;

function Editor({ decisions, funding, runs }: { readonly decisions: DecisionsView; readonly funding: FundingView; readonly runs: RunsView }) {
  const [draft, setDraft, reset] = useDraft(EMPTY);
  const [guide, setTopic] = useTopics(TOPICS, 'waterfall');
  // The plan is part of funding: a department head keeps the bank's usual one.
  const mode = decisions.modes.funding;
  const delegated = mode === 'delegated';
  const inForce: readonly Step[] = funding.waterfall.map((entry) => ({ step: entry.id, use: entry.use }));
  const steps = delegated ? inForce : (draft.steps ?? inForce);
  const viewOf = new Map(funding.waterfall.map((entry) => [entry.id, entry]));
  const advanceText = draft.advance ?? String(funding.terms.advanceMonths);
  const brokeredText = draft.brokered ?? String(funding.terms.brokeredMonths);
  const advance = readWhole(advanceText);
  const brokered = readWhole(brokeredText);
  const advanceError = !delegated && (advance === null || advance < ADVANCE.shortestMonths || advance > ADVANCE.longestMonths) ? `Enter a term from ${ADVANCE.shortestMonths} to ${ADVANCE.longestMonths} months.` : undefined;
  const brokeredError = !delegated && BROKERED && (brokered === null || brokered < BROKERED.shortestMonths || brokered > BROKERED_LONGEST) ? `Enter a term from ${BROKERED.shortestMonths} to ${BROKERED_LONGEST} months.` : undefined;
  const reordered = draft.steps !== null && draft.steps.some((entry, at) => entry.step !== inForce[at]?.step || entry.use !== inForce[at]?.use);

  const patch = useMemo<DecisionPatch | null>(() => {
    if (delegated) return null;
    const terms = { ...(advance !== null && advance !== funding.terms.advanceMonths ? { advanceMonths: advance } : {}), ...(brokered !== null && brokered !== funding.terms.brokeredMonths ? { brokeredMonths: brokered } : {}) };
    const next = { ...(reordered && draft.steps ? { waterfall: draft.steps.map((entry) => ({ ...entry })) } : {}), ...(Object.keys(terms).length > 0 ? { fundingTerms: terms } : {}) };
    return Object.keys(next).length > 0 ? next : null;
  }, [delegated, reordered, draft.steps, advance, brokered, funding.terms.advanceMonths, funding.terms.brokeredMonths]);
  const decision = useDecision(patch, reset, { problem: advanceError ?? brokeredError });

  const move = (at: number, by: -1 | 1) =>
    setDraft((d) => {
      const list = [...(d.steps ?? inForce)];
      const other = at + by;
      const [here, there] = [list[at], list[other]];
      if (!here || !there) return d;
      list[at] = there;
      list[other] = here;
      return { ...d, steps: list };
    });
  const toggle = (at: number, use: boolean) => setDraft((d) => ({ ...d, steps: (d.steps ?? inForce).map((entry, k) => (k === at ? { ...entry, use } : entry)) }));
  const { survival } = funding;
  const days = funding.limits.find((limit) => limit.id === 'survivalDays');
  const windowShare = runsConfig.run.windowInTimeShare;
  const window = funding.discountWindow;

  return (
    <DecisionPage {...guide} {...decision} applyLabel="Set the contingency plan">
      <RuleStatus>
        {delegated
          ? 'Funding is delegated: the treasurer keeps the bank’s usual plan, shown here. The plan you had set is kept for the day you take funding back, on Funding.'
          : mode === 'policy'
            ? 'Funding follows your policy, and this plan is part of it. When your funding rule raises money for a term it uses whichever of an advance and brokered certificates the plan turns to first.'
            : null}
      </RuleStatus>
      <Panel title="When cash runs short" flush>
        <TableScroll onFocus={() => setTopic('waterfall')}>
          <table className={cx(table.table, table.wrapHead)}>
            <thead>
              <tr>
                <th scope="col">In this order, the bank turns to</th>
                <th scope="col">Used</th>
                <th scope="col" className={table.num}>
                  Owed there
                </th>
                <th scope="col" className={table.num}>
                  Costs today
                </th>
                <th scope="col" className={table.num}>
                  Could raise today
                </th>
                {delegated ? null : <th scope="col">Order</th>}
              </tr>
            </thead>
            <tbody>
              {steps.map((entry, at) => {
                const step = viewOf.get(entry.step);
                const name = FUNDING_STEP_NAMES[entry.step];
                return (
                  <tr key={entry.step}>
                    <th scope="row" className={table.lead}>
                      {`${at + 1}. ${name}`}
                      <div className={table.under}>{step?.closed ? CLOSED[step.closed] : step?.fundsLending ? 'Counts toward what the bank may lend in a month' : 'Kept for a shortfall: lending does not count on it'}</div>
                    </th>
                    <td>{delegated ? (entry.use ? 'Yes' : 'No') : <Checkbox checked={entry.use} onCheckedChange={(checked) => toggle(at, checked)} label={<span className="sr-only">{`Turn to ${name.toLowerCase()}`}</span>} />}</td>
                    <td className={table.num}>{step && entry.step !== 'sellSecurities' ? formatMoney(step.owed) : ''}</td>
                    <td className={table.num}>{step?.rate === null || step?.rate === undefined ? 'A sale, not a loan' : rate(step.rate)}</td>
                    <td className={table.num}>{formatMoney(step?.room ?? 0)}</td>
                    {delegated ? null : (
                      <td>
                        <div className={table.moves}>
                          <Button variant="quiet" disabled={at === 0} onClick={() => move(at, -1)} aria-label={`Move ${name.toLowerCase()} earlier`}>
                            Earlier
                          </Button>
                          <Button variant="quiet" disabled={at === steps.length - 1} onClick={() => move(at, 1)} aria-label={`Move ${name.toLowerCase()} later`}>
                            Later
                          </Button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableScroll>
        <p className={table.note}>
          Each month, once its deposits and loans have moved, the bank borrows what would leave its cash under the operating minimum, from the first step that will lend and then the next. What is owed overnight is set afresh each month, so an earlier step is used first and
          a later one repaid first. An advance for a term and brokered certificates are taken in lots when the steps before them run out, and stay until they come due. What each step could raise today counts what the steps before it have raised, as the order in force
          has them. If every step the bank turns to runs out, it cannot meet its obligations and is closed.
        </p>
      </Panel>
      <Panel title="Terms of what the plan takes">
        {delegated ? (
          <Figures className={NOTED}>
            <Figure label="An advance the plan takes runs for" value={termText(funding.terms.advanceMonths)} />
            <Figure label="Brokered certificates it sells run for" value={termText(funding.terms.brokeredMonths)} />
          </Figures>
        ) : (
          <div className={table.fields} onFocus={() => setTopic('fundingTerms')}>
            <NumberField label="An advance the plan takes runs for" hint="At a fixed rate, repaid when due. A longer term costs more and does not have to be found again as soon." error={advanceError} suffix="months" inputMode="numeric" value={advanceText} onChange={(advance) => setDraft((d) => ({ ...d, advance }))} />
            <NumberField label="Brokered certificates it sells run for" error={brokeredError} suffix="months" inputMode="numeric" value={brokeredText} onChange={(brokered) => setDraft((d) => ({ ...d, brokered }))} />
          </div>
        )}
      </Panel>
      <Panel title="What a run would take, and what could be raised in time">
        <div className={table.stack}>
          <Figures className={NOTED}>
            <Figure label="Days the bank would last in its stress scenario" value={survival.outlasts ? `${Math.round(survival.days)} or more` : String(Math.round(survival.days))}>
              {days ? <span className={days.breached ? table.outside : undefined}>{days.breached ? `Fewer than the ${Math.round(days.limit)} the board asks for` : `The board asks for ${Math.round(days.limit)}`}</span> : null}
            </Figure>
            <Figure label="What leaves in the scenario’s first month" value={formatMoney(survival.firstMonthOutflow)} />
            <Figure label="What the bank could draw on over the scenario" value={formatMoney(survival.sources)} />
            <Figure label="Deposits over the insurance limit that nothing secures" value={formatMoney(runs.exposed)}>
              <span>{`The worst run would take ${formatMoney(runs.worstFirstMonth)} of them in its first month`}</span>
            </Figure>
            <Figure label="The Home Loan Bank would lend, in full and at once" value={formatMoney(funding.homeLoanBank.member ? funding.homeLoanBank.room : 0)}>
              <span>{funding.homeLoanBank.member ? '' : 'The bank is not a member'}</span>
            </Figure>
            <Figure label="The discount window, in the month a run begins" value={formatMoney(window.open ? window.room * windowShare : 0)}>
              <span>{window.open ? `${share(windowShare)} of the ${formatMoney(window.room)} its collateral would secure in time` : 'Closed to the bank on its capital'}</span>
            </Figure>
          </Figures>
          <p className={table.muted}>
            The stress scenario is a run: the outflow of a bank whose depositors have just lost confidence, a rise in rates that has the dealer call for more cash against swaps, and borrowers drawing on their lines. In a run other banks lend nothing on their lines and brokers
            sell none of the bank’s certificates. The Home Loan Bank lends a member all that its collateral secures at once. Collateral at the discount window cannot be pledged as fast as money leaves: in the month a run begins the window lends {share(windowShare)} of
            what it would in time, and all of it from the month after. A bank that means to outlast a run holds cash and unpledged securities, or is a member of the Home Loan Bank, before the run and not after.
          </p>
        </div>
      </Panel>
    </DecisionPage>
  );
}

export function ContingencyScreen() {
  const decisions = useView((engine) => engine.decisions(), []);
  const funding = useView((engine) => engine.funding(), []);
  const runs = useView((engine) => engine.runs(), []);
  return decisions && funding && runs ? <Editor decisions={decisions} funding={funding} runs={runs} /> : null;
}
