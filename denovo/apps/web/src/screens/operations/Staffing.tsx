/**
 * Operations > Staffing (13 §2; 26 §2): the staffing area. Each function's people against what its work
 * calls for, its posture and pay; the lenders by kind of loan, what they can close and any held by hand;
 * a hiring freeze; who decides; and the policy that runs a bank losing money past its de novo years lean.
 */
import { TableScroll } from '../../components/TableScroll';
import { STAFF_FUNCTIONS, STAFF_POSTURES, type ControlMode, type LoanFamily, type StaffFunction, type StaffPosture } from '@denovo/config';
import type { DecisionPatch, DecisionsView, StaffView } from '@denovo/sim';
import { Checkbox, Figure, Figures, Panel, Select, TextField, cx, formatMoney, formatMoneyFull } from '@denovo/ui';
import { useMemo } from 'react';
import { DecisionPage } from '../../components/DecisionPage';
import { ModeControl } from '../../components/ModeControl';
import { NOTED } from '../../components/noted';
import { PolicyPanel, RuleStatus } from '../../components/PolicyPanel';
import { SetAll } from '../../components/SetAll';
import { dollarsOf, share } from '../../figures';
import { LOAN_FAMILY_NAMES, POSTURE_NAMES, peopleText, timesText } from '../../labels';
import { useDecision, useDraft, useTopics, useWhoDecides, type ModePatch } from '../../state/use-decision';
import { useView } from '../../state/use-view';
import table from '../decision-table.module.css';

const TOPICS = {
  mode: 'Who decides staffing',
  staffPosture: 'A function’s posture',
  hiringFreeze: 'A hiring freeze',
  lendersHeld: 'Lenders held by hand',
  staffingRule: 'The staffing policy',
} as const;

/** What each posture does to a function's people. */
const POSTURE_OPTIONS = STAFF_POSTURES.map((posture) => ({ value: posture, label: POSTURE_NAMES[posture] ?? posture }));

interface Draft {
  readonly mode: ControlMode | null;
  readonly postures: Readonly<Partial<Record<StaffFunction, StaffPosture>>>;
  readonly freeze: boolean | null;
  /** By kind of loan: lenders to hold as typed; empty to follow the work. */
  readonly lenders: Readonly<Partial<Record<LoanFamily, string>>>;
  readonly lean: boolean | null;
}
const EMPTY: Draft = { mode: null, postures: {}, freeze: null, lenders: {}, lean: null };
const MOST_LENDERS = 500;

