import type { ApprovalView, DecisionPatch, GuaranteedProductView, PartnerOfferView, PartnerProgramView, ProgramsView } from '@denovo/sim';
import { Checkbox, Field, Figure, Figures, Panel, Select, cx, formatMoney, formatMoneyFull, formatPercent } from '@denovo/ui';
import { useMemo, useState } from 'react';
import { DecisionPage } from '../components/DecisionPage';
import { useGame } from '../state/game';
import { useImpact } from '../state/use-impact';
import { useView } from '../state/use-view';
import table from './decision-table.module.css';

const TOPICS = {
  programs: 'Guaranteed lending and partners',
  approvals: 'Approvals to lend under a guarantee',
  partnerDevelopment: 'Finding partners',
  partnerPrograms: 'Partner programs',
} as const;

/** The most the bank takes from a partner in a month, as shares of what the partner expects to send; 0 is no limit. */
const LIMITS = [0, 0.75, 0.5, 0.25] as const;

const share = (value: number, decimals = 0) => formatPercent(value, { kind: 'ratio', decimals });
const months = (value: number) => (value === 1 ? '1 month' : `${String(value)} months`);
/** Early defaults against the bank's own loans of the kind: 1.2 as "20% more", 0.85 as "15% fewer". */
const against = (multiple: number) => (Math.abs(multiple - 1) < 0.005 ? 'The same' : `${share(Math.abs(multiple - 1))} ${multiple > 1 ? 'more' : 'fewer'}`);
const APPROVAL_STANDING: Record<GuaranteedProductView['standing'], string> = { offered: 'Offered', opening: 'Being added', available: 'Can be added under Products', approval: 'Waits for the approval' };

/** What the bank is to take from a partner: how many credit tiers, strongest first, and the most in a month as a share of what the partner expects to send (0: no limit). */
interface Terms {
  readonly tiers: number;
  readonly limit: number;
}

interface Draft {
  /** By approval id: whether to apply in the coming month. */
  readonly apply: Readonly<Record<string, boolean>>;
  readonly development: string | null;
  /** By offer: the terms it is to be taken on at, or null to leave it. */
  readonly accept: Readonly<Record<number, Terms | null>>;
  /** By program: new terms, or 'end'. */
  readonly change: Readonly<Record<number, Terms | 'end'>>;
}
const EMPTY: Draft = { apply: {}, development: null, accept: {}, change: {} };
type PartnerActionPatch = NonNullable<DecisionPatch['partnerActions']>[number];

/** A monthly limit in dollars as the nearest of the shares offered here. */
const limitOf = (cap: number, volume: number) => (cap <= 0 || volume <= 0 ? 0 : LIMITS.reduce((best, entry) => (entry > 0 && Math.abs(entry - cap / volume) < Math.abs(best - cap / volume) ? entry : best), 1));
const capOf = (terms: Terms, volume: number) => (terms.limit > 0 ? Math.round(volume * terms.limit * 100) : 0);
const sameTerms = (a: Terms | null, b: Terms | null) => (a === null || b === null ? a === b : a.tiers === b.tiers && a.limit === b.limit);

