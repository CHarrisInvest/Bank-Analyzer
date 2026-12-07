import type { ControlMode } from '@denovo/config';
import type { DecisionPatch, DecisionsView, LoanAction, LoanActionKind, LoanStage, MaterialLoansView, MaterialLoanView } from '@denovo/sim';
import { Button, Checkbox, DataTable, Field, Figure, Figures, Panel, Select, TextField, cx, formatMoney, formatMoneyFull, formatMonthShort, formatPercent, tableHeight, useUi, type DataColumn } from '@denovo/ui';
import { useMemo, useState } from 'react';
import { DecisionPage } from '../components/DecisionPage';
import { ModeControl } from '../components/ModeControl';
import { LOAN_GRADE_NAMES, loanGradePhrase } from '../labels';
import { useGame } from '../state/game';
import { useImpact } from '../state/use-impact';
import { useView } from '../state/use-view';
import table from './decision-table.module.css';

const STAGE_NAMES: Record<LoanStage, string> = {
  paying: 'Paying',
  missed: 'Missed a payment',
  troubled: '30 days late',
  days60: '60 days late',
  days90: '90 days late',
  liquidation: 'Written down, collateral being sold',
};
/** A loan on real property that has been written down waits for its foreclosure; other collateral is sold. */
const stageName = (loan: MaterialLoanView) => (loan.inForeclosure ? 'Written down, in foreclosure' : STAGE_NAMES[loan.stage]);
const ACTION_NAMES: Record<LoanActionKind, string> = {
  review: 'Review',
  watch: 'Put on watch',
  unwatch: 'Take off watch',
  secure: 'Ask for more collateral',
  restructure: 'Restructure',
  sell: 'Sell the loan',
  exitAtMaturity: 'Do not renew',
  renewAtMaturity: 'Renew when due',
  participate: 'Sell part to other banks',
};
/** What each action does, said once where the action is offered. */
const ACTION_NOTES: Record<LoanActionKind, string> = {
  review: 'Shows the grade the borrower’s finances now put the loan at.',
  watch: 'The loan is reviewed every quarter whatever the program.',
  unwatch: 'The loan goes back to the program’s reviews.',
  secure: 'More collateral or a guarantee: the loan is less likely to default and loses less if it does. Some borrowers take the loan elsewhere instead.',
  restructure: 'Makes a loan that is behind current on the terms of a modification program. Such loans fail again more often than others.',
  sell: 'A buyer pays what is owed less a discount for the loan’s true condition, whatever its file says.',
  exitAtMaturity: 'When the loan comes due the bank is repaid and does not renew it.',
  renewAtMaturity: 'When the loan comes due the bank renews its share, as it does other loans.',
  participate: 'Other banks buy a share of the loan and the bank goes on servicing it: set under Participations.',
};
const TOPICS = {
  materialLoans: 'Loans kept one by one',
  loanReviewProgram: 'Loan review program',
  lendingLimit: 'The bank’s limit on one loan',
  materialRule: 'What is done about a loan by its grade',
  mode: 'Who looks after the loans kept one by one',
} as const;
/** In the rule: never done. */
const NEVER = 'never';
const RULE_FIELDS = [
  { key: 'watchAt', label: 'Put on watch from', hint: 'A watched loan is reviewed every quarter.' },
  { key: 'secureAt', label: 'Ask for more collateral from', hint: 'Less is lost on a default; some borrowers leave.' },
  { key: 'exitAt', label: 'Do not renew from', hint: 'The loan is repaid when it comes due.' },
] as const;
type RuleKey = (typeof RULE_FIELDS)[number]['key'];

const money = (v: unknown) => formatMoney(v as number);
const rate = (v: unknown) => formatPercent(v as number);
const share = (v: unknown) => formatPercent(v as number, { kind: 'ratio', decimals: 0 });
const flags = (loan: MaterialLoanView) =>
  [loan.lead !== null ? `Bought from ${loan.lead}, which manages it` : loan.share < 0.9995 ? `Other banks hold ${share(1 - loan.share)} of the loan` : '', loan.watch ? 'On watch' : '', loan.secured ? 'More collateral taken' : '', loan.modified ? 'Restructured' : '', loan.exit ? 'Not to be renewed' : ''].filter(Boolean).join(', ');

interface Row extends MaterialLoanView {
  /** What is queued for the loan once the draft is applied. */
  readonly planned: string;
}

