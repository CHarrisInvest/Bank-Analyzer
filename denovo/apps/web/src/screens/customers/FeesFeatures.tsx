/**
 * Customers > Fees and features (11 §3; 26 §2): the fees and features area. The fee schedule of each
 * family of checking accounts, from a preset or control by control, the digital features bought, who
 * decides them, and the floor on satisfaction a policy holds fees to.
 */
import { TableScroll } from '../../components/TableScroll';
import { FEE_WAIVERS, feesConfig, type ControlMode, type FeeAmount, type FeeControl, type FeeSchedule } from '@denovo/config';
import type { DecisionPatch, DecisionsView, DepositsView } from '@denovo/sim';
import { Checkbox, Field, Figure, Figures, Panel, Select, cx, formatMoney, formatMoneyFull, formatNumber } from '@denovo/ui';
import { useMemo, useState } from 'react';
import { DecisionPage } from '../../components/DecisionPage';
import { ModeControl } from '../../components/ModeControl';
import { NOTED } from '../../components/noted';
import { NumberField, asPercent } from '../../components/NumberField';
import { PolicyPanel, RuleStatus } from '../../components/PolicyPanel';
import { SetAll } from '../../components/SetAll';
import { share } from '../../figures';
import { FEE_CONTROL_NAMES, FEE_WAIVER_NAMES, SCORE_NAMES } from '../../labels';
import { useDecision, useDraft, useTopics, useWhoDecides, type ModePatch } from '../../state/use-decision';
import { useView } from '../../state/use-view';
import table from '../decision-table.module.css';

const TOPICS = {
  mode: 'Who decides fees and features',
  feeLevel: 'Fee level',
  feeSchedule: 'A fee schedule, control by control',
  feature: 'Digital features',
  feeRule: 'The fee policy’s floor',
} as const;

/** A schedule set control by control is none of the presets. */
const CUSTOM = 'custom';
type Family = DepositsView['fees']['families'][number];

interface Draft {
  readonly mode: ControlMode | null;
  /** By family: the preset chosen. */
  readonly presets: Readonly<Record<string, string>>;
  /** By family and control: the figure as typed, or the waiver chosen. */
  readonly controls: Readonly<Record<string, Readonly<Partial<Record<FeeControl, string>>>>>;
  readonly features: Readonly<Record<string, boolean>>;
  readonly floor: string | null;
}
const EMPTY: Draft = { mode: null, presets: {}, controls: {}, features: {}, floor: null };

/** A control's figure as a field shows it: dollars, a count of charges, or the earnings credit in percent. */
function asText(control: FeeAmount, value: number): string {
  if (control === 'earningsCredit') return asPercent(value);
  if (control === 'dailyCap') return String(value);
  return String(Math.round(value * 100) / 100);
}
/** What a field holds, as the control's figure; null where it is not one, or outside the control's limits. */
function readControl(control: FeeAmount, text: string): number | null {
  const value = Number(text.trim());
  if (text.trim() === '' || !Number.isFinite(value)) return null;
  const figure = control === 'earningsCredit' ? value / 100 : value;
  const { lowest, highest } = feesConfig.limits[control];
  if (figure < lowest - 1e-9 || figure > highest + 1e-9) return null;
  if (control === 'dailyCap' && !Number.isInteger(figure)) return null;
  return figure;
}
const limitText = (control: FeeAmount) => {
  const { lowest, highest } = feesConfig.limits[control];
  return control === 'earningsCredit' ? `${asText(control, lowest)}% to ${asText(control, highest)}%` : control === 'dailyCap' ? `${lowest} to ${highest}` : `${formatMoney(lowest, { decimals: 0 })} to ${formatMoney(highest, { decimals: 0 })}`;
};
const unitOf = (control: FeeAmount) => (control === 'earningsCredit' ? '%' : control === 'dailyCap' ? undefined : undefined);
const prefixOf = (control: FeeAmount) => (control === 'earningsCredit' || control === 'dailyCap' ? undefined : '$');

