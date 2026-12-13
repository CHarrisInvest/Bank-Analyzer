import { BUSINESS_MODELS, CHARTERS, ECONOMIC_VOLATILITIES, LOAN_FAMILIES, MANAGEMENT_STYLES, PLATFORM_TIERS, PLATFORMS, capitalConfig, enforcementConfig, gameConfig, loanProducts, newGameConfig, officesConfig, operationsConfig, playerDefaults, taxConfig, technologyConfig, type BusinessModel, type Charter, type EconomicVolatility, type ManagementStyle, type Platform, type PlatformTier, type Tenure } from '@denovo/config';
import type { PlanYear } from '@denovo/sim';
import { Button, DataTable, Field, Figure, Figures, Panel, Seal, Select, Slider, TextField, cx, formatCount, formatMoney, formatMoneyFull, formatNumber, formatPercent, type DataColumn } from '@denovo/ui';
import { useNavigate } from '@tanstack/react-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { nameProblem, suggestNames, type CountyOption, type GameData } from '../../data/assets';
import { useGameData } from '../../data/use-game-data';
import type { CharterComparison, NewGamePlan, NewGameRequest, OpeningSetup } from '../../engine/api';
import { engine } from '../../engine/client';
import { splitCapital } from '../../engine/split-capital';
import { CHARTER_FACTS, CHARTER_NAMES, LOAN_FAMILY_NAMES, MODEL_FACTS, MODEL_NAMES, PLATFORM_NAMES, STYLE_NAMES, STYLE_NOTES, TIER_NAMES, VOLATILITY_NAMES, VOLATILITY_NOTES, peopleText } from '../../labels';
import { EXAMINER_NAMES } from '../../regulation';
import { nameOf } from '../../names';
import { useGame } from '../../state/game';
import { Certificate } from './Certificate';
import styles from './NewGame.module.css';

const STEPS = [
  { id: 'setup', label: 'Start' },
  { id: 'county', label: 'County' },
  { id: 'charter', label: 'Name and charter' },
  { id: 'model', label: 'Business model' },
  { id: 'opening', label: 'Opening setup' },
  { id: 'capital', label: 'Capital' },
  { id: 'plan', label: 'Business plan' },
  { id: 'certificate', label: 'Charter' },
] as const;
type StepId = (typeof STEPS)[number]['id'];

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** "July 1, 2026" from "2026-07-01". */
function longDate(iso: string): string {
  const [year, month, day] = iso.split('-').map(Number);
  return `${MONTHS[(month ?? 1) - 1] ?? ''} ${day ?? 1}, ${year ?? ''}`;
}

const SEED_WORDS = ['OAK', 'ELM', 'ASH', 'FIR', 'BAY', 'KEY', 'ORE', 'RYE', 'FEN', 'TOR', 'VALE', 'MILL', 'FORD', 'GLEN', 'REEF', 'DUNE'];
/** Random numbers for things outside the simulation: a fresh seed, a charter number. */
function randomInt(below: number): number {
  const values = new Uint32Array(1);
  crypto.getRandomValues(values);
  return (values[0] as number) % below;
}
const newSeed = () => `${SEED_WORDS[randomInt(SEED_WORDS.length)] as string}-${1000 + randomInt(9000)}`;
const newCharterNumber = () => 10_000 + randomInt(90_000);

interface Choices {
  readonly style: ManagementStyle;
  readonly seed: string;
  readonly county: number;
  readonly name: string;
  readonly charter: Charter;
  readonly charterNumber: number;
  readonly model: BusinessModel;
  readonly capital: number;
  readonly preOpeningCosts: number;
  readonly volatility: EconomicVolatility;
  readonly firstBranch: Tenure;
  readonly tiers: Readonly<Record<Platform, PlatformTier>>;
}

const millions = (dollars: number) => `$${dollars / 1_000_000}M`;

function requestOf(choices: Choices, county: CountyOption): NewGameRequest {
  return {
    seed: choices.seed.trim(),
    bankName: choices.name.trim(),
    homeState: county.state,
    countyName: county.name,
    countyDeposits: county.deposits,
    homeCounty: county.idx,
    charter: choices.charter,
    charterNumber: choices.charterNumber,
    businessModel: choices.model,
    style: choices.style,
    capital: choices.capital,
    preOpeningCosts: choices.preOpeningCosts,
    volatility: choices.volatility,
    firstBranch: choices.firstBranch,
    tiers: choices.tiers,
  };
}

