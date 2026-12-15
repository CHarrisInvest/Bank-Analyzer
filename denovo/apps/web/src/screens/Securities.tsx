import { INVEST_METHODS, investmentConfig, playerDefaults, type ControlMode, type InvestMethod, type SecuritySector } from '@denovo/config';
import type { DecisionPatch, DecisionsView, SecuritiesView, SecurityLotView } from '@denovo/sim';
import { Button, Checkbox, ColumnChart, DataTable, Field, Figure, Figures, Panel, Select, TextField, cx, formatMoney, formatMoneyFull, formatPercent, tableHeight, useUi, type DataColumn } from '@denovo/ui';
import { useMemo } from 'react';
import { DecisionPage } from '../components/DecisionPage';
import { ModeControl } from '../components/ModeControl';
import { NumberField, asPercent, readPercent } from '../components/NumberField';
import { PolicyPanel, RuleStatus } from '../components/PolicyPanel';
import { SetAll } from '../components/SetAll';
import { gainOrLoss, monthNameAt, monthShortAt, rate, readWhole, share, termText } from '../figures';
import { INVEST_METHOD_NAMES, SECURITY_SECTOR_NAMES } from '../labels';
import { nameOf } from '../names';
import { useGame } from '../state/game';
import { useDecision, useDraft, useTopics, useWhoDecides, type ModePatch } from '../state/use-decision';
import { useView } from '../state/use-view';
import table from './decision-table.module.css';
import { NOTED } from '../components/noted';

const TOPICS = {
  mode: 'Who decides investments',
  targetCashShareOfAssets: 'Cash kept',
  securityClass: 'What the rule buys',
  investMethod: 'How maturities are chosen',
  securitiesSize: 'The most held in securities',
  heldToMaturityShare: 'Share held to maturity',
  investmentLimits: 'The investment policy',
} as const;

const house = playerDefaults.securitiesPolicy;
const HOUSE_LIMITS = investmentConfig.limits;
const DESIGNATION_NAMES = { afs: 'Available for sale', htm: 'Held to maturity' } as const;
const TAX_NAMES: Record<string, string> = { taxable: 'Taxable', exemptQualified: 'Exempt from federal tax, bank-qualified', exempt: 'Exempt from federal tax' };
const years = (value: number) => `${value.toFixed(1)} years`;

interface Draft {
  readonly mode: ControlMode | null;
  readonly target: string | null;
  /** The classes the rule buys, each with its share as typed; null while the rule's own stand. */
  readonly mix: Readonly<Record<string, string>> | null;
  readonly method: InvestMethod | null;
  readonly maturity: string | null;
  readonly step: string | null;
  readonly duration: string | null;
  readonly size: string | null;
  readonly held: string | null;
  /** The investment policy: the longest duration, the most in a sector by its id, and the classes allowed, by id. */
  readonly longest: string | null;
  readonly sectors: Readonly<Record<string, string>>;
  readonly allowed: Readonly<Record<string, boolean>>;
}

const EMPTY: Draft = { mode: null, target: null, mix: null, method: null, maturity: null, step: null, duration: null, size: null, held: null, longest: null, sectors: {}, allowed: {} };

const money = (value: unknown) => formatMoney(value as number);

