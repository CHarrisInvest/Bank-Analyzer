import { SPARE_CASH_USES, playerDefaults, type ControlMode, type SpareCashUse } from '@denovo/config';
import type { DecisionPatch, DecisionsView, FundingView, WholesaleView } from '@denovo/sim';
import { Button, Checkbox, Field, Figure, Figures, Panel, Select, TextField, cx, formatBps, formatMoney, formatMoneyFull } from '@denovo/ui';
import { useMemo, useState } from 'react';
import { DecisionPage } from '../components/DecisionPage';
import { ModeControl } from '../components/ModeControl';
import { NumberField, readPercent } from '../components/NumberField';
import { PolicyPanel, RuleStatus } from '../components/PolicyPanel';
import { asBps, dollarsOf, monthShortAt, rate, readBps, readMillions, share, termText } from '../figures';
import { CAPITAL_CATEGORY_NAMES, FUNDING_STEP_NAMES, SPARE_CASH_NAMES } from '../labels';
import { useGame } from '../state/game';
import { useDecision, useDraft, useTopics, useWhoDecides, type ModePatch } from '../state/use-decision';
import { useView } from '../state/use-view';
import table from './decision-table.module.css';
import { NOTED } from '../components/noted';

const TOPICS = {
  mode: 'Who decides funding',
  fundingRule: 'The funding rule',
  minimumCashShareOfDeposits: 'Minimum cash',
  spareCash: 'What spare cash does',
  homeLoanBank: 'Membership of the Federal Home Loan Bank',
  advanceOrder: 'An advance from the Federal Home Loan Bank',
  wholesaleCertificates: 'Certificates sold through brokers and rate boards',
  publicFunds: 'Deposits of local governments',
  reciprocal: 'The reciprocal network',
  cblrElected: 'Community bank leverage ratio',
} as const;

const CENTS = 100;
type Rule = DecisionsView['policies']['funding']['rule'];

interface Advance {
  /** Dollars. */
  readonly amount: number;
  readonly termMonths: number;
}

interface Draft {
  readonly mode: ControlMode | null;
  readonly minimum: string | null;
  readonly cblr: boolean | null;
  readonly spare: SpareCashUse | null;
  readonly join: boolean | null;
  readonly advances: readonly Advance[] | null;
  readonly rule: Partial<Rule>;
  /** By certificate: the term new ones are sold for, whether those that come due are sold again, and what is sold in the coming month, in millions as typed. */
  readonly term: Readonly<Record<string, number>>;
  readonly renew: Readonly<Record<string, boolean>>;
  readonly sell: Readonly<Record<string, string>>;
  readonly bid: boolean | null;
  readonly spread: string | null;
  readonly network: boolean | null;
}

const EMPTY: Draft = { mode: null, minimum: null, cblr: null, spare: null, join: null, advances: null, rule: {}, term: {}, renew: {}, sell: {}, bid: null, spread: null, network: null };

const millions = (dollars: number) => (dollars > 0 ? String(Math.round(dollars / 10_000) / 100) : '');