function Editor({ view }: { readonly view: ProgramsView }) {
  const submit = useGame((s) => s.submit);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [topic, setTopic] = useState<keyof typeof TOPICS>('programs');
  const all = view.tiers.length;
  const level = draft.development ?? view.development.level;
  const chosenLevel = view.development.levels.find((entry) => entry.id === level);

  const applying = (approval: ApprovalView) => draft.apply[approval.id] ?? approval.queued;
  /** The terms an offer is queued to be taken on at, as the game has it. */
  const queuedTerms = (offer: PartnerOfferView): Terms | null => (offer.queued ? { tiers: offer.queued.tiers, limit: limitOf(offer.queued.cap, offer.volume) } : null);
  const acceptOf = (offer: PartnerOfferView): Terms | null => (offer.id in draft.accept ? (draft.accept[offer.id] ?? null) : queuedTerms(offer));
  /** A program's terms once the month is played, as the game has it: what is queued for it, or what it has. */
  const standing = (program: PartnerProgramView): Terms | 'end' => (program.queued?.kind === 'end' ? 'end' : program.queued ? { tiers: program.queued.tiers, limit: limitOf(program.queued.cap, program.volume) } : { tiers: program.tiers, limit: limitOf(program.cap, program.volume) });
  const changeOf = (program: PartnerProgramView): Terms | 'end' => draft.change[program.id] ?? standing(program);
  const termsOf = (program: PartnerProgramView): Terms => {
    const wanted = changeOf(program);
    return wanted === 'end' ? { tiers: program.tiers, limit: limitOf(program.cap, program.volume) } : wanted;
  };

  const patch = useMemo<DecisionPatch | null>(() => {
    const next: { approvals?: string[]; partners?: { development: string }; partnerActions?: PartnerActionPatch[] } = {};
    if (view.approvals.some((approval) => (draft.apply[approval.id] ?? approval.queued) !== approval.queued)) next.approvals = view.approvals.filter((approval) => draft.apply[approval.id] ?? approval.queued).map((approval) => approval.id);
    if (draft.development !== null && draft.development !== view.development.level) next.partners = { development: draft.development };
    const offersChanged = view.offers.some((offer) => !sameTerms(acceptOf(offer), queuedTerms(offer)));
    const programsChanged = view.programs.some((program) => {
      const wanted = changeOf(program);
      const now = standing(program);
      return wanted === 'end' || now === 'end' ? wanted !== now : !sameTerms(wanted, now);
    });
    if (offersChanged || programsChanged) {
      // The queue is sent whole: every offer to take on and every program to change or end when the month is played.
      next.partnerActions = [
        ...view.offers.flatMap((offer): PartnerActionPatch[] => {
          const terms = acceptOf(offer);
          return terms ? [{ kind: 'accept' as const, offer: offer.id, tiers: terms.tiers, cap: offer.exclusive ? 0 : capOf(terms, offer.volume) }] : [];
        }),
        ...view.programs.flatMap((program): PartnerActionPatch[] => {
          const wanted = changeOf(program);
          if (wanted === 'end') return [{ kind: 'end' as const, program: program.id }];
          const held = { tiers: program.tiers, limit: limitOf(program.cap, program.volume) };
          return sameTerms(wanted, held) ? [] : [{ kind: 'set' as const, program: program.id, tiers: wanted.tiers, cap: program.exclusive ? 0 : capOf(wanted, program.volume) }];
        }),
      ];
    }
    return Object.keys(next).length > 0 ? next : null;
    // The helpers read only the draft and the view.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, view]);
  const impact = useImpact(patch);
  const taking = view.offers.filter((offer) => acceptOf(offer) !== null).length;
  const problem = taking > view.room ? `The bank may run ${String(view.room + view.programs.length)} programs at once: take on ${String(view.room)} at most.` : null;

  const tierOptions = Array.from({ length: all }, (_, i) => all - i).map((count) => ({ value: String(count), label: count === all ? 'Every credit tier' : count === 1 ? 'The strongest tier only' : `The ${String(count)} strongest tiers` }));
  const limitOptions = (volume: number) => LIMITS.map((entry) => ({ value: String(entry), label: entry === 0 ? 'No monthly limit' : `Up to ${formatMoney(volume * entry)} a month` }));
  /** The share of a partner's borrowers in the tiers taken. */
  const taken = (mix: readonly number[], tiers: number) => mix.slice(0, tiers).reduce((sum, part) => sum + part, 0);
  const guaranteed = view.approvals.flatMap((approval) => approval.products.map((product) => ({ approval, product })));

  return (
    <DecisionPage
      topic={topic}
      topicLabel={TOPICS[topic]}
      impact={impact}
      dirty={patch !== null}
      problem={problem}
      applyLabel="Set programs"
      onApply={() => {
        if (patch) void submit(patch).then((result) => (result.ok ? setDraft(EMPTY) : undefined));
      }}
      onReset={() => setDraft(EMPTY)}
    >
      <Panel title="Lending under a government guarantee" flush>
        <div className={table.scroll}>
          <table className={cx(table.table, table.wrapHead)}>
            <thead>
              <tr>
                <th scope="col">Approval</th>
                <th scope="col" className={table.num}>
                  Costs
                </th>
                <th scope="col">Where it stands</th>
                <th scope="col">Apply</th>
              </tr>
            </thead>
            <tbody>
              {view.approvals.map((approval) => (
                <tr key={approval.id} onFocus={() => setTopic('approvals')}>
                  <th scope="row" className={table.lead}>
                    <div>{approval.label}</div>
                    <div className={table.under}>
                      {approval.what} Given by {approval.agency}.
                    </div>
                  </th>
                  <td className={cx(table.num, table.figure)}>
                    {`${formatMoney(approval.applicationCost)} to apply`}
                    <span className={table.under}>{`${formatMoney(approval.annualCost)} a year to hold`}</span>
                  </td>
                  <td className={table.prose}>
                    {approval.standing === 'held' ? 'Approved' : approval.standing === 'applied' ? `Applied for: decided ${approval.decidedInMonths === 0 ? 'in the coming month' : `in ${months(approval.decidedInMonths ?? 0)}`}` : applying(approval) ? `Decided ${months(approval.leadMonths)} after you apply` : 'Not applied for'}
                  </td>
                  <td>{approval.standing === 'none' ? <Checkbox checked={applying(approval)} disabled={!view.approvalsAllowed && !applying(approval)} onCheckedChange={(checked) => setDraft((d) => ({ ...d, apply: { ...d.apply, [approval.id]: checked } }))} label={<span className="sr-only">{`Apply to be ${approval.label}`}</span>} /> : null}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className={table.note}>
          {view.approvalsAllowed
            ? 'An agency decides on the bank’s capital when the application’s months are up: a bank that is no longer at least adequately capitalized then is refused, and the fee is not returned. An approval, once given, is kept.'
            : 'The bank is short of capital: an agency would refuse it, so it cannot apply until it is at least adequately capitalized again.'}
        </p>
      </Panel>

      <Panel title="What each guarantee gives" flush>
        <div className={table.scroll}>
          <table className={cx(table.table, table.wrapHead)}>
            <thead>
              <tr>
                <th scope="col">Loan type</th>
                <th scope="col" className={table.num}>
                  Guaranteed
                </th>
                <th scope="col" className={table.num}>
                  Risk weight
                </th>
                <th scope="col" className={table.num}>
                  A default loses
                </th>
                <th scope="col" className={table.num}>
                  Borrower pays at closing
                </th>
                <th scope="col" className={table.num}>
                  Bank pays a year
                </th>
              </tr>
            </thead>
            <tbody>
              {guaranteed.map(({ approval, product }) => (
                <tr key={product.id} onFocus={() => setTopic('approvals')}>
                  <th scope="row" className={table.lead}>
                    <div>{product.name}</div>
                    <div className={table.under}>
                      {APPROVAL_STANDING[product.standing]}
                      {product.standing === 'approval' ? `: ${approval.label}` : ''}
                      {product.balance > 0 ? `. ${formatMoney(product.balance)} owed` : ''}
                      {product.spreadCap !== null ? `. May charge ${share(product.spreadCap, 2)} over its benchmark at most, across the sizes its loans come in` : ''}
                    </div>
                  </th>
                  <td className={table.num}>{share(product.guaranteed)}</td>
                  <td className={cx(table.num, table.figure)}>
                    {share(product.riskWeight, 1)}
                    <span className={table.under}>{`${share(product.plainRiskWeight)} without`}</span>
                  </td>
                  <td className={table.num} title="Of what is owed, in ordinary times, the guarantee counted.">
                    {share(product.lossOnDefault)}
                  </td>
                  <td className={table.num}>{share(product.upfrontFee, 2)}</td>
                  <td className={table.num} title={product.feesLastMonth > 0 ? `${formatMoney(product.feesLastMonth)} last month.` : undefined}>
                    {product.annualFee > 0 ? share(product.annualFee, 2) : 'Nothing'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className={table.note}>
          The guaranteed part of a loan is weighted at 20% in the bank’s risk-weighted assets, and when a loan defaults the agency makes good its part of the loss. Fees are shares of the whole loan. A guaranteed loan is for the borrowers who want one: it brings its own
          share of its market’s lending, and does not stand in for the market’s other loans.
        </p>
      </Panel>

      <Panel title="Partners who send loans">
        <div className={table.stack}>
          <Figures>
            <Figure label="Lent through partners last month" value={formatMoney(view.totals.partnerLent)} />
            <Figure label="Paid to partners last month" value={formatMoney(view.totals.partnerFees)} />
            <Figure label="Paid to partners and not yet expensed" value={formatMoney(view.totals.feesNotExpensed)} title={formatMoneyFull(view.totals.feesNotExpensed)} />
            <Figure label="Paid to guarantors last month" value={formatMoney(view.totals.guaranteeFees)} />
          </Figures>
          <div className={table.fields} onFocus={() => setTopic('partnerDevelopment')}>
            <Field
              label="Finding partners"
              hint={chosenLevel && chosenLevel.costPerQuarter > 0 ? `${formatMoney(chosenLevel.costPerQuarter)} a quarter, for about ${chosenLevel.offersPerQuarter === 1 ? 'one offer' : `${String(chosenLevel.offersPerQuarter)} offers`} a quarter. Offers arrive at each quarter’s end.` : 'Nothing is spent, and no partner comes forward.'}
            >
              {(control) => <Select {...control} className={cx(table.select)} value={level} onValueChange={(value) => setDraft((d) => ({ ...d, development: value }))} options={view.development.levels.map((entry) => ({ value: entry.id, label: entry.label }))} />}
            </Field>
          </div>
          <p className={table.muted}>
            A partner finds the borrowers: car dealers, a student lender, an online marketplace, contractors. The bank makes the loans at the partner’s rate and pays the partner a fee on each, which is written off against the loans’ interest over their lives. Its own lenders
            take no part, so these loans do not use up what its offices can close.
          </p>
        </div>
      </Panel>

      <Panel title="Offers" flush>
        {view.offers.length === 0 ? (
          <p className={table.note}>{view.development.level === 'none' && level === 'none' ? 'No partner has made an offer. Spend on finding partners, above, and offers arrive at the end of each quarter.' : 'No offer stands at present. The next arrive at the end of the quarter.'}</p>
        ) : (
          <div className={table.scroll}>
            <table className={cx(table.table, table.wrapHead)}>
              <thead>
                <tr>
                  <th scope="col">Partner</th>
                  <th scope="col" className={table.num}>
                    Sends a month
                  </th>
                  <th scope="col" className={table.num}>
                    Rate
                  </th>
                  <th scope="col" className={table.num}>
                    Early defaults it reports
                  </th>
                  <th scope="col">Take it on</th>
                </tr>
              </thead>
              <tbody>
                {view.offers.map((offer) => {
                  const terms = acceptOf(offer);
                  return (
                    <tr key={offer.id} onFocus={() => setTopic('partnerPrograms')}>
                      <th scope="row" className={table.lead}>
                        <div>{offer.name}</div>
                        <div className={table.under}>{`${offer.typeLabel}. ${formatMoney(offer.onboardingCost)} to set up, ${formatMoney(offer.annualCost)} a year to oversee.`}</div>
                      </th>
                      <td className={cx(table.num, table.figure)} title="The share of its borrowers in the three strongest credit tiers is under the figure.">
                        {formatMoney(offer.volume)}
                        <span className={table.under}>{`${share(taken(offer.mix, 3))} in the top 3 tiers`}</span>
                      </td>
                      <td className={cx(table.num, table.figure)} title={`For a borrower of middling credit: ${formatPercent(Math.abs(offer.premium))} ${offer.premium >= 0 ? 'over' : 'under'} what the bank would charge the same borrower.`}>
                        {formatPercent(offer.rate)}
                        <span className={table.under}>{`its fee ${share(offer.fee, 2)}`}</span>
                      </td>
                      <td className={cx(table.num, table.figure)} title="Against loans of the kind a bank makes itself.">
                        {against(offer.history)}
                        <span className={table.under}>{`its figures: ${offer.dataQuality.toLowerCase()}`}</span>
                      </td>
                      <td className={table.controls}>
                        <div className={table.stacked}>
                          <Checkbox checked={terms !== null} onCheckedChange={(checked) => setDraft((d) => ({ ...d, accept: { ...d.accept, [offer.id]: checked ? { tiers: all, limit: 0 } : null } }))} label={`Take on ${offer.name}`} />
                          {terms ? (
                            <>
                              <Select className={cx(table.select)} aria-label={`${offer.name}: credit tiers taken`} value={String(terms.tiers)} onValueChange={(value) => setDraft((d) => ({ ...d, accept: { ...d.accept, [offer.id]: { ...terms, tiers: Number(value) } } }))} options={tierOptions} />
                              {offer.exclusive ? null : (
                                <Select className={cx(table.select)} aria-label={`${offer.name}: monthly limit`} value={String(terms.limit)} onValueChange={(value) => setDraft((d) => ({ ...d, accept: { ...d.accept, [offer.id]: { ...terms, limit: Number(value) } } }))} options={limitOptions(offer.volume)} />
                              )}
                              <span className={table.under}>{`${share(taken(offer.mix, terms.tiers))} of its borrowers${offer.exclusive ? ', with no monthly limit: it sends the bank all its loans' : ''}. Loans begin ${months(view.onboardingMonths)} after it is taken on.`}</span>
                            </>
                          ) : (
                            <span className={table.under}>{`${offer.exclusive ? 'It wants the bank to take all it sends. ' : ''}${offer.expiresInMonths === 0 ? 'Lapses after the coming month.' : `Stands for ${months(offer.expiresInMonths + 1)} more.`}`}</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className={table.note}>
          What a partner says of its early defaults is its own account. Where its figures are good the account is near the truth; where they are poor it may be far off, and leans the partner’s way. Only the loans it sends show what it is worth. The bank may run{' '}
          {String(view.room + view.programs.length)} programs at once.
        </p>
      </Panel>

      <Panel title="Programs" flush>
        {view.programs.length === 0 ? (
          <p className={table.note}>The bank has taken on no partner.</p>
        ) : (
          <div className={table.scroll}>
            <table className={cx(table.table, table.wrapHead)}>
              <thead>
                <tr>
                  <th scope="col">Partner</th>
                  <th scope="col" className={table.num}>
                    Lent so far
                  </th>
                  <th scope="col" className={table.num}>
                    Early defaults the bank has seen
                  </th>
                  <th scope="col">The bank takes</th>
                  <th scope="col">End it</th>
                </tr>
              </thead>
              <tbody>
                {view.programs.map((program) => {
                  const ending = changeOf(program) === 'end';
                  const terms = termsOf(program);
                  return (
                    <tr key={program.id} onFocus={() => setTopic('partnerPrograms')}>
                      <th scope="row" className={table.lead}>
                        <div>{program.name}</div>
                        <div className={table.under}>
                          {`${program.typeLabel}, at ${formatPercent(program.rate)} for a fee of ${share(program.fee, 2)}. ${program.standing === 'settingUp' ? `Being set up: loans begin ${program.opensInMonths === 0 ? 'in the coming month' : `in ${months(program.opensInMonths)}`}.` : 'Sending loans.'}`}
                        </div>
                      </th>
                      <td className={cx(table.num, table.figure)} title={`It expects to send ${formatMoney(program.volume)} a month.`}>
                        {formatMoney(program.lent)}
                        <span className={table.under}>{`${formatMoney(program.lastMonth)} last month`}</span>
                      </td>
                      <td className={cx(table.num, table.figure)} title="Against the bank’s own loans of the kind. The more loans the program has made, the nearer this is to the truth.">
                        {program.seen === null ? 'Too soon to say' : against(program.seen)}
                        <span className={table.under}>{`it reported ${against(program.history).toLowerCase()}`}</span>
                      </td>
                      <td className={table.controls}>
                        <div className={table.stacked}>
                          <Select className={cx(table.select)} aria-label={`${program.name}: credit tiers taken`} disabled={ending} value={String(terms.tiers)} onValueChange={(value) => setDraft((d) => ({ ...d, change: { ...d.change, [program.id]: { ...terms, tiers: Number(value) } } }))} options={tierOptions} />
                          {program.exclusive ? (
                            <span className={table.under}>It sends all its loans, with no limit</span>
                          ) : (
                            <Select className={cx(table.select)} aria-label={`${program.name}: monthly limit`} disabled={ending} value={String(terms.limit)} onValueChange={(value) => setDraft((d) => ({ ...d, change: { ...d.change, [program.id]: { ...terms, limit: Number(value) } } }))} options={limitOptions(program.volume)} />
                          )}
                        </div>
                      </td>
                      <td>
                        <Checkbox
                          checked={ending}
                          onCheckedChange={(checked) => setDraft((d) => ({ ...d, change: { ...d.change, [program.id]: checked ? 'end' : { tiers: program.tiers, limit: limitOf(program.cap, program.volume) } } }))}
                          label={<span className="sr-only">{`End the program with ${program.name}`}</span>}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className={table.note}>A program ended sends no more loans from the coming month. The loans it has sent stay on the books and are repaid on their terms; they are with the bank’s other loans of their type on Credit quality and Portfolio and vintages.</p>
      </Panel>

      <Panel title="The kinds of partner" flush>
        <div className={table.scroll}>
          <table className={table.table}>
            <thead>
              <tr>
                <th scope="col">Kind</th>
                <th scope="col">What it is</th>
                <th scope="col">Its loans</th>
              </tr>
            </thead>
            <tbody>
              {view.kinds.map((kind) => (
                <tr key={kind.id}>
                  <th scope="row" className={table.wrap}>
                    {kind.label}
                  </th>
                  <td className={table.prose}>{kind.what}</td>
                  <td className={table.prose}>{kind.productName}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
      <p className={table.muted}>Approvals and partners stay where you set them in every control mode.</p>
    </DecisionPage>
  );
}

export function ProgramsScreen() {
  const view = useView((engine) => engine.programs(), []);
  return view ? <Editor view={view} /> : null;
}