function Editor({ view, decisions }: { readonly view: StaffView; readonly decisions: DecisionsView }) {
  const [draft, setDraft, reset] = useDraft(EMPTY);
  const [guide, setTopic] = useTopics(TOPICS, 'staffPosture');
  const who = useWhoDecides('staffing', decisions.modes, draft.mode);
  const { mode } = who;
  const policy = decisions.policies.staffing;
  const delegated = mode === 'delegated';
  // Taken back by hand, every posture starts from the one in force (26 §1: no reset).
  const postureOf = (id: StaffFunction): StaffPosture => draft.postures[id] ?? (who.takenBack ? policy.postures[id].inForce : policy.postures[id].own);
  const freeze = draft.freeze ?? view.hiringFreeze;
  const heldText = (family: LoanFamily, held: number | null) => draft.lenders[family] ?? (held === null ? '' : String(held));
  const heldOf = (text: string): number | null | undefined => (text.trim() === '' ? null : /^\d+$/.test(text.trim()) && Number(text) <= MOST_LENDERS ? Number(text) : undefined);
  const badLender = mode === 'manual' ? view.lenders.find((entry) => heldOf(heldText(entry.family, entry.held)) === undefined) : undefined;
  const problem = badLender ? `${LOAN_FAMILY_NAMES[badLender.family] ?? badLender.family}: enter the lenders to hold as a whole number up to ${String(MOST_LENDERS)}, or leave it empty to follow the work.` : null;
  const lean = draft.lean ?? policy.rule.leanWhileLosing;

  const patch = useMemo<DecisionPatch | null>(() => {
    const next: ModePatch & { staffing?: { postures?: Partial<Record<StaffFunction, StaffPosture>>; hiringFreeze?: boolean; lenders?: Partial<Record<LoanFamily, number | null>> }; staffingPolicy?: { leanWhileLosing: boolean } } = { ...who.patch };
    const staffing: NonNullable<typeof next.staffing> = {};
    if (!delegated) {
      const postures = Object.fromEntries(STAFF_FUNCTIONS.filter((id) => draft.postures[id] !== undefined && draft.postures[id] !== policy.postures[id].own).map((id) => [id, draft.postures[id] as StaffPosture]));
      if (Object.keys(postures).length > 0) staffing.postures = postures;
      if (draft.freeze !== null && draft.freeze !== view.hiringFreeze) staffing.hiringFreeze = draft.freeze;
    }
    if (mode === 'manual') {
      const lenders: Partial<Record<LoanFamily, number | null>> = {};
      for (const entry of view.lenders) {
        const typed = draft.lenders[entry.family];
        if (typed === undefined) continue;
        const held = heldOf(typed);
        if (held !== undefined && held !== entry.held) lenders[entry.family] = held;
      }
      if (Object.keys(lenders).length > 0) staffing.lenders = lenders;
    }
    if (Object.keys(staffing).length > 0) next.staffing = staffing;
    if (mode === 'policy' && draft.lean !== null && draft.lean !== policy.rule.leanWhileLosing) next.staffingPolicy = { leanWhileLosing: draft.lean };
    return Object.keys(next).length > 0 ? next : null;
  }, [draft, who.patch, mode, delegated, policy, view]);
  const decision = useDecision(patch, reset, { problem });

  const modeNotes: Record<ControlMode, string> = {
    manual: 'Every function is staffed at the posture you set, the lenders you hold are kept, and a freeze stops all hiring.',
    policy: 'Your postures and freeze are kept, and lenders follow what borrowers ask. Past the de novo years your policy can run every function but lending lean while the bank loses money.',
    delegated: 'The department heads staff every function at standard with no freeze, hire lenders for what borrowers ask, and past the de novo years run every function but lending lean while the bank loses money.',
  };
  const income = policy.yearIncome === null ? null : dollarsOf(policy.yearIncome);
  const status =
    mode === 'manual' || !who.inForce
      ? null
      : policy.lean
        ? `For the coming month every function but lending runs lean: the bank lost ${formatMoney(-(income ?? 0))} over the last twelve months.`
        : !policy.pastPlan
          ? 'The bank is inside its de novo years: no function is run lean for its losses.'
          : income !== null
            ? `The bank earned ${formatMoney(income)} over the last twelve months: each function runs at its posture. Reviewed each quarter.`
            : null;

  return (
    <DecisionPage {...guide} {...decision} applyLabel="Set staffing">
      <Panel title="The bank’s people">
        <p className={table.muted}>One full-time equivalent (FTE) is the workload of one full-time employee. Two half-time posts add up to one FTE.</p>
        <Figures className={NOTED}>
          <Figure label="Full-time equivalents" value={peopleText(view.total.people)}>
            <span>{view.total.perMillionAssets === null ? '' : `${view.total.perMillionAssets.toFixed(2)} for each $1 million of assets`}</span>
          </Figure>
          <Figure label="Paid a year, with benefits" value={formatMoney(view.total.annual)} title={formatMoneyFull(view.total.annual, { cents: false })}>
            <span>{view.total.payEach === null ? '' : `${formatMoney(view.total.payEach)} each`}</span>
          </Figure>
          <Figure label="Last month" value={formatMoney(view.month.pay)}>
            <span>{`pay; ${formatMoney(view.month.commission)} of commissions, ${formatMoney(view.month.severance)} of severance; ${peopleText(view.month.hired)} FTE hired and ${peopleText(view.month.cut)} FTE let go`}</span>
          </Figure>
          <Figure label="Pay against opening" value={timesText(view.payIndex)}>
            <span>{`raised each January; pay where its people work stands at ${view.wageIndex.head.toFixed(2)} of the nation’s at the head office and ${view.wageIndex.offices.toFixed(2)} in the offices`}</span>
          </Figure>
        </Figures>
      </Panel>

      <ModeControl saved={who.saved} area="staffing" value={mode} notes={modeNotes} onChange={(next) => setDraft((d) => ({ ...d, mode: next }))} onFocus={() => setTopic('mode')} />
      <PolicyPanel who={who} title="Your staffing policy">
        <div onFocus={() => setTopic('staffingRule')}>
          <Checkbox checked={lean} onCheckedChange={(checked) => setDraft((d) => ({ ...d, lean: checked }))} label="Past the de novo years, run every function but lending lean while the bank loses money" />
        </div>
      </PolicyPanel>
      <RuleStatus>{status}</RuleStatus>

      <Panel
        title="By function"
        flush
        actions={
          !delegated ? (
            <div className={table.bulk}>
              <SetAll label="Set the posture of every function" placeholder="Set every function" options={POSTURE_OPTIONS} onSet={(value) => setDraft((d) => ({ ...d, postures: Object.fromEntries(STAFF_FUNCTIONS.map((id) => [id, value as StaffPosture])) }))} />
            </div>
          ) : undefined
        }
      >
        <TableScroll>
          <table className={cx(table.table, table.wrapHead)}>
            <thead>
              <tr>
                <th scope="col">Function</th>
                <th scope="col">Posture</th>
                <th scope="col" className={table.num}>
                  Its work calls for
                </th>
                <th scope="col" className={table.num}>
                  On staff, FTE
                </th>
                <th scope="col" className={table.num}>
                  Paid each, a year
                </th>
                <th scope="col" className={table.num}>
                  All of them, a year
                </th>
              </tr>
            </thead>
            <tbody>
              {view.functions.map((entry) => {
                const inForce = policy.postures[entry.id].inForce;
                const short = entry.required > 0 ? entry.onStaff / entry.required - 1 : 0;
                return (
                  <tr key={entry.id}>
                    <th scope="row">{entry.name}</th>
                    <td className={table.controls} onFocus={() => setTopic('staffPosture')}>
                      {delegated ? (
                        <span>{POSTURE_NAMES[inForce]}</span>
                      ) : (
                        <div className={table.stacked}>
                          <Select className={cx(table.select)} aria-label={`${entry.name}: posture`} value={postureOf(entry.id)} onValueChange={(value) => setDraft((d) => ({ ...d, postures: { ...d.postures, [entry.id]: value } }))} options={POSTURE_OPTIONS} />
                          {who.inForce && inForce !== postureOf(entry.id) ? <span className={table.under}>{`Run ${(POSTURE_NAMES[inForce] ?? inForce).toLowerCase()} by the policy`}</span> : null}
                        </div>
                      )}
                    </td>
                    <td className={table.num}>{peopleText(entry.required)}</td>
                    <td className={cx(table.num, table.figure, short < -0.1 && table.outside)}>
                      {peopleText(entry.onStaff)}
                      {Math.abs(short) >= 0.05 ? <span className={table.under}>{`${share(Math.abs(short))} ${short < 0 ? 'short' : 'over'}`}</span> : null}
                    </td>
                    <td className={table.num}>{formatMoney(entry.payEach)}</td>
                    <td className={table.num}>{formatMoney(entry.annual)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableScroll>
        <p className={table.note}>
          What each function’s work calls for follows the bank’s size, its books and accounts, its offices and its platforms, at a standard posture; lean takes it lower, generous higher. People are hired over months and leave by turnover where there are too many, or are let go with severance where there are far too many. A
          function held short of its work for long makes for errors and slower service, which customers and examiners notice.
        </p>
      </Panel>
      {!delegated ? (
        <div onFocus={() => setTopic('hiringFreeze')}>
          <Checkbox checked={freeze} onCheckedChange={(checked) => setDraft((d) => ({ ...d, freeze: checked }))} label="Freeze hiring: no one is hired, and those who leave are not replaced" />
        </div>
      ) : null}

      <Panel title="Lenders" flush>
        <TableScroll>
          <table className={cx(table.table, table.wrapHead)}>
            <thead>
              <tr>
                <th scope="col">Kind of loan</th>
                <th scope="col" className={table.num}>
                  What borrowers ask calls for
                </th>
                <th scope="col" className={table.num}>
                  On staff, FTE
                </th>
                <th scope="col" className={table.num}>
                  Held by hand
                </th>
                <th scope="col" className={table.num}>
                  One closes a month
                </th>
                <th scope="col" className={table.num}>
                  They can close a month
                </th>
                <th scope="col" className={table.num}>
                  Ready to close last month
                </th>
              </tr>
            </thead>
            <tbody>
              {view.lenders
                .filter((entry) => entry.required > 0 || entry.onStaff > 0 || entry.held !== null)
                .map((entry) => {
                  const name = LOAN_FAMILY_NAMES[entry.family] ?? entry.family;
                  const text = heldText(entry.family, entry.held);
                  return (
                    <tr key={entry.family}>
                      <th scope="row">{name}</th>
                      <td className={table.num}>{peopleText(entry.required)}</td>
                      <td className={table.num}>{peopleText(entry.onStaff)}</td>
                      <td className={table.num} onFocus={() => setTopic('lendersHeld')}>
                        {mode === 'manual' ? (
                          <TextField numeric inputMode="numeric" className={table.bulkInput} aria-label={`${name}: lenders held, empty to follow the work`} aria-invalid={heldOf(text) === undefined ? true : undefined} value={text} onChange={(e) => setDraft((d) => ({ ...d, lenders: { ...d.lenders, [entry.family]: e.target.value } }))} />
                        ) : (
                          'Follows the work'
                        )}
                      </td>
                      <td className={table.num}>{formatMoney(entry.closesEach)}</td>
                      <td className={table.num}>{formatMoney(entry.capacity)}</td>
                      <td className={cx(table.num, table.figure)}>
                        {formatMoney(entry.ready)}
                        {entry.use !== null ? <span className={table.under}>{`${share(entry.use)} of what they can close`}</span> : null}
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </TableScroll>
        <p className={table.note}>What the bank’s lenders can close bounds what closes each month: loans that wait for a lender go elsewhere in time. Better platforms and automated underwriting let each close more. Held by hand, a kind of loan keeps that many lenders whatever borrowers ask.</p>
      </Panel>
    </DecisionPage>
  );
}

export function StaffingScreen() {
  const view = useView((engine) => engine.staff(), []);
  const decisions = useView((engine) => engine.decisions(), []);
  return view && decisions ? <Editor view={view} decisions={decisions} /> : null;
}
