import { TableScroll } from '../components/TableScroll';
import { depositBehaviorConfig, depositProducts, playerDefaults, type ControlMode } from '@denovo/config';
import type { DecisionPatch, DecisionsView, DepositsView, WholesaleView } from '@denovo/sim';
import { Button, Checkbox, Panel, Select, TextField, cx, formatBps, formatMoney, formatMoneyFull, formatPercent } from '@denovo/ui';
import { useMemo, useState } from 'react';
import { DecisionPage } from '../components/DecisionPage';
import { FundingBandFields, fundingSentence, readBand } from '../components/FundingBand';
import { ModeControl } from '../components/ModeControl';
import { NumberField } from '../components/NumberField';
import { PolicyPanel, RuleStatus } from '../components/PolicyPanel';
import { SetAll } from '../components/SetAll';
import { asBps, asRate, rate as showRate, readBps, readRate, readWhole } from '../figures';
import { depositKindName } from '../labels';
import { useDecision, useDraft, useTopic, useWhoDecides, type ModePatch } from '../state/use-decision';
import { useView } from '../state/use-view';
import { ComesWith } from './businesses/ComesWith';
import type { BusinessesView } from './businesses/words';
import table from './decision-table.module.css';

const MODE_NOTES: Record<ControlMode, string> = {
  manual: 'You set each rate. It stays where you put it until you change it.',
  policy: 'Each kind of account is priced at the place you choose among the banks of your markets, plus or minus your offset. The bank pays more when loans outgrow your band and less when it has funding to spare.',
  delegated: 'The head of deposits prices every account at the middle bank of your markets, paying more when loans outgrow the bank’s funding and less when there is funding to spare, at one rate for each account. Fees are an area of their own.',
};

const { tiers: TIER_LIMITS, promotion: PROMOTION, special: SPECIAL, relationship: RELATIONSHIP } = depositBehaviorConfig;
const SPECIAL_LONGEST = depositProducts.find((p) => p.id === SPECIAL.product)?.termMonths ?? 60;
const RELATIONSHIP_KINDS = RELATIONSHIP.kinds.map((kind) => depositKindName(kind).toLowerCase()).join(' and ');

interface Draft {
  readonly mode: ControlMode | null;
  /** Rates as typed, by product id. */
  readonly rates: Readonly<Record<string, string>>;
  readonly offset: string | null;
  readonly bandLow: string | null;
  readonly bandHigh: string | null;
  /** Accounts taken over, or handed back, by product id. */
  readonly byHand: Readonly<Record<string, boolean>>;
  /** The policy: a posture by kind of account, the most paid by product as typed, and the preference for new money. */
  readonly posture: Readonly<Record<string, string>>;
  readonly most: Readonly<Record<string, string>>;
  readonly newMoneyOnly: boolean | null;
  /** Pricing beyond the rates, as typed: a tier's spread and what is added for new money in basis points, by product id. */
  readonly tiers: Readonly<Record<string, readonly (string | null)[]>>;
  readonly promoAdd: Readonly<Record<string, string>>;
  readonly promoMonths: Readonly<Record<string, string>>;
  readonly special: { readonly on: boolean; readonly months: string; readonly rate: string } | null;
  readonly relationship: string | null;
  readonly exception: boolean | null;
  /** Accounts to offer or to stop offering, by product id. */
  readonly offered: Readonly<Record<string, boolean>>;
}

const EMPTY: Draft = { mode: null, rates: {}, offset: null, bandLow: null, bandHigh: null, byHand: {}, posture: {}, most: {}, newMoneyOnly: null, tiers: {}, promoAdd: {}, promoMonths: {}, special: null, relationship: null, exception: null, offered: {} };

type Account = DecisionsView['deposits'][number] & { readonly held: DepositsView['products'][number]; readonly at: number };

