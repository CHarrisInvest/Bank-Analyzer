import { capitalConfig } from '@denovo/config';
import type { CapitalTarget, CapitalView, DecisionPatch, RiskGroup } from '@denovo/sim';
import { Checkbox, Figure, Figures, Panel, TextField, cx, formatMoney, formatMoneyFull } from '@denovo/ui';
import { useMemo } from 'react';
import { DecisionPage } from '../components/DecisionPage';
import { NOTED } from '../components/noted';
import { asPercent, readPercent } from '../components/NumberField';
import { SetAll } from '../components/SetAll';
import { share } from '../figures';
import { CBLR_TEST_NAMES, monthsText } from '../labels';
import { itemsByName } from '../risk-lines';
import { CBLR_STATUS, RATIO_NAMES, RISK_GROUP_NAMES, TARGET_NAMES, capitalRatioText, categoryText } from '../regulation';
import { useDecision, useDraft, useTopics } from '../state/use-decision';
import { useView } from '../state/use-view';
import { TableScroll } from '../components/TableScroll';
import table from './decision-table.module.css';

const TOPICS = {
  capitalTargets: 'The bank’s own capital targets',
  cblrElected: 'Community bank leverage ratio',
} as const;

const GROUPS: readonly RiskGroup[] = ['cash', 'loans', 'pastDue', 'heldForSale', 'securities', 'otherOnBalance', 'commitments', 'hedgeAddOn', 'otherOffBalance'];

/** The framework's standing as last measured, or what an election made since does at the next month end. */
function frameworkText(elected: boolean, status: CapitalView['cblr']['status']): string {
  if (elected && status === 'notElected') return 'Elected: from the next month end the framework holds the bank, as long as it meets the tests';
  if (!elected && status !== 'notElected') return 'Election withdrawn: from the next month end the bank is judged on its risk-based ratios';
  return CBLR_STATUS[status];
}

interface Draft {
  readonly targets: Readonly<Partial<Record<CapitalTarget, string>>>;
  readonly cblr: boolean | null;
}
const EMPTY: Draft = { targets: {}, cblr: null };
const { lowest, highest } = capitalConfig.targets;
const range = { min: lowest * 100, max: highest * 100 };

/** The framework's election, its four tests and its grace. */
export function LeverageFramework({ framework, measured, elected, checked, onElect, onFocus }: { readonly framework: CapitalView['cblr']; readonly measured: boolean; readonly elected: boolean; readonly checked: boolean; readonly onElect: (checked: boolean) => void; readonly onFocus: () => void }) {
  const met = (pass: boolean) => (measured ? (pass ? 'Yes' : 'No') : 'Not measured yet');
  // What keeps the bank from electing it. An election taken back this month may be made again.
  const barred = framework.bars.length > 0 && !elected;
  return (
    <Panel title="The community bank leverage ratio" flush>
      <div className={table.noteBlock} onFocus={onFocus}>
        <Checkbox checked={checked} onCheckedChange={onElect} label="Elect the community bank leverage ratio framework" disabled={barred} />
        {barred ? <p>{`The bank cannot elect it now: it may be elected only while all four tests below are met. Not met at the last month end: ${framework.bars.map((id) => CBLR_TEST_NAMES[id].toLowerCase()).join('; ')}.`}</p> : null}
        <p className={table.muted}>{`${frameworkText(elected, framework.status)}. The election is yours to make in every control mode.`}</p>
      </div>
      <TableScroll plain label="The community bank leverage ratio, sideways">
        <table className={cx(table.table, table.wrapHead)}>
          <thead>
            <tr>
              <th scope="col">Test</th>
              <th scope="col" className={table.num}>
                The bank
              </th>
              <th scope="col" className={table.num}>
                The framework asks
              </th>
              <th scope="col">Met</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">{CBLR_TEST_NAMES.assets}</th>
              <td className={table.num}>{formatMoney(framework.tests.assets.value)}</td>
              <td className={table.num}>{`Under ${formatMoney(framework.tests.assets.limit)}`}</td>
              <td>{met(framework.tests.assets.pass)}</td>
            </tr>
            <tr>
              <th scope="row" className={table.lead}>
                {CBLR_TEST_NAMES.offBalance}
                <div className={table.under}>Unused commitments and other exposures</div>
              </th>
              <td className={table.num}>{share(framework.tests.offBalance.value, 1)}</td>
              <td className={table.num}>{`At most ${share(framework.tests.offBalance.limit)}`}</td>
              <td>{met(framework.tests.offBalance.pass)}</td>
            </tr>
            <tr>
              <th scope="row" className={table.lead}>
                {CBLR_TEST_NAMES.trading}
                <div className={table.under}>Bonds and swaps held to deal in, and notes kept of loans it sold</div>
              </th>
              <td className={table.num}>{share(framework.tests.trading.value, 1)}</td>
              <td className={table.num}>{`At most ${share(framework.tests.trading.limit)}`}</td>
              <td>{met(framework.tests.trading.pass)}</td>
            </tr>
            <tr>
              <th scope="row">{CBLR_TEST_NAMES.leverage}</th>
              <td className={table.num}>{measured ? share(framework.tests.leverage.value, 1) : 'Not measured yet'}</td>
              <td className={table.num}>{`Over ${share(framework.tests.leverage.limit)}`}</td>
              <td>{met(framework.tests.leverage.pass)}</td>
            </tr>
          </tbody>
        </table>
      </TableScroll>
      <p className={table.note}>
        {`A bank that elects it while it meets all four tests is well capitalized on its leverage ratio alone and saves the risk-based schedule of its reports. One that met them and slips on any with its leverage over ${share(framework.tests.leverage.grace)} keeps the framework for up to ${String(framework.graceQuartersInRowAllowed)} quarters in a row (used: ${String(framework.graceQuartersInRow)}) and ${String(framework.graceQuartersInWindowAllowed)} in any ${String(framework.windowQuarters)} (used: ${String(framework.graceQuartersInWindow)}). At or under that line it is out at once, and it comes back only by meeting all four again.`}
      </p>
    </Panel>
  );
}