function Editor({ view, funding, wholesale }: { readonly view: DecisionsView; readonly funding: FundingView; readonly wholesale: WholesaleView }) {
  const shell = useGame((s) => s.shell);
  const [draft, setDraft, reset] = useDraft(EMPTY);
  const [guide, setTopic] = useTopics(TOPICS, 'minimumCashShareOfDeposits');
  const who = useWhoDecides('funding', view.modes, draft.mode);
  const { mode } = who;
  const policy = view.policies.funding;
  const bank = funding.homeLoanBank;
  const [ticket, setTicket] = useState({ amount: '', term: String(bank.quotes.find((quote) => quote.termMonths === 12)?.termMonths ?? bank.quotes[0]?.termMonths ?? 12) });

  const text = draft.minimum ?? (view.minimumCashShareOfDeposits * 100).toFixed(1);
  const minimum = readPercent(text, { min: 0, max: 100 });
  const minimumError = mode !== 'delegated' && minimum === null ? 'Enter a share between 0% and 100%.' : undefined;
  const cblr = draft.cblr ?? view.cblrElected;
  const spare = draft.spare ?? funding.spareCash.use;
  const joining = draft.join ?? (bank.member || bank.joining);
  const rule: Rule = { ...policy.rule, ...draft.rule };
  const advances: readonly Advance[] = draft.advances ?? bank.queued;
  const termOf = (c: WholesaleView['certificates'][number]) => draft.term[c.id] ?? c.termMonths;
  const renewOf = (c: WholesaleView['certificates'][number]) => draft.renew[c.id] ?? c.renew;
  const sellText = (c: WholesaleView['certificates'][number]) => draft.sell[c.id] ?? millions(c.queued);
  const sellOf = (c: WholesaleView['certificates'][number]) => (sellText(c).trim() === '' ? 0 : readMillions(sellText(c)));
  const sellError = (c: WholesaleView['certificates'][number]): string | undefined => {
    const amount = sellOf(c);
    if (amount === null) return `${c.name}: enter what to sell in millions of dollars, or leave it empty.`;
    if (amount > 0 && !c.allowed) return `${c.name}: a bank must be well capitalized to sell them.`;
    return amount > c.mostThisMonth + 0.5 ? `${c.name}: the market takes no more than ${formatMoney(c.mostThisMonth)} from the bank in a month.` : undefined;
  };
  const publicFunds = wholesale.publicFunds;
  const bid = draft.bid ?? publicFunds?.bidding ?? false;
  const spreadText = draft.spread ?? asBps(publicFunds?.spread ?? 0);
  const spread = readBps(spreadText);
  const spreadError = publicFunds && bid && (spread === null || spread < publicFunds.lowestSpread - 1e-9 || spread > publicFunds.highestSpread + 1e-9) ? `Enter a bid from ${asBps(publicFunds.lowestSpread)} to ${asBps(publicFunds.highestSpread)} basis points against the federal funds rate.` : undefined;
  const network = draft.network ?? wholesale.reciprocal?.placing ?? false;

  const amount = readMillions(ticket.amount);
  const canBorrow = joining && bank.open;
  const ticketError = ticket.amount.trim() === '' ? undefined : amount === null ? 'Enter an amount in millions of dollars.' : !canBorrow ? 'An advance is a member’s to take: join the Federal Home Loan Bank first.' : undefined;
  const firstSaleError = wholesale.certificates.map(sellError).find((error) => error !== undefined);
  const problem = minimumError ?? firstSaleError ?? spreadError ?? null;

  const patch = useMemo<DecisionPatch | null>(() => {
    const next: ModePatch & {
      minimumCashShareOfDeposits?: number;
      cblrElected?: boolean;
      spareCash?: SpareCashUse;
      homeLoanBank?: boolean;
      advanceOrders?: { amount: number; termMonths: number }[];
      fundingPolicy?: Partial<Rule>;
      wholesale?: { certificates?: Record<string, { termMonths?: number; renew?: boolean }>; publicFunds?: { bid?: boolean; spread?: number }; reciprocal?: boolean };
      depositOrders?: { product: string; amount: number }[];
    } = { ...who.patch };
    if (mode !== 'delegated') {
      if (minimum !== null && Math.abs(minimum - view.minimumCashShareOfDeposits) > 1e-9) next.minimumCashShareOfDeposits = minimum;
      if (spare !== funding.spareCash.use) next.spareCash = spare;
    }
    if (mode === 'policy') {
      const changed = Object.fromEntries((Object.keys(policy.rule) as (keyof Rule)[]).filter((key) => rule[key] !== policy.rule[key]).map((key) => [key, rule[key]]));
      if (Object.keys(changed).length > 0) next.fundingPolicy = changed;
    }
    if (cblr !== view.cblrElected) next.cblrElected = cblr;
    if (joining && !bank.member && !bank.joining) next.homeLoanBank = true;
    if (!joining && bank.joining) next.homeLoanBank = false;
    if (draft.advances) next.advanceOrders = draft.advances.map((entry) => ({ amount: Math.round(entry.amount * CENTS), termMonths: entry.termMonths }));
    const certificates = Object.fromEntries(
      wholesale.certificates.flatMap((c) => {
        const change = { ...(termOf(c) !== c.termMonths ? { termMonths: termOf(c) } : {}), ...(renewOf(c) !== c.renew ? { renew: renewOf(c) } : {}) };
        return Object.keys(change).length > 0 ? [[c.id, change]] : [];
      }),
    );
    const funds = publicFunds ? { ...(bid !== publicFunds.bidding ? { bid } : {}), ...(bid && spread !== null && Math.abs(spread - publicFunds.spread) > 1e-9 ? { spread } : {}) } : {};
    const raised = { ...(Object.keys(certificates).length > 0 ? { certificates } : {}), ...(Object.keys(funds).length > 0 ? { publicFunds: funds } : {}), ...(wholesale.reciprocal && network !== wholesale.reciprocal.placing ? { reciprocal: network } : {}) };
    if (Object.keys(raised).length > 0) next.wholesale = raised;
    // The certificates to sell are sent whole: every sale that is to be made when the month is played.
    if (wholesale.certificates.some((c) => Math.abs((sellOf(c) ?? 0) - c.queued) > 0.5)) next.depositOrders = wholesale.certificates.flatMap((c) => ((sellOf(c) ?? 0) > 0 ? [{ product: c.id, amount: Math.round((sellOf(c) ?? 0) * CENTS) }] : []));
    return Object.keys(next).length > 0 ? next : null;
    // The draft's parsed values are read from the draft, which is listed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, mode, who.patch, view.minimumCashShareOfDeposits, view.cblrElected, funding, wholesale, policy.rule]);
  const decision = useDecision(patch, reset, { problem });

  const houseRule = policy.house;
  const modeNotes: Record<ControlMode, string> = {
    manual: 'You set the cash the bank keeps and what it raises here. When cash runs short the bank turns to its lenders in the order of your contingency plan, and nothing holds its lending back but what it can fund.',
    policy: 'The bank keeps the minimum you set and follows your contingency plan. It lends no further than the board’s limits on liquid assets and wholesale funding leave, and your rule acts to keep it inside the limits.',
    delegated: `The treasurer keeps cash at ${share(playerDefaults.minimumCashShareOfDeposits)} of deposits or more and the bank’s usual contingency plan, lends no further than the board’s limits leave, ${houseRule.joinHomeLoanBank ? 'joins the Federal Home Loan Bank once the bank has borrowed overnight' : 'does not join the Federal Home Loan Bank'}${houseRule.useNetwork ? ', and places large balances through a reciprocal network when the limits call for it' : ''}.`,
  };
  // What the rule reads and would do, where the mode on screen is the one in force.
  const { signals, calls } = policy;
  const reads =
    mode === 'manual' || !who.inForce || !signals
      ? null
      : `As last month closed, liquid assets were ${signals.liquidityRatio === null ? 'not yet measured' : share(signals.liquidityRatio)} of assets against the ${share(signals.liquidityFloor)} the board asks for, the bank would last ${Math.round(signals.survivalDays)} days of its stress scenario against ${Math.round(signals.survivalLimit)}, and it owed ${formatMoney(dollarsOf(signals.borrowedOvernight))} overnight.`;
  const would: string[] = [];
  if (calls?.join) would.push('join the Federal Home Loan Bank');
  if (calls?.network) would.push('place large balances through a reciprocal network');
  if (calls && calls.advance > 0) would.push(`take an advance of ${formatMoney(dollarsOf(calls.advance))} for ${termText(policy.inForce.fundingTerms.advanceMonths)}`);
  if (calls && calls.certificates > 0) would.push(`sell ${formatMoney(dollarsOf(calls.certificates))} of brokered certificates for ${termText(calls.certificateMonths)}`);
  const status = reads === null ? null : `${reads} ${would.length > 0 ? `Were the coming month decided now, the rule would ${would.join(', and ')}.` : 'The rule calls for nothing more now.'}`;
  const now = shell?.month ?? { period: 0, year: 2026, monthOfYear: 7 };
  const dueSoon = bank.due.flatMap((amount, k) => (amount > 0 && k < 24 ? [`${formatMoney(amount)} in ${monthShortAt(now, now.period + k)}`] : []));
  const step = (id: FundingView['waterfall'][number]['id']) => funding.waterfall.find((entry) => entry.id === id);
  const lenders = [
    { name: 'Other banks, overnight (federal funds)', owed: funding.fedFunds.owed, rate: funding.fedFunds.rate, room: step('fedFunds')?.room ?? 0, interest: funding.fedFunds.interestLastMonth, note: funding.fedFunds.line < funding.fedFunds.ordinaryLine - 0.5 ? `Lines of ${formatMoney(funding.fedFunds.line)}, cut from ${formatMoney(funding.fedFunds.ordinaryLine)}` : `Lines of ${formatMoney(funding.fedFunds.line)}` },
    { name: 'Federal Home Loan Bank, overnight', owed: bank.overnight, rate: bank.overnightRate, room: bank.member ? bank.room : 0, interest: null, note: bank.member ? '' : 'Not a member' },
    { name: 'Federal Home Loan Bank, for a term', owed: bank.term, rate: bank.term > 0 ? bank.termRate : null, room: bank.member ? bank.room : 0, interest: bank.interestLastMonth, note: bank.member ? 'Interest is on overnight and term advances together' : 'Not a member' },
    { name: 'Dealers, against securities (repurchase agreements)', owed: funding.repurchase.owed, rate: funding.repurchase.rate, room: funding.repurchase.room, interest: funding.repurchase.interestLastMonth, note: '' },
    { name: 'The Federal Reserve’s discount window', owed: funding.discountWindow.owed, rate: funding.discountWindow.rate, room: funding.discountWindow.room, interest: funding.discountWindow.interestLastMonth, note: funding.discountWindow.open ? '' : 'Closed to the bank on its capital' },
  ];

  return (
    <DecisionPage {...guide} {...decision} applyLabel="Set funding">
      <Panel title="Funding">
        <Figures className={NOTED}>
          <Figure label="Cash" value={formatMoney(funding.cash)} title={formatMoneyFull(funding.cash)}>
            <span>{`The operating minimum is ${formatMoney(funding.minimumCash)}`}</span>
          </Figure>
          <Figure label="Borrowed, other than deposits" value={formatMoney(funding.borrowed)} />
          <Figure label="Deposits raised in Treasury" value={formatMoney(wholesale.wholesale)}>
            <span>{wholesale.brokeredShare === null ? '' : `Brokered deposits are ${share(wholesale.brokeredShare)} of deposits`}</span>
          </Figure>
          <Figure label="What the bank could lend this month and still pay its way" value={formatMoney(funding.lendingCapacity)} />
          <Figure label="Standing with its lenders" value={CAPITAL_CATEGORY_NAMES[funding.standing.category]}>
            <span>{funding.standing.marketStress > 0.05 ? `Credit markets are strained: lenders without collateral lend less` : 'Credit markets are calm'}</span>
          </Figure>
        </Figures>
      </Panel>

      <ModeControl area="funding" value={mode} notes={modeNotes} onChange={(next) => setDraft((d) => ({ ...d, mode: next }))} onFocus={() => setTopic('mode')} />
      <PolicyPanel who={who} title="Your funding rule">
        <div className={table.stack} onFocus={() => setTopic('fundingRule')}>
          <Checkbox checked={rule.joinHomeLoanBank} onCheckedChange={(checked) => setDraft((d) => ({ ...d, rule: { ...d.rule, joinHomeLoanBank: checked } }))} label="Join the Federal Home Loan Bank once the bank has had to borrow overnight, or stands short of a limit" />
          <Checkbox checked={rule.useNetwork} onCheckedChange={(checked) => setDraft((d) => ({ ...d, rule: { ...d.rule, useNetwork: checked } }))} label="Place large balances through a reciprocal network when the bank is short of its days of survival or over its limit on concentration" />
          <Checkbox checked={rule.bidForPublicFunds} onCheckedChange={(checked) => setDraft((d) => ({ ...d, rule: { ...d.rule, bidForPublicFunds: checked } }))} label={`Bid for local governments’ deposits while loans are more than ${share(view.funding.band.high)} of deposits and capital, and stop once they are under ${share(view.funding.band.low)}`} />
          <p className={table.muted}>
            Whatever is ticked, the rule raises money for a term when liquid assets fall under the board’s floor or the bank would not last the days the board asks for: an advance or brokered certificates, whichever your contingency plan turns to first. The limits
            themselves are set under Bank, Liquidity.
          </p>
        </div>
      </PolicyPanel>
      <RuleStatus>{status}</RuleStatus>

      <Panel title="Operating cash and spare cash">
        <div className={table.fields}>
          <div onFocus={() => setTopic('minimumCashShareOfDeposits')}>
            {mode === 'delegated' ? (
              <Field label="Minimum cash, share of deposits">{() => <span>{`${share(playerDefaults.minimumCashShareOfDeposits)}, set by the treasurer`}</span>}</Field>
            ) : (
              <NumberField label="Minimum cash, share of deposits" hint="When cash would end a month below this, the bank turns to its contingency plan." error={minimumError} suffix="%" value={text} onChange={(minimum) => setDraft((d) => ({ ...d, minimum }))} />
            )}
          </div>
          <div onFocus={() => setTopic('spareCash')}>
            {mode === 'delegated' ? (
              <Field label="Cash above its target">{() => <span>{`${SPARE_CASH_NAMES[policy.inForce.spareCash as SpareCashUse] ?? ''}, as the treasurer has it`}</span>}</Field>
            ) : (
              <Field label="Cash above its target" hint={`The target is ${share(funding.spareCash.targetShareOfAssets)} of assets, set with the investing rule under Securities.${funding.spareCash.lent > 0 ? ` ${formatMoney(funding.spareCash.lent)} is lent overnight at ${rate(funding.spareCash.lentRate)}.` : ''}`}>
                {(control) => <Select {...control} className={cx(table.select)} value={spare} onValueChange={(next) => setDraft((d) => ({ ...d, spare: next }))} options={SPARE_CASH_USES.filter((use) => use !== 'bills' || funding.spareCash.billsOffered).map((use) => ({ value: use, label: SPARE_CASH_NAMES[use] }))} />}
              </Field>
            )}
          </div>
        </div>
      </Panel>

      <Panel title="What the bank owes its lenders" flush>
        <div className={table.scroll}>
          <table className={cx(table.table, table.wrapHead)}>
            <thead>
              <tr>
                <th scope="col">Lender</th>
                <th scope="col" className={table.num}>
                  Owed
                </th>
                <th scope="col" className={table.num}>
                  Rate today
                </th>
                <th scope="col" className={table.num}>
                  Would lend more
                </th>
                <th scope="col" className={table.num}>
                  Interest last month
                </th>
              </tr>
            </thead>
            <tbody>
              {lenders.map((lender) => (
                <tr key={lender.name}>
                  <th scope="row" className={table.lead}>
                    {lender.name}
                    {lender.note ? <div className={table.under}>{lender.note}</div> : null}
                  </th>
                  <td className={table.num}>{formatMoney(lender.owed)}</td>
                  <td className={table.num}>{lender.rate === null ? '' : rate(lender.rate)}</td>
                  <td className={table.num}>{formatMoney(lender.room)}</td>
                  <td className={table.num}>{lender.interest === null ? '' : formatMoney(lender.interest)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className={table.note}>What is owed overnight is set afresh each month: the bank borrows what it is short, from the first step of its contingency plan that will lend, and repays the last first. What each lender would still lend counts what the lenders before it have lent.</p>
      </Panel>

      <Panel title="Federal Home Loan Bank">
        <div className={table.stack}>
          {bank.member ? (
            <Figures className={NOTED}>
              <Figure label="Stock held" value={formatMoney(bank.membershipStock + bank.activityStock)}>
                <span>{`Pays a dividend of ${rate(bank.dividendRate)} a year, each quarter`}</span>
              </Figure>
              <Figure label="Owed" value={formatMoney(bank.overnight + bank.term)}>
                <span>{`${formatMoney(bank.overnight)} overnight, ${formatMoney(bank.term)} for a term`}</span>
              </Figure>
              <Figure label="The most it lends the bank" value={formatMoney(bank.limit)}>
                <span>{`${formatMoney(bank.room)} more today, against the bank’s loans on real estate and its securities`}</span>
              </Figure>
            </Figures>
          ) : (
            <div onFocus={() => setTopic('homeLoanBank')}>
              <Checkbox
                checked={joining}
                disabled={!bank.open && !joining}
                onCheckedChange={(checked) => setDraft((d) => ({ ...d, join: checked }))}
                label={`Join the Federal Home Loan Bank, buying ${formatMoney(bank.stockToJoin)} of its stock`}
              />
              <p className={table.muted}>
                {bank.open
                  ? `A member borrows overnight and for terms of a month to ten years against its loans on real estate and its securities, and holds stock of ${share(bank.activityStockShare, 1)} of what it owes, which pays a dividend. Membership is not given up.`
                  : 'The bank’s capital does not let it join.'}
              </p>
            </div>
          )}
          <div className={table.stack} onFocus={() => setTopic('advanceOrder')}>
            <span className={table.fieldLabel}>Take an advance in the coming month</span>
            <div className={table.fields}>
              <NumberField label="Amount" error={ticketError} prefix="$" suffix="M" value={ticket.amount} onChange={(amount) => setTicket((t) => ({ ...t, amount }))} />
              <Field label="Term, at a fixed rate">
                {(control) => <Select {...control} className={cx(table.fill)} value={ticket.term} onValueChange={(term) => setTicket((t) => ({ ...t, term }))} options={bank.quotes.map((quote) => ({ value: String(quote.termMonths), label: `${termText(quote.termMonths)} at ${rate(quote.rate)}` }))} />}
              </Field>
            </div>
            <div>
              <Button
                disabled={amount === null || !canBorrow}
                onClick={() => {
                  if (amount === null) return;
                  setDraft((d) => ({ ...d, advances: [...(d.advances ?? bank.queued), { amount, termMonths: Number(ticket.term) }] }));
                  setTicket((t) => ({ ...t, amount: '' }));
                }}
              >
                Add the advance
              </Button>
            </div>
            {advances.length > 0 ? (
              <ul className={table.plain}>
                {advances.map((entry, i) => (
                  <li key={i}>
                    <span>{`${formatMoney(entry.amount)} for ${termText(entry.termMonths)}`}</span>
                    <Button variant="quiet" onClick={() => setDraft((d) => ({ ...d, advances: advances.filter((_, j) => j !== i) }))} aria-label={`Remove the advance of ${formatMoney(entry.amount)} for ${termText(entry.termMonths)}`}>
                      Remove
                    </Button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={table.muted}>No advance is waiting to be taken.</p>
            )}
            {dueSoon.length > 0 ? <p className={table.muted}>{`Advances come due: ${dueSoon.join(', ')}.`}</p> : null}
          </div>
        </div>
      </Panel>

      <Panel title="Deposits raised in Treasury" flush>
        <div className={table.scroll} onFocus={() => setTopic('wholesaleCertificates')}>
          <table className={cx(table.table, table.wrapHead)}>
            <thead>
              <tr>
                <th scope="col">Certificates</th>
                <th scope="col" className={table.num}>
                  Outstanding
                </th>
                <th scope="col">New ones run for</th>
                <th scope="col" className={table.num}>
                  Sell in the coming month, $M
                </th>
                <th scope="col">As they come due</th>
              </tr>
            </thead>
            <tbody>
              {wholesale.certificates.map((c) => (
                <tr key={c.id}>
                  <th scope="row" className={table.lead}>
                    {c.name}
                    <div className={table.under}>{c.allowed ? c.description : 'A bank must be well capitalized to sell or renew them.'}</div>
                  </th>
                  <td className={cx(table.num, table.figure)}>
                    {formatMoney(c.balance)}
                    {c.balance > 0 ? <span className={table.under}>{`Paying ${rate(c.paid)}; ${formatMoney(c.dueWithinYear)} due within a year`}</span> : null}
                  </td>
                  <td>
                    <Select className={cx(table.select)} aria-label={`${c.name}: term of those sold`} value={String(termOf(c))} onValueChange={(value) => setDraft((d) => ({ ...d, term: { ...d.term, [c.id]: Number(value) } }))} options={[...new Set([...c.quotes.map((quote) => quote.termMonths), c.termMonths])].sort((a, b) => a - b).map((months) => ({ value: String(months), label: `${termText(months)}${c.quotes.find((quote) => quote.termMonths === months) ? ` at ${rate(c.quotes.find((quote) => quote.termMonths === months)?.rate ?? 0)}` : ''}` }))} />
                  </td>
                  <td className={cx(table.num, table.figure)}>
                    <TextField numeric inputMode="decimal" className={table.rateInput} aria-label={`${c.name}: sell in the coming month, millions of dollars`} aria-invalid={sellError(c) ? true : undefined} title={sellError(c)} value={sellText(c)} onChange={(e) => setDraft((d) => ({ ...d, sell: { ...d.sell, [c.id]: e.target.value } }))} />
                    <span className={table.under}>{`Up to ${formatMoney(c.mostThisMonth)}`}</span>
                  </td>
                  <td>
                    <Checkbox checked={renewOf(c)} disabled={!c.allowed && !renewOf(c)} onCheckedChange={(checked) => setDraft((d) => ({ ...d, renew: { ...d.renew, [c.id]: checked } }))} label="Sell again" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {firstSaleError ? (
          <p className={cx(table.note, table.error)} role="alert">
            {firstSaleError}
          </p>
        ) : null}
        {publicFunds ? (
          <div className={table.noteBlock} onFocus={() => setTopic('publicFunds')}>
            <Checkbox checked={bid} onCheckedChange={(checked) => setDraft((d) => ({ ...d, bid: checked }))} label="Bid for the deposits of local governments" />
            {bid ? (
              <div className={table.inlineField}>
                <NumberField label="Bid, against the federal funds rate" hint={`Comes to ${rate(publicFunds.rate + ((spread ?? publicFunds.spread) - publicFunds.spread))} today. Local governments in the bank’s markets are paid ${rate(publicFunds.marketRate)}.`} error={spreadError} suffix="bps" inputMode="numeric" value={spreadText} onChange={(spread) => setDraft((d) => ({ ...d, spread }))} />
              </div>
            ) : null}
            <p className={table.muted}>
              {`The bank holds ${formatMoney(publicFunds.balance)} of public funds. Each dollar must be secured by ${publicFunds.collateralMultiple.toFixed(2)} dollars of securities pledged to the depositor: ${formatMoney(publicFunds.pledged)} is pledged, and the bank’s free securities could secure ${formatMoney(publicFunds.room)} more. The money follows the rate: it comes to the best bid and leaves when it is outbid.`}
            </p>
          </div>
        ) : null}
        {wholesale.reciprocal ? (
          <div className={table.noteBlock} onFocus={() => setTopic('reciprocal')}>
            <Checkbox checked={network} disabled={!wholesale.wellCapitalized && !network} onCheckedChange={(checked) => setDraft((d) => ({ ...d, network: checked }))} label="Place large customers’ balances through a reciprocal network" />
            <p className={table.muted}>
              {`${formatMoney(wholesale.reciprocal.balance)} is placed. The customers a network serves hold ${formatMoney(wholesale.reciprocal.uninsuredOfItsCustomers)} over the insurance limit with the bank. The network charges ${formatBps(wholesale.reciprocal.networkFee)} a year on what is placed${wholesale.wellCapitalized ? '' : '; it takes a bank that is well capitalized'}.`}
            </p>
          </div>
        ) : null}
      </Panel>

      <Panel title="Collateral">
        <div className={table.stack}>
          <Figures className={NOTED}>
            <Figure label="Securities, at market value" value={formatMoney(funding.collateral.securities)} />
            <Figure label="Pledged for secured deposits" value={formatMoney(funding.collateral.forDeposits)} />
            <Figure label="For repurchase agreements" value={formatMoney(funding.collateral.forRepurchase)} />
            <Figure label="For the Home Loan Bank, beyond what loans secure" value={formatMoney(funding.collateral.forAdvances)} />
            <Figure label="For the discount window, beyond what loans secure" value={formatMoney(funding.collateral.forDiscountWindow)} />
            <Figure label="Free" value={formatMoney(funding.collateral.free)}>
              <span>{`${formatMoney(funding.collateral.freeToSell)} of it could be sold today`}</span>
            </Figure>
            <Figure label="What loans on real estate secure at the Home Loan Bank" value={formatMoney(funding.collateral.loansAtHomeLoanBank)} />
            <Figure label="What the other loans secure at the discount window" value={formatMoney(funding.collateral.loansAtDiscountWindow)} />
            {funding.collateral.short > 0 ? <Figure label="Borrowed beyond what collateral secures" value={formatMoney(funding.collateral.short)} /> : null}
          </Figures>
          <p className={table.muted}>Nothing is pledged by hand: what must stay pledged is reckoned from what the bank owes each secured lender and depositor, each at its own haircuts. What is pledged is not sold.</p>
        </div>
      </Panel>

      <Panel title="Capital framework">
        <div className={table.stack} onFocus={() => setTopic('cblrElected')}>
          <Checkbox checked={cblr} onCheckedChange={(checked) => setDraft((d) => ({ ...d, cblr: checked }))} label="Elect the community bank leverage ratio framework" />
          <p className={table.muted}>The election is yours to make in every mode.</p>
        </div>
      </Panel>
      <p className={table.muted}>
        {`The order the bank turns to its lenders in when cash is short (${policy.inForce.waterfall.filter((entry) => entry.use).slice(0, 2).map((entry) => FUNDING_STEP_NAMES[entry.step].toLowerCase()).join(', then ')}, and so on) is on Contingency plan. Membership, an advance ordered and what is raised here are yours in every control mode.`}
      </p>
    </DecisionPage>
  );
}

export function FundingScreen() {
  const view = useView((engine) => engine.decisions(), []);
  const funding = useView((engine) => engine.funding(), []);
  const wholesale = useView((engine) => engine.wholesale(), []);
  return view && funding && wholesale ? <Editor view={view} funding={funding} wholesale={wholesale} /> : null;
}
