import type { ControlMode } from '@denovo/config';
import type { CreditProductView, CreditQualityView, DecisionPatch, DecisionsView } from '@denovo/sim';
import { DataTable, Field, Figure, Figures, Panel, Select, TextField, cx, formatMoney, formatMultiple, formatPercent, tableHeight, useUi, type DataColumn } from '@denovo/ui';
import { useMemo, useState } from 'react';
import { DecisionPage } from '../components/DecisionPage';
import { ModeControl } from '../components/ModeControl';
import { CREDIT_DRIVER_NAMES, LOAN_FAMILY_NAMES } from '../labels';
import { useGame } from '../state/game';
import { useImpact } from '../state/use-impact';
import { useView } from '../state/use-view';
import table from './decision-table.module.css';

type Driver = NonNullable<CreditQualityView['drivers']>[number];

const rate = (value: number) => formatPercent(value);
const share = (value: number) => formatPercent(value, { kind: 'ratio' });
const multiple = (value: number) => formatMultiple(value);
const change = (value: number | null) => (value === null ? '' : formatPercent(value, { kind: 'ratio', signed: true }));
const ofLoans = (amount: number, loans: number) => (loans > 0 ? `${formatMoney(amount)} (${formatPercent(amount / loans)} of loans)` : formatMoney(amount));

/** A change in a rate, in percentage points, signed unless it rounds to nothing. */
function points(value: number | null): string {
  if (value === null) return '';
  const shown = (Math.abs(value) * 100).toFixed(1);
  return `${Number(shown) === 0 ? '' : value < 0 ? '−' : '+'}${shown} points`;
}

/** How each driver's figure is written: a change in a rate in points, a change in a price in percent. */
const inPoints = (id: Driver['id']) => id === 'unemploymentChange' || id === 'unemploymentGap' || id === 'rateRise';