const COLUMNS: readonly DataColumn<Row>[] = [
  { id: 'borrower', header: 'Borrower', value: (row) => row.borrower, width: 250, hideable: false },
  { id: 'kind', header: 'Line of business or property', value: (row) => row.kind, width: 220 },
  { id: 'county', header: 'County', value: (row) => row.county, width: 170 },
  { id: 'product', header: 'Loan type', value: (row) => row.productName, width: 210 },
  { id: 'balance', header: 'Owed', kind: 'number', value: (row) => row.balance, format: money, width: 110 },
  { id: 'lent', header: 'Lent', kind: 'number', value: (row) => row.lent, format: money, width: 110 },
  { id: 'participated', header: 'Sold to other banks', kind: 'number', value: (row) => row.participated, format: money, width: 160, description: 'The part of the borrower’s loan that was over the bank’s limit, sold to other banks the day it closed.' },
  { id: 'rate', header: 'Rate', kind: 'number', value: (row) => row.rate, format: rate, width: 90 },
  { id: 'due', header: 'Due in', kind: 'number', value: (row) => row.dueInMonths, format: (v) => (v === null ? 'Pays down' : `${String(v)} months`), width: 110, description: 'Months until what is left of the loan comes due. A loan that pays down to nothing has no such day.' },
  { id: 'stage', header: 'Status', value: (row) => stageName(row), width: 170, tone: (_, row) => (row.stage === 'paying' ? undefined : 'caution') },
  { id: 'rating', header: 'Grade on file', value: (row) => row.rating, width: 150, description: 'What the loan’s last review made of it: the five grades loans are made at, then special mention, substandard and doubtful.' },
  { id: 'reviewed', header: 'Reviewed', kind: 'number', value: (row) => row.reviewedMonthsAgo, format: (v) => ((v as number) === 0 ? 'This month' : `${String(v)} months ago`), width: 130 },
  { id: 'madeAt', header: 'Grade when made', value: (row) => row.madeAt, width: 150 },
  { id: 'loanToValue', header: 'Loan to value when made', kind: 'number', value: (row) => row.loanToValue, format: (v) => (v === null ? '' : share(v)), width: 190 },
  { id: 'debtService', header: 'Debt service cover when made', kind: 'number', value: (row) => row.debtService, format: (v) => (v === null ? '' : `${(v as number).toFixed(2)}x`), width: 220, description: 'The borrower’s cash flow over its payments the day the loan was made.' },
  { id: 'ofLimit', header: 'Of the legal limit', kind: 'number', value: (row) => row.ofLimit, format: share, width: 150, tone: (v) => ((v as number) > 1 ? 'caution' : undefined) },
  { id: 'flags', header: 'Notes', value: (row) => flags(row), width: 220 },
  { id: 'planned', header: 'To do this month', value: (row) => row.planned, width: 220 },
];
const HIDDEN = ['county', 'product', 'lent', 'participated', 'madeAt', 'loanToValue', 'debtService', 'ofLimit'];

interface Draft {
  readonly mode: ControlMode | null;
  /** The rule: for each thing done, the grade it is done from as text, or NEVER. */
  readonly rule: Readonly<Partial<Record<RuleKey, string>>>;
  readonly program: string | null;
  readonly houseShare: string | null;
  readonly participate: boolean | null;
  /** The queue of actions as it will be once applied; null while it is as the game has it. */
  readonly actions: readonly LoanAction[] | null;
}
const EMPTY: Draft = { mode: null, rule: {}, program: null, houseShare: null, participate: null, actions: null };

const asPercent = (value: number) => String(Math.round(value * 1000) / 10);
const sameQueue = (a: readonly LoanAction[], b: readonly LoanAction[]) => a.length === b.length && a.every((entry, i) => entry.loan === b[i]?.loan && entry.action === b[i]?.action && entry.program === b[i]?.program && entry.share === b[i]?.share);