function lotColumns(now: Parameters<typeof monthShortAt>[0]): readonly DataColumn<SecurityLotView>[] {
  return [
    { id: 'security', header: 'Security', value: (row) => nameOf(row.classId), width: 250, hideable: false },
    { id: 'designation', header: 'Held as', value: (row) => DESIGNATION_NAMES[row.designation], width: 150 },
    { id: 'due', header: 'Comes due', kind: 'number', value: (row) => row.dueMonth, format: (v) => monthShortAt(now, v as number), width: 110, description: 'The month it repays; for a pool, the month of its last payment.' },
    { id: 'par', header: 'Par', kind: 'number', value: (row) => row.par, format: money, width: 104, total: 'sum' },
    { id: 'coupon', header: 'Pays', kind: 'number', value: (row) => row.coupon, format: (v) => rate(v as number), width: 88, description: 'The average coupon of what is held in it.' },
    { id: 'yield', header: 'A new one yields', kind: 'number', value: (row) => row.marketYield, format: (v) => rate(v as number), width: 144 },
    { id: 'value', header: 'Market value', kind: 'number', value: (row) => row.marketValue, format: money, width: 120, total: 'sum' },
    { id: 'unrealized', header: 'Against what it is carried at', kind: 'number', value: (row) => row.unrealized, format: (v) => formatMoney(v as number, { signed: true }), width: 210, total: 'sum', tone: (v) => ((v as number) < -0.5 ? 'caution' : undefined) },
    { id: 'duration', header: 'Duration, years', kind: 'number', value: (row) => row.durationYears, format: (v) => (v as number).toFixed(1), width: 132, description: 'The share of its value it loses for each point yields rise, in hundredths: a duration of 4 loses about 4%.' },
    { id: 'convexity', header: 'Convexity', kind: 'number', value: (row) => row.convexity, format: (v) => (v as number).toFixed(1), width: 104, description: 'Below zero, a holding gains less when yields fall than it loses when they rise: a pool of mortgages, whose borrowers repay early when rates fall.' },
    { id: 'prepaying', header: 'Repaying early, a year', kind: 'number', value: (row) => row.prepaymentCpr, format: (v) => (v === null ? '' : share(v as number)), width: 176, description: 'For a pool: the share that would repay ahead of schedule in a year at today’s rates.' },
  ];
}