const money = (v: unknown) => formatMoney(v as number);
const COLUMNS: readonly DataColumn<CreditProductView>[] = [
  { id: 'name', header: 'Loan type', value: (row) => row.name, width: 250, hideable: false },
  { id: 'family', header: 'Kind', value: (row) => LOAN_FAMILY_NAMES[row.family], width: 180 },
  { id: 'balance', header: 'Balance', kind: 'number', value: (row) => row.balance, format: money, width: 110 },
  { id: 'days30', header: '30 to 59 days late', kind: 'number', value: (row) => row.days30, format: money, width: 150, description: 'Loans one payment behind. Most have only missed a payment and catch up.' },
  { id: 'days60', header: '60 to 89 days late', kind: 'number', value: (row) => row.days60, format: money, width: 150, description: 'Loans two payments behind.' },
  { id: 'days90', header: '90 days late, accruing', kind: 'number', value: (row) => row.days90, format: money, width: 176, description: 'Consumer loans three payments or more behind, carried as accruing until they are charged off.' },
  { id: 'nonaccrual', header: 'Not accruing', kind: 'number', value: (row) => row.nonaccrual, format: money, width: 124, description: 'Loans 90 days late that have stopped accruing interest, and what is left of loans written down to their collateral while the collateral is sold or, for real property, while the bank forecloses.', tone: (v) => ((v as number) > 0 ? 'caution' : undefined) },
  { id: 'chargedOff', header: 'Charged off, month', kind: 'number', value: (row) => row.chargedOff, format: money, width: 150, description: 'Principal taken off the books in the month just played.' },
  { id: 'recovered', header: 'Recovered, month', kind: 'number', value: (row) => row.recovered, format: money, width: 150, description: 'Collected in the month on loans charged off earlier.' },
  { id: 'allowance', header: 'Allowance', kind: 'number', value: (row) => row.allowance, format: money, width: 110, description: 'What is held against the losses expected on these loans over the rest of their lives.' },
  { id: 'coverage', header: 'Allowance to loans', kind: 'number', value: (row) => (row.balance > 0 ? row.allowance / row.balance : 0), format: (v) => rate(v as number), width: 150 },
  { id: 'unfunded', header: 'Reserve, undrawn lines', kind: 'number', value: (row) => row.unfunded, format: money, width: 176, description: 'Held against losses on what borrowers may yet draw on their lines. A liability, apart from the allowance.' },
  { id: 'undrawn', header: 'Undrawn', kind: 'number', value: (row) => row.undrawn, format: money, width: 110, description: 'What borrowers may still draw: the rest of their lines of credit, and the part of construction loans not yet lent.' },
  { id: 'drawn', header: 'Drawn, month', kind: 'number', value: (row) => row.drawn, format: (v) => formatMoney(v as number, { signed: true }), width: 130, description: 'What borrowers drew on their commitments in the month just played, less what they paid their lines down.' },
  { id: 'expected', header: 'Expected, a year', kind: 'number', value: (row) => row.expectedRate, format: (v) => rate(v as number), width: 140, description: 'What the paying loans would lose in a year as things stand: the chance of default times the loss on a default, cohort by cohort.', tone: (v, row) => ((v as number) > row.overCycle * 2 ? 'caution' : undefined) },
  { id: 'overCycle', header: 'Over the cycle', kind: 'number', value: (row) => row.overCycle, format: (v) => rate(v as number), width: 130, description: 'What a lender of ordinary standards loses on this kind of loan in a year, over good years and ordinary recessions.' },
  { id: 'severe', header: 'Severe recession', kind: 'number', value: (row) => row.severe, format: (v) => rate(v as number), width: 140, description: 'What such a lender loses in the worst quarter of a severe recession, at a yearly rate.' },
  { id: 'probability', header: 'Chance of default', kind: 'number', value: (row) => row.probability, format: (v) => rate(v as number), width: 144, description: 'The chance that a dollar of these loans defaults within a year.' },
  { id: 'loss', header: 'Loss on a default', kind: 'number', value: (row) => row.lossGivenDefault, format: (v) => share(v as number), width: 144, description: 'The share of a defaulted loan that is lost. For a secured loan it follows what the collateral is now worth against what is still owed.' },
  { id: 'ordinaryLoss', header: 'Loss on a default, ordinary', kind: 'number', value: (row) => row.ordinaryLoss, format: (v) => share(v as number), width: 200, description: 'The share lost on a default of this kind of loan in ordinary times.' },
  { id: 'economy', header: 'Economy', kind: 'number', value: (row) => row.economy, format: (v) => multiple(v as number), width: 104, description: 'What the economy where the bank lends multiplies the odds of default by. 1.00x is an economy at rest.' },
  { id: 'age', header: 'Age of loans', kind: 'number', value: (row) => row.age, format: (v) => multiple(v as number), width: 116, description: 'What the age of the bank’s loans multiplies the odds of default by. New loans default little; the risk peaks one to three years in, later for real estate.' },
  { id: 'terms', header: 'Terms', kind: 'number', value: (row) => row.terms, format: (v) => multiple(v as number), width: 92, description: 'What the standards and pricing the loans were made on multiply the odds of default by. 1.00x is ordinary standards at the market’s rate.' },
  { id: 'exposure', header: 'Draws on lines', kind: 'number', value: (row) => row.exposure, format: (v) => multiple(v as number), width: 128, description: 'For a line of credit: what a borrower draws before defaulting, against ordinary times.' },
];
const HIDDEN = ['family', 'days60', 'days90', 'recovered', 'unfunded', 'undrawn', 'drawn', 'severe', 'ordinaryLoss', 'age', 'terms', 'exposure'];

