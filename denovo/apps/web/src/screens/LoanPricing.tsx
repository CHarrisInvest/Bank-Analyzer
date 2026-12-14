import { TableScroll } from '../components/TableScroll';
import { loanProducts, type ControlMode } from '@denovo/config';
import type { DecisionPatch, DecisionsView, LendingProductView, LendingView, LoanTermView } from '@denovo/sim';
import { Checkbox, Field, Figure, Figures, Panel, Select, cx, formatMoney, formatPercent } from '@denovo/ui';
import { useMemo, useState } from 'react';
import { DecisionPage } from '../components/DecisionPage';
import { FundingBandFields, fundingSentence, readBand } from '../components/FundingBand';
import { ModeControl } from '../components/ModeControl';
import { NumberField, asPercent, readPercent } from '../components/NumberField';
import { PolicyPanel, RuleStatus } from '../components/PolicyPanel';
import { SetAll } from '../components/SetAll';
import { LOAN_FAMILY_NAMES } from '../labels';
import { useDecision, useDraft, useTopic, useWhoDecides, type ModePatch } from '../state/use-decision';
import { useView } from '../state/use-view';
import table from './decision-table.module.css';

const MODE_NOTES: Record<ControlMode, string> = {
  manual: 'You set pricing, standards, terms and tier limits for each loan type.',
  policy:
    'Pricing starts from the level you set for each loan type. The bank prices dearer when loans outgrow your band and cheaper when it has funding to spare, within the room you allow, and no cheaper than your floor on return. Standards start from the level you set and are tightened when lenders everywhere tighten or the bank’s own loans fall behind, as far as your risk appetite goes.',
  delegated:
    'The chief lending officer starts from market pricing and ordinary standards, on the standard terms. Pricing moves with the bank’s funding and is held to the bank’s floor on return; standards are tightened when lenders tighten or loans fall behind; the weakest credit tiers are given up while more loans are approved than the lenders can close.',
};

interface Draft {
  readonly mode: ControlMode | null;
  readonly pricing: Readonly<Record<string, number>>;
  readonly standards: Readonly<Record<string, number>>;
  readonly bandLow: string | null;
  readonly bandHigh: string | null;
  readonly down: number | null;
  readonly up: number | null;
  /** The policy's risk appetite by id, and its floor on a new loan's return as the field has it. */
  readonly appetite: string | null;
  readonly floor: string | null;
  /** The policy's cap on commercial real estate, as a multiple of the guidance, as the field has it in percent. */
  readonly cap: string | null;
  /** Loan types taken over, or handed back, by product id. */
  readonly byHand: Readonly<Record<string, boolean>>;
  /** The option chosen for a term of a loan type's term sheet: product id, then term id. */
  readonly terms: Readonly<Record<string, Readonly<Record<string, string>>>>;
}

/** What the growth gate holds automated lending to (10 §4.5): the cap on property lending, and the room the bank's own risk-based targets leave. */
function gateSentence(gate: DecisionsView['policies']['lending']['gate'], cap: number): string {
  const room = gate.capitalRoom ? Math.min(gate.capitalRoom.cet1, gate.capitalRoom.total) / 100 : null;
  const property = `Construction stands at ${formatPercent(gate.construction, { kind: 'ratio', decimals: 0 })} of the supervisors’ guidance and commercial real estate at ${formatPercent(gate.commercialRealEstate, { kind: 'ratio', decimals: 0 })}, against a cap of ${formatPercent(cap, { kind: 'ratio', decimals: 0 })}.`;
  return `${property} ${room === null ? 'Capital is measured at the first month end.' : room < 0 ? 'The bank stands under one of its risk-based capital targets: no new loan that weighs on them is made until it is back over them.' : `New loans may add ${formatMoney(room)} of assets at their usual weight before the bank’s risk-based targets bind.`}`;
}