function Editor({ view, elected }: { readonly view: CapitalView; readonly elected: boolean }) {
  const [draft, setDraft, reset] = useDraft(EMPTY);
  const [guide, setTopic] = useTopics(TOPICS, 'capitalTargets');
  const targetOf = (id: CapitalTarget) => view.targets.byTarget.find((entry) => entry.id === id);
  const textOf = (id: CapitalTarget) => draft.targets[id] ?? asPercent(targetOf(id)?.target ?? 0);
  const valueOf = (id: CapitalTarget) => readPercent(textOf(id), range);
  const bad = view.targets.byTarget.find((entry) => valueOf(entry.id) === null);
  const problem = bad ? `${TARGET_NAMES[bad.id]}: enter a target from ${asPercent(lowest)}% to ${asPercent(highest)}%.` : null;
  const cblr = draft.cblr ?? elected;
  const patch = useMemo<DecisionPatch | null>(() => {
    const changed = Object.fromEntries(view.targets.byTarget.flatMap((entry) => {
      const value = valueOf(entry.id);
      return value !== null && Math.abs(value - entry.target) > 1e-9 ? [[entry.id, value]] : [];
    }));
    const next = { ...(Object.keys(changed).length > 0 ? { capitalTargets: changed } : {}), ...(cblr !== elected ? { cblrElected: cblr } : {}) };
    return Object.keys(next).length > 0 ? next : null;
    // `valueOf` reads the draft, which is listed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, view.targets, elected]);
  const decision = useDecision(patch, reset, { problem });
  const { components, riskWeighted, cblr: framework } = view;
  const measured = view.period !== null;
  const byGroup = GROUPS.map((group) => {
    const items = riskWeighted.items.filter((item) => item.group === group && (item.exposure > 0.5 || item.weighted > 0.5));
    return { group, items: itemsByName(items), exposure: items.reduce((total, item) => total + item.exposure, 0), weighted: items.reduce((total, item) => total + item.weighted, 0) };
  }).filter((row) => row.items.length > 0);

  return (
    <DecisionPage {...guide} {...decision} applyLabel="Set capital">
      <Panel title="Capital">
        <Figures className={NOTED}>
          <Figure label="Common stock and surplus" value={formatMoney(components.commonStockAndSurplus)} title={formatMoneyFull(components.commonStockAndSurplus)} />
          <Figure label="Retained earnings" value={formatMoney(components.retainedEarnings)} title={formatMoneyFull(components.retainedEarnings)} />
          <Figure label="Accumulated other comprehensive income" value={formatMoney(components.accumulatedOci)}>
            <span>{Math.abs(components.accumulatedOciIncluded) > 0.5 ? `${formatMoney(components.accumulatedOciIncluded)} of it counted in capital` : 'Left out of regulatory capital, as a bank of the bank’s size elects'}</span>
          </Figure>
          <Figure label="Deferred tax assets deducted" value={formatMoney(-components.deductedDeferredTax)} />
          <Figure label="Common equity tier 1" value={formatMoney(components.cet1)} title={formatMoneyFull(components.cet1)} />
          <Figure label="Tier 1 capital" value={formatMoney(components.tier1)} />
          <Figure label="Tier 2 capital: the allowance, up to its limit" value={formatMoney(components.tier2)} />
          <Figure label="Total capital" value={formatMoney(components.totalCapital)} title={formatMoneyFull(components.totalCapital)} />
        </Figures>
      </Panel>

      <Panel
        title="Ratios against the regulators’ lines and the bank’s own targets"
        flush
        actions={
          <div className={table.bulk}>
            <SetAll label="Set every capital target" placeholder="Set every target" options={[{ value: 'opening', label: 'As a bank opens with them' }]} onSet={() => setDraft((d) => ({ ...d, targets: Object.fromEntries(view.targets.byTarget.map((entry) => [entry.id, asPercent(capitalConfig.targets.default[entry.id])])) }))} />
          </div>
        }
      >
        <TableScroll plain label="Ratios against the regulators’ lines and the bank’s own targets, sideways">
          <table className={cx(table.table, table.wrapHead)}>
            <thead>
              <tr>
                <th scope="col">Ratio</th>
                <th scope="col" className={table.num}>
                  The bank
                </th>
                <th scope="col" className={table.num}>
                  Adequately capitalized
                </th>
                <th scope="col" className={table.num}>
                  Well capitalized
                </th>
                <th scope="col" className={table.num}>
                  The bank’s own target
                </th>
                <th scope="col" className={table.num}>
                  Room to grow before it binds
                </th>
              </tr>
            </thead>
            <tbody>
              {view.ratios.map((ratio) => {
                const target = ratio.id === 'tier1' ? undefined : targetOf(ratio.id);
                const invalid = target !== undefined && valueOf(target.id) === null;
                return (
                  <tr key={ratio.id}>
                    <th scope="row" className={table.lead}>
                      {RATIO_NAMES[ratio.id]}
                    </th>
                    <td className={cx(table.num, measured && target && view.targets.missed.includes(target.id) && table.outside)}>{measured ? (ratio.id !== 'leverage' && riskWeighted.total <= 0 ? 'Nothing at risk' : capitalRatioText(ratio.value)) : 'Not measured yet'}</td>
                    <td className={table.num}>{ratio.adequate === null ? '' : share(ratio.adequate, 1)}</td>
                    <td className={table.num}>{ratio.well === null ? '' : share(ratio.well, 1)}</td>
                    <td className={cx(table.num, table.figure)} onFocus={() => setTopic('capitalTargets')}>
                      {target ? (
                        <TextField numeric inputMode="decimal" suffix="%" className={table.bulkInput} aria-label={`Target for the ${TARGET_NAMES[target.id].toLowerCase()}, percent`} aria-invalid={invalid ? true : undefined} value={textOf(target.id)} onChange={(e) => setDraft((d) => ({ ...d, targets: { ...d.targets, [target.id]: e.target.value } }))} />
                      ) : null}
                    </td>
                    <td className={table.num}>{target && measured ? (target.room < 0 ? `${formatMoney(-target.room)} short` : formatMoney(target.room)) : ''}</td>
                  </tr>
                );
              })}
              <tr>
                <th scope="row" className={table.lead}>
                  Tangible equity, of assets
                  <div className={table.under}>At or under the line the bank is critically undercapitalized</div>
                </th>
                <td className={table.num}>{measured ? share(view.tangibleEquity.value, 1) : 'Not measured yet'}</td>
                <td className={table.num}>{`Over ${share(view.tangibleEquity.critical, 1)}`}</td>
                <td />
                <td />
                <td />
              </tr>
            </tbody>
          </table>
        </TableScroll>
        <p className={table.note}>
          {`The targets are the board’s, and yours to set in every control mode: the bank is told when it falls under one, and while lending runs by policy or by a department head no new loan takes it under its risk-based targets. Room is the assets the bank could add at its present mix before each target binds; the least is ${formatMoney(view.targets.assetsRoom)}.`}
        </p>
      </Panel>

      <Panel title="Category, buffer and the de novo condition">
        <div className={table.stack}>
          <Figures className={NOTED}>
            <Figure label="Capital category" value={categoryText(view.category, framework.status)} />
            <Figure label="Conservation buffer" value={view.buffer.value === null ? 'Not held to it' : share(view.buffer.value, 1)}>
              <span>{view.buffer.value === null ? 'A bank under the community bank leverage ratio keeps no buffer' : `${share(view.buffer.required, 1)} keeps every payout open; it may pay out ${share(view.buffer.maxPayoutShare)} of its earnings now`}</span>
            </Figure>
            <Figure label="New-bank condition" value={view.deNovo.monthsLeft > 0 ? `${monthsText(view.deNovo.monthsLeft)} left` : 'Over'}>
              <span className={view.deNovo.shortfall ? table.outside : undefined}>{view.deNovo.monthsLeft > 0 ? `Tier 1 leverage of ${share(view.deNovo.minLeverage)} or more${view.deNovo.shortfall ? ': the bank is short of it' : ''}` : ''}</span>
            </Figure>
          </Figures>
          <p className={table.muted}>The bank pays no dividend yet: what the buffer allows is shown for when it does.</p>
        </div>
      </Panel>

      <LeverageFramework framework={framework} measured={measured} elected={elected} checked={cblr} onElect={(checked) => setDraft((d) => ({ ...d, cblr: checked }))} onFocus={() => setTopic('cblrElected')} />

      <Panel title="Risk-weighted assets" flush>
        <TableScroll plain label="Risk-weighted assets, sideways">
          <table className={cx(table.table, table.wrapHead)}>
            <thead>
              <tr>
                <th scope="col">What is weighted</th>
                <th scope="col" className={table.num}>
                  Exposure
                </th>
                <th scope="col" className={table.num}>
                  Weight
                </th>
                <th scope="col" className={table.num}>
                  Weighted
                </th>
              </tr>
            </thead>
            <tbody>
              {byGroup.flatMap((row) => [
                <tr key={row.group} className={table.sum}>
                  <th scope="row">{RISK_GROUP_NAMES[row.group]}</th>
                  <td className={table.num}>{formatMoney(row.exposure)}</td>
                  <td />
                  <td className={table.num}>{formatMoney(row.weighted)}</td>
                </tr>,
                ...(row.items.length > 1 || row.items[0]?.name !== RISK_GROUP_NAMES[row.group]
                  ? row.items.map((item) => (
                      <tr key={item.name}>
                        <th scope="row" className={table.lead}>
                          {item.name}
                        </th>
                        <td className={table.num}>{formatMoney(item.exposure)}</td>
                        <td className={table.num}>{share(item.weight)}</td>
                        <td className={table.num}>{formatMoney(item.weighted)}</td>
                      </tr>
                    ))
                  : []),
              ])}
            </tbody>
          </table>
        </TableScroll>
        <p className={table.note}>
          {`On the balance sheet ${formatMoney(riskWeighted.onBalance)}, off it ${formatMoney(riskWeighted.offBalance)}: ${formatMoney(riskWeighted.total)} in all, ${share(riskWeighted.totalAssets > 0 ? riskWeighted.total / riskWeighted.totalAssets : 0)} of assets. Commitments are weighted at their conversion factors, a hedge at what it might come to be worth.`}
        </p>
      </Panel>
    </DecisionPage>
  );
}

export function CapitalScreen() {
  const view = useView((engine) => engine.capital(), []);
  const decisions = useView((engine) => engine.decisions(), []);
  return view && decisions ? <Editor view={view} elected={decisions.cblrElected} /> : null;
}