function Drivers({ view }: { readonly view: CreditQualityView }) {
  if (!view.drivers) {
    return (
      <Panel title="What is moving losses">
        <p className={table.muted}>This game has no simulated economy, so every loan loses as in ordinary times.</p>
      </Panel>
    );
  }
  const { concentration: c } = view;
  return (
    <Panel title="What is moving losses" flush>
      <div className={table.scroll}>
        <table className={table.table}>
          <thead>
            <tr>
              <th scope="col">The economy</th>
              <th scope="col" className={table.num}>
                The nation
              </th>
              {view.local ? (
                <th scope="col" className={table.num}>
                  Where the bank lends
                </th>
              ) : null}
              <th scope="col">What it does</th>
            </tr>
          </thead>
          <tbody>
            {view.drivers.map((driver) => {
              const label = CREDIT_DRIVER_NAMES[driver.id];
              const show = inPoints(driver.id) ? points : change;
              return (
                <tr key={driver.id}>
                  <th scope="row">{label.name(view)}</th>
                  <td className={table.num}>{show(driver.nation)}</td>
                  {view.local ? <td className={table.num}>{driver.bank === null ? 'The same' : show(driver.bank)}</td> : null}
                  <td className={`${table.prose} ${table.muted}`}>{label.effect}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className={table.note}>
        Commercial real estate lending is {multiple(c.commercialRealEstate)} total capital (supervisors’ guidance: {multiple(c.commercialRealEstateGuidance)}), and construction and land lending {multiple(c.construction)} (guidance:{' '}
        {multiple(c.constructionGuidance)}). {c.multiple > 1 ? `The bank is past the guidance, so its property loans answer ${multiple(c.multiple)} as sharply to the economy.` : 'Past either, the bank’s property loans answer more sharply to the economy.'}
        {view.local ? '' : ' The figures are the nation’s: this game has no county economies for the bank’s own markets.'}
      </p>
    </Panel>
  );
}

interface Draft {
  readonly mode: ControlMode | null;
  readonly rule: string | null;
  readonly overlay: string | null;
  readonly adverse: string | null;
  readonly severe: string | null;
}
const EMPTY: Draft = { mode: null, rule: null, overlay: null, adverse: null, severe: null };
const TOPICS = {
  allowanceOverlay: 'Management overlay',
  allowanceForecast: 'Economic forecast for the allowance',
  allowanceRule: 'Rule for the allowance',
  mode: 'Who reckons the allowance',
} as const;

/** What a field of percent holds, as a share; null where it is not a number. */
const percent = (text: string): number | null => (text.trim() !== '' && Number.isFinite(Number(text)) ? Number(text) / 100 : null);
const asPercent = (value: number) => String(Math.round(value * 1000) / 10);

function Editor({ view, decisions }: { readonly view: CreditQualityView; readonly decisions: DecisionsView }) {
  const submit = useGame((s) => s.submit);
  const { density } = useUi();
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [topic, setTopic] = useState<keyof typeof TOPICS>('allowanceOverlay');
  const { settings, limits, allowance } = view;
  const policy = decisions.policies.allowance;
  const saved = decisions.modes.allowance;
  const mode = draft.mode ?? saved;
  const ruleId = draft.rule ?? policy.rule;
  // The rule in force: the player's in Policy, the house's when Delegated.
  const rule = policy.rules.find((entry) => entry.id === (mode === 'policy' ? ruleId : policy.house.rule));
  const modeNotes: Record<ControlMode, string> = {
    manual: 'You set the overlay and the weight of each scenario.',
    policy: `The allowance follows the rule you choose. It is applied every ${policy.everyMonths === 3 ? 'quarter' : `${policy.everyMonths} months`}.`,
    delegated: `The chief financial officer reckons the allowance by the bank’s usual rule (${(policy.rules.find((entry) => entry.id === policy.house.rule)?.label ?? '').toLowerCase()}), every ${policy.everyMonths === 3 ? 'quarter' : `${policy.everyMonths} months`}.`,
  };
  // Taken back into the player's own hands, the allowance starts from what is in force (26 §1: no reset).
  const own = saved === 'manual' ? settings : policy.inForce;
  const text = { overlay: draft.overlay ?? asPercent(own.overlay), adverse: draft.adverse ?? asPercent(own.adverseWeight), severe: draft.severe ?? asPercent(own.severelyAdverseWeight) };
  const overlay = percent(text.overlay);
  const adverse = percent(text.adverse);
  const severe = percent(text.severe);
  const overlayError = overlay === null || overlay < limits.lowestOverlay - 1e-9 || overlay > limits.highestOverlay + 1e-9 ? `Enter a figure from ${asPercent(limits.lowestOverlay)}% to ${asPercent(limits.highestOverlay)}%.` : undefined;
  const adverseError = adverse === null || adverse < 0 || adverse > 1 ? 'Enter a weight from 0% to 100%.' : undefined;
  const severeError = severe === null || severe < 0 || severe > 1 ? 'Enter a weight from 0% to 100%.' : adverse !== null && !adverseError && adverse + severe > 1 + 1e-9 ? 'The two scenarios together cannot be given more than 100%.' : undefined;
  const error = mode === 'manual' ? (overlayError ?? adverseError ?? severeError) : undefined;
  const consensus = adverse !== null && severe !== null ? Math.max(0, 1 - adverse - severe) : null;

  const patch = useMemo<DecisionPatch | null>(() => {
    const out: { modes?: { allowance: ControlMode }; allowancePolicy?: { rule: string }; allowance?: { overlay?: number; adverseWeight?: number; severelyAdverseWeight?: number } } = {};
    if (mode !== saved) out.modes = { allowance: mode };
    if (mode === 'policy' && ruleId !== policy.rule) out.allowancePolicy = { rule: ruleId };
    // The overlay and the weights are set by hand only; under a rule they are the rule's.
    if (mode === 'manual' && overlay !== null && adverse !== null && severe !== null) {
      const next: { overlay?: number; adverseWeight?: number; severelyAdverseWeight?: number } = {};
      if (Math.abs(overlay - own.overlay) > 1e-9) next.overlay = overlay;
      if (Math.abs(adverse - own.adverseWeight) > 1e-9) next.adverseWeight = adverse;
      if (Math.abs(severe - own.severelyAdverseWeight) > 1e-9) next.severelyAdverseWeight = severe;
      if (Object.keys(next).length > 0) out.allowance = next;
    }
    return Object.keys(out).length > 0 ? out : null;
  }, [mode, saved, ruleId, policy.rule, overlay, adverse, severe, own.overlay, own.adverseWeight, own.severelyAdverseWeight]);
  const impact = useImpact(error ? null : patch);
  const pastDue = view.days30 + view.days60;
  const years = (quarters: number) => (quarters % 4 === 0 ? (quarters === 4 ? 'a year' : `${['two', 'three', 'four', 'five'][quarters / 4 - 2] ?? quarters / 4} years`) : `${quarters} quarters`);

  return (
    <DecisionPage
      topic={topic}
      topicLabel={TOPICS[topic]}
      impact={impact}
      dirty={patch !== null || error !== undefined}
      problem={error ?? null}
      applyLabel="Set the allowance"
      onApply={() => {
        if (patch) void submit(patch).then((result) => (result.ok ? setDraft(EMPTY) : undefined));
      }}
      onReset={() => setDraft(EMPTY)}
    >
      <Panel title="Credit quality">
        <Figures>
          <Figure label="Loans" value={formatMoney(view.loans)} />
          <Figure label="30 to 89 days past due" value={ofLoans(pastDue, view.loans)} />
          <Figure label="90 days or more past due, still accruing" value={ofLoans(view.days90, view.loans)} />
          <Figure label="Not accruing" value={ofLoans(view.nonaccrual, view.loans)} />
          <Figure label="Net charge-offs, month" value={`${formatMoney(view.chargedOff - view.recovered)} (${rate(view.chargeOffRate)} a year)`} />
          <Figure label="Expected of the paying loans as things stand, a year" value={rate(view.expectedRate)} />
          <Figure label="Over the cycle, for these loans" value={rate(view.overCycle)} />
        </Figures>
      </Panel>
      <Panel title="Allowance for credit losses">
        <div className={table.stack}>
          <Figures>
            <Figure label="At the start of the month" value={formatMoney(allowance.begin)} />
            <Figure label="Provision for loans" value={formatMoney(allowance.provision, { signed: true })} />
            <Figure label="Charged off" value={formatMoney(-allowance.chargedOff, { signed: true })} />
            <Figure label="Recovered" value={formatMoney(allowance.recovered, { signed: true })} />
            <Figure label="At the end of the month" value={ofLoans(allowance.end, view.loans)} />
            <Figure label="Reserve for unfunded commitments" value={formatMoney(view.unfunded.reserve)} />
            <Figure label="Commitments not yet drawn" value={view.unfunded.drawn === 0 ? formatMoney(view.unfunded.commitments) : `${formatMoney(view.unfunded.commitments)} (${formatMoney(Math.abs(view.unfunded.drawn))} ${view.unfunded.drawn > 0 ? 'drawn' : 'paid down'} in the month)`} />
          </Figures>
          <p className={table.muted}>
            The allowance is what the loans on the books are expected to lose over the rest of their lives. It is reckoned on an economic forecast for {years(limits.forecastQuarters)}, after which losses return over {years(limits.reversionQuarters)} to their run over the
            cycle. A loan is provided for in full the month it is made. The reserve for unfunded commitments is held against what borrowers have yet to draw on their lines, which they draw harder in a downturn, and on construction loans, which are lent in parts
            as the building goes up.
          </p>
          <ModeControl area="the allowance" value={mode} notes={modeNotes} onChange={(next) => setDraft((d) => ({ ...d, mode: next }))} onFocus={() => setTopic('mode')} />
          {mode === 'policy' ? (
            <div className={table.inlineField} onFocus={() => setTopic('allowanceRule')}>
              <Field label="Rule" hint={rule?.what ?? ''}>
                {(control) => <Select {...control} className={cx(table.select)} value={ruleId} onValueChange={(next) => setDraft((d) => ({ ...d, rule: next }))} options={policy.rules.map((entry) => ({ value: entry.id, label: entry.label }))} />}
              </Field>
            </div>
          ) : null}
          {mode !== 'manual' ? (
            <>
              <Figures>
                <Figure label="Overlay in force" value={formatPercent(mode === saved ? policy.inForce.overlay : 0, { kind: 'ratio', signed: true })} />
                <Figure label="Weight of the adverse scenario" value={share(rule?.adverseWeight ?? 0)} />
                <Figure label="Weight of the severely adverse scenario" value={share(rule?.severelyAdverseWeight ?? 0)} />
                <Figure label="The most the rule adds" value={formatPercent(rule?.mostOverlay ?? 0, { kind: 'ratio', signed: true })} />
              </Figures>
              <p className={table.muted}>{mode === 'delegated' ? (rule?.what ?? '') : 'What the rule adds moves with the share of the bank’s loans that are 30 days late or more. Your own overlay and weights are kept for the day you take the allowance back.'}</p>
            </>
          ) : null}
          {mode === 'manual' ? (
            <div className={table.fields}>
              <div onFocus={() => setTopic('allowanceOverlay')}>
                <Field label="Management overlay" hint="Added to what the model calls for, or taken from it." error={overlayError}>
                  {(control) => <TextField {...control} numeric suffix="%" inputMode="decimal" value={text.overlay} onChange={(e) => setDraft((d) => ({ ...d, overlay: e.target.value }))} />}
                </Field>
              </div>
              <div onFocus={() => setTopic('allowanceForecast')}>
                <Field label="Weight of the adverse scenario" hint="A recession of ordinary depth, starting now." error={adverseError}>
                  {(control) => <TextField {...control} numeric suffix="%" inputMode="decimal" value={text.adverse} onChange={(e) => setDraft((d) => ({ ...d, adverse: e.target.value }))} />}
                </Field>
              </div>
              <div onFocus={() => setTopic('allowanceForecast')}>
                <Field label="Weight of the severely adverse scenario" hint={consensus === null ? 'A severe recession, starting now.' : `A severe recession, starting now. The consensus forecast takes the rest: ${share(consensus)}.`} error={severeError}>
                  {(control) => <TextField {...control} numeric suffix="%" inputMode="decimal" value={text.severe} onChange={(e) => setDraft((d) => ({ ...d, severe: e.target.value }))} />}
                </Field>
              </div>
            </div>
          ) : null}
        </div>
      </Panel>
      <Drivers view={view} />
      <Panel title="By loan type" flush>
        {view.products.length === 0 ? (
          <p className={table.note}>The bank has made no loans yet.</p>
        ) : (
          <DataTable
            label="Credit quality by loan type"
            rows={view.products}
            columns={COLUMNS}
            rowId={(row) => row.id}
            defaultView={{ sort: [{ id: 'balance', desc: true }], hidden: HIDDEN, filter: '' }}
            filterPlaceholder="Filter loan types"
            exportName="credit-quality"
            emptyText="No loan type matches the filter."
            height={tableHeight(view.products.length, density)}
          />
        )}
      </Panel>
      <p className={table.muted}>
        A loan that falls behind pays nothing and earns nothing until it catches up, when it pays what it missed. One that does not catch up is charged off: a consumer loan at 120 days past due, a card at 180, a mortgage written down to what the home will bring at
        180, a business or property loan written down when it is 90 days late. What is recovered on loans charged off whole comes in over the two years after. A loan on real property stays in the loans, written down, until its foreclosure is done; the property the bank then holds, and the programs for borrowers who fall behind, are on Workouts and OREO.
      </p>
    </DecisionPage>
  );
}

export function CreditQualityScreen() {
  const view = useView((engine) => engine.creditQuality(), []);
  const decisions = useView((engine) => engine.decisions(), []);
  return view && decisions ? <Editor view={view} decisions={decisions} /> : null;
}