const EMPTY: Draft = { mode: null, pricing: {}, standards: {}, bandLow: null, bandHigh: null, down: null, up: null, appetite: null, floor: null, cap: null, byHand: {}, terms: {} };
const KIND = new Map(loanProducts.map((p) => [p.id, p.credit.tiers]));
const ratio = (value: number) => formatPercent(value, { kind: 'ratio', decimals: 0 });
const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);
/** A difference between two rates in points: 0.01 as "1 point". */
const points = (value: number) => `${Number((value * 100).toFixed(2))} ${Math.abs(value - 0.01) < 1e-9 ? 'point' : 'points'}`;

/** True for an option that changes the loan itself: its schedule, its rate type, a floor or a penalty. */
const changesLoan = (option: LoanTermView['options'][number]) => (option.termScale ?? 1) !== 1 || (option.floatingShare ?? 0) > 0 || option.floorUnderStart !== undefined || (option.penalty ?? 0) > 0;

/** What an option of a term does, in a sentence: the mapping of the term to borrowers, approvals and losses. */
function optionEffect(option: LoanTermView['options'][number]): string {
  const by = (multiple: number) => ratio(Math.abs(multiple - 1));
  const parts = [
    option.demand !== 1 ? `${by(option.demand)} ${option.demand > 1 ? 'more' : 'fewer'} applicants` : null,
    option.approval !== 1 ? `${by(option.approval)} ${option.approval > 1 ? 'more' : 'fewer'} of them approved` : null,
    option.pd !== 1 ? `default ${by(option.pd)} ${option.pd > 1 ? 'likelier' : 'less likely'}` : null,
    option.lgd !== 1 ? `${by(option.lgd)} ${option.lgd > 1 ? 'more' : 'less'} lost on a default` : null,
  ].filter((part) => part !== null);
  // What the choice does to the loan itself, which is what interest-rate risk turns on.
  const scale = option.termScale ?? 1;
  const floating = option.floatingShare ?? 0;
  const written = [
    scale !== 1 ? `Payments are worked out over ${by(scale)} ${scale > 1 ? 'more' : 'fewer'} months, so the money ${scale > 1 ? 'stays lent, and its rate fixed, for longer' : 'comes back, to be lent again at the rates of the day, sooner'}.` : null,
    floating > 0 ? `${floating >= 1 ? 'Every loan is' : `${ratio(floating)} of what is lent is`} at a rate that follows the overnight market month by month: it starts below the fixed rate while short rates are below long ones, and earns more as rates rise and less as they fall.` : null,
    option.floorUnderStart !== undefined ? `The rate never falls ${option.floorUnderStart > 0 ? `more than ${points(option.floorUnderStart)} below` : 'below'} the rate the loan is approved at, which keeps its income up when rates fall.` : null,
    (option.penalty ?? 0) > 0 ? 'Borrowers who repay early pay for it, so fewer refinance when rates fall, and those who do leave a fee.' : null,
  ].filter((part) => part !== null);
  if (parts.length === 0 && written.length === 0) return 'The ordinary term, which other lenders’ losses are reckoned on.';
  const text = parts.join(', ');
  return [...written, text === '' ? null : `${text.charAt(0).toUpperCase()}${text.slice(1)}, against the ordinary term.`].filter((part) => part !== null).join(' ');
}

