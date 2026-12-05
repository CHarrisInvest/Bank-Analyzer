/** A page showing every part of the design system, for building and for visual checks. Not shipped. */
import { useMemo, useState } from 'react';
import {
  Button,
  Checkbox,
  COLORS,
  CountBadge,
  DATA_COLORS,
  DataTable,
  Delta,
  DENSITY,
  Dialog,
  Field,
  Figure,
  Figures,
  formatBps,
  formatMoney,
  formatMoneyFull,
  formatMonth,
  formatPercent,
  ModeBadge,
  Panel,
  Seal,
  SegmentedControl,
  Select,
  Slider,
  Sparkline,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  TextField,
  Tooltip,
  typeSizePx,
  UiProvider,
  type DataColumn,
  type Density,
  type ThemeName,
  type TypeStep,
} from '../src/index';
import styles from './gallery.module.css';

interface DemoBank {
  readonly id: string;
  readonly charter: number;
  readonly name: string;
  readonly state: string;
  readonly assets: number;
  readonly deposits: number;
  readonly leverage: number;
  readonly roa: number;
  readonly nim: number;
  readonly trend: readonly number[];
}

const FIRST = ['Juniper', 'Cedar', 'Harbor', 'Prairie', 'Granite', 'Willow', 'Copper', 'Meadow', 'Summit', 'Heron', 'Larkspur', 'Sable'];
const SECOND = ['Ridge', 'Valley', 'Point', 'Crossing', 'Hollow', 'Bend', 'Landing', 'Fork', 'Plains', 'Grove'];
const KIND = ['Bank', 'Bank & Trust', 'Savings Bank', 'State Bank', 'Community Bank'];
const STATES = ['AR', 'CA', 'CO', 'GA', 'IA', 'KS', 'MN', 'NC', 'OH', 'TX', 'WA', 'WI'];

/** Invented rows with a fixed pattern, so the page looks the same on every load. */
function demoBanks(count: number): DemoBank[] {
  let seed = 20260701;
  const next = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  return Array.from({ length: count }, (_, i) => {
    const assets = 40e6 * Math.exp(next() * next() * 9);
    const roa = (next() - 0.28) * 0.022;
    let level = 1 + next();
    return {
      id: String(i + 1),
      charter: 10000 + i * 7,
      name: `${FIRST[i % FIRST.length]} ${SECOND[(i * 7 + Math.floor(i / FIRST.length)) % SECOND.length]} ${KIND[Math.floor(next() * KIND.length)]}`,
      state: STATES[Math.floor(next() * STATES.length)] as string,
      assets,
      deposits: assets * (0.7 + next() * 0.18),
      leverage: 0.07 + next() * 0.09,
      roa,
      nim: 0.022 + next() * 0.024,
      trend: Array.from({ length: 12 }, () => (level += (next() - 0.47) * 0.2)),
    };
  });
}

const columns: readonly DataColumn<DemoBank>[] = [
  {
    id: 'name',
    header: 'Bank',
    value: (b) => b.name,
    width: 260,
    render: (b) => (
      <span className={styles.nameCell}>
        <Seal charter={b.charter} size={18} />
        <span>{b.name}</span>
      </span>
    ),
  },
  { id: 'state', header: 'State', value: (b) => b.state, width: 80 },
  { id: 'assets', header: 'Assets', unit: '$', kind: 'number', value: (b) => b.assets, format: (v) => formatMoney(v as number, { bare: true }), title: (v) => formatMoneyFull(v as number), total: 'sum' },
  { id: 'deposits', header: 'Deposits', unit: '$', kind: 'number', value: (b) => b.deposits, format: (v) => formatMoney(v as number, { bare: true }), title: (v) => formatMoneyFull(v as number), total: 'sum' },
  { id: 'leverage', header: 'Leverage', unit: '%', kind: 'number', value: (b) => b.leverage, format: (v) => formatPercent(v as number, { kind: 'ratio' }), tone: (v) => ((v as number) < 0.08 ? 'caution' : undefined) },
  { id: 'roa', header: 'ROA', unit: '%', kind: 'number', description: 'Net income over the last twelve months as a share of average assets.', value: (b) => b.roa, format: (v) => formatPercent(v as number), tone: (v) => ((v as number) < 0 ? 'negative' : undefined) },
  { id: 'nim', header: 'NIM', unit: '%', kind: 'number', value: (b) => b.nim, format: (v) => formatPercent(v as number) },
  { id: 'trend', header: 'Deposits, 12 months', value: (b) => (b.trend[11] as number) - (b.trend[0] as number), kind: 'number', width: 176, render: (b) => <Sparkline values={b.trend} /> },
];

const TYPE: readonly { step: TypeStep; use: string }[] = [
  { step: 'legend', use: 'Legends and hints' },
  { step: 'body', use: 'Body and tables' },
  { step: 'section', use: 'Section headings' },
  { step: 'panel', use: 'Panel titles' },
  { step: 'page', use: 'Page titles' },
];