function Editor({ view, decisions }: { readonly view: SecuritiesView; readonly decisions: DecisionsView }) {
  const { density } = useUi();
  const shell = useGame((s) => s.shell);
  const [draft, setDraft, reset] = useDraft(EMPTY);
  const [guide, setTopic] = useTopics(TOPICS, 'targetCashShareOfAssets');
  const policy = decisions.securitiesPolicy;
  const who = useWhoDecides('securities', decisions.modes, draft.mode);
  const { mode } = who;
  const classOf = new Map(view.classes.map((c) => [c.id, c]));
  const allowedNow = (id: string) => draft.allowed[id] ?? classOf.get(id)?.allowed ?? false;

  // The rule.
  const targetText = draft.target ?? (policy.targetCashShareOfAssets * 100).toFixed(1);
  const target = readPercent(targetText, { min: 0, max: 100 });
  const mixText: Readonly<Record<string, string>> = draft.mix ?? Object.fromEntries(policy.mix.map((entry) => [entry.classId, asPercent(entry.share)]));
  const bought = Object.keys(mixText);
  const shares = bought.map((id) => readPercent(mixText[id] ?? '', { min: 0, max: 100 }));
  const total = shares.reduce<number>((sum, value) => sum + (value ?? 0), 0);
  const method = draft.method ?? policy.method;
  const maturityText = draft.maturity ?? String(policy.maturityMonths);
  const maturity = readWhole(maturityText);
  const stepText = draft.step ?? String(policy.ladderStepMonths);
  const step = readWhole(stepText);
  const durationText = draft.duration ?? String(policy.durationYears);
  const duration = Number(durationText);
  const sizeText = draft.size ?? asPercent(policy.targetShareOfAssets);
  const size = readPercent(sizeText, { min: 0, max: 100 });
  const heldText = draft.held ?? asPercent(policy.heldToMaturityShare);
  const held = readPercent(heldText, { min: 0, max: 100 });
  // The maturity is one that a bullet the rule buys comes in; a pool comes at its own term.
  const bullets = bought.filter((id, at) => (shares[at] ?? 0) > 0 && classOf.get(id)?.pool === false).map((id) => classOf.get(id) as SecuritiesView['classes'][number]);
  const shortest = bullets.length > 0 ? Math.min(...bullets.map((c) => c.minMaturityMonths)) : 0;
  const longestBullet = bullets.length > 0 ? Math.max(...bullets.map((c) => c.maxMaturityMonths)) : 0;

  const inPolicy = mode === 'policy';
  const targetError = inPolicy && target === null ? 'Enter a share from 0% to 100%.' : undefined;
  const mixError = !inPolicy ? undefined : shares.some((value) => value === null) ? 'Enter each share from 0% to 100%.' : Math.abs(total - 1) > 1e-6 ? `The shares add to ${formatPercent(total, { kind: 'ratio', decimals: 1 })}: they must add to 100%.` : undefined;
  const maturityError = inPolicy && bullets.length > 0 && (maturity === null || maturity < shortest || maturity > longestBullet) ? `What the rule buys comes with ${shortest} to ${longestBullet} months to maturity.` : undefined;
  const stepError = inPolicy && method === 'ladder' && (step === null || step < 1 || step > 120) ? 'Enter the months between rungs, from 1 to 120.' : undefined;
  const durationError = inPolicy && method === 'duration' && (durationText.trim() === '' || !Number.isFinite(duration) || duration < 0 || duration > 30) ? 'Enter a duration from 0 to 30 years.' : undefined;
  const sizeError = inPolicy && size === null ? 'Enter a share from 0% to 100%.' : undefined;
  const heldError = inPolicy && held === null ? 'Enter a share from 0% to 100%.' : undefined;

  // The investment policy.
  const durationLimit = view.policy.limits.find((limit) => limit.id === 'duration');
  const longestText = draft.longest ?? String(durationLimit?.limit ?? 0);
  const longest = Number(longestText);
  const longestError = durationLimit && (longestText.trim() === '' || !Number.isFinite(longest) || longest < durationLimit.lowest || longest > durationLimit.highest) ? `Enter from ${durationLimit.lowest} to ${durationLimit.highest} years.` : undefined;
  const sectorLimits = view.policy.limits.filter((limit) => limit.id.startsWith('sector.')).map((limit) => ({ ...limit, sector: limit.id.slice('sector.'.length) as SecuritySector }));
  const sectorText = (limit: (typeof sectorLimits)[number]) => draft.sectors[limit.sector] ?? asPercent(limit.limit);
  const sectorError = sectorLimits.some((limit) => readPercent(sectorText(limit), { min: limit.lowest * 100, max: limit.highest * 100 }) === null) ? 'Enter the most of the portfolio a sector may be, from 0% to 100%.' : undefined;

  const problem = targetError ?? mixError ?? maturityError ?? stepError ?? durationError ?? sizeError ?? heldError ?? longestError ?? sectorError ?? null;

  const patch = useMemo<DecisionPatch | null>(() => {
    const next: ModePatch & { securitiesPolicy?: Record<string, unknown>; investmentLimits?: { durationYears?: number; sectors?: Record<string, number>; allowed?: Record<string, boolean> } } = { ...who.patch };
    if (mode === 'policy') {
      const p: Record<string, unknown> = {};
      if (target !== null && Math.abs(target - policy.targetCashShareOfAssets) > 1e-9) p.targetCashShareOfAssets = target;
      const mixChanged = draft.mix !== null && (bought.length !== policy.mix.length || bought.some((id, at) => Math.abs((shares[at] ?? 0) - (policy.mix.find((entry) => entry.classId === id)?.share ?? 0)) > 1e-9));
      if (mixChanged && !mixError) p.mix = Object.fromEntries(bought.flatMap((id, at) => ((shares[at] ?? 0) > 0 ? [[id, shares[at] as number]] : [])));
      if (method !== policy.method) p.method = method;
      // A change of what is bought carries the maturity with it, so the pair is always checked together.
      if (maturity !== null && (maturity !== policy.maturityMonths || p.mix !== undefined)) p.maturityMonths = maturity;
      if (method === 'ladder' && step !== null && step !== policy.ladderStepMonths) p.ladderStepMonths = step;
      if (method === 'duration' && Number.isFinite(duration) && Math.abs(duration - policy.durationYears) > 1e-9) p.durationYears = duration;
      if (size !== null && Math.abs(size - policy.targetShareOfAssets) > 1e-9) p.targetShareOfAssets = size;
      if (held !== null && Math.abs(held - policy.heldToMaturityShare) > 1e-9) p.heldToMaturityShare = held;
      if (Object.keys(p).length > 0) next.securitiesPolicy = p;
    }
    const limits: { durationYears?: number; sectors?: Record<string, number>; allowed?: Record<string, boolean> } = {};
    if (durationLimit && Number.isFinite(longest) && Math.abs(longest - durationLimit.limit) > 1e-9) limits.durationYears = longest;
    const sectors = Object.fromEntries(sectorLimits.flatMap((limit) => {
      const value = readPercent(sectorText(limit));
      return value !== null && Math.abs(value - limit.limit) > 1e-9 ? [[limit.sector, value]] : [];
    }));
    if (Object.keys(sectors).length > 0) limits.sectors = sectors;
    const allowed = Object.fromEntries(view.classes.filter((c) => draft.allowed[c.id] !== undefined && draft.allowed[c.id] !== c.allowed).map((c) => [c.id, draft.allowed[c.id] as boolean]));
    if (Object.keys(allowed).length > 0) limits.allowed = allowed;
    if (Object.keys(limits).length > 0) next.investmentLimits = limits;
    return Object.keys(next).length > 0 ? (next as DecisionPatch) : null;
    // The draft's parsed values are read from the draft, which is listed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, mode, who.patch, policy, view.classes, view.policy.limits]);
  const decision = useDecision(patch, reset, { problem });

  const { totals } = view;
  const heldClasses = view.classes.filter((c) => c.availableForSale + c.heldToMaturity > 0);
  const notBought = view.classes.filter((c) => !bought.includes(c.id));
  const delegatedNote = `The treasurer invests cash above ${share(house.targetCashShareOfAssets)} of assets in ${nameOf(house.classId).toLowerCase()} of ${termText(house.maturityMonths)}, inside the investment policy below.`;
  const modeNotes: Record<ControlMode, string> = {
    manual: 'No rule invests for the bank: what it buys and sells is what you order on the Trade ticket. Spare cash does what Funding says.',
    policy: 'Each month, cash above what you keep is invested by your rule, inside the investment policy below.',
    delegated: delegatedNote,
  };
  // The breakeven of a restructuring (09 §7): what selling a class's holdings for sale and buying new issues with what they fetch would cost today, and when the higher yield earns it back.
  const restructure = heldClasses.flatMap((c) => {
    const lots = view.lots.filter((lot) => lot.classId === c.id && lot.designation === 'afs');
    const par = lots.reduce((sum, lot) => sum + lot.par, 0);
    const worth = lots.reduce((sum, lot) => sum + lot.marketValue, 0);
    if (!(par > 0)) return [];
    const earns = lots.reduce((sum, lot) => sum + lot.par * lot.coupon, 0);
    const wouldEarn = lots.reduce((sum, lot) => sum + lot.marketValue * lot.marketYield, 0);
    const realized = lots.reduce((sum, lot) => sum + lot.unrealized, 0);
    const more = wouldEarn - earns;
    return [{ id: c.id, name: c.name, worth, realized, earns: earns / par, wouldEarn: worth > 0 ? wouldEarn / worth : 0, more, years: realized < -0.5 && more > 0.5 ? -realized / more : null }];
  });
  // Principal expected back, by year from the coming month.
  const byYear: number[] = [];
  view.principalDue.forEach((amount, month) => {
    const year = Math.min(10, Math.floor(month / 12));
    byYear[year] = (byYear[year] ?? 0) + amount;
  });
  const yearNames = byYear.map((_, year) => (year === 0 ? 'Within a year' : year === 10 ? 'Later' : `Year ${year + 1}`));
  const columns = useMemo(() => (shell ? lotColumns(shell.month) : []), [shell]);
  const quoteRange = (c: SecuritiesView['classes'][number]) => {
    const first = c.quotes[0];
    const last = c.quotes[c.quotes.length - 1];
    if (!first || !last) return '';
    return first === last ? `${rate(first.yield)} at ${termText(first.maturityMonths)}` : `${rate(first.yield)} at ${termText(first.maturityMonths)} to ${rate(last.yield)} at ${termText(last.maturityMonths)}`;
  };

  return (
    <DecisionPage {...guide} {...decision} applyLabel="Set investments">
      <Panel title="The securities portfolio">
        <div className={table.stack}>
          <Figures className={NOTED}>
            <Figure label="Market value" value={formatMoney(totals.marketValue)} title={formatMoneyFull(totals.marketValue)}>
              {totals.shareOfAssets === null ? null : <span>{`${share(totals.shareOfAssets)} of assets`}</span>}
            </Figure>
            <Figure label="Available for sale: against cost" value={formatMoney(totals.availableForSale.unrealized, { signed: true })}>
              <span>{`${formatMoney(totals.availableForSale.cost)} at cost, in equity through other comprehensive income`}</span>
            </Figure>
            <Figure label="Held to maturity: against what it is carried at" value={formatMoney(totals.heldToMaturity.unrealized, { signed: true })}>
              <span>{`${formatMoney(totals.heldToMaturity.carried)} carried, the difference in no account`}</span>
            </Figure>
            <Figure label="Yield on what it cost" value={rate(totals.bookYield)} />
            <Figure label="Duration" value={years(totals.durationYears)}>
              <span>{`Convexity ${totals.convexity.toFixed(1)}`}</span>
            </Figure>
            <Figure label="Pledged" value={formatMoney(totals.pledged)}>
              <span>{`${formatMoney(totals.freeToSell)} of what is for sale could be sold today`}</span>
            </Figure>
          </Figures>
          {view.spreadMultiple > 1.005 ? <p className={table.muted}>{`Credit markets are strained: every spread over Treasury yields stands at ${view.spreadMultiple.toFixed(2)} times its ordinary width, which marks down everything but Treasuries.`}</p> : null}
        </div>
      </Panel>

      <ModeControl saved={who.saved} area="investments" value={mode} notes={modeNotes} onChange={(next) => setDraft((d) => ({ ...d, mode: next }))} onFocus={() => setTopic('mode')} />
      <PolicyPanel who={who} title="Your investing rule">
        <div className={table.stack}>
          <div className={table.fields}>
            <div onFocus={() => setTopic('targetCashShareOfAssets')}>
              <NumberField label="Cash kept, share of total assets" hint="Cash above this is invested each month." error={targetError} suffix="%" value={targetText} onChange={(target) => setDraft((d) => ({ ...d, target }))} />
            </div>
            <div onFocus={() => setTopic('securitiesSize')}>
              <NumberField label="Hold no more than, in securities" hint="Of total assets. At 100% the rule invests all the cash there is to spare." error={sizeError} suffix="%" value={sizeText} onChange={(size) => setDraft((d) => ({ ...d, size }))} />
            </div>
          </div>
          <div className={table.scroll} onFocus={() => setTopic('securityClass')}>
            <table className={table.table}>
              <thead>
                <tr>
                  <th scope="col">What the rule buys</th>
                  <th scope="col" className={table.num}>
                    Of what it invests, %
                  </th>
                  <th scope="col" className={table.num}>
                    A new issue yields
                  </th>
                  <th scope="col">
                    <span className="sr-only">Remove</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {bought.map((id) => (
                  <tr key={id}>
                    <th scope="row">
                      {nameOf(id)}
                      {allowedNow(id) ? null : <div className={cx(table.under, table.outside)}>The investment policy does not allow it</div>}
                    </th>
                    <td className={table.num}>
                      <TextField numeric inputMode="decimal" className={table.rateInput} aria-label={`${nameOf(id)}: share of what the rule invests, percent`} value={mixText[id] ?? ''} onChange={(e) => setDraft((d) => ({ ...d, mix: { ...mixText, [id]: e.target.value } }))} />
                    </td>
                    <td className={table.num}>{quoteRange(classOf.get(id) as SecuritiesView['classes'][number])}</td>
                    <td className={table.num}>
                      {bought.length > 1 ? (
                        <Button variant="quiet" onClick={() => setDraft((d) => ({ ...d, mix: Object.fromEntries(Object.entries(mixText).filter(([key]) => key !== id)) }))} aria-label={`Stop buying ${nameOf(id)}`}>
                          Remove
                        </Button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {mixError ? (
            <p className={table.error} role="alert">
              {mixError}
            </p>
          ) : null}
          {notBought.length > 0 ? (
            <div className={table.inlineField} onFocus={() => setTopic('securityClass')}>
              <Field label="Add a security to what the rule buys">
                {(control) => (
                  <Select
                    {...control}
                    className={cx(table.select)}
                    value=""
                    onValueChange={(id) => (id === '' ? undefined : setDraft((d) => ({ ...d, mix: { ...mixText, [id]: '0' } })))}
                    options={[{ value: '', label: 'Choose a security' }, ...notBought.map((c) => ({ value: c.id, label: c.allowed ? c.name : `${c.name} (not allowed by the investment policy)` }))]}
                  />
                )}
              </Field>
            </div>
          ) : null}
          <div className={table.fields} onFocus={() => setTopic('investMethod')}>
            <Field label="How maturities are chosen" hint={method === 'bullet' ? 'Everything is bought at one maturity.' : method === 'ladder' ? 'What is bought is spread over rungs, the emptiest first, so that some comes due every few months.' : 'What is bought is at the maturity that brings the whole portfolio toward a duration.'}>
              {(control) => <Select {...control} className={cx(table.select)} value={method} onValueChange={(next) => setDraft((d) => ({ ...d, method: next }))} options={INVEST_METHODS.map((id) => ({ value: id, label: INVEST_METHOD_NAMES[id] }))} />}
            </Field>
            {method === 'duration' ? (
              <NumberField label="Duration the portfolio is brought toward" error={durationError} suffix="years" value={durationText} onChange={(duration) => setDraft((d) => ({ ...d, duration }))} />
            ) : (
              <NumberField label={method === 'ladder' ? 'Longest rung' : 'Maturity'} hint={bullets.length > 0 ? `From ${shortest} to ${longestBullet} months for what the rule buys. A pool of mortgages or loans comes at its own term.` : 'The rule buys pools alone, which come at their own term.'} error={maturityError} suffix="months" inputMode="numeric" value={maturityText} onChange={(maturity) => setDraft((d) => ({ ...d, maturity }))} />
            )}
            {method === 'ladder' ? <NumberField label="Months between rungs" error={stepError} suffix="months" inputMode="numeric" value={stepText} onChange={(step) => setDraft((d) => ({ ...d, step }))} /> : null}
            <div onFocus={() => setTopic('heldToMaturityShare')}>
              <NumberField label="Share of the portfolio held to maturity" hint="The rule buys for holding to maturity until this much of the portfolio is. The rest is available for sale." error={heldError} suffix="%" value={heldText} onChange={(held) => setDraft((d) => ({ ...d, held }))} />
            </div>
          </div>
        </div>
      </PolicyPanel>
      <RuleStatus>
        {mode === 'manual'
          ? null
          : `What the rule buys is held to the investment policy: it buys no class the policy does not allow, nothing that would take a sector over its share, and nothing longer than brings the portfolio’s duration to the policy’s. ${view.heldToMaturity.open ? '' : `Held to maturity is closed to the bank until ${shell && view.heldToMaturity.opensMonth !== null ? monthNameAt(shell.month, view.heldToMaturity.opensMonth) : 'later'}: until then everything is bought for sale.`}`.trim()}
      </RuleStatus>

      <Panel
        title="The investment policy"
        flush
        actions={
          <div className={table.bulk} onFocus={() => setTopic('investmentLimits')}>
            <SetAll
              label="Set the whole investment policy"
              placeholder="Set the whole policy"
              options={[
                { value: 'house', label: 'As a bank opens with it' },
                { value: 'all', label: 'Allow every security' },
              ]}
              onSet={(value) =>
                setDraft((d) =>
                  value === 'all'
                    ? { ...d, allowed: Object.fromEntries(view.classes.map((c) => [c.id, true])) }
                    : { ...d, longest: String(HOUSE_LIMITS.durationYears.house), sectors: Object.fromEntries(sectorLimits.map((limit) => [limit.sector, asPercent(HOUSE_LIMITS.sectors[limit.sector].house)])), allowed: Object.fromEntries(view.classes.map((c) => [c.id, HOUSE_LIMITS.allowed.includes(c.id)])) },
                )
              }
            />
          </div>
        }
      >
        <div className={table.scroll} onFocus={() => setTopic('investmentLimits')}>
          <table className={cx(table.table, table.wrapHead)}>
            <thead>
              <tr>
                <th scope="col">The board allows</th>
                <th scope="col" className={table.num}>
                  At most
                </th>
                <th scope="col" className={table.num}>
                  The portfolio stands at
                </th>
              </tr>
            </thead>
            <tbody>
              {durationLimit ? (
                <tr>
                  <th scope="row">Duration of the portfolio</th>
                  <td className={table.num}>
                    <TextField numeric inputMode="decimal" suffix="years" className={table.bulkInput} aria-label="Longest duration of the portfolio, years" aria-invalid={longestError ? true : undefined} title={longestError} value={longestText} onChange={(e) => setDraft((d) => ({ ...d, longest: e.target.value }))} />
                  </td>
                  <td className={cx(table.num, durationLimit.breached && table.outside)}>{`${years(durationLimit.value)}${durationLimit.breached ? ', over the policy' : ''}`}</td>
                </tr>
              ) : null}
              {sectorLimits.map((limit) => (
                <tr key={limit.id}>
                  <th scope="row">{SECURITY_SECTOR_NAMES[limit.sector]}</th>
                  <td className={table.num}>
                    <TextField numeric inputMode="decimal" suffix="%" className={table.bulkInput} aria-label={`${SECURITY_SECTOR_NAMES[limit.sector]}: most of the portfolio, percent`} value={sectorText(limit)} onChange={(e) => setDraft((d) => ({ ...d, sectors: { ...d.sectors, [limit.sector]: e.target.value } }))} />
                  </td>
                  <td className={cx(table.num, limit.breached && table.outside)}>{`${share(limit.value)}${limit.breached ? ', over the policy' : ''}`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {longestError ?? sectorError ? (
          <p className={cx(table.note, table.error)} role="alert">
            {longestError ?? sectorError}
          </p>
        ) : null}
        <div className={table.scroll} onFocus={() => setTopic('investmentLimits')}>
          <table className={cx(table.table, table.wrapHead)}>
            <thead>
              <tr>
                <th scope="col">Security</th>
                <th scope="col">May be held</th>
                <th scope="col">A new issue yields</th>
                <th scope="col" className={table.num}>
                  Risk weight
                </th>
                <th scope="col">Its interest is</th>
              </tr>
            </thead>
            <tbody>
              {view.classes.map((c) => (
                <tr key={c.id}>
                  <th scope="row" className={table.wrap}>
                    {c.name}
                    <div className={table.under}>{SECURITY_SECTOR_NAMES[c.sector]}</div>
                  </th>
                  <td>
                    <Checkbox checked={allowedNow(c.id)} onCheckedChange={(checked) => setDraft((d) => ({ ...d, allowed: { ...d.allowed, [c.id]: checked } }))} label={<span className="sr-only">{`The bank may hold ${c.name}`}</span>} />
                  </td>
                  <td>{quoteRange(c)}</td>
                  <td className={table.num}>{share(c.riskWeight)}</td>
                  <td className={table.prose}>{c.sector === 'treasury' ? 'Taxable on both returns' : TAX_NAMES[c.tax] ?? c.tax}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className={table.note}>
          The investment policy is the board’s, and yours to set whoever decides investments. A rule buys only inside it. A trade you order yourself is not refused for it: the bank is told in the month its portfolio stands outside the policy.
        </p>
      </Panel>

      <Panel title="What the bank holds" flush>
        {heldClasses.length === 0 ? (
          <p className={table.note}>The bank holds no securities.</p>
        ) : (
          <div className={table.scroll}>
            <table className={cx(table.table, table.wrapHead)}>
              <thead>
                <tr>
                  <th scope="col">Security</th>
                  <th scope="col" className={table.num}>
                    Available for sale
                  </th>
                  <th scope="col" className={table.num}>
                    Held to maturity
                  </th>
                  <th scope="col" className={table.num}>
                    Market value
                  </th>
                  <th scope="col" className={table.num}>
                    Against par
                  </th>
                  <th scope="col" className={table.num}>
                    Pays
                  </th>
                  <th scope="col" className={table.num}>
                    Of the portfolio
                  </th>
                </tr>
              </thead>
              <tbody>
                {heldClasses.map((c) => (
                  <tr key={c.id}>
                    <th scope="row" className={table.wrap}>
                      {c.name}
                    </th>
                    <td className={table.num}>{formatMoney(c.availableForSale)}</td>
                    <td className={table.num}>{formatMoney(c.heldToMaturity)}</td>
                    <td className={table.num}>{formatMoney(c.marketValue)}</td>
                    <td className={table.num}>{formatMoney(c.unrealized, { signed: true })}</td>
                    <td className={table.num}>{rate(c.bookYield)}</td>
                    <td className={table.num}>{share(c.share)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      {view.lots.length > 0 ? (
        <Panel title="Holding by holding" flush>
          <DataTable label="Securities held" rows={view.lots} columns={columns} rowId={(row) => `${row.classId}-${row.designation}-${row.dueMonth}`} defaultView={{ sort: [{ id: 'due', desc: false }], hidden: ['convexity', 'prepaying'], filter: '' }} filterPlaceholder="Filter holdings" exportName="securities" emptyText="No holding matches the filter." totalsLabel="All holdings" height={tableHeight(view.lots.length + 1, density)} />
          <p className={table.note}>A holding is what the bank has of one security, held one way, coming due in one month, with the average coupon of what was bought into it.</p>
        </Panel>
      ) : null}
      {byYear.some((amount) => amount > 0) ? (
        <Panel title="Principal expected back">
          <ColumnChart label="Principal the securities are expected to repay, by year" categories={yearNames} values={byYear.map((amount) => amount ?? 0)} format={(value) => formatMoney(value)} xHeader="When" valueHeader="Principal" note="What comes due, and what pools pay on schedule and ahead of it at today’s rates." />
        </Panel>
      ) : null}

      <Panel title="Selling and buying again" flush>
        {restructure.length === 0 ? (
          <p className={table.note}>The bank has nothing available for sale to sell and buy again.</p>
        ) : (
          <div className={table.scroll}>
            <table className={cx(table.table, table.wrapHead)}>
              <thead>
                <tr>
                  <th scope="col">Sold today, with what it fetches put into new issues</th>
                  <th scope="col" className={table.num}>
                    Fetches
                  </th>
                  <th scope="col" className={table.num}>
                    Realized
                  </th>
                  <th scope="col" className={table.num}>
                    Pays now
                  </th>
                  <th scope="col" className={table.num}>
                    New issues yield
                  </th>
                  <th scope="col" className={table.num}>
                    More interest a year
                  </th>
                  <th scope="col" className={table.num}>
                    Earned back in
                  </th>
                </tr>
              </thead>
              <tbody>
                {restructure.map((row) => (
                  <tr key={row.id}>
                    <th scope="row" className={table.wrap}>
                      {row.name}
                    </th>
                    <td className={table.num}>{formatMoney(row.worth)}</td>
                    <td className={table.num}>{gainOrLoss(row.realized)}</td>
                    <td className={table.num}>{rate(row.earns)}</td>
                    <td className={table.num}>{rate(row.wouldEarn)}</td>
                    <td className={table.num}>{formatMoney(row.more, { signed: true })}</td>
                    <td className={table.num}>{row.years === null ? (row.realized >= -0.5 ? 'No loss to earn back' : 'Never') : years(row.years)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className={table.note}>
          A holding under water pays less than a new issue would. Selling it realizes the loss at once, in income and in regulatory capital, which left the loss out while it was unrealized; what it fetches then earns today’s yield. The loss is earned back when the extra
          interest has added up to it. Figures are before tax, for new issues of the same time to run. Sales are ordered on the Trade ticket.
        </p>
      </Panel>

      {view.allIn ? (
        <Panel title="Capital with every mark counted">
          <div className={table.stack}>
            <Figures className={NOTED}>
              <Figure label="Common equity tier 1, by the rules" value={formatMoney(view.allIn.cet1)}>
                <span>{`${share(view.allIn.cet1Ratio, 1)} of risk-weighted assets`}</span>
              </Figure>
              <Figure label="With every mark counted, after tax" value={formatMoney(view.allIn.cet1AllIn)}>
                <span>{`${share(view.allIn.cet1AllInRatio, 1)} of risk-weighted assets`}</span>
              </Figure>
              <Figure label="Tangible equity to assets" value={share(view.allIn.tangibleEquityRatio, 1)}>
                <span>{`${share(view.allIn.tangibleEquityAllInRatio, 1)} with every mark counted`}</span>
              </Figure>
              <Figure label="Marks on securities for sale" value={formatMoney(view.allIn.availableForSaleGain, { signed: true })} />
              <Figure label="Frozen on securities moved to held to maturity" value={formatMoney(view.allIn.frozenGain, { signed: true })} />
              <Figure label="Unrecorded on securities held to maturity" value={formatMoney(view.allIn.heldToMaturityGain, { signed: true })} />
              <Figure label="On hedges of cash flows" value={formatMoney(view.allIn.hedgeGain, { signed: true })} />
            </Figures>
            <p className={table.muted}>
              Regulatory capital leaves out what securities and hedges have gained or lost and not realized. Depositors with more than the insurance covers, and anyone valuing the bank, count it: a bank whose capital is thin with every mark counted is one a run can begin
              at.
            </p>
          </div>
        </Panel>
      ) : null}
    </DecisionPage>
  );
}

export function SecuritiesScreen() {
  const view = useView((engine) => engine.securities(), []);
  const decisions = useView((engine) => engine.decisions(), []);
  return view && decisions ? <Editor view={view} decisions={decisions} /> : null;
}