/** The term sheet, last month's funnel by tier, and what a new loan is expected to return, for one loan type. */
function ProductDetail({ view, product, chosen, locked, onTerm, onFocus }: { readonly view: LendingView; readonly product: LendingProductView; readonly chosen: Readonly<Record<string, string>>; /** True where a department head lends on the standard terms. */ readonly locked: boolean; readonly onTerm: (term: string, option: string) => void; readonly onFocus: (term: LoanTermView) => void }) {
  const kind = KIND.get(product.id) ?? 'consumer';
  const r = product.returns;
  const capacity = view.capacity.find((entry) => entry.family === product.family);
  const years = (value: number) => `${value.toFixed(1)} years`;
  return (
    <>
      <Panel title={`${product.name}: term sheet`}>
        <div className={table.stack}>
          <div className={table.fields}>
            {product.terms.map((term) => {
              const value = locked ? term.standard : (chosen[term.id] ?? term.chosen);
              const option = term.options.find((entry) => entry.id === value);
              return (
                <div key={term.id} onFocus={() => onFocus(term)}>
                  <Field label={term.label} hint={term.what}>
                    {(control) => <Select {...control} className={cx(table.select)} disabled={locked} value={value} onValueChange={(next) => onTerm(term.id, next)} options={term.options.map((entry) => ({ value: entry.id, label: entry.label }))} />}
                  </Field>
                  {option ? <p className={table.under}>{optionEffect(option)}</p> : null}
                </div>
              );
            })}
          </div>
          <p className={table.muted}>
            {locked ? 'The chief lending officer lends on the standard terms. Price this loan type by hand to set its terms yourself. ' : ''}A term applies to loans approved from the coming month. Loans already made, and those approved and waiting to close, keep the terms
            they were approved on.
          </p>
        </div>
      </Panel>
      <Panel title={`${product.name}: last month by credit tier`} flush>
        <TableScroll label="Credit tiers">
          <table className={table.table}>
            <thead>
              <tr>
                <th scope="col">Tier</th>
                <th scope="col" className={table.num}>
                  Applied
                </th>
                <th scope="col" className={table.num}>
                  Approved
                </th>
                <th scope="col" className={table.num}>
                  Took the loan
                </th>
                <th scope="col" className={table.num}>
                  Approved today
                </th>
                <th scope="col" className={table.num}>
                  Tier limit
                </th>
              </tr>
            </thead>
            <tbody>
              {view.tiers.map((tier, i) => (
                <tr key={tier.label}>
                  <th scope="row">
                    {tier.label} <span className={table.muted}>{tier[kind]}</span>
                  </th>
                  <td className={table.num}>{formatMoney(product.applications[i] ?? 0)}</td>
                  <td className={table.num}>{formatMoney(product.approved[i] ?? 0)}</td>
                  <td className={table.num}>{formatMoney(product.booked[i] ?? 0)}</td>
                  <td className={table.num}>{ratio(product.approvalRates[i] ?? 0)}</td>
                  <td className={table.num}>{ratio(product.tierLimits[i] ?? 1)}</td>
                </tr>
              ))}
              <tr>
                <th scope="row">All tiers</th>
                <td className={table.num}>{formatMoney(sum(product.applications))}</td>
                <td className={table.num}>{formatMoney(sum(product.approved))}</td>
                <td className={table.num}>{formatMoney(sum(product.booked))}</td>
                <td />
                <td />
              </tr>
            </tbody>
          </table>
        </TableScroll>
        <p className={table.note}>
          Approved today is the share of a tier’s applicants that the standards and terms in force approve, as lenders everywhere have tightened or eased. Tier limits are set on Tier allocation.
          {capacity && capacity.perMonth > 0
            ? ` The bank’s lenders can close ${formatMoney(capacity.perMonth)} of ${LOAN_FAMILY_NAMES[product.family].toLowerCase()} a month and closed ${formatMoney(capacity.closed)} last month (${ratio(capacity.closed / capacity.perMonth)}); what is waiting on them is on Pipeline.`
            : ''}
        </p>
      </Panel>
      {r ? (
        <Panel title={`${product.name}: what a loan made today is expected to return`}>
          <div className={table.stack}>
            <Figures>
              <Figure label="Rate, across the tiers as the bank books them" value={formatPercent(r.rate)} />
              <Figure label="Fees, spread over the loan’s life" value={formatPercent(r.fee, { signed: true })} />
              <Figure label="Expected losses, a year" value={formatPercent(-r.loss, { signed: true })} />
              <Figure label="Cost of the money lent" value={formatPercent(-r.funding, { signed: true })} />
              <Figure label="Servicing" value={formatPercent(-r.servicing, { signed: true })} />
              <Figure label="Margin after losses and costs" value={formatPercent(r.margin, { signed: true })} />
              <Figure label="Capital held against a dollar lent" value={formatPercent(r.capital, { kind: 'ratio' })} />
              <Figure label="Return on that capital, a year, before tax" value={formatPercent(r.returnOnCapital, { kind: 'ratio', signed: true })} />
              <Figure label="Expected to be lost over the loan’s life" value={formatPercent(r.lifetimeLoss)} />
              <Figure label="Average life" value={years(r.lifeYears)} />
            </Figures>
            <p className={table.muted}>
              Reckoned on the pricing, standards, terms and tier limits in force, in the economy as it is forecast. The cost of the money is the Treasury yield for as long as the loan’s rate is fixed, not what the bank pays its own depositors. The effect of a change you
              have not yet applied is in the projection beside this page.
            </p>
          </div>
        </Panel>
      ) : null}
    </>
  );
}