function Editor({ view, deposits, wholesale, businesses }: { readonly businesses: BusinessesView | null; readonly view: DecisionsView; readonly deposits: DepositsView; readonly wholesale: WholesaleView }) {
  const [draft, setDraft, reset] = useDraft(EMPTY);
  const [guide, setTopic] = useTopic('depositRate', 'Deposit rates');
  const [bulk, setBulk] = useState('0');
  const who = useWhoDecides('depositPricing', view.modes, draft.mode);
  const { mode, saved } = who;
  const policy = view.policies.depositPricing;
  const own = deposits.ownTerms;
  // The accounts priced here: those the bank gathers from its customers. What is raised in Treasury is priced there, and the special has its own rate.
  const accounts: Account[] = view.deposits.flatMap((p, at) => {
    const held = deposits.products[at];
    return held && held.through !== 'funding' && p.id !== SPECIAL.product ? [{ ...p, held, at }] : [];
  });
  const products = accounts.filter((p) => p.offered);
  const offsetText = draft.offset ?? (view.depositOffsetVsMarket * 10_000).toFixed(0);
  const offset = readBps(offsetText);
  const cap = view.maxDepositRate;
  const capText = formatPercent(cap, { decimals: 0 });
  const band = readBand(view, { low: draft.bandLow, high: draft.bandHigh });
  // Setting the area's mode hands every account back to it, so accounts are taken over only once the mode is in force.
  const canTakeOver = mode !== 'manual' && who.inForce;
  const byHand = (p: Account): boolean => p.priced && (mode === 'manual' || (canTakeOver && (draft.byHand[p.id] ?? p.takenOver)));
  const ownPricing = mode !== 'delegated';

  // The policy's posture for a kind of account, and the rate each posture puts the kind at where the bank's counties have a survey.
  const kinds = Object.keys(policy.posture);
  const postureOf = (kind: string) => draft.posture[kind] ?? policy.posture[kind] ?? policy.house.posture;
  const placeOf = (id: string) => policy.postures.findIndex((entry) => entry.id === id);
  const surveyed = Object.keys(policy.market).length > 0;
  const atPosture = (kind: string, id: string): number | null => policy.market[kind]?.byPosture[placeOf(id)] ?? null;
  const mostText = (p: Account) => draft.most[p.id] ?? asRate(policy.maxRate[p.id] ?? cap);
  const newMoneyOnly = draft.newMoneyOnly ?? policy.newMoneyOnly;

  const errors: Record<string, string> = {};
  const changedRates: Record<string, number> = {};
  const changedMost: Record<string, number> = {};
  for (const p of products) {
    // An account being stopped takes no rate: a patch that sets one would be refused whole.
    if (draft.offered[p.id] === false) continue;
    const typed = draft.rates[p.id];
    if (typed !== undefined && byHand(p)) {
      const value = readRate(typed);
      // The message names the account: the marked field alone is easy to miss in a long table.
      if (value === null) errors[p.id] = `${p.name}: enter a rate as a percentage, such as 3.25.`;
      else if (value < 0 || value > cap) errors[p.id] = `${p.name}: enter a rate between 0% and ${capText}.`;
      else if (Math.abs(value - p.rate) > 1e-9) changedRates[p.id] = value;
    }
    if (mode === 'policy' && p.priced && draft.most[p.id] !== undefined) {
      const value = readRate(draft.most[p.id] ?? '');
      if (value === null || value < 0 || value > cap) errors[`most.${p.id}`] = `${p.name}: enter the most the policy pays, between 0% and ${capText}.`;
      else if (Math.abs(value - (policy.maxRate[p.id] ?? cap)) > 1e-9) changedMost[p.id] = value;
    }
  }
  let offsetError: string | undefined;
  if (mode === 'policy' && (offset === null || Math.abs(offset) > 0.05)) offsetError = 'Enter an offset between −500 and 500 basis points.';
  const bandError = mode === 'policy' ? band.error : undefined;
  const taken = canTakeOver ? Object.fromEntries(products.filter((p) => draft.byHand[p.id] !== undefined && draft.byHand[p.id] !== p.takenOver).map((p) => [p.id, draft.byHand[p.id] as boolean])) : {};
  const changedPosture = mode === 'policy' ? Object.fromEntries(kinds.filter((kind) => draft.posture[kind] !== undefined && draft.posture[kind] !== policy.posture[kind]).map((kind) => [kind, draft.posture[kind] as string])) : {};

  // Pricing beyond the rates: a department head sets it aside, so it is set only by hand and under a policy.
  const tiered = products.filter((p) => p.held.tiers.length > 0);
  const tierText = (p: Account, t: number) => draft.tiers[p.id]?.[t] ?? asBps(own.tierSpreads[p.at]?.[t] ?? 0);
  const changedTiers: Record<string, number[]> = {};
  const promoted = products.filter((p) => p.priced && p.type !== 'time');
  const addText = (p: Account) => draft.promoAdd[p.id] ?? asBps(own.promoAdd[p.at] ?? 0);
  const monthsText = (p: Account) => draft.promoMonths[p.id] ?? String((own.promoMonths[p.at] ?? 0) || 6);
  const changedPromotions: Record<string, { add: number; months: number } | null> = {};
  const special = draft.special ?? { on: own.special !== null, months: String(own.special?.termMonths ?? 7), rate: asRate(own.special?.rate ?? products.find((p) => p.id === 'cd_6m')?.marketRate ?? 0) };
  const specialMonths = readWhole(special.months);
  const specialRate = readRate(special.rate);
  const relationshipText = draft.relationship ?? asBps(own.relationshipBonus);
  const relationship = readBps(relationshipText);
  const exception = draft.exception ?? own.exceptionPricing;
  let specialTermError: string | undefined;
  let specialRateError: string | undefined;
  let relationshipError: string | undefined;
  if (ownPricing) {
    for (const p of tiered) {
      if (draft.tiers[p.id] === undefined) continue;
      const spreads = p.held.tiers.map((_, t) => readBps(tierText(p, t)));
      if (spreads.some((spread) => spread === null || Math.abs(spread) > TIER_LIMITS.mostSpread + 1e-9)) errors[`tiers.${p.id}`] = `${p.name}: enter each balance tier’s rate against the account’s, from −${asBps(TIER_LIMITS.mostSpread)} to ${asBps(TIER_LIMITS.mostSpread)} basis points.`;
      else if (spreads.some((spread, t) => Math.abs((spread as number) - (own.tierSpreads[p.at]?.[t] ?? 0)) > 1e-9)) changedTiers[p.id] = spreads as number[];
    }
    for (const p of promoted) {
      if (draft.promoAdd[p.id] === undefined && draft.promoMonths[p.id] === undefined) continue;
      const add = readBps(addText(p));
      const months = readWhole(monthsText(p));
      const was = { add: own.promoAdd[p.at] ?? 0, months: own.promoMonths[p.at] ?? 0 };
      if (add === null || add < 0 || add > PROMOTION.mostAdd + 1e-9) errors[`promo.${p.id}`] = `${p.name}: enter what is added for new money, from 0 to ${asBps(PROMOTION.mostAdd)} basis points.`;
      else if (add > 0 && (months === null || months < 1 || months > PROMOTION.mostMonths)) errors[`promo.${p.id}`] = `${p.name}: enter the months new money keeps its rate, from 1 to ${PROMOTION.mostMonths}.`;
      else if (add === 0 && was.add > 0) changedPromotions[p.id] = null;
      else if (add > 0 && (Math.abs(add - was.add) > 1e-9 || months !== was.months)) changedPromotions[p.id] = { add, months: months as number };
    }
    if (special.on && (specialMonths === null || specialMonths < SPECIAL.shortestMonths || specialMonths > SPECIAL_LONGEST)) specialTermError = `Enter a term from ${SPECIAL.shortestMonths} to ${SPECIAL_LONGEST} months.`;
    if (special.on && (specialRate === null || specialRate < 0 || specialRate > cap)) specialRateError = `Enter a rate between 0% and ${capText}.`;
    if (relationship === null || relationship < 0 || relationship > RELATIONSHIP.mostBonus + 1e-9) relationshipError = `Enter from 0 to ${asBps(RELATIONSHIP.mostBonus)} basis points.`;
  }
  const specialError = specialTermError ?? specialRateError;
  const specialChanged = ownPricing && !specialError && (special.on !== (own.special !== null) || (special.on && own.special !== null && (specialMonths !== own.special.termMonths || Math.abs((specialRate ?? 0) - own.special.rate) > 1e-9)));
  const offering = Object.fromEntries(accounts.filter((p) => draft.offered[p.id] !== undefined && draft.offered[p.id] !== p.offered).map((p) => [p.id, draft.offered[p.id] as boolean]));

  const patch = useMemo<DecisionPatch | null>(() => {
    const next: ModePatch & {
      depositRates?: Record<string, number>;
      depositOffsetVsMarket?: number;
      fundingBand?: { low?: number; high?: number };
      takeOver?: { deposits: Record<string, boolean> };
      depositPolicy?: { posture?: Record<string, string>; maxRate?: Record<string, number>; newMoneyOnly?: boolean };
      depositTerms?: { tierSpreads?: Record<string, number[]>; promotions?: Record<string, { add: number; months: number } | null>; special?: { termMonths: number; rate: number } | null; relationshipBonus?: number; exceptionPricing?: boolean };
      depositOffered?: Record<string, boolean>;
    } = { ...who.patch };
    if (Object.keys(offering).length > 0) next.depositOffered = offering;
    if (Object.keys(changedRates).length > 0) next.depositRates = changedRates;
    if (mode === 'policy') {
      if (offset !== null && Math.abs(offset - view.depositOffsetVsMarket) > 1e-9) next.depositOffsetVsMarket = offset;
      if (band.patch) next.fundingBand = band.patch;
      const rule = { ...(Object.keys(changedPosture).length > 0 ? { posture: changedPosture } : {}), ...(Object.keys(changedMost).length > 0 ? { maxRate: changedMost } : {}), ...(newMoneyOnly !== policy.newMoneyOnly ? { newMoneyOnly } : {}) };
      if (Object.keys(rule).length > 0) next.depositPolicy = rule;
    }
    if (Object.keys(taken).length > 0) next.takeOver = { deposits: taken };
    if (ownPricing) {
      const terms = {
        ...(Object.keys(changedTiers).length > 0 ? { tierSpreads: changedTiers } : {}),
        ...(Object.keys(changedPromotions).length > 0 ? { promotions: changedPromotions } : {}),
        ...(specialChanged ? { special: special.on && specialMonths !== null && specialRate !== null ? { termMonths: specialMonths, rate: specialRate } : null } : {}),
        ...(relationship !== null && !relationshipError && Math.abs(relationship - own.relationshipBonus) > 1e-9 ? { relationshipBonus: relationship } : {}),
        ...(exception !== own.exceptionPricing ? { exceptionPricing: exception } : {}),
      };
      if (Object.keys(terms).length > 0) next.depositTerms = terms;
    }
    return Object.keys(next).length > 0 ? next : null;
    // The draft's parsed values are captured by these keys.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, saved, JSON.stringify([changedRates, taken, band.patch, changedPosture, changedMost, changedTiers, changedPromotions, offering]), offset, newMoneyOnly, specialChanged, special.on, specialMonths, specialRate, relationship, relationshipError, exception, view.depositOffsetVsMarket, policy.newMoneyOnly, own.relationshipBonus, own.exceptionPricing]);

  const firstError = Object.values(errors)[0];
  const problem = firstError ?? offsetError ?? bandError ?? specialError ?? relationshipError ?? null;
  // A figure that cannot be read is a change in itself; a policy's field that cannot be is one only with something else to apply.
  const decision = useDecision(patch, reset, { problem, dirty: patch !== null || firstError !== undefined || specialError !== undefined || (ownPricing && relationshipError !== undefined) });

  /** What the coming month pays on an account that is not priced by hand, as the draft has it. */
  const shown = (p: Account): number => {
    if (!p.priced) return 0;
    if (byHand(p)) return readRate(draft.rates[p.id] ?? '') ?? p.rate;
    const most = mode === 'policy' ? (readRate(mostText(p)) ?? cap) : cap;
    const kind = p.type;
    // In the mode in force the view already has the coming month's rate; only what is drafted here moves it.
    if (who.inForce && !p.takenOver) {
      const placed = mode === 'policy' ? (atPosture(kind, postureOf(kind)) ?? 0) - (atPosture(kind, policy.posture[kind] ?? policy.house.posture) ?? 0) : 0;
      const shifted = mode === 'policy' ? (offset ?? view.depositOffsetVsMarket) - view.depositOffsetVsMarket : 0;
      return Math.min(cap, most, Math.max(0, p.rate + placed + shifted));
    }
    const placed = atPosture(kind, mode === 'policy' ? postureOf(kind) : policy.house.posture) ?? p.marketRate;
    const add = mode === 'policy' ? (offset ?? 0) : playerDefaults.depositOffsetVsMarket;
    return Math.min(cap, most, Math.max(0, placed + add + view.funding.depositPremium));
  };
  const bulkOffset = readBps(bulk);
  const steering = mode === 'policy' ? view.funding.band : view.funding.house.band;
  const premium = who.inForce ? view.funding.depositPremium : 0;
  const capOf = new Map((wholesale.rateCaps ?? []).map((entry) => [entry.id, entry.cap]));
  const flow = (p: Account) => p.held.month.inflow - p.held.month.outflow + p.held.month.movedIn - p.held.month.movedOut;
  const offeredNow = (p: Account) => draft.offered[p.id] ?? p.offered;
  const addable = accounts.filter((p) => p.held.addable);
  // An account that comes with a line of business is listed whether the bank has the line or not.
  const waiting = accounts.filter((p) => !p.held.addable && (!p.offered || p.held.business !== null));

  return (
    <DecisionPage {...guide} {...decision} applyLabel="Set deposit pricing">
      <ModeControl saved={who.saved} area="deposit pricing" value={mode} notes={MODE_NOTES} onChange={(next) => setDraft((d) => ({ ...d, mode: next, byHand: {} }))} onFocus={() => setTopic('mode', 'Who decides deposit pricing')} />

      <PolicyPanel who={who}>
        <div className={table.stack}>
          <TableScroll label="Deposit postures" onFocus={() => setTopic('depositPosture', 'Posture against the market')}>
            <table className={cx(table.table, table.wrapHead)}>
              <thead>
                <tr>
                  <th scope="col">Kind of account</th>
                  <th scope="col">
                    <div className={table.bulk}>
                      <span>Priced at</span>
                      <SetAll label="Set the posture of every kind of account" placeholder="Set every kind" options={policy.postures.map((entry) => ({ value: entry.id, label: entry.label }))} onSet={(value) => setDraft((d) => ({ ...d, posture: Object.fromEntries(kinds.map((kind) => [kind, value])) }))} />
                    </div>
                  </th>
                  <th scope="col" className={table.num}>
                    Which comes to
                  </th>
                  <th scope="col" className={table.num}>
                    Banks in your markets pay
                  </th>
                </tr>
              </thead>
              <tbody>
                {kinds.map((kind) => {
                  const range = policy.market[kind];
                  const at = atPosture(kind, postureOf(kind));
                  return (
                    <tr key={kind}>
                      <th scope="row">{depositKindName(kind)}</th>
                      <td>
                        <Select className={cx(table.select)} aria-label={`${depositKindName(kind)}: posture`} value={postureOf(kind)} onValueChange={(value) => setDraft((d) => ({ ...d, posture: { ...d.posture, [kind]: value } }))} options={policy.postures.map((entry) => ({ value: entry.id, label: entry.label }))} />
                      </td>
                      <td className={table.num}>{at === null ? 'The market’s rate' : showRate(at)}</td>
                      <td className={cx(table.num, table.figure)}>
                        {range ? showRate(range.median) : 'No survey'}
                        {range ? <span className={table.under}>{`${showRate(range.p10)} to ${showRate(range.p90)}`}</span> : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableScroll>
          <p className={table.muted}>
            {surveyed
              ? 'A posture is a place among what the banks with offices in your counties pay: the middle bank’s rate, the lowest tenth’s, the highest tenth’s, or halfway between. The full survey is under Rate survey.'
              : 'The bank is in no county market, so there is no survey to place a posture in: every posture prices at the market’s rate.'}
          </p>
          <div className={table.inlineField} onFocus={() => setTopic('depositOffsetVsMarket', 'Offset to the market')}>
            <NumberField label="Offset to the market" hint="Added to every rate after its posture. Zero pays what the posture says; a positive offset pays more." error={offsetError} suffix="bps" inputMode="numeric" value={offsetText} onChange={(offset) => setDraft((d) => ({ ...d, offset }))} />
          </div>
          <FundingBandFields
            lowText={band.lowText}
            highText={band.highText}
            error={bandError}
            onChange={(end, text) => setDraft((d) => (end === 'low' ? { ...d, bandLow: text } : { ...d, bandHigh: text }))}
            onFocus={() => setTopic('fundingBand', 'Share of funding lent')}
          />
          <div onFocus={() => setTopic('depositNewMoneyOnly', 'Paying for funding on new money alone')}>
            <Checkbox checked={newMoneyOnly} onCheckedChange={(checked) => setDraft((d) => ({ ...d, newMoneyOnly: checked }))} label={`Pay what the need for funding adds on new money alone, for ${policy.newMoneyMonths} months`} />
          </div>
        </div>
      </PolicyPanel>
      {mode !== 'manual' ? (
        <RuleStatus>
          {fundingSentence(view, steering)} {Math.abs(premium) < 0.00005 ? 'Nothing is added to the market’s rates for it.' : `For that, the coming month pays ${formatBps(Math.abs(premium))} ${premium > 0 ? 'more' : 'less'} than the market.`}
        </RuleStatus>
      ) : null}
      {wholesale.rateCaps ? (
        <p className={table.error} role="status">
          The bank is not well capitalized, so what it pays on deposits is held to the national rate cap: a rate set above an account’s cap is paid at the cap.
        </p>
      ) : null}

      <Panel
        title="Deposit accounts"
        flush
        actions={
          mode === 'manual' ? (
            <div className={table.bulk}>
              <label htmlFor="bulk-offset">Set every rate to the market plus</label>
              <TextField
                id="bulk-offset"
                numeric
                suffix="bps"
                inputMode="numeric"
                value={bulk}
                onChange={(e) => setBulk(e.target.value)}
                className={table.bulkInput}
                aria-invalid={bulkOffset === null ? true : undefined}
                title={bulkOffset === null ? 'Enter a number of basis points, such as 25 or -10.' : undefined}
              />
              <Button disabled={bulkOffset === null} onClick={() => setDraft((d) => ({ ...d, rates: Object.fromEntries(products.filter((p) => p.priced).map((p) => [p.id, asRate(Math.min(cap, Math.max(0, p.marketRate + (bulkOffset ?? 0))))])) }))}>
                Fill all rates
              </Button>
            </div>
          ) : mode === 'policy' ? (
            <div className={table.bulk} onFocus={() => setTopic('depositMaxRate', 'The most the policy pays')}>
              <SetAll
                label="Set the most the policy pays on every account"
                placeholder="Set every cap"
                options={[0.03, 0.04, 0.05, 0.06, cap].map((value) => ({ value: String(value), label: value === cap ? `No cap (${capText})` : `Pay no more than ${formatPercent(value, { decimals: 0 })}` }))}
                onSet={(value) => setDraft((d) => ({ ...d, most: Object.fromEntries(products.filter((p) => p.priced).map((p) => [p.id, asRate(Number(value))])) }))}
              />
            </div>
          ) : undefined
        }
      >
        <TableScroll label="Account pricing">
          <table className={cx(table.table, table.wrapHead)}>
            <thead>
              <tr>
                <th scope="col">Account</th>
                <th scope="col" className={table.num}>
                  Balance
                </th>
                <th scope="col" className={table.num}>
                  Market rate
                </th>
                <th scope="col" className={table.num}>
                  {mode === 'manual' ? 'Your rate, %' : 'Rate paid'}
                </th>
                <th scope="col" className={table.num}>
                  Against the market
                </th>
                {mode === 'policy' ? (
                  <th scope="col" className={table.num}>
                    Pay no more than, %
                  </th>
                ) : null}
                {canTakeOver ? <th scope="col">By hand</th> : null}
              </tr>
            </thead>
            <tbody>
              {products.map((p) => {
                const paid = shown(p);
                const net = flow(p);
                const capped = capOf.get(p.id);
                return (
                  <tr key={p.id} onFocus={() => setTopic('depositRate', `${p.name} rate`)}>
                    <th scope="row" className={table.wrap}>{p.name}</th>
                    <td className={cx(table.num, table.figure)} title={formatMoneyFull(p.balance)}>
                      {formatMoney(p.balance)}
                      {Math.abs(net) >= 500 ? <span className={table.under}>{`${formatMoney(net, { signed: true })} last month`}</span> : null}
                    </td>
                    <td className={cx(table.num, table.prose)}>{p.priced ? showRate(p.marketRate) : 'Pays no interest'}</td>
                    <td className={cx(table.num, table.figure)}>
                      {!p.priced ? (
                        ''
                      ) : byHand(p) ? (
                        <TextField
                          numeric
                          inputMode="decimal"
                          className={table.rateInput}
                          aria-label={`${p.name} rate, percent`}
                          aria-invalid={errors[p.id] ? true : undefined}
                          title={errors[p.id]}
                          value={draft.rates[p.id] ?? asRate(p.rate)}
                          onChange={(e) => setDraft((d) => ({ ...d, rates: { ...d.rates, [p.id]: e.target.value } }))}
                        />
                      ) : (
                        showRate(paid)
                      )}
                      {p.priced && capped !== undefined && paid > capped + 1e-9 ? <span className={table.under}>{`Held to the cap of ${showRate(capped)}`}</span> : null}
                    </td>
                    <td className={table.num}>{p.priced ? formatBps(paid - p.marketRate, { signed: true }) : ''}</td>
                    {mode === 'policy' ? (
                      <td className={table.num} onFocus={(e) => (e.stopPropagation(), setTopic('depositMaxRate', `${p.name}: the most the policy pays`))}>
                        {p.priced ? (
                          <TextField
                            numeric
                            inputMode="decimal"
                            className={table.rateInput}
                            aria-label={`${p.name}: pay no more than, percent`}
                            aria-invalid={errors[`most.${p.id}`] ? true : undefined}
                            title={errors[`most.${p.id}`]}
                            value={mostText(p)}
                            onChange={(e) => setDraft((d) => ({ ...d, most: { ...d.most, [p.id]: e.target.value } }))}
                          />
                        ) : null}
                      </td>
                    ) : null}
                    {canTakeOver ? (
                      <td onFocus={(e) => (e.stopPropagation(), setTopic('takeOver', `${p.name}: priced by hand`))}>
                        {p.priced ? <Checkbox checked={draft.byHand[p.id] ?? p.takenOver} onCheckedChange={(checked) => setDraft((d) => ({ ...d, byHand: { ...d.byHand, [p.id]: checked } }))} label={<span className="sr-only">{`Price ${p.name} by hand`}</span>} /> : null}
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableScroll>
        <p className={table.note}>
          The market rate is what the banks {surveyed ? 'with offices in your counties' : 'of the market'} pay, each counted by its balances. A change to a rate reprices every balance in the account at once, but for certificates, which keep the rate they were opened at until they come due. What each account has cost,
          and what a quarter point more would, is under Betas.
        </p>
      </Panel>
      {mode !== 'manual' && !who.inForce ? <p className={table.muted}>Once this mode is in force you can price single accounts by hand from here.</p> : null}

      <Panel title="Pricing beyond the rates">
        {ownPricing ? (
          <div className={table.stack}>
            {tiered.map((p) => (
              <div key={p.id} className={table.stack} onFocus={() => setTopic('depositTiers', `${p.name}: rates by balance`)}>
                <span className={table.fieldLabel}>{`${p.name}: rate by balance, against the account’s rate`}</span>
                <div className={table.triple}>
                  {p.held.tiers.map((tier, t) => (
                    <NumberField
                      key={tier.minBalance}
                      label={tier.minBalance === 0 ? `Under ${formatMoney(p.held.tiers[1]?.minBalance ?? 0)}` : `From ${formatMoney(tier.minBalance)}`}
                      error={t === 0 ? errors[`tiers.${p.id}`] : undefined}
                      suffix="bps"
                      inputMode="numeric"
                      value={tierText(p, t)}
                      onChange={(text) => setDraft((d) => ({ ...d, tiers: { ...d.tiers, [p.id]: p.held.tiers.map((_, k) => (k === t ? text : (d.tiers[p.id]?.[k] ?? null))) } }))}
                    />
                  ))}
                </div>
              </div>
            ))}
            {promoted.length > 0 ? (
              <TableScroll label="New money promotions" onFocus={() => setTopic('depositPromotion', 'A rate for new money')}>
                <table className={cx(table.table, table.wrapHead)}>
                  <thead>
                    <tr>
                      <th scope="col">A rate for new money</th>
                      <th scope="col" className={table.num}>
                        Added to the account’s rate, bps
                      </th>
                      <th scope="col" className={table.num}>
                        Kept for, months
                      </th>
                      <th scope="col" className={table.num}>
                        On it now
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {promoted.map((p) => (
                      <tr key={p.id}>
                        <th scope="row" className={table.wrap}>{p.name}</th>
                        <td className={table.num}>
                          <TextField numeric inputMode="numeric" className={table.rateInput} aria-label={`${p.name}: added for new money, basis points`} aria-invalid={errors[`promo.${p.id}`] ? true : undefined} title={errors[`promo.${p.id}`]} value={addText(p)} onChange={(e) => setDraft((d) => ({ ...d, promoAdd: { ...d.promoAdd, [p.id]: e.target.value } }))} />
                        </td>
                        <td className={table.num}>
                          <TextField numeric inputMode="numeric" className={table.rateInput} aria-label={`${p.name}: months new money keeps its rate`} value={monthsText(p)} onChange={(e) => setDraft((d) => ({ ...d, promoMonths: { ...d.promoMonths, [p.id]: e.target.value } }))} />
                        </td>
                        <td className={table.num}>{formatMoney(p.held.promoted)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableScroll>
            ) : null}
            <div className={table.stack} onFocus={() => setTopic('depositSpecial', 'Certificate special')}>
              <Checkbox checked={special.on} onCheckedChange={(checked) => setDraft((d) => ({ ...d, special: { ...special, on: checked } }))} label="Offer a certificate special: one certificate at a term and a rate of its own" />
              {special.on ? (
                <div className={table.fields}>
                  <NumberField label="Term of the special" error={specialTermError} suffix="months" inputMode="numeric" value={special.months} onChange={(months) => setDraft((d) => ({ ...d, special: { ...special, months } }))} />
                  <NumberField label="Rate of the special" error={specialRateError} suffix="%" value={special.rate} onChange={(rate) => setDraft((d) => ({ ...d, special: { ...special, rate } }))} />
                </div>
              ) : null}
            </div>
            <div className={table.inlineField} onFocus={() => setTopic('relationshipRate', 'Relationship rate')}>
              <NumberField label="Added for relationship customers" hint={`Paid on ${RELATIONSHIP_KINDS} to customers who also bank their checking or borrow here.`} error={relationshipError} suffix="bps" inputMode="numeric" value={relationshipText} onChange={(relationship) => setDraft((d) => ({ ...d, relationship }))} />
            </div>
            <div onFocus={() => setTopic('exceptionPricing', 'Exception pricing')}>
              <Checkbox checked={exception} onCheckedChange={(checked) => setDraft((d) => ({ ...d, exception: checked }))} label="Let bankers match the market for large customers who would otherwise leave" />
            </div>
          </div>
        ) : (
          <p className={table.muted}>The head of deposits keeps to one rate for each account: no rates by balance, no rate for new money, no special, nothing added for relationships and no matching. What you had set is kept for the day you take deposit pricing back.</p>
        )}
      </Panel>

      <Panel title="Accounts the bank offers" flush>
        <TableScroll label="Offered accounts">
          <table className={table.table}>
            <thead>
              <tr>
                <th scope="col">Account</th>
                <th scope="col">Offered</th>
                <th scope="col" className={table.num}>
                  Balance
                </th>
                <th scope="col">What it is</th>
              </tr>
            </thead>
            <tbody>
              {addable.map((p) => (
                <tr key={p.id} onFocus={() => setTopic('depositOffered', `${p.name}: offered`)}>
                  <th scope="row" className={table.wrap}>{p.name}</th>
                  <td>
                    <Checkbox checked={offeredNow(p)} onCheckedChange={(checked) => setDraft((d) => ({ ...d, offered: { ...d.offered, [p.id]: checked } }))} label={<span className="sr-only">{`Offer ${p.name}`}</span>} />
                  </td>
                  <td className={table.num}>{formatMoney(p.balance)}</td>
                  <td className={cx(table.prose, table.muted)}>{p.held.description}</td>
                </tr>
              ))}
              {waiting.map((p) => (
                <tr key={p.id}>
                  <th scope="row" className={table.wrap}>{p.name}</th>
                  <td className={table.prose}>{p.held.business ? 'By its line of business' : 'Not open to the bank'}</td>
                  <td className={table.num}>{formatMoney(p.balance)}</td>
                  <td className={cx(table.prose, table.muted)}>
                    {p.held.description}
                    {p.held.business ? <ComesWith product={p.id} balance={p.balance} view={businesses} /> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
        <p className={table.note}>
          An account added is offered from the coming month, and is then priced above with the others. One that is stopped takes no new money: its certificates are paid out as they come due, and its other balances stay until their owners leave. Brokered and listing-service
          certificates, public funds and reciprocal deposits are raised in Treasury, under Funding.
        </p>
      </Panel>
      {problem && (firstError !== undefined || specialError !== undefined) ? (
        <p className={table.error} role="alert">
          {problem}
        </p>
      ) : null}
    </DecisionPage>
  );
}

export function DepositRatesScreen() {
  const view = useView((engine) => engine.decisions(), []);
  const deposits = useView((engine) => engine.deposits(), []);
  const wholesale = useView((engine) => engine.wholesale(), []);
  const businesses = useView((engine) => engine.businesses(), []);
  return view && deposits && wholesale ? <Editor view={view} deposits={deposits} wholesale={wholesale} businesses={businesses} /> : null;
}