/** What the opening setup offers for the choices so far: asked when the step is open, and again shortly after they change. */
function useOpening(request: NewGameRequest | null): OpeningSetup | null {
  const key = request ? JSON.stringify({ ...request, bankName: '', charterNumber: 0 }) : '';
  const [value, setValue] = useState<OpeningSetup | null>(null);
  useEffect(() => {
    if (!request) return;
    let current = true;
    const timer = setTimeout(() => {
      void engine()
        .openingSetup(request)
        .then(
          (setup) => {
            if (current) setValue(setup);
          },
          (error: unknown) => {
            if (current) useGame.getState().report(`The opening setup could not be costed. ${error instanceof Error ? error.message : ''}`.trim());
          },
        );
    }, 150);
    return () => {
      current = false;
      clearTimeout(timer);
    };
    // The key holds everything in the request that changes the setup.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return value;
}

/** What a platform's tier costs, as appendix B prices it: a fee a month and one for each account, user or application. */
function tierPrice(platform: Platform, tier: PlatformTier): string {
  const prices = operationsConfig.platforms[platform][tier];
  const unit = platform === 'core' ? 'an account' : platform === 'digital' ? 'a user' : 'an application';
  return `${formatMoneyFull(prices.monthly, { cents: false })} a month and ${formatMoneyFull(prices.perUnit)} ${unit}`;
}

/** What a tier does, beside basic. */
function tierEffect(platform: Platform, tier: PlatformTier): string {
  const config = technologyConfig;
  const staff = Object.values(config.staff).find((entry) => entry.platform === platform);
  const parts = [
    staff ? `${formatPercent(1 - staff.tiers[tier], { kind: 'ratio', decimals: 0 })} less work for its people` : null,
    platform === 'origination' ? `each lender closes ${formatPercent(config.lenders[tier] - 1, { kind: 'ratio', decimals: 0 })} more` : null,
    platform === 'digital' ? `cross-sell ${formatPercent(config.crossSell[tier] - 1, { kind: 'ratio', decimals: 0 })} faster` : null,
    `outages ${config.outage[tier].toFixed(2)} times as likely`,
  ].filter((part) => part !== null);
  return tier === 'basic' ? `The cheapest: outages ${config.outage.basic.toFixed(2)} times as likely as on standard.` : `${parts.join(', ').replace(/^./, (c) => c.toUpperCase())}.`;
}

/** The business plan for the choices so far, recalculated shortly after they change. */
function usePlan(request: NewGameRequest | null): { plan: NewGamePlan | null; pending: boolean } {
  const key = request ? JSON.stringify({ ...request, bankName: '', charterNumber: 0, seed: request.seed }) : '';
  const [state, setState] = useState<{ plan: NewGamePlan | null; pending: boolean }>({ plan: null, pending: false });
  useEffect(() => {
    if (!request) return;
    let current = true;
    setState((s) => ({ plan: s.plan, pending: true }));
    const timer = setTimeout(() => {
      void engine()
        .businessPlan(request)
        .then(
          (plan) => {
            if (current) setState({ plan, pending: false });
          },
          (error: unknown) => {
            if (!current) return;
            setState((s) => ({ plan: s.plan, pending: false }));
            useGame.getState().report(`The business plan could not be calculated. ${error instanceof Error ? error.message : ''}`.trim());
          },
        );
    }, 150);
    return () => {
      current = false;
      clearTimeout(timer);
    };
    // The key holds everything in the request that changes the plan.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return state;
}

const COUNTY_COLUMNS: readonly DataColumn<CountyOption>[] = [
  { id: 'name', header: 'County', value: (c) => c.name, width: 230, hideable: false },
  { id: 'state', header: 'State', value: (c) => c.state, width: 76 },
  { id: 'deposits', header: 'Deposit market', kind: 'number', value: (c) => c.deposits, format: (v) => formatMoney(v as number), description: 'Deposits held by banks and credit unions in the county, plus what households without an account could bring.', width: 152 },
  { id: 'creditUnions', header: 'Credit union share', kind: 'number', value: (c) => c.creditUnionDeposits / c.deposits, format: (v) => formatPercent(v as number, { kind: 'ratio' }), width: 140 },
  { id: 'population', header: 'Population', kind: 'number', value: (c) => c.population, format: (v) => formatCount(v as number) },
  { id: 'growth', header: 'Growth a year', kind: 'number', value: (c) => c.populationGrowth, format: (v) => (v === null ? 'Not reported' : formatPercent(v as number, { kind: 'ratio', signed: true })), description: 'Population growth per year over the last five years.', width: 124 },
  { id: 'perHousehold', header: 'Deposits per household', kind: 'number', value: (c) => (c.households > 0 ? c.deposits / c.households : null), format: (v) => (v === null ? 'Not reported' : formatMoney(v as number)), width: 164 },
  { id: 'banks', header: 'Banks based here', kind: 'number', value: (c) => c.banksBased, width: 132 },
];

const ALL_STATES = 'all';

function CountyStep({ data, selected, onSelect }: { readonly data: GameData; readonly selected: CountyOption; readonly onSelect: (idx: number) => void }) {
  const [state, setState] = useState(ALL_STATES);
  const rows = useMemo(() => (state === ALL_STATES ? data.counties : data.counties.filter((c) => c.state === state)), [data, state]);
  const stateRate = taxConfig.stateRates[selected.state] ?? 0;
  return (
    <div className={styles.countyStep}>
      <div className={styles.countyList}>
        <Field label="State">{(control) => <Select {...control} className={cx(styles.stateSelect)} value={state} onValueChange={setState} options={[{ value: ALL_STATES, label: 'All states' }, ...data.states.map((s) => ({ value: s.abbr, label: s.name }))]} />}</Field>
        <div className={styles.countyTable}>
          <DataTable
            label="Counties"
            rows={rows}
            columns={COUNTY_COLUMNS}
            rowId={(c) => String(c.idx)}
            selectedId={String(selected.idx)}
            onSelect={(_, county) => onSelect(county.idx)}
            defaultView={{ sort: [{ id: 'deposits', desc: true }], hidden: [], filter: '' }}
            filterPlaceholder="Filter counties"
            emptyText="No county matches the filter."
            height="100%"
          />
        </div>
      </div>
      <Panel title={`${selected.name}, ${selected.state}`} className={cx(styles.countyCard)}>
        <Figures>
          <Figure label="Deposit market" value={formatMoney(selected.deposits)} title={formatMoneyFull(selected.deposits, { cents: false })} />
          <Figure label="Held by banks" value={formatMoney(selected.bankDeposits)} title={formatMoneyFull(selected.bankDeposits, { cents: false })} />
          <Figure label="Held by credit unions" value={formatMoney(selected.creditUnionDeposits)} title={formatMoneyFull(selected.creditUnionDeposits, { cents: false })} />
          <Figure label="Population" value={formatNumber(selected.population)} />
          <Figure label="Population growth a year" value={selected.populationGrowth === null ? 'Not reported' : formatPercent(selected.populationGrowth, { kind: 'ratio', signed: true })} />
          <Figure label="Households" value={formatNumber(selected.households)} />
          <Figure label="Banks based here" value={formatNumber(selected.banksBased)} />
          <Figure label="Income tax rate, federal and state" value={formatPercent(taxConfig.federalRate + stateRate, { kind: 'ratio' })} />
        </Figures>
        <p className={styles.note}>The bank opens its first office here. The size of the deposit market sets how fast deposits and loans can be gathered.</p>
      </Panel>
    </div>
  );
}

function Choice<V extends string>({ name, value, current, onChange, title, children }: { readonly name: string; readonly value: V; readonly current: V; readonly onChange: (value: V) => void; readonly title: string; readonly children: React.ReactNode }) {
  return (
    <label className={cx(styles.choice, value === current && styles.choiceCurrent)}>
      <input type="radio" name={name} value={value} checked={value === current} onChange={() => onChange(value)} />
      <span className={styles.choiceBody}>
        <span className={styles.choiceTitle}>{title}</span>
        {children}
      </span>
    </label>
  );
}

function PlanTable({ plan }: { readonly plan: readonly PlanYear[] }) {
  const rows: readonly { label: string; value: (y: PlanYear) => string }[] = [
    { label: 'Total assets', value: (y) => formatMoney(y.totalAssets) },
    { label: 'Loans', value: (y) => formatMoney(y.loans) },
    { label: 'Deposits', value: (y) => formatMoney(y.deposits) },
    { label: 'Net income for the year', value: (y) => formatMoney(y.netIncome) },
    { label: 'Equity', value: (y) => formatMoney(y.equity) },
    { label: 'Tier 1 leverage ratio', value: (y) => formatPercent(y.leverageRatio, { kind: 'ratio' }) },
  ];
  return (
    <table className={styles.plan}>
      <thead>
        <tr>
          <th scope="col">
            <span className="sr-only">Measure</span>
          </th>
          {plan.map((year, i) => (
            <th scope="col" key={i}>
              Year {i + 1}
              <span className={styles.planDate}>
                to {MONTHS[year.month.monthOfYear - 1]} {year.month.year}
              </span>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.label}>
            <th scope="row">{row.label}</th>
            {plan.map((year, i) => (
              <td key={i}>{row.value(year)}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** The year and month the game opens in, as a quarter's end is dated from. */
const [START_YEAR = 2026, START_MONTH = 7] = gameConfig.startDate.split('-').map(Number);

/** Sizes the charters' assessments are compared at, dollars of assets. */
const COMPARED_AT = [100_000_000, 500_000_000, 1_000_000_000] as const;

/** The three charters side by side for the capital chosen; asked again when the capital changes. */
function useCharters(capital: number, wanted: boolean): readonly CharterComparison[] | null {
  const [charters, setCharters] = useState<readonly CharterComparison[] | null>(null);
  useEffect(() => {
    if (!wanted) return;
    let current = true;
    void engine()
      .charters(capital, COMPARED_AT)
      .then((value) => {
        if (current) setCharters(value);
      });
    return () => {
      current = false;
    };
  }, [capital, wanted]);
  return charters;
}

function CharterTable({ charters, capital }: { readonly charters: readonly CharterComparison[]; readonly capital: number }) {
  const rows: readonly { readonly label: string; readonly value: (c: CharterComparison) => string }[] = [
    { label: 'Chartered by', value: (c) => CHARTER_FACTS[c.charter].chartered },
    { label: 'Examined by', value: (c) => (c.alternatesWithState ? `${EXAMINER_NAMES[c.examiner]}, in turn with the state banking department` : `${EXAMINER_NAMES[c.examiner]}, at every examination`) },
    ...COMPARED_AT.map((assets, i) => ({ label: `Its supervisor’s assessments a year, at ${formatMoney(assets)} of assets`, value: (c: CharterComparison) => `${formatMoney(c.fees[i]?.fees ?? 0)}${(c.fees[i]?.beyondLines ?? 0) > 0.5 ? `, ${formatMoney(c.fees[i]?.beyondLines ?? 0)} more than a state charter` : ''}` })),
    { label: `Federal Reserve Bank stock, on ${millions(capital)} of capital`, value: (c) => (c.reserveStock ? `${formatMoney(c.reserveStock.held)} paid in, earning ${formatPercent(c.reserveStock.dividendRate, { kind: 'ratio', decimals: 0 })} a year` : 'None: not a member') },
  ];
  return (
    <Panel title="The charters compared">
      <table className={cx(styles.plan, styles.compare)}>
        <thead>
          <tr>
            <th scope="col">
              <span className="sr-only">What differs</span>
            </th>
            {charters.map((c) => (
              <th scope="col" key={c.charter}>
                {CHARTER_NAMES[c.charter]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label}>
              <th scope="row">{row.label}</th>
              {charters.map((c) => (
                <td key={c.charter}>{row.value(c)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className={styles.note}>Every charter is held to the same capital, deposit insurance and lending rules. The bank may apply to convert to another charter later.</p>
    </Panel>
  );
}

/** The plan the regulator approves, quarter by quarter, and what it holds the bank to in its first three years. */
function PlanQuarters({ plan }: { readonly plan: NewGamePlan }) {
  const quarters = plan.plan.quarters;
  const families = LOAN_FAMILIES.filter((family) => plan.plan.loanProducts.some((id) => loanProducts.find((product) => product.id === id)?.family === family));
  return (
    <>
      <h3>Quarter by quarter, as the regulator approves it</h3>
      <table className={styles.plan}>
        <thead>
          <tr>
            <th scope="col">Quarter</th>
            <th scope="col">Total assets</th>
            <th scope="col">Loans</th>
            <th scope="col">Deposits</th>
            <th scope="col">Equity</th>
            <th scope="col">Net income</th>
          </tr>
        </thead>
        <tbody>
          {quarters.map((quarter, i) => (
            <tr key={quarter.endsAt}>
              <th scope="row">{`${String(i + 1)}, to ${MONTHS[(START_MONTH - 1 + quarter.endsAt) % 12] ?? ''} ${String(START_YEAR + Math.floor((START_MONTH - 1 + quarter.endsAt) / 12))}`}</th>
              <td>{formatMoney(quarter.planned.assets)}</td>
              <td>{formatMoney(quarter.planned.loans)}</td>
              <td>{formatMoney(quarter.planned.deposits)}</td>
              <td>{formatMoney(quarter.planned.equity)}</td>
              <td>{formatMoney(quarter.planned.netIncome)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Figures>
        <Figure label="Kinds of lending it covers" value={families.map((family) => LOAN_FAMILY_NAMES[family]).join(', ') || 'None'} />
        <Figure label="Lending through partners" value={plan.plan.partners ? 'Covered' : 'Not covered'} />
        <Figure label="Assets past the plan by more than" value={formatPercent(plan.plan.assetBand, { kind: 'ratio', decimals: 0 })} />
        <Figure label="Wholesale funding for a term past the plan’s share by more than" value={`${formatPercent(plan.plan.fundingBand, { kind: 'ratio', decimals: 0 })} of assets`} />
      </Figures>
      <p className={styles.note}>
        {`For its first three years the bank keeps to the plan: growth past these bands, a kind of lending or partners the plan does not cover need the regulator’s non-objection, asked for under Risk, Applications. Examiners judge management on how far the bank stands from it. Under a formal agreement growth is held to ${formatPercent(enforcementConfig.actions.formal.growthPerYear ?? 0, { kind: 'ratio', decimals: 0 })} a year.`}
      </p>
    </>
  );
}

function Flow({ data }: { readonly data: GameData }) {
  const navigate = useNavigate();
  const start = useGame((s) => s.start);
  const [step, setStep] = useState<StepId>('setup');
  const [reached, setReached] = useState(0);
  const [opening, setOpening] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [suggestionSeed, setSuggestionSeed] = useState(() => randomInt(1_000_000));
  const suggestions = useMemo(() => suggestNames(data, suggestionSeed, 4), [data, suggestionSeed]);
  const [choices, setChoices] = useState<Choices>(() => {
    const target = newGameConfig.recommendedCountyDeposits;
    const recommended = data.counties.reduce((best, c) => (Math.abs(c.deposits - target) < Math.abs(best.deposits - target) ? c : best), data.counties[0] as CountyOption);
    return {
      style: playerDefaults.defaultStyle,
      seed: newSeed(),
      county: recommended.idx,
      name: suggestNames(data, suggestionSeed, 1)[0] ?? '',
      charter: newGameConfig.defaultCharter,
      charterNumber: newCharterNumber(),
      model: newGameConfig.defaultBusinessModel,
      capital: newGameConfig.capital.default,
      preOpeningCosts: newGameConfig.preOpeningCosts.default,
      volatility: newGameConfig.defaultVolatility,
      firstBranch: newGameConfig.firstBranch,
      tiers: { ...technologyConfig.opening },
    };
  });
  const set = <K extends keyof Choices>(key: K, value: Choices[K]) => setChoices((c) => ({ ...c, [key]: value }));
  const county = data.counties.find((c) => c.idx === choices.county) ?? (data.counties[0] as CountyOption);
  const nameError = nameProblem(data, choices.name);
  const seedError = choices.seed.trim() === '' ? 'Enter a seed, or draw a new one.' : null;
  const request = useMemo(() => (nameError || seedError ? null : requestOf(choices, county)), [choices, county, nameError, seedError]);
  const planRequest = useMemo(() => requestOf({ ...choices, name: 'Plan', seed: choices.seed.trim() || 'plan' }, county), [choices, county]);
  const index = STEPS.findIndex((s) => s.id === step);
  const needsPlan = step === 'capital' || step === 'plan';
  const { plan, pending } = usePlan(needsPlan ? planRequest : null);
  const setup = useOpening(step === 'opening' ? planRequest : null);
  const blocked = step === 'setup' ? seedError : step === 'charter' ? nameError : null;
  // A step is closed while an earlier one holds an entry that must be fixed, whichever step is open.
  const firstInvalid = seedError ? STEPS.findIndex((s) => s.id === 'setup') : nameError ? STEPS.findIndex((s) => s.id === 'charter') : STEPS.length;
  const { shares, commonStock, surplus } = splitCapital(choices.capital);
  const lastYear = plan?.years[plan.years.length - 1];
  const charters = useCharters(choices.capital, step === 'charter');
  const minimum = capitalConfig.deNovo.minLeverage;
  const minimumText = formatPercent(minimum, { decimals: 0 });

  const go = (to: number) => {
    const target = STEPS[to];
    if (!target) return;
    setReached((r) => Math.max(r, to));
    setStep(target.id);
  };
  // Each step announces itself: focus moves to its heading, as it would on a new page.
  const body = useRef<HTMLElement>(null);
  const firstStep = useRef(true);
  useEffect(() => {
    document.title = `Found a new bank: ${STEPS.find((s) => s.id === step)?.label.toLowerCase() ?? ''} – De Novo`;
    if (firstStep.current) firstStep.current = false;
    else body.current?.querySelector<HTMLElement>('h2')?.focus();
    return () => {
      document.title = 'De Novo';
    };
  }, [step]);
  const open = async () => {
    if (!request) return;
    setOpening(true);
    setFailure(null);
    try {
      await start(request);
      await navigate({ to: '/play/home' });
    } catch (error) {
      setFailure(`The bank could not be opened. ${error instanceof Error ? error.message : ''}`.trim());
      setOpening(false);
    }
  };

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1>Found a new bank</h1>
        <ol className={styles.steps} aria-label="Steps">
          {STEPS.map((s, i) => (
            <li key={s.id}>
              <button type="button" className={cx(styles.step, s.id === step && styles.stepCurrent)} aria-current={s.id === step ? 'step' : undefined} disabled={i > reached || i > firstInvalid} onClick={() => go(i)}>
                <span className={styles.stepNumber}>{i + 1}</span>
                {s.label}
              </button>
            </li>
          ))}
        </ol>
      </header>

      <main className={styles.body} ref={body}>
        {step === 'setup' ? (
          <div className={styles.stack}>
            <h2 tabIndex={-1}>When and how you will run it</h2>
            <div className={styles.pair}>
              <div className={styles.stack}>
                <Field label="Opening date" hint={`The economy and every other bank start from data as of ${longDate(gameConfig.dataAsOf)}.`}>
                  {(control) => <Select {...control} value={gameConfig.startDate} onValueChange={() => undefined} options={[{ value: gameConfig.startDate, label: longDate(gameConfig.startDate) }]} />}
                </Field>
                <fieldset className={styles.choices}>
                  <legend>Management style</legend>
                  {MANAGEMENT_STYLES.map((style) => (
                    <Choice key={style} name="style" value={style} current={choices.style} onChange={(v) => set('style', v)} title={STYLE_NAMES[style]}>
                      <span>{STYLE_NOTES[style]}</span>
                    </Choice>
                  ))}
                  <p className={styles.note}>This sets who makes each recurring decision to begin with. It can be changed area by area at any time.</p>
                </fieldset>
              </div>
              <div className={styles.stack}>
                <fieldset className={styles.choices}>
                  <legend>The economy</legend>
                  {ECONOMIC_VOLATILITIES.map((volatility) => (
                    <Choice key={volatility} name="volatility" value={volatility} current={choices.volatility} onChange={(v) => set('volatility', v)} title={VOLATILITY_NAMES[volatility]}>
                      <span>{VOLATILITY_NOTES[volatility]}</span>
                    </Choice>
                  ))}
                  <p className={styles.note}>This is fixed for the whole game. The economy starts from where it stood on {longDate(gameConfig.dataAsOf)} whichever you choose.</p>
                </fieldset>
                <div className={styles.inlineRow}>
                  <Field label="Seed" hint="The same seed and the same decisions always give the same game." error={seedError ?? undefined}>
                    {(control) => <TextField {...control} className="full-width" value={choices.seed} maxLength={32} onChange={(e) => set('seed', e.target.value)} />}
                  </Field>
                  <Button onClick={() => set('seed', newSeed())}>Draw a new seed</Button>
                </div>
              </div>
            </div>
          </div>
        ) : null}

        {step === 'county' ? (
          <>
            <h2 tabIndex={-1}>Where the bank opens</h2>
            <CountyStep data={data} selected={county} onSelect={(idx) => set('county', idx)} />
          </>
        ) : null}

        {step === 'charter' ? (
          <div className={styles.stack}>
            <div className={styles.split}>
              <div className={styles.stack}>
                <h2 tabIndex={-1}>Name and charter</h2>
                <Field label="Bank name" error={nameError ?? undefined}>
                  {(control) => <TextField {...control} className="full-width" value={choices.name} maxLength={60} onChange={(e) => set('name', e.target.value)} />}
                </Field>
                <div className={styles.suggestions}>
                  <span className={styles.muted}>Suggestions</span>
                  {suggestions.map((name) => (
                    <Button key={name} variant="quiet" onClick={() => set('name', name)}>
                      {name}
                    </Button>
                  ))}
                  <Button variant="quiet" onClick={() => setSuggestionSeed(randomInt(1_000_000))}>
                    Show other names
                  </Button>
                </div>
                <fieldset className={styles.choices}>
                  <legend>Charter</legend>
                  {CHARTERS.map((charter) => (
                    <Choice key={charter} name="charter" value={charter} current={choices.charter} onChange={(v) => set('charter', v)} title={CHARTER_NAMES[charter]}>
                      <span>{CHARTER_FACTS[charter].note}</span>
                      <span className={styles.muted}>Supervised by the {CHARTER_FACTS[charter].supervisor}.</span>
                    </Choice>
                  ))}
                </fieldset>
              </div>
              <Panel title="Seal" className={cx(styles.sealPanel)}>
                <div className={styles.sealBox}>
                  <Seal charter={choices.charterNumber} size={176} label={`Seal for charter number ${choices.charterNumber}`} />
                </div>
                <p className={styles.note}>The seal is engraved from the charter number, {choices.charterNumber}.</p>
                <Button onClick={() => set('charterNumber', newCharterNumber())}>Draw another seal</Button>
              </Panel>
            </div>
            {charters ? <CharterTable charters={charters} capital={choices.capital} /> : null}
          </div>
        ) : null}

        {step === 'model' ? (
          <div className={styles.medium}>
            <h2 tabIndex={-1}>What kind of bank it is</h2>
            <fieldset className={cx(styles.choices, styles.choicesWide)}>
              <legend className="sr-only">Business model</legend>
              {BUSINESS_MODELS.map((model) => (
                <Choice key={model} name="model" value={model} current={choices.model} onChange={(v) => set('model', v)} title={MODEL_NAMES[model]}>
                  <dl className={styles.facts}>
                    <dt>Loans</dt>
                    <dd>{newGameConfig.businessModels[model].loans.map(nameOf).join(', ')}</dd>
                    <dt>Deposits</dt>
                    <dd>{newGameConfig.businessModels[model].deposits.filter((id) => !id.startsWith('cd_')).map(nameOf).join(', ')}, certificates of deposit</dd>
                    <dt>Strengths</dt>
                    <dd>{MODEL_FACTS[model].strengths}</dd>
                    <dt>Watch for</dt>
                    <dd>{MODEL_FACTS[model].watch}</dd>
                  </dl>
                </Choice>
              ))}
            </fieldset>
            <p className={styles.note}>Both kinds of bank hold securities and keep cash at the Federal Reserve.</p>
          </div>
        ) : null}

        {step === 'opening' ? (
          <div className={styles.medium}>
            <h2 tabIndex={-1}>How it opens</h2>
            <fieldset className={cx(styles.choices, styles.choicesWide)}>
              <legend>The first branch, its main office, in {county.name}</legend>
              {(['lease', 'buy', 'build'] as const).map((tenure) => {
                const quote = setup?.tenures.find((entry) => entry.tenure === tenure);
                return (
                  <Choice key={tenure} name="firstBranch" value={tenure} current={choices.firstBranch} onChange={(v) => set('firstBranch', v)} title={tenure === 'lease' ? 'Lease and fit out' : tenure === 'buy' ? 'Buy a building and fit it out' : 'Build'}>
                    {quote ? (
                      <dl className={styles.facts}>
                        <dt>Paid before opening</dt>
                        <dd>{formatMoney(quote.fitOut + quote.property)}</dd>
                        <dt>{tenure === 'lease' ? 'Rent, a year' : 'Taxes and upkeep, a year'}</dt>
                        <dd>{formatMoney(quote.occupancy)}</dd>
                        <dt>{`All of it over ${String(officesConfig.comparison.horizonYears)} years, today`}</dt>
                        <dd>{formatMoney(quote.presentCost)}</dd>
                      </dl>
                    ) : (
                      <span className={styles.muted}>Calculating</span>
                    )}
                    {tenure === 'build' ? <span className={styles.muted}>{`The bank opens in a modular building beside the site for the ${String(quote?.leadMonths ?? 12)} months it takes.`}</span> : null}
                  </Choice>
                );
              })}
            </fieldset>
            <p className={styles.note}>{`What is paid before opening comes out of the capital raised and is capitalized: a leased branch’s fit-out is depreciated over its lease, a building over its life. Costs are at ${county.name}’s price of space.`}</p>
            <h3>The platforms</h3>
            <table className={cx(styles.plan, styles.tiers)}>
              <thead>
                <tr>
                  <th scope="col">Platform</th>
                  {PLATFORM_TIERS.map((tier) => (
                    <th key={tier} scope="col">
                      {TIER_NAMES[tier]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {PLATFORMS.map((platform) => (
                  <tr key={platform}>
                    <th scope="row">{(PLATFORM_NAMES[platform] ?? platform).replace(/^./, (c) => c.toUpperCase())}</th>
                    {PLATFORM_TIERS.map((tier) => (
                      <td key={tier}>
                        <label className={styles.tierChoice}>
                          <input type="radio" name={`tier-${platform}`} value={tier} checked={choices.tiers[platform] === tier} onChange={() => set('tiers', { ...choices.tiers, [platform]: tier })} aria-label={`${PLATFORM_NAMES[platform] ?? platform}: ${TIER_NAMES[tier] ?? tier}`} />
                          <span>
                            {tierPrice(platform, tier)}
                            <span className={styles.muted}>{tierEffect(platform, tier)}</span>
                          </span>
                        </label>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className={styles.note}>A better tier costs more and lets each person and lender do more, sells more and pleases customers; changed after opening, a platform is converted over months at a cost. Upgrades are bought later, under Operations.</p>
            <h3>The team it opens with</h3>
            {setup ? (
              <table className={styles.plan}>
                <thead>
                  <tr>
                    <th scope="col">Function</th>
                    <th scope="col">People</th>
                    <th scope="col">Paid a year</th>
                  </tr>
                </thead>
                <tbody>
                  {setup.team
                    .filter((entry) => entry.people > 0.05)
                    .map((entry) => (
                      <tr key={entry.id}>
                        <th scope="row">{entry.name}</th>
                        <td>{peopleText(entry.people)}</td>
                        <td>{formatMoney(entry.annual)}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            ) : (
              <p className={styles.muted}>Calculating</p>
            )}
            <p className={styles.note}>
              {`You are the chief executive. The team is hired whole as the bank opens, as its work then calls for, with lenders: ${setup ? setup.lenders.map((entry) => `${peopleText(entry.people).replace(/\.0$/, '')} for ${((LOAN_FAMILY_NAMES as Record<string, string>)[entry.family] ?? entry.family).toLowerCase()}`).join(' and ') : 'among them'}. A fraction is a post shared or part-time. Internal audit, loan review, IT security, interest-rate risk modelling and payroll are bought from vendors to start, and can be brought in-house later.`}
            </p>
          </div>
        ) : null}

        {step === 'capital' ? (
          <div className={styles.split}>
            <div className={styles.stack}>
              <h2 tabIndex={-1}>Capital raised from investors</h2>
              <Field label={`Capital raised: ${millions(choices.capital)}`} hint="More capital lets the bank grow further before it must raise more, and earns less for each share while it sits in cash.">
                {(control) => (
                  <Slider
                    {...control}
                    className="full-width"
                    aria-label="Capital raised"
                    value={choices.capital}
                    onValueChange={(v) => set('capital', v)}
                    min={newGameConfig.capital.min}
                    max={newGameConfig.capital.max}
                    step={newGameConfig.capital.step}
                    marks={[millions(newGameConfig.capital.min), millions(newGameConfig.capital.max)]}
                    valueText={`${choices.capital / 1_000_000} million dollars`}
                  />
                )}
              </Field>
              <Field label={`Costs before opening: ${millions(choices.preOpeningCosts)}`} hint="Legal work, application fees, salaries and systems paid for before the first customer. Charged against capital on opening day.">
                {(control) => (
                  <Slider
                    {...control}
                    className="full-width"
                    aria-label="Costs before opening"
                    value={choices.preOpeningCosts}
                    onValueChange={(v) => set('preOpeningCosts', v)}
                    min={newGameConfig.preOpeningCosts.min}
                    max={newGameConfig.preOpeningCosts.max}
                    step={newGameConfig.preOpeningCosts.step}
                    marks={[millions(newGameConfig.preOpeningCosts.min), millions(newGameConfig.preOpeningCosts.max)]}
                    valueText={`${choices.preOpeningCosts / 1_000_000} million dollars`}
                  />
                )}
              </Field>
            </div>
            <Panel title="The offering">
              <Figures>
                <Figure label={`Shares sold at ${formatMoneyFull(newGameConfig.share.price)}`} value={formatNumber(shares)} />
                <Figure label="Common stock, at par" value={formatMoney(commonStock)} title={formatMoneyFull(commonStock, { cents: false })} />
                <Figure label="Surplus" value={formatMoney(surplus)} title={formatMoneyFull(surplus, { cents: false })} />
                <Figure label="Equity on opening day" value={formatMoney(choices.capital - choices.preOpeningCosts)} title={formatMoneyFull(choices.capital - choices.preOpeningCosts, { cents: false })} />
                <Figure label="Leverage ratio after three years" value={lastYear ? formatPercent(lastYear.leverageRatio, { kind: 'ratio' }) : 'Calculating'} />
              </Figures>
              <p className={cx(styles.verdict, pending && styles.stale)} role="status">
                {lastYear ? (lastYear.leverageRatio >= minimum ? `The plan keeps the leverage ratio above the ${minimumText} required of a new bank.` : `The plan takes the leverage ratio below the ${minimumText} required of a new bank. Raise more capital.`) : ''}
              </p>
              <p className={styles.note}>A new bank must keep its Tier 1 leverage ratio at {minimumText} or more through its first three years. The figure is from the business plan on the next step.</p>
            </Panel>
          </div>
        ) : null}

        {step === 'plan' ? (
          <div className={styles.medium}>
            <h2 tabIndex={-1}>The business plan</h2>
            <p className={styles.lead}>
              What the bank expects of its first three years as a {MODEL_NAMES[choices.model].toLowerCase()} in {county.name}, {county.state}, with {millions(choices.capital)} of capital. Regulators and the board measure the bank against it.
            </p>
            {plan ? (
              <div className={cx(styles.stack, pending && styles.stale)}>
                <PlanTable plan={plan.years} />
                <PlanQuarters plan={plan} />
              </div>
            ) : (
              <p className={styles.muted} role="status">
                Calculating the plan
              </p>
            )}
            <p className={styles.note}>The plan assumes the economy follows its expected course from today, with no recession and no surprises, and the pricing the bank opens with. Results in play will differ.</p>
          </div>
        ) : null}

        {step === 'certificate' ? (
          <div className={styles.stack}>
            <h2 className="sr-only" tabIndex={-1}>
              Charter
            </h2>
            <Certificate bankName={choices.name.trim()} charter={choices.charter} charterNumber={choices.charterNumber} countyName={county.name} stateName={county.stateName} capital={choices.capital} date={longDate(gameConfig.startDate)} />
            {failure ? (
              <p className={styles.error} role="alert">
                {failure}
                {useGame.getState().shell ? <Button onClick={() => void navigate({ to: '/play/settings/saves' })}>Return to the current game and saves</Button> : null}
              </p>
            ) : null}
          </div>
        ) : null}
      </main>

      <footer className={styles.footer}>
        <Button variant="quiet" onClick={() => void navigate({ to: '/' })} disabled={opening}>
          Cancel
        </Button>
        <span className={styles.spacer} />
        <Button onClick={() => go(index - 1)} disabled={index === 0 || opening}>
          Back
        </Button>
        {step === 'certificate' ? (
          <Button variant="primary" onClick={() => void open()} disabled={!request || opening}>
            {opening ? 'Opening the bank' : 'Open the bank'}
          </Button>
        ) : (
          <Button variant="primary" onClick={() => go(index + 1)} disabled={blocked !== null}>
            Next: {STEPS[index + 1]?.label.toLowerCase()}
          </Button>
        )}
      </footer>
    </div>
  );
}

export function NewGameScreen() {
  const navigate = useNavigate();
  const state = useGameData();
  if (state.status === 'ready') return <Flow data={state.data} />;
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1>Found a new bank</h1>
      </header>
      <main className={styles.body}>
        {state.status === 'loading' ? (
          <p className={styles.muted} role="status">
            Reading the counties and banks
          </p>
        ) : (
          <div className={styles.narrow} role="alert">
            <h2>The game's data could not be read</h2>
            <p>{state.message}</p>
            {state.path ? (
              <p className={styles.muted}>
                File: <code>data/{state.path}</code>
              </p>
            ) : null}
            <p className={styles.muted}>The data files are built with the data pipeline and served from the game's data folder. A new bank cannot be founded without them. Saved games can still be loaded.</p>
            <div>
              <Button onClick={() => void navigate({ to: '/' })}>Return to the title screen</Button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