function Editor({ view, lending }: { readonly view: DecisionsView; readonly lending: LendingView | null }) {
  const [draft, setDraft, reset] = useDraft(EMPTY);
  const [guide, setTopic] = useTopic('loanPricingLevel', 'Loan pricing');
  const [chosen, setChosen] = useState<string | null>(null);
  const who = useWhoDecides('loanPricing', view.modes, draft.mode);
  const { mode, saved } = who;
  const products = view.loans.filter((p) => p.offered);
  const pricingOptions = view.pricingLevels.map((l) => ({ value: String(l.level), label: l.name }));
  const standardsOptions = view.standardsLevels.map((l) => ({ value: String(l.level), label: l.name }));
  const moveOptions = view.pricingLevels.slice(0, -1).map((_, i) => ({ value: String(i), label: i === 0 ? 'None' : i === 1 ? '1 level' : `${i} levels` }));
  const levelName = (level: number) => view.pricingLevels.find((l) => l.level === level)?.name ?? '';
  const band = readBand(view, { low: draft.bandLow, high: draft.bandHigh });
  const bandError = mode === 'policy' ? band.error : undefined;
  const levelOfStandards = (level: number) => view.standardsLevels.find((l) => l.level === level)?.name ?? '';
  const down = draft.down ?? view.funding.loanPricingMoves.down;
  const up = draft.up ?? view.funding.loanPricingMoves.up;
  const lendingPolicy = view.policies.lending;
  const appetiteId = draft.appetite ?? lendingPolicy.appetite;
  const appetite = lendingPolicy.appetites.find((entry) => entry.id === (mode === 'policy' ? appetiteId : lendingPolicy.house.appetite));
  const floorText = draft.floor ?? asPercent(lendingPolicy.returnFloor);
  const floor = readPercent(floorText);
  const floorError = mode === 'policy' && (floor === null || floor < 0 || floor > lendingPolicy.highestReturnFloor + 1e-9) ? `Enter a return from 0% to ${asPercent(lendingPolicy.highestReturnFloor)}%. 0% asks no floor.` : undefined;
  const capText = draft.cap ?? asPercent(lendingPolicy.concentrationCap);
  const cap = readPercent(capText, { min: lendingPolicy.concentrationCapRange.lowest * 100, max: lendingPolicy.concentrationCapRange.highest * 100 });
  const capError = mode === 'policy' && cap === null ? `Enter a cap from ${asPercent(lendingPolicy.concentrationCapRange.lowest)}% to ${asPercent(lendingPolicy.concentrationCapRange.highest)}% of the guidance.` : undefined;
  // Setting the area's mode hands every loan type back to it, so loan types are taken over only once the mode is in force.
  const canTakeOver = mode !== 'manual' && who.inForce;
  const byHand = (p: DecisionsView['loans'][number]): boolean => mode === 'manual' || (canTakeOver && (draft.byHand[p.id] ?? p.takenOver));
  // The level the player sets is the one in force by hand, and where a policy starts from; a department head starts from the market.
  const setsLevel = (p: DecisionsView['loans'][number]): boolean => mode === 'policy' || byHand(p);
  const taken = canTakeOver ? Object.fromEntries(products.filter((p) => draft.byHand[p.id] !== undefined && draft.byHand[p.id] !== p.takenOver).map((p) => [p.id, draft.byHand[p.id] as boolean])) : {};

  // A loan type taken into the player's own hands starts from what is in force for it, not from where the policy began (26 §1: no reset).
  const fresh = (p: DecisionsView['loans'][number]): boolean => saved !== 'manual' && !p.takenOver && byHand(p);
  const ownPricing = (p: DecisionsView['loans'][number]): number => (fresh(p) ? p.decidedLevel : p.pricingLevel);
  const ownStandards = (p: DecisionsView['loans'][number]): number => (fresh(p) ? p.decidedStandards : p.standardsLevel);

  const funnel = new Map((lending?.products ?? []).map((p) => [p.id, p]));
  const loanOf = new Map(view.loans.map((p) => [p.id, p]));
  /** The option of a term that stands if nothing is chosen here: the standard one where the loan type is coming back from a department head, which lends on it. */
  const termBase = (id: string, term: LoanTermView): string => {
    const p = loanOf.get(id);
    return p && saved === 'delegated' && fresh(p) ? term.standard : term.chosen;
  };
  // The loan type whose term sheet is open: the one last chosen while the bank still offers it, otherwise the one most is owed on.
  const detailOf = products.find((p) => p.id === chosen) ?? products.reduce<DecisionsView['loans'][number] | undefined>((best, p) => (best && best.balance >= p.balance ? best : p), undefined);
  const detail = detailOf ? funnel.get(detailOf.id) : undefined;
  /** Terms chosen that differ from those in force, by product. */
  const terms = Object.fromEntries(
    Object.entries(draft.terms)
      .map(([id, options]) => [id, Object.fromEntries(Object.entries(options).filter(([term, option]) => {
        const entry = funnel.get(id)?.terms.find((held) => held.id === term);
        return entry !== undefined && termBase(id, entry) !== option;
      }))] as const)
      .filter(([id, options]) => funnel.get(id)?.offered === true && Object.keys(options).length > 0),
  );

  const patch = useMemo<DecisionPatch | null>(() => {
    const pricing = Object.fromEntries(products.filter((p) => setsLevel(p) && draft.pricing[p.id] !== undefined && draft.pricing[p.id] !== ownPricing(p)).map((p) => [p.id, draft.pricing[p.id] as number]));
    const standards = Object.fromEntries(products.filter((p) => draft.standards[p.id] !== undefined && draft.standards[p.id] !== ownStandards(p)).map((p) => [p.id, draft.standards[p.id] as number]));
    const moves = { ...(down !== view.funding.loanPricingMoves.down ? { down } : {}), ...(up !== view.funding.loanPricingMoves.up ? { up } : {}) };
    const next: ModePatch & { lendingPolicy?: { appetite?: string; returnFloor?: number; concentrationCap?: number }; loanPricingLevel?: Record<string, number>; loanStandardsLevel?: Record<string, number>; fundingBand?: { low?: number; high?: number }; loanPricingMoves?: { down?: number; up?: number }; takeOver?: { loans: Record<string, boolean> }; loanTerms?: Record<string, Record<string, string>> } = { ...who.patch };
    if (Object.keys(pricing).length > 0) next.loanPricingLevel = pricing;
    if (Object.keys(standards).length > 0) next.loanStandardsLevel = standards;
    if (mode === 'policy' && band.patch) next.fundingBand = band.patch;
    if (mode === 'policy' && Object.keys(moves).length > 0) next.loanPricingMoves = moves;
    if (mode === 'policy') {
      const changed = { ...(appetiteId !== lendingPolicy.appetite ? { appetite: appetiteId } : {}), ...(floor !== null && Math.abs(floor - lendingPolicy.returnFloor) > 1e-9 ? { returnFloor: floor } : {}), ...(cap !== null && Math.abs(cap - lendingPolicy.concentrationCap) > 1e-9 ? { concentrationCap: cap } : {}) };
      if (Object.keys(changed).length > 0) next.lendingPolicy = changed;
    }
    if (Object.keys(taken).length > 0) next.takeOver = { loans: taken };
    if (Object.keys(terms).length > 0) next.loanTerms = terms;
    return Object.keys(next).length > 0 ? next : null;
    // The draft's parsed values are captured by these keys.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, mode, products, saved, JSON.stringify(band.patch), JSON.stringify(taken), JSON.stringify(terms), down, up, appetiteId, floor, cap]);
  const problem = bandError ?? floorError ?? capError;
  const decision = useDecision(patch, reset, { problem });
  const setAll = (key: 'pricing' | 'standards', level: number) => setDraft((d) => ({ ...d, [key]: Object.fromEntries(products.map((p) => [p.id, level])) }));
  const steering = mode === 'policy' ? view.funding.band : view.funding.house.band;
  const posture = who.inForce ? view.funding.loanPosture : 0;
  /** The level the coming month prices at, as far as this screen can tell before the draft is applied. */
  const pricedAt = (p: DecisionsView['loans'][number]): number => {
    if (byHand(p)) return draft.pricing[p.id] ?? ownPricing(p);
    // In the mode in force the view has the coming month's level; a new starting level moves it by as much.
    if (who.inForce) return Math.min(view.pricingLevels.length, Math.max(1, p.decidedLevel + (mode === 'policy' ? (draft.pricing[p.id] ?? p.pricingLevel) - p.pricingLevel : 0)));
    return mode === 'policy' ? (draft.pricing[p.id] ?? p.pricingLevel) : p.decidedLevel;
  };

  return (
    <DecisionPage {...guide} {...decision} applyLabel="Set pricing and standards">
      <ModeControl saved={who.saved} area="loan pricing" value={mode} notes={MODE_NOTES} onChange={(next) => setDraft((d) => ({ ...d, mode: next, byHand: {} }))} onFocus={() => setTopic('mode', 'Who decides loan pricing')} />

      <PolicyPanel who={who}>
        <div className={table.stack}>
          <FundingBandFields
            lowText={band.lowText}
            highText={band.highText}
            error={bandError}
            onChange={(end, text) => setDraft((d) => (end === 'low' ? { ...d, bandLow: text } : { ...d, bandHigh: text }))}
            onFocus={() => setTopic('fundingBand', 'Share of funding lent')}
          />
          <div className={table.fields} onFocus={() => setTopic('loanPricingMoves', 'Room to move pricing')}>
            <Field label="May price cheaper by" hint="Levels below the one you set, when the bank has funding to spare.">
              {(control) => <Select {...control} className={cx(table.select)} value={String(down)} onValueChange={(v) => setDraft((d) => ({ ...d, down: Number(v) }))} options={moveOptions} />}
            </Field>
            <Field label="May price dearer by" hint="Levels above the one you set, when loans outgrow the band or a loan returns less than your floor.">
              {(control) => <Select {...control} className={cx(table.select)} value={String(up)} onValueChange={(v) => setDraft((d) => ({ ...d, up: Number(v) }))} options={moveOptions} />}
            </Field>
          </div>
          <div className={table.fields}>
            <div onFocus={() => setTopic('riskAppetite', 'Risk appetite')}>
              <Field label="Risk appetite" hint={appetite?.what ?? ''}>
                {(control) => <Select {...control} className={cx(table.select)} value={appetiteId} onValueChange={(v) => setDraft((d) => ({ ...d, appetite: v }))} options={lendingPolicy.appetites.map((entry) => ({ value: entry.id, label: entry.label }))} />}
              </Field>
            </div>
            <div onFocus={() => setTopic('returnFloor', 'Floor on a new loan’s return')}>
              <NumberField
                label="Floor on return"
                hint="The least a new loan must earn a year on the capital held against it, before tax. Each quarter a loan type that earns less is priced a level dearer. 0% asks no floor."
                error={floorError}
                suffix="%"
                value={floorText}
                onChange={(floor) => setDraft((d) => ({ ...d, floor }))}
              />
            </div>
          </div>
          <div className={table.fields} onFocus={() => setTopic('concentrationCap', 'Cap on commercial real estate')}>
            <NumberField
              label="Cap on commercial real estate, of the guidance"
              hint="New construction and commercial property loans stop once the bank reaches this share of the supervisors’ guidance on its total capital. 100% is the guidance itself."
              error={capError}
              suffix="%"
              value={capText}
              onChange={(text) => setDraft((d) => ({ ...d, cap: text }))}
            />
          </div>
        </div>
      </PolicyPanel>
      {mode !== 'manual' ? (
        <RuleStatus>
          {fundingSentence(view, steering)} {Math.abs(posture) < 0.005 ? 'Pricing is where it starts from.' : posture > 0 ? 'For that, the coming month prices loans dearer than where it starts from.' : 'For that, the coming month prices loans cheaper than where it starts from.'}
          {mode === 'delegated' ? ` The chief lending officer has a ${(appetite?.label ?? '').toLowerCase()} risk appetite and asks ${formatPercent(lendingPolicy.house.returnFloor, { kind: 'ratio', decimals: 0 })} a year on the capital behind a new loan.` : ''} {gateSentence(lendingPolicy.gate, mode === 'policy' ? (cap ?? lendingPolicy.concentrationCap) : lendingPolicy.house.concentrationCap)}
        </RuleStatus>
      ) : null}

      <Panel
        title="Loan types"
        flush
        actions={
          products.length > 1 ? (
            <div className={table.bulk}>
              {mode !== 'delegated' ? (
                <SetAll label="Set pricing for every loan type" placeholder={mode === 'policy' ? 'Set all starting levels' : 'Set all pricing'} options={pricingOptions} onSet={(v) => setAll('pricing', Number(v))} />
              ) : null}
              {mode !== 'delegated' ? (
                <SetAll label="Set standards for every loan type" placeholder={mode === 'policy' ? 'Set all starting standards' : 'Set all standards'} options={standardsOptions} onSet={(v) => setAll('standards', Number(v))} />
              ) : null}
            </div>
          ) : undefined
        }
      >
        <TableScroll label="Loan pricing">
          <table className={cx(table.table, table.wrapHead)}>
            <thead>
              <tr>
                <th scope="col">Loan type</th>
                <th scope="col" className={table.num}>
                  Market rate
                </th>
                <th scope="col">{mode === 'policy' ? 'Pricing starts from' : 'Pricing'}</th>
                <th scope="col" className={table.num}>
                  Your quote
                </th>
                <th scope="col">{mode === 'policy' ? 'Standards start from' : 'Credit standards'}</th>
                <th scope="col" className={table.num}>
                  Lifetime loss
                </th>
                <th scope="col" className={table.num}>
                  Return on capital
                </th>
                {canTakeOver ? <th scope="col">By hand</th> : null}
              </tr>
            </thead>
            <tbody>
              {products.map((p) => {
                const pricing = draft.pricing[p.id] ?? ownPricing(p);
                const standards = draft.standards[p.id] ?? ownStandards(p);
                const at = pricedAt(p);
                const returns = funnel.get(p.id)?.returns;
                return (
                  <tr key={p.id}>
                    <th scope="row" className={table.wrap}>
                      {p.name}
                    </th>
                    <td className={table.num}>{formatPercent(p.marketRate)}</td>
                    <td onFocus={() => setTopic('loanPricingLevel', `${p.name}: pricing`)}>
                      <div className={mode === 'manual' ? undefined : table.stacked}>
                        {setsLevel(p) ? (
                          <Select className={cx(table.select)} aria-label={`${p.name} pricing`} value={String(pricing)} onValueChange={(v) => setDraft((d) => ({ ...d, pricing: { ...d.pricing, [p.id]: Number(v) } }))} options={pricingOptions} />
                        ) : (
                          levelName(at)
                        )}
                        {/* What the starting level comes to once the bank's funding has moved it. */}
                        {mode !== 'manual' && !byHand(p) ? <span className={table.under}>{mode === 'policy' ? `Priced at ${levelName(at)}` : 'Set by the chief lending officer'}</span> : null}
                      </div>
                    </td>
                    <td className={table.num}>{formatPercent(p.quotedRateByLevel[at - 1] ?? p.quotedRate)}</td>
                    <td onFocus={() => setTopic('loanStandardsLevel', `${p.name}: credit standards`)}>
                      <div className={mode === 'manual' ? undefined : table.stacked}>
                        {setsLevel(p) ? (
                          <Select
                            className={cx(table.select)}
                            aria-label={`${p.name} credit standards`}
                            value={String(standards)}
                            onValueChange={(v) => setDraft((d) => ({ ...d, standards: { ...d.standards, [p.id]: Number(v) } }))}
                            options={standardsOptions}
                          />
                        ) : (
                          levelOfStandards(p.decidedStandards)
                        )}
                        {/* Where lenders' tightening or the bank's late loans have tightened the level in force. */}
                        {mode !== 'manual' && !byHand(p) && who.inForce ? (
                          <span className={table.under}>{mode === 'delegated' ? 'Set by the chief lending officer' : p.decidedStandards !== standards ? `Tightened to ${levelOfStandards(Math.min(view.standardsLevels.length, p.decidedStandards + (standards - p.standardsLevel)))}` : 'In force as set'}</span>
                        ) : null}
                      </div>
                    </td>
                    <td className={table.num}>{returns ? formatPercent(returns.lifetimeLoss) : ''}</td>
                    <td className={table.num}>{returns ? formatPercent(returns.returnOnCapital, { kind: 'ratio', signed: true }) : ''}</td>
                    {canTakeOver ? (
                      <td onFocus={() => setTopic('takeOver', `${p.name}: priced by hand`)}>
                        <Checkbox checked={draft.byHand[p.id] ?? p.takenOver} onCheckedChange={(checked) => setDraft((d) => ({ ...d, byHand: { ...d.byHand, [p.id]: checked } }))} label={<span className="sr-only">{`Price ${p.name} by hand`}</span>} />
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableScroll>
      </Panel>
      {mode !== 'manual' && !who.inForce ? <p className={table.muted}>Once this mode is in force you can price single loan types by hand from here.</p> : null}
      <p className={table.muted}>
        Market rate and your quote are for a borrower of middling credit. Stronger borrowers are quoted less and weaker ones more. Lifetime loss is what a loan made today is expected to lose of what is lent, and return on capital what it earns a year after losses and
        costs on the capital held against it, both on the settings in force.
      </p>
      {lending && detailOf && detail ? (
        <>
          {products.length > 1 ? (
            <Panel title="Term sheet, borrowers by tier and expected return">
              <div className={table.inlineField}>
                <Field label="Loan type" hint="The loan type set out below.">
                  {(control) => <Select {...control} value={detailOf.id} onValueChange={setChosen} options={products.map((p) => ({ value: p.id, label: p.name }))} />}
                </Field>
              </div>
            </Panel>
          ) : null}
          <ProductDetail
            view={lending}
            product={detail}
            locked={mode === 'delegated' && !byHand(detailOf)}
            chosen={Object.fromEntries(detail.terms.map((term) => [term.id, draft.terms[detail.id]?.[term.id] ?? termBase(detail.id, term)]))}
            onTerm={(term, option) => setDraft((d) => ({ ...d, terms: { ...d.terms, [detail.id]: { ...d.terms[detail.id], [term]: option } } }))}
            onFocus={(term) => setTopic(term.options.some(changesLoan) ? 'loanStructure' : 'loanTerms', `${detail.name}: ${term.label.toLowerCase()}`)}
          />
        </>
      ) : null}
    </DecisionPage>
  );
}

export function LoanPricingScreen() {
  const view = useView((engine) => engine.decisions(), []);
  const lending = useView((engine) => engine.lending(), []);
  return view ? <Editor view={view} lending={lending} /> : null;
}
