import { BUSINESS_MODELS, CHARTERS, ECONOMIC_VOLATILITIES, MANAGEMENT_STYLES, capitalConfig, gameConfig, newGameConfig, playerDefaults, taxConfig, type BusinessModel, type Charter, type EconomicVolatility, type ManagementStyle } from '@denovo/config';
import type { PlanYear } from '@denovo/sim';
import { Button, DataTable, Field, Figure, Figures, Panel, Seal, Select, Slider, TextField, cx, formatCount, formatMoney, formatMoneyFull, formatNumber, formatPercent, type DataColumn } from '@denovo/ui';
import { useNavigate } from '@tanstack/react-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { nameProblem, suggestNames, type CountyOption, type GameData } from '../../data/assets';
import { useGameData } from '../../data/use-game-data';
import type { NewGameRequest } from '../../engine/api';
import { engine } from '../../engine/client';
import { splitCapital } from '../../engine/split-capital';
import { CHARTER_FACTS, CHARTER_NAMES, MODEL_FACTS, MODEL_NAMES, STYLE_NAMES, STYLE_NOTES, VOLATILITY_NAMES, VOLATILITY_NOTES } from '../../labels';
import { nameOf } from '../../names';
import { useGame } from '../../state/game';
import { Certificate } from './Certificate';
import styles from './NewGame.module.css';

const STEPS = [
  { id: 'setup', label: 'Start' },
  { id: 'county', label: 'County' },
  { id: 'charter', label: 'Name and charter' },
  { id: 'model', label: 'Business model' },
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
  };
}

/** The business plan for the choices so far, recalculated shortly after they change. */
function usePlan(request: NewGameRequest | null): { plan: readonly PlanYear[] | null; pending: boolean } {
  const key = request ? JSON.stringify({ ...request, bankName: '', charterNumber: 0, seed: request.seed }) : '';
  const [state, setState] = useState<{ plan: readonly PlanYear[] | null; pending: boolean }>({ plan: null, pending: false });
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
  const blocked = step === 'setup' ? seedError : step === 'charter' ? nameError : null;
  // A step is closed while an earlier one holds an entry that must be fixed, whichever step is open.
  const firstInvalid = seedError ? STEPS.findIndex((s) => s.id === 'setup') : nameError ? STEPS.findIndex((s) => s.id === 'charter') : STEPS.length;
  const { shares, commonStock, surplus } = splitCapital(choices.capital);
  const lastYear = plan?.[plan.length - 1];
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
              <div className={pending ? styles.stale : undefined}>
                <PlanTable plan={plan} />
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