function Editor({ view, decisions }: { readonly view: MaterialLoansView; readonly decisions: DecisionsView }) {
  const submit = useGame((s) => s.submit);
  const { density } = useUi();
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [topic, setTopic] = useState<keyof typeof TOPICS>('materialLoans');
  const [chosen, setChosen] = useState<number | null>(null);
  const { settings, limits } = view;
  const policy = decisions.policies.materialLoans;
  const savedMode = decisions.modes.materialLoans;
  const mode = draft.mode ?? savedMode;
  const gradeText = (grade: number) => (grade < 0 ? NEVER : String(grade));
  const ruleOf = (key: RuleKey) => draft.rule[key] ?? gradeText(policy.rule[key]);
  const house = policy.house;
  const houseProgram = view.programs.find((entry) => entry.id === house.program);
  const modeNotes: Record<ControlMode, string> = {
    manual: 'You set the limit and the review program, and decide what is done about each loan.',
    policy: 'The limit and the review program are yours. Each month your rule puts loans on watch, asks for more collateral and marks loans not to be renewed, by the grade on each loan’s file. What you queue for a loan yourself is done as you say.',
    delegated: `The chief credit officer keeps the legal limit${house.houseLimitShare < 1 ? ` at ${share(house.houseLimitShare)}` : ''}, reviews ${(houseProgram?.label ?? '').toLowerCase()}, watches a loan from the grade ${loanGradePhrase(house.rule.watchAt)}, asks for more collateral from ${loanGradePhrase(house.rule.secureAt)} and does not renew from ${loanGradePhrase(house.rule.exitAt)}. What you queue for a loan yourself is still done.`,
  };
  // A part of a loan queued to be sold under Participations is kept in the queue as it is.
  const saved = useMemo<LoanAction[]>(() => view.loans.flatMap((loan) => loan.queued.map((action) => ({ loan: loan.id, action, ...(action === 'restructure' && loan.queuedProgram !== null ? { program: loan.queuedProgram } : {}), ...(action === 'participate' && loan.queuedShare !== null ? { share: loan.queuedShare } : {}) }))), [view.loans]);
  const queue = draft.actions ?? saved;
  // Taken back from the department head, the limit and the review program start from what is in force (26 §1: no reset).
  const own = savedMode === 'delegated' ? policy.inForce : settings;
  const program = draft.program ?? own.program;
  const participate = draft.participate ?? own.participate;
  const houseText = draft.houseShare ?? asPercent(own.houseLimitShare);
  const houseShare = houseText.trim() !== '' && Number.isFinite(Number(houseText)) ? Number(houseText) / 100 : null;
  const houseError = houseShare === null || houseShare < limits.lowestHouseShare - 1e-9 || houseShare > 1 + 1e-9 ? `Enter a share from ${asPercent(limits.lowestHouseShare)}% to 100% of the legal limit.` : undefined;

  const patch = useMemo<DecisionPatch | null>(() => {
    const material: { program?: string; houseLimitShare?: number; participate?: boolean } = {};
    if (program !== own.program) material.program = program;
    if (houseShare !== null && Math.abs(houseShare - own.houseLimitShare) > 1e-9) material.houseLimitShare = houseShare;
    if (participate !== own.participate) material.participate = participate;
    const next: { modes?: { materialLoans: ControlMode }; materialPolicy?: Partial<Record<RuleKey, number | null>>; material?: typeof material; loanActions?: readonly LoanAction[] } = {};
    if (mode !== savedMode) next.modes = { materialLoans: mode };
    if (mode === 'policy') {
      const changed = Object.fromEntries(RULE_FIELDS.flatMap(({ key }) => (draft.rule[key] !== undefined && draft.rule[key] !== gradeText(policy.rule[key]) ? [[key, draft.rule[key] === NEVER ? null : Number(draft.rule[key])]] : [])));
      if (Object.keys(changed).length > 0) next.materialPolicy = changed;
    }
    // The limit and the review program are the department head's while the loans are delegated.
    if (mode !== 'delegated' && Object.keys(material).length > 0) next.material = material;
    if (!sameQueue(queue, saved)) next.loanActions = queue;
    return Object.keys(next).length > 0 ? next : null;
  }, [mode, savedMode, draft.rule, policy.rule, program, houseShare, participate, queue, saved, own.program, own.houseLimitShare, own.participate]);
  const limitError = mode === 'delegated' ? undefined : houseError;
  const impact = useImpact(limitError ? null : patch);

  const queuedFor = (id: number) => queue.filter((entry) => entry.loan === id).map((entry) => entry.action);
  const toggle = (id: number, action: LoanActionKind) => {
    const has = queue.some((entry) => entry.loan === id && entry.action === action);
    setDraft((d) => ({ ...d, actions: has ? queue.filter((entry) => !(entry.loan === id && entry.action === action)) : [...queue, { loan: id, action }] }));
  };
  /** The program a queued restructuring of a loan is to use. */
  const programFor = (id: number) => queue.find((entry) => entry.loan === id && entry.action === 'restructure')?.program ?? view.restructuring.standard;
  const setProgramFor = (id: number, chosen: string) => setDraft((d) => ({ ...d, actions: queue.map((entry) => (entry.loan === id && entry.action === 'restructure' ? { loan: id, action: 'restructure' as const, ...(chosen === view.restructuring.standard ? {} : { program: chosen }) } : entry)) }));
  /** Queues an action for every loan that fits and does not have it queued already. */
  const queueFor = (action: LoanActionKind, fits: (loan: MaterialLoanView) => boolean) => {
    const more = view.loans.filter((loan) => fits(loan) && loan.actions.includes(action) && !queue.some((entry) => entry.loan === loan.id && entry.action === action)).map((loan) => ({ loan: loan.id, action }));
    if (more.length > 0) setDraft((d) => ({ ...d, actions: [...queue, ...more] }));
  };
  const rows = useMemo<Row[]>(
    () =>
      view.loans.map((loan) => ({
        ...loan,
        planned: queue
          .filter((entry) => entry.loan === loan.id)
          .map((entry) => ACTION_NAMES[entry.action])
          .join(', '),
      })),
    [view.loans, queue],
  );
  const loan = view.loans.find((entry) => entry.id === chosen) ?? null;
  const reviewsQueued = queue.filter((entry) => entry.action === 'review').length;
  const everyMonths = view.programs.find((entry) => entry.id === program)?.everyMonths ?? 0;

  return (
    <DecisionPage
      topic={topic}
      topicLabel={TOPICS[topic]}
      impact={impact}
      dirty={patch !== null || limitError !== undefined}
      problem={limitError ?? null}
      applyLabel="Set loan actions"
      onApply={() => {
        if (patch) void submit(patch).then((result) => (result.ok ? setDraft(EMPTY) : undefined));
      }}
      onReset={() => setDraft(EMPTY)}
    >
      <Panel title="Loans kept one by one">
        <div className={table.stack}>
          <Figures>
            <Figure label="Loans kept one by one" value={`${String(view.loans.length)}, owing ${formatMoney(view.total)} (${formatPercent(view.shareOfLoans, { kind: 'ratio' })} of loans)`} />
            <Figure label="A loan is kept one by one from" value={formatMoney(view.threshold)} title={formatMoneyFull(view.threshold)} />
            <Figure label="Legal lending limit, one borrower" value={formatMoney(view.legalLimit)} title={formatMoneyFull(view.legalLimit)} />
            <Figure label="The bank’s own limit" value={formatMoney(view.houseLimit)} title={formatMoneyFull(view.houseLimit)} />
            <Figure label="Sold to other banks at closing, last month" value={formatMoney(view.month.participated)} />
            <Figure label="Turned away for the limit, last month" value={formatMoney(view.month.overLimit)} />
            <Figure label="Charged off on these loans, last month" value={formatMoney(view.month.chargedOff)} />
            <Figure label="Reviews last month" value={`${String(view.month.reviews)}, costing ${formatMoney(view.month.reviewCost)}`} />
          </Figures>
          <p className={table.muted}>
            Business, farm and property loans are made one at a time. One large enough to matter to the bank is kept here with its borrower’s name, the {String(limits.most)} largest at most; smaller ones are followed with the rest of their kind on Portfolio and
            vintages. A loan here falls behind and is charged off as one loan, where smaller loans do so a share at a time. The law lets the bank lend one borrower {formatPercent(limits.legalShareOfCapital, { kind: 'ratio', decimals: 0 })} of its capital.
          </p>
        </div>
      </Panel>

      <ModeControl area="the loans kept one by one" value={mode} notes={modeNotes} onChange={(next) => setDraft((d) => ({ ...d, mode: next }))} onFocus={() => setTopic('mode')} />
      {mode === 'policy' ? (
        <Panel title="Your rule">
          <div className={table.stack} onFocus={() => setTopic('materialRule')}>
            <div className={table.fields}>
              {RULE_FIELDS.map((field) => (
                <Field key={field.key} label={field.label} hint={field.hint}>
                  {(control) => (
                    <Select
                      {...control}
                      className={cx(table.select)}
                      value={ruleOf(field.key)}
                      onValueChange={(value) => setDraft((d) => ({ ...d, rule: { ...d.rule, [field.key]: value } }))}
                      options={[{ value: NEVER, label: 'Never' }, ...policy.grades.map((entry) => ({ value: String(entry.grade), label: LOAN_GRADE_NAMES[entry.grade] ?? entry.label }))]}
                    />
                  )}
                </Field>
              ))}
            </div>
            <p className={table.muted}>The rule reads the grade a loan’s last review gave it, so it acts on what the review program has found. Each thing is done once to a loan, in the month after the grade is given.</p>
          </div>
        </Panel>
      ) : null}

      {mode === 'delegated' ? (
        <Panel title="Limit and review">
          <Figures>
            <Figure label="The bank’s own limit on one loan" value={`${share(house.houseLimitShare)} of the legal limit`} />
            <Figure label="A loan over the limit" value={house.participate ? 'Made, and what is over the limit sold to other banks' : 'Turned away'} />
            <Figure label="Review program" value={houseProgram?.label ?? ''} />
          </Figures>
        </Panel>
      ) : null}
      {mode !== 'delegated' ? (
        <Panel title="Limit and review">
          <div className={table.fields}>
            <div onFocus={() => setTopic('lendingLimit')}>
              <Field label="The bank’s own limit on one loan" hint={houseShare === null || houseError ? 'A share of the legal limit.' : `A share of the legal limit: ${formatMoney(view.legalLimit * houseShare)} today.`} error={houseError}>
                {(control) => <TextField {...control} numeric suffix="%" inputMode="decimal" value={houseText} onChange={(e) => setDraft((d) => ({ ...d, houseShare: e.target.value }))} />}
              </Field>
            </div>
            <div onFocus={() => setTopic('lendingLimit')}>
              <span className={table.fieldLabel}>A loan over the limit</span>
              <Checkbox checked={participate} onCheckedChange={(checked) => setDraft((d) => ({ ...d, participate: checked }))} label="Make it, and sell what is over the limit to other banks" />
              <p className={table.under}>{participate ? 'The bank keeps the loan up to its limit and the borrower.' : 'The borrower is turned away and goes to a larger lender.'}</p>
            </div>
            <div onFocus={() => setTopic('loanReviewProgram')}>
              <Field
                label="Review program"
                hint={
                  everyMonths > 0
                    ? `Each review costs ${formatMoney(limits.reviewCost)}: about ${formatMoney((view.loans.length * limits.reviewCost * 12) / everyMonths)} a year for the loans here now.`
                    : `Loans are reviewed only when you ask, at ${formatMoney(limits.reviewCost)} a review. Loans on watch are still reviewed every ${String(limits.watchEveryMonths)} months.`
                }
              >
                {(control) => <Select {...control} className={cx(table.select)} value={program} onValueChange={(value) => setDraft((d) => ({ ...d, program: value }))} options={view.programs.map((entry) => ({ value: entry.id, label: entry.label }))} />}
              </Field>
            </div>
          </div>
        </Panel>
      ) : null}

      <Panel
        title="The loans"
        flush
        actions={
          view.loans.length > 1 ? (
            <div className={table.bulk} onFocus={() => setTopic('materialLoans')}>
              <Button onClick={() => queueFor('review', (entry) => entry.reviewedMonthsAgo >= 12)}>Review all not reviewed in a year</Button>
              <Button onClick={() => queueFor('watch', (entry) => entry.grade >= view.byGrade.length - 3 && !entry.watch)}>Watch all graded special mention or worse</Button>
            </div>
          ) : undefined
        }
      >
        {view.loans.length === 0 ? (
          <p className={table.note}>The bank has no loan large enough to be kept one by one yet. The first will appear here the month it is made.</p>
        ) : (
          <DataTable
            label="Loans kept one by one"
            rows={rows}
            columns={COLUMNS}
            rowId={(row) => String(row.id)}
            selectedId={loan ? String(loan.id) : null}
            onSelect={(id) => {
              setChosen(Number(id));
              setTopic('materialLoans');
            }}
            defaultView={{ sort: [{ id: 'balance', desc: true }], hidden: HIDDEN, filter: '' }}
            filterPlaceholder="Filter loans"
            exportName="material-loans"
            emptyText="No loan matches the filter."
            height={tableHeight(Math.min(view.loans.length, 12), density)}
          />
        )}
        {view.loans.length > 0 && reviewsQueued > 0 ? <p className={table.note}>{`${String(reviewsQueued)} ${reviewsQueued === 1 ? 'review' : 'reviews'} queued for the coming month: ${formatMoney(reviewsQueued * limits.reviewCost)}.`}</p> : null}
      </Panel>

      {loan ? (
        <Panel title={loan.borrower}>
          <div className={table.stack} onFocus={() => setTopic('materialLoans')}>
            <Figures>
              <Figure label="Loan" value={`${loan.productName}, made ${formatMonthShort({ year: loan.made.year, month: loan.made.monthOfYear })}`} />
              <Figure label={loan.family === 'cre' || loan.family === 'residential' ? 'Property' : 'Line of business'} value={loan.county ? `${loan.kind}, ${loan.county}` : loan.kind} />
              <Figure label="Owed" value={`${formatMoney(loan.balance)} of ${formatMoney(loan.lent)} lent, at ${formatPercent(loan.rate)}`} title={formatMoneyFull(loan.balance)} />
              <Figure label="Status" value={stageName(loan)} />
              <Figure label="Grade on file" value={`${loan.rating}, reviewed ${loan.reviewedMonthsAgo === 0 ? 'this month' : `${String(loan.reviewedMonthsAgo)} months ago`} (made as ${loan.madeAt})`} />
              {loan.loanToValue !== null ? <Figure label="Loan to value when made" value={share(loan.loanToValue)} /> : null}
              {loan.debtService !== null ? <Figure label="Debt service cover when made" value={`${loan.debtService.toFixed(2)}x`} /> : null}
              <Figure label="Comes due" value={loan.dueInMonths === null ? 'Pays down to nothing' : `In ${String(loan.dueInMonths)} months${loan.exit ? ', and will not be renewed' : ''}`} />
              {flags(loan) ? <Figure label="Notes" value={flags(loan)} /> : null}
            </Figures>
            <div className={table.stack}>
              {loan.actions.map((action) => {
                const queued = queuedFor(loan.id).includes(action);
                const programs = action === 'restructure' && queued ? view.restructuring.programs.filter((entry) => loan.restructureOn.includes(entry.id)) : [];
                const program = programs.find((entry) => entry.id === programFor(loan.id));
                return (
                  <div key={action} className={table.stack}>
                    <Checkbox
                      checked={queued}
                      onCheckedChange={() => toggle(loan.id, action)}
                      label={
                        <span>
                          {ACTION_NAMES[action]}
                          <span className={table.under}> {ACTION_NOTES[action]}</span>
                        </span>
                      }
                    />
                    {programs.length > 0 ? (
                      <div className={table.inlineField}>
                        <Field label="Restructure on" hint={program?.what ?? ''}>
                          {(control) => <Select {...control} className={cx(table.select)} value={programFor(loan.id)} onValueChange={(value) => setProgramFor(loan.id, value)} options={programs.map((entry) => ({ value: entry.id, label: entry.label }))} />}
                        </Field>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
            <p className={table.muted}>What is ticked is done when the month is played. A grade on file is as old as its last review: the borrower’s finances move every month, and only a review shows where they stand.</p>
          </div>
        </Panel>
      ) : view.loans.length > 0 ? (
        <p className={table.muted}>Choose a loan to see its file and decide what to do about it.</p>
      ) : null}

      {view.loans.length > 0 ? (
        <Panel title="By grade on file" flush>
          <div className={table.scroll}>
            <table className={table.table}>
              <thead>
                <tr>
                  <th scope="col">Grade</th>
                  <th scope="col" className={table.num}>
                    Loans
                  </th>
                  <th scope="col" className={table.num}>
                    Owed
                  </th>
                  <th scope="col" className={table.num}>
                    Share
                  </th>
                </tr>
              </thead>
              <tbody>
                {view.byGrade.map((grade) => (
                  <tr key={grade.rating}>
                    <th scope="row">{grade.rating}</th>
                    <td className={table.num}>{String(grade.loans)}</td>
                    <td className={table.num}>{formatMoney(grade.balance)}</td>
                    <td className={table.num}>{view.total > 0 ? formatPercent(grade.balance / view.total, { kind: 'ratio' }) : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className={table.note}>
            By line of business or kind of property:{' '}
            {view.byKind
              .slice(0, 5)
              .map((entry) => `${entry.kind} ${formatPercent(entry.share, { kind: 'ratio', decimals: 0 })}`)
              .join(', ')}
            {view.byKind.length > 5 ? ', and others.' : '.'}
          </p>
        </Panel>
      ) : null}
    </DecisionPage>
  );
}

export function MaterialLoansScreen() {
  const view = useView((engine) => engine.materialLoans(), []);
  const decisions = useView((engine) => engine.decisions(), []);
  return view && decisions ? <Editor view={view} decisions={decisions} /> : null;
}