/** What a schedule does to customers against the market's: "satisfaction 1.4 points higher, 2% more new ones come". */
function customers(satisfaction: number, appeal: number): string {
  const points = Math.abs(satisfaction) < 0.05 ? null : `satisfaction ${Math.abs(satisfaction).toFixed(1)} points ${satisfaction > 0 ? 'higher' : 'lower'}`;
  const drawn = Math.abs(appeal - 1) < 0.005 ? null : `${share(Math.abs(appeal - 1))} ${appeal > 1 ? 'more' : 'fewer'} new ones come`;
  const parts = [points, drawn].filter((text) => text !== null);
  return parts.length === 0 ? 'As at the market’s charges' : parts.join(', ').replace(/^./, (first) => first.toUpperCase());
}

function Editor({ view, decisions }: { readonly view: DepositsView; readonly decisions: DecisionsView }) {
  const [draft, setDraft, reset] = useDraft(EMPTY);
  const [guide, setTopic] = useTopics(TOPICS, 'feeLevel');
  const who = useWhoDecides('fees', decisions.modes, draft.mode);
  const { mode } = who;
  const policy = decisions.policies.fees;
  const { fees } = view;
  const [editing, setEditing] = useState(fees.families[0]?.id ?? '');
  const hand = mode !== 'delegated';
  // Taken back by hand, a family starts from the schedule in force (26 §1: no reset).
  const ownPreset = (family: Family) => (who.takenBack ? family.presetInForce : family.preset);
  const ownSchedule = (family: Family): FeeSchedule => (who.takenBack ? family.schedule : family.ownSchedule);
  const presetOf = (family: Family) => (Object.keys(draft.controls[family.id] ?? {}).length > 0 ? CUSTOM : (draft.presets[family.id] ?? ownPreset(family)));
  /** The schedule a family's controls start from: the preset chosen here, or the player's own. */
  const baseOf = (family: Family): FeeSchedule => {
    const chosen = draft.presets[family.id];
    const at = chosen ? feesConfig.presets.findIndex((p) => p.id === chosen) : -1;
    const config = feesConfig.families.find((f) => f.id === family.id);
    return at >= 0 && config?.presets[at] ? config.presets[at] : ownSchedule(family);
  };
  const textOf = (family: Family, control: FeeControl): string => {
    const typed = draft.controls[family.id]?.[control];
    if (typed !== undefined) return typed;
    const value = baseOf(family)[control];
    return typeof value === 'number' ? asText(control as FeeAmount, value) : value;
  };
  const featureOn = (feature: DepositsView['fees']['features'][number]) => draft.features[feature.id] ?? (who.takenBack ? feature.bought : feature.ownBought);
  const floorText = draft.floor ?? String(policy.rule.floor);
  const floor = /^\d+$/.test(floorText.trim()) && Number(floorText) >= policy.floorRange.lowest && Number(floorText) <= policy.floorRange.highest ? Number(floorText) : null;
  const floorError = mode === 'policy' && floor === null ? `Enter a whole score from ${String(policy.floorRange.lowest)} to ${String(policy.floorRange.highest)}.` : undefined;
  const badControl = hand
    ? fees.families.flatMap((family) => Object.entries(draft.controls[family.id] ?? {}).flatMap(([control, text]) => (control !== 'waiver' && readControl(control as FeeAmount, text ?? '') === null ? [{ family, control: control as FeeAmount }] : [])))[0]
    : undefined;
  const problem = badControl ? `${badControl.family.name}: enter the ${FEE_CONTROL_NAMES[badControl.control] ?? badControl.control} from ${limitText(badControl.control)}.` : (floorError ?? null);

  const patch = useMemo<DecisionPatch | null>(() => {
    const next: ModePatch & { feeLevels?: Record<string, string>; feeSchedules?: Record<string, Partial<FeeSchedule>>; features?: Record<string, boolean>; feePolicy?: { floor: number } } = { ...who.patch };
    if (hand) {
      const levels: Record<string, string> = {};
      const schedules: Record<string, Partial<FeeSchedule>> = {};
      for (const family of fees.families) {
        const chosen = draft.presets[family.id];
        if (chosen !== undefined && chosen !== CUSTOM && (chosen !== family.preset || who.takenBack)) levels[family.id] = chosen;
        const typed = draft.controls[family.id] ?? {};
        const controls: Partial<Record<FeeControl, number | string>> = {};
        for (const [control, text] of Object.entries(typed) as [FeeControl, string][]) {
          if (control === 'waiver') controls.waiver = text;
          else {
            const value = readControl(control, text);
            if (value !== null) controls[control] = value;
          }
        }
        if (Object.keys(controls).length > 0) {
          // A schedule set by hand starts from the preset chosen beside it.
          if (chosen !== undefined && chosen !== CUSTOM) levels[family.id] = chosen;
          schedules[family.id] = controls as Partial<FeeSchedule>;
        }
      }
      if (Object.keys(levels).length > 0) next.feeLevels = levels;
      if (Object.keys(schedules).length > 0) next.feeSchedules = schedules;
      const features = Object.fromEntries(fees.features.filter((f) => draft.features[f.id] !== undefined && draft.features[f.id] !== f.ownBought).map((f) => [f.id, draft.features[f.id] as boolean]));
      if (Object.keys(features).length > 0) next.features = features;
    }
    if (mode === 'policy' && floor !== null && floor !== policy.rule.floor) next.feePolicy = { floor };
    return Object.keys(next).length > 0 ? next : null;
  }, [draft, hand, mode, who.patch, who.takenBack, fees, floor, policy.rule.floor]);
  const decision = useDecision(patch, reset, { problem });

  const modeNotes: Record<ControlMode, string> = {
    manual: 'Every schedule and feature is as you set it, whatever customers make of it.',
    policy: `Your schedules and features are kept. Each quarter a kind of account whose customers’ satisfaction stands under your floor has its fees taken a level lower, and given back once they stand ${String(policy.recover)} points over it.`,
    delegated: `The department head keeps fees at the ${feesConfig.presets.find((p) => p.id === policy.house.preset)?.name.toLowerCase() ?? policy.house.preset} level a bank like yours opens at, buys no digital feature, and tells you when customers’ satisfaction comes within ${String(policy.atRisk)} points of ${String(policy.house.floor)}.`,
  };
  const cut = fees.families.filter((family) => (policy.families[family.id]?.cut ?? 0) > 0);
  const status =
    mode === 'manual' || !who.inForce
      ? null
      : cut.length > 0
        ? `For the coming month the policy runs ${cut.map((family) => `${family.name.toLowerCase()} at ${feesConfig.presets.find((p) => p.id === policy.families[family.id]?.inForce)?.name.toLowerCase() ?? ''}, its customers standing at ${(policy.families[family.id]?.standing ?? 0).toFixed(1)}`).join(', and ')}.`
        : `Every kind of account’s customers stand over the floor: fees are as set for the coming month. The next review is ${policy.nextReviewInMonths === 0 ? 'the coming month' : `in ${String(policy.nextReviewInMonths)} months`}.`;
  const family = fees.families.find((f) => f.id === editing) ?? fees.families[0];
  const charged = fees.families.reduce((total, f) => total + f.chargedLastMonth, 0);

  return (
    <DecisionPage {...guide} {...decision} applyLabel="Set fees and features">
      <Panel title="Fees, last month">
        <Figures className={NOTED}>
          <Figure label="Service charges on checking accounts" value={formatMoney(charged)} title={formatMoneyFull(charged)} />
          <Figure label="Other banks’ ATM fees reimbursed" value={formatMoney(-fees.reimbursedLastMonth)} />
          <Figure label="Opening bonuses paid" value={formatMoney(-fees.bonusesLastMonth)} />
          <Figure label="Digital features" value={formatMoney(-fees.featuresLastMonth)} />
        </Figures>
      </Panel>

      <ModeControl saved={who.saved} area="fees and features" value={mode} notes={modeNotes} onChange={(next) => setDraft((d) => ({ ...d, mode: next }))} onFocus={() => setTopic('mode')} />
      <PolicyPanel who={who} title="Your fee policy">
        <div className={table.fields} onFocus={() => setTopic('feeRule')}>
          <NumberField label="The least satisfaction fees are held to" hint="Each quarter, a kind of account whose customers stand under it has its fees taken a level lower." error={floorError} value={floorText} inputMode="numeric" onChange={(text) => setDraft((d) => ({ ...d, floor: text }))} />
        </div>
      </PolicyPanel>
      <RuleStatus>{status}</RuleStatus>

      <Panel
        title="Service charges"
        flush
        actions={
          hand && fees.families.length > 1 ? (
            <div className={table.bulk}>
              <SetAll label="Set the fee level of every kind of account" placeholder="Set every kind" options={fees.presets.map((preset) => ({ value: preset.id, label: preset.name }))} onSet={(value) => setDraft((d) => ({ ...d, presets: Object.fromEntries(fees.families.map((f) => [f.id, value])), controls: {} }))} />
            </div>
          ) : undefined
        }
      >
        <TableScroll>
          <table className={cx(table.table, table.wrapHead)}>
            <thead>
              <tr>
                <th scope="col">Accounts</th>
                <th scope="col">Fee level</th>
                <th scope="col" className={table.num}>
                  An account pays, a year
                </th>
                <th scope="col" className={table.num}>
                  Charged last month
                </th>
                <th scope="col">What it does to customers</th>
              </tr>
            </thead>
            <tbody>
              {fees.families.map((entry) => {
                const preset = hand ? presetOf(entry) : entry.presetInForce;
                const terms = preset === CUSTOM ? entry.effect : entry.byPreset.find((p) => p.id === preset);
                const options = [...fees.presets.map((p) => ({ value: p.id, label: p.name })), ...(preset === CUSTOM ? [{ value: CUSTOM, label: 'Set control by control' }] : [])];
                const score = policy.families[entry.id];
                return (
                  <tr key={entry.id}>
                    <th scope="row" className={table.lead}>
                      {entry.name}
                      <div className={table.under}>{score ? `${SCORE_NAMES[score.score] ?? score.score}: satisfaction ${score.standing.toFixed(1)}` : entry.description}</div>
                    </th>
                    <td className={table.controls} onFocus={() => setTopic('feeLevel')}>
                      {hand ? (
                        <Select className={cx(table.select)} aria-label={`${entry.name}: fee level`} value={preset} onValueChange={(value) => setDraft((d) => ({ ...d, presets: { ...d.presets, [entry.id]: value }, controls: { ...d.controls, [entry.id]: {} } }))} options={options} />
                      ) : (
                        <span>{fees.presets.find((p) => p.id === preset)?.name ?? 'Set control by control'}</span>
                      )}
                    </td>
                    <td className={table.num}>{formatMoney(terms?.perAccountPerYear ?? 0)}</td>
                    <td className={cx(table.num, table.figure)}>
                      {formatMoney(entry.chargedLastMonth)}
                      <span className={table.under}>{`${formatNumber(entry.accounts)} accounts`}</span>
                    </td>
                    <td className={table.prose}>{customers(terms?.satisfaction ?? 0, terms?.appeal ?? 1)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableScroll>
        <p className={table.note}>
          A fee level sets the whole schedule of a kind of checking account. Higher fees earn more on each account and cost customers: they are less satisfied, so more of those the bank has leave, and fewer new ones choose it. {feesConfig.presets.find((p) => p.id === feesConfig.market)?.name ?? 'Medium'} is what the market’s
          banks charge.
        </p>
      </Panel>

      {hand && family ? (
        <Panel
          title="A schedule, control by control"
          actions={<Select aria-label="The kind of account whose schedule is shown" value={family.id} onValueChange={setEditing} options={fees.families.map((f) => ({ value: f.id, label: f.name }))} />}
        >
          <div className={table.stack} onFocus={() => setTopic('feeSchedule')}>
            <div className={table.fields}>
              {family.controls.map((control) => {
                if (control === 'waiver') {
                  return (
                    <Field key={control} label="What waives the monthly charge">
                      {(field) => (
                        <Select
                          {...field}
                          value={textOf(family, control)}
                          onValueChange={(value) => setDraft((d) => ({ ...d, controls: { ...d.controls, [family.id]: { ...d.controls[family.id], waiver: value } } }))}
                          options={FEE_WAIVERS.map((waiver) => ({ value: waiver, label: (FEE_WAIVER_NAMES[waiver] ?? waiver).replace(/^./, (c) => c.toUpperCase()) }))}
                        />
                      )}
                    </Field>
                  );
                }
                const text = textOf(family, control);
                const bad = draft.controls[family.id]?.[control] !== undefined && readControl(control, text) === null;
                const label = (FEE_CONTROL_NAMES[control] ?? control).replace(/^./, (c) => c.toUpperCase());
                return (
                  <NumberField
                    key={control}
                    label={label}
                    error={bad ? `From ${limitText(control)}.` : undefined}
                    value={text}
                    {...(prefixOf(control) ? { prefix: prefixOf(control) } : {})}
                    {...(unitOf(control) ? { suffix: unitOf(control) } : {})}
                    inputMode={control === 'dailyCap' ? 'numeric' : 'decimal'}
                    onChange={(value) => setDraft((d) => ({ ...d, controls: { ...d.controls, [family.id]: { ...d.controls[family.id], [control]: value } } }))}
                  />
                );
              })}
            </div>
            <p className={table.muted}>A change to any control sets the schedule by hand: it is then none of the presets. A daily cap of {String(feesConfig.limits.dailyCap.highest)} is no cap.</p>
          </div>
        </Panel>
      ) : null}

      <Panel title="Digital features" flush>
        <TableScroll>
          <table className={cx(table.table, table.wrapHead)}>
            <thead>
              <tr>
                <th scope="col">Feature</th>
                <th scope="col" className={table.num}>
                  Costs, a year
                </th>
                <th scope="col" className={table.num}>
                  Adds to satisfaction, households
                </th>
                <th scope="col" className={table.num}>
                  Larger businesses
                </th>
              </tr>
            </thead>
            <tbody>
              {fees.features.map((feature) => (
                <tr key={feature.id}>
                  <th scope="row" className={table.lead} onFocus={() => setTopic('feature')}>
                    {hand ? <Checkbox checked={featureOn(feature)} onCheckedChange={(checked) => setDraft((d) => ({ ...d, features: { ...d.features, [feature.id]: checked } }))} label={`Offer ${feature.name.toLowerCase()}`} /> : <span>{`${feature.name}: ${feature.bought ? 'offered' : 'not offered'}`}</span>}
                    <div className={table.under}>{feature.description}</div>
                  </th>
                  <td className={table.num}>{formatMoney(feature.perYear)}</td>
                  <td className={table.num}>{`+${feature.points.retail.toFixed(1)}`}</td>
                  <td className={table.num}>{`+${feature.points.commercial.toFixed(1)}`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
        <p className={table.note}>Each feature is bought from a vendor for a fee a month and a fee for each of the bank’s digital users. What it adds to satisfaction reaches the score over months, at the pace scores move.</p>
      </Panel>
    </DecisionPage>
  );
}

export function FeesFeaturesScreen() {
  const view = useView((engine) => engine.deposits(), []);
  const decisions = useView((engine) => engine.decisions(), []);
  return view && decisions ? <Editor view={view} decisions={decisions} /> : null;
}