const LEVELS = ['Aggressive', 'Competitive', 'Market', 'Premium', 'High'];

export function Gallery() {
  const [theme, setTheme] = useState<ThemeName>(() => (new URLSearchParams(location.search).get('theme') === 'ledger' ? 'ledger' : 'vault'));
  const [density, setDensity] = useState<Density>(() => {
    const wanted = new URLSearchParams(location.search).get('density');
    return wanted === 'compact' || wanted === 'touch' ? wanted : 'comfortable';
  });
  const [tab, setTab] = useState(() => (new URLSearchParams(location.search).get('tab') === 'form' ? 'form' : 'controls'));
  const [open, setOpen] = useState(() => new URLSearchParams(location.search).has('dialog'));
  const [level, setLevel] = useState(2);
  const [rate, setRate] = useState('4.10');
  const [term, setTerm] = useState('cd_12m');
  const [autoInvest, setAutoInvest] = useState(true);
  const [selected, setSelected] = useState<string | null>('3');
  const banks = useMemo(() => demoBanks(4249), []);
  const colors = COLORS[theme];
  const data = DATA_COLORS[theme];
  const rateError = Number(rate) > 15 ? 'Enter a rate of 15% or less.' : undefined;

  return (
    <UiProvider theme={theme} density={density}>
      <main className={styles.page}>
        <header className={styles.top}>
          <h1>De Novo design system</h1>
          <SegmentedControl
            label="Theme"
            value={theme}
            onValueChange={setTheme}
            options={[
              { value: 'vault', label: 'Vault' },
              { value: 'ledger', label: 'Ledger' },
            ]}
          />
          <SegmentedControl
            label="Density"
            value={density}
            onValueChange={setDensity}
            options={[
              { value: 'compact', label: 'Compact' },
              { value: 'comfortable', label: 'Comfortable' },
              { value: 'touch', label: 'Touch' },
            ]}
          />
        </header>

        <Panel title="The seal">
          <div className={styles.stack}>
            <div className={styles.charter}>
              <Seal charter={10021} size={220} label="Seal of Juniper Ridge Bank" />
              <div className={styles.charterText}>
                <p className={styles.charterTitle}>Juniper Ridge Bank</p>
                <p className={styles.documentLine}>Chartered {formatMonth({ year: 2026, month: 7 })}</p>
                <p>Each bank's seal is drawn from its charter number. The same number always gives the same seal, so a seal identifies its bank wherever it appears.</p>
              </div>
              <Seal charter={10028} size={140} label="Seal of Cedar Valley Bank" />
              <Seal charter={10035} size={140} label="Seal of Harbor Point Bank" />
            </div>
            <div className={styles.marks}>
              {banks.slice(0, 8).map((bank) => (
                <span key={bank.id} className={styles.mark}>
                  <Seal charter={bank.charter} size={28} />
                  {bank.name}
                </span>
              ))}
            </div>
          </div>
        </Panel>

        <div className={styles.columns}>
          <Panel title="Colors">
            <div className={styles.stack}>
              <div className={styles.swatches}>
                {(['surface0', 'surface1', 'surface2', 'ink', 'inkMuted', 'rule', 'ruleStrong', 'brass', 'positive', 'caution', 'negative', 'info'] as const).map((name) => (
                  <div key={name} className={styles.swatch}>
                    <div className={styles.chip} style={{ background: colors[name] }} />
                    <span>{name}</span>
                    <span>{colors[name]}</span>
                  </div>
                ))}
              </div>
              <h3>Chart series, in order</h3>
              <div className={styles.bars}>
                {data.categorical.map((color, i) => (
                  <span key={color} style={{ background: color, height: `${40 + ((i * 37) % 60)}%` }} />
                ))}
              </div>
              <div className={styles.legend}>
                {data.categorical.map((color, i) => (
                  <span key={color}>
                    <i style={{ background: color }} />
                    Series {i + 1}
                  </span>
                ))}
              </div>
              <h3>Quantity, low to high</h3>
              <div className={styles.ramp}>
                {data.sequential.map((color) => (
                  <span key={color} style={{ background: color }} />
                ))}
              </div>
              <h3>Below and above a benchmark</h3>
              <div className={styles.ramp}>
                {data.diverging.map((color) => (
                  <span key={color} style={{ background: color }} />
                ))}
              </div>
            </div>
          </Panel>

          <div className={styles.stack}>
            <Panel title="Type">
              <dl className={styles.type}>
                {TYPE.map(({ step, use }) => (
                  <div key={step} style={{ display: 'contents' }}>
                    <dt>{typeSizePx(step, density).toFixed(1)} px</dt>
                    <dd style={{ fontSize: `var(--text-${step})`, fontWeight: step === 'legend' || step === 'body' ? 400 : 600 }}>{use} 0123456789</dd>
                  </div>
                ))}
                <dt>{typeSizePx('cover', density).toFixed(0)} px</dt>
                <dd className={styles.charterTitle}>Annual report 2027</dd>
              </dl>
            </Panel>
            <Panel title="Earnings">
              <Figures>
                <Figure label="Net income, July" value={formatMoney(-212_400, { unit: 'M' })} title={formatMoneyFull(-212_400)}>
                  plan {formatMoney(-250_000, { unit: 'M' })}
                  <Delta value={37_600} text={formatMoney(37_600, { signed: true })} />
                </Figure>
                <Figure label="Net interest margin" value={formatPercent(0.0211)}>
                  <Sparkline values={[0.0162, 0.0178, 0.0181, 0.0195, 0.0204, 0.0211]} label="Rising over six months" />
                  <Delta value={0.0007} text={formatBps(0.0007, { signed: true })} />
                </Figure>
                <Figure label="Cost of deposits" value={formatPercent(0.0284)}>
                  <Delta value={0.0012} text={formatBps(0.0012, { signed: true })} good="down" />
                </Figure>
                <Figure label="Tier 1 leverage" value={formatPercent(0.318, { kind: 'ratio' })}>
                  minimum {formatPercent(0.08, { kind: 'ratio' })}
                </Figure>
              </Figures>
            </Panel>
          </div>
        </div>

        <Panel title="Controls">
          <Tabs value={tab} onValueChange={setTab}>
            <TabList label="Control examples">
              <Tab value="controls">Buttons and badges</Tab>
              <Tab value="form">Form</Tab>
              <Tab value="disabled" disabled>
                Hedges
              </Tab>
            </TabList>
            <TabPanel value="controls">
              <div className={styles.stack}>
                <div className={styles.inline}>
                  <Button variant="primary">Continue</Button>
                  <Button onClick={() => setOpen(true)}>Raise capital</Button>
                  <Button variant="quiet">Cancel</Button>
                  <Button disabled>Open branch</Button>
                  <Tooltip content="Common equity tier 1 capital divided by average assets.">
                    <Button variant="quiet">Leverage ratio</Button>
                  </Tooltip>
                </div>
                <div className={styles.inline}>
                  <ModeBadge mode="manual" /> Deposit pricing
                  <ModeBadge mode="policy" /> Loan pricing
                  <ModeBadge mode="delegated" /> Securities
                  <span>Inbox</span>
                  <CountBadge count={3} label="3 unread messages" />
                </div>
              </div>
            </TabPanel>
            <TabPanel value="form">
              <div className={styles.form}>
                <Field label="Pricing level" hint="How your loan rates compare with other lenders. Lower levels win more volume at thinner spreads.">
                  {(control) => <Slider {...control} value={level} onValueChange={setLevel} min={1} max={5} marks={['1', '2', '3', '4', '5']} valueText={`Level ${level}, ${LEVELS[level - 1]}`} />}
                </Field>
                <Field label="12-month certificate rate" hint="The annual rate paid on new and renewing certificates." error={rateError}>
                  {(control) => <TextField {...control} numeric suffix="%" value={rate} onChange={(event) => setRate(event.target.value)} />}
                </Field>
                <Field label="Certificate term">
                  {(control) => (
                    <Select
                      {...control}
                      value={term}
                      onValueChange={setTerm}
                      options={[
                        { value: 'cd_6m', label: '6 months' },
                        { value: 'cd_12m', label: '12 months' },
                        { value: 'cd_24m', label: '24 months' },
                        { value: 'cd_60m', label: '60 months' },
                      ]}
                    />
                  )}
                </Field>
                <Checkbox checked={autoInvest} onCheckedChange={setAutoInvest} label="Invest cash above the target automatically" />
              </div>
            </TabPanel>
          </Tabs>
        </Panel>

        <Panel title="Table" flush>
          <div className={styles.tableBox}>
            <DataTable
              rows={banks}
              columns={columns}
              rowId={(b) => b.id}
              label="Banks"
              defaultView={{ sort: [{ id: 'assets', desc: true }], hidden: [], filter: '' }}
              selectedId={selected}
              onSelect={setSelected}
              onDensityChange={setDensity}
              exportName="banks"
              filterPlaceholder="Filter banks"
            />
          </div>
        </Panel>

        <p style={{ color: 'var(--ink-muted)' }}>
          Rows are {DENSITY[density].rowHeight} px tall at this density. Bank names and figures on this page are invented for display.
        </p>

        <Dialog
          open={open}
          onOpenChange={setOpen}
          title="Raise capital"
          description="Sell new common shares to investors. The proceeds arrive this month and raise every capital ratio."
          footer={
            <>
              <Button variant="quiet" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button variant="primary" onClick={() => setOpen(false)}>
                Raise capital
              </Button>
            </>
          }
        >
          <Field label="Amount to raise" hint="Between $1M and $50M.">
            {(control) => <TextField {...control} numeric prefix="$" defaultValue="5,000,000" />}
          </Field>
        </Dialog>
      </main>
    </UiProvider>
  );
}
