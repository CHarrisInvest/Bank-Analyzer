import { APPLICATION_KINDS, CHARTERS, LOAN_FAMILIES, applicationsConfig, loanProducts, type Charter, type LoanFamily } from '@denovo/config';
import type { ApplicationsView, BusinessPlanView, DecisionPatch, DecisionsView } from '@denovo/sim';
import { Checkbox, Field, Figure, Figures, Panel, Select, cx, formatMoney, formatNumber } from '@denovo/ui';
import { useMemo } from 'react';
import { DecisionPage } from '../../components/DecisionPage';
import { NOTED } from '../../components/noted';
import { NumberField, asPercent, readPercent } from '../../components/NumberField';
import { monthNameAt, monthShortAt, share } from '../../figures';
import { CAPITAL_CATEGORY_NAMES, CHARTER_NAMES, LOAN_FAMILY_NAMES } from '../../labels';
import { ACTION_NAMES, APPLICATION_LABELS, BAR_TEXT, EXAMINER_NAMES, ODDS_PART_NAMES, WINDOW_TEXT, craRatingName, ratingText } from '../../regulation';
import { useGame } from '../../state/game';
import { useDecision, useDraft, useTopics } from '../../state/use-decision';
import { useView } from '../../state/use-view';
import { TableScroll } from '../../components/TableScroll';
import table from '../decision-table.module.css';
import { LineReviewsOfGame } from './LineRules';

const TOPICS = {
  brokeredWaiver: 'The FDIC’s waiver to take brokered deposits',
  charterConversion: 'A conversion to another charter',
  planAmendment: 'An amended business plan',
} as const;

const KEEP = 'keep';

interface Draft {
  readonly waiver: boolean | null;
  readonly charter: Charter | typeof KEEP | null;
  readonly amend: boolean | null;
  readonly assets: string | null;
  readonly wholesale: string | null;
  readonly families: Readonly<Partial<Record<LoanFamily, boolean>>>;
  readonly partners: boolean | null;
}
const EMPTY: Draft = { waiver: null, charter: null, amend: null, assets: null, wholesale: null, families: {}, partners: null };

const { mostAssets, mostWholesale } = applicationsConfig.planAmendment;
/** The first loan product of each kind of lending: an amended plan names a product for its kind. */
const FIRST_OF = new Map(LOAN_FAMILIES.map((family) => [family, loanProducts.find((product) => product.family === family)?.id ?? '']));
const FAMILY_OF = new Map(loanProducts.map((product) => [product.id, product.family]));

/** Where the bank stands to ask for the waiver, in a sentence. */
const WAIVER_STANDING: Record<ApplicationsView['waiver']['standing'], string> = {
  notNeeded: 'A well-capitalized bank takes brokered deposits without one.',
  undercapitalized: 'An undercapitalized bank may not take brokered deposits at all.',
  held: 'The bank holds the waiver.',
  busy: 'An application is pending, or one was refused within the last months.',
  open: 'The bank is adequately capitalized: brokered deposits need the waiver.',
};

function Editor({ view, decisions, plan }: { readonly view: ApplicationsView; readonly decisions: DecisionsView; readonly plan: BusinessPlanView }) {
  const shell = useGame((s) => s.shell);
  const [draft, setDraft, reset] = useDraft(EMPTY);
  const [guide, setTopic] = useTopics(TOPICS, 'brokeredWaiver');
  const now = shell?.month ?? { period: 0, year: 2026, monthOfYear: 7 };
  const at = (period: number) => monthNameAt(now, period);
  const queued = decisions.filings;
  const restricted = view.kinds.charter.barred === 'restricted';
  const busy = (kind: (typeof APPLICATION_KINDS)[number]) => view.pending.some((entry) => entry.kind === kind);

  const waiver = draft.waiver ?? queued.brokeredWaiver;
  const charter = draft.charter ?? queued.charter ?? KEEP;
  const amend = draft.amend ?? queued.planAmendment !== null;
  const assetsText = draft.assets ?? asPercent(queued.planAmendment?.assets ?? 1);
  const wholesaleText = draft.wholesale ?? asPercent(queued.planAmendment?.wholesale ?? 0);
  const assets = readPercent(assetsText, { min: 100, max: mostAssets * 100 });
  const wholesale = readPercent(wholesaleText, { min: 0, max: mostWholesale * 100 });
  const coveredFamilies = new Set(plan.loanProducts.map((id) => FAMILY_OF.get(id)));
  const addable = LOAN_FAMILIES.filter((family) => !coveredFamilies.has(family) && (FIRST_OF.get(family) ?? '') !== '');
  const queuedFamilies = new Set((queued.planAmendment?.loans ?? []).map((id) => FAMILY_OF.get(id)));
  const familyOn = (family: LoanFamily) => draft.families[family] ?? queuedFamilies.has(family);
  const partners = draft.partners ?? queued.planAmendment?.partners ?? false;
  const asksSomething = (assets ?? 1) > 1 + 1e-9 || (wholesale ?? 0) > 1e-9 || addable.some(familyOn) || (partners && !plan.partners);
  const problem = amend
    ? assets === null
      ? `Enter the plan’s assets for the quarters to come, from 100% to ${asPercent(mostAssets)}% of what it has.`
      : wholesale === null
        ? `Enter the wholesale funding to add, from 0 to ${asPercent(mostWholesale)} points of assets.`
        : !asksSomething
          ? 'An amended plan must ask for something: more growth, wholesale funding, a kind of lending or partners.'
          : null
    : null;

  const patch = useMemo<DecisionPatch | null>(() => {
    const wanted = {
      ...(queued.bhc ? {bhc:true} : {}),
      ...(queued.fhc ? {fhc:true} : {}),
      ...(queued.support !== undefined ? {support:queued.support} : {}),
      ...(waiver ? { brokeredWaiver: true } : {}),
      ...(charter !== KEEP ? { charter } : {}),
      ...(amend && assets !== null && wholesale !== null ? { planAmendment: { assets, wholesale, loans: addable.filter(familyOn).map((family) => FIRST_OF.get(family) ?? ''), partners: partners && !plan.partners } } : {}),
    };
    const same =
      waiver === queued.brokeredWaiver &&
      (charter === KEEP ? null : charter) === queued.charter &&
      amend === (queued.planAmendment !== null) &&
      (!amend || (queued.planAmendment !== null && Math.abs((assets ?? 1) - queued.planAmendment.assets) < 1e-9 && Math.abs((wholesale ?? 0) - queued.planAmendment.wholesale) < 1e-9 && partners === queued.planAmendment.partners && addable.every((family) => familyOn(family) === queuedFamilies.has(family))));
    return same ? null : { filings: wanted };
    // `familyOn` reads the draft, which is listed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, queued, plan.partners]);
  const decision = useDecision(patch, reset, { problem });
  const standing = view.standing;
  const ask = view.kinds;

  return (
    <DecisionPage {...guide} {...decision} applyLabel="File the applications">
      <Panel title="What the regulator reads">
        <div className={table.stack}>
          <Figures className={NOTED}>
            <Figure label="The last examination’s composite rating" value={standing.composite === null ? 'Not yet examined' : ratingText(standing.composite)} />
            <Figure label="Capital category" value={CAPITAL_CATEGORY_NAMES[standing.category]} />
            <Figure label="Rating under the Community Reinvestment Act" value={standing.cra === null ? 'Not yet evaluated' : craRatingName(standing.cra)} />
            <Figure label="Enforcement action" value={ACTION_NAMES[standing.action]} />
          </Figures>
          <p className={table.muted}>{`Each application is decided its months after it is filed, on the bank as it then stands. The law’s bars hold whatever the odds; a bank refused waits ${String(applicationsConfig.reapplyMonths)} months to ask for the same again.`}</p>
        </div>
      </Panel>

      <Panel title="Pending and decided" flush>
        {view.pending.length + view.decided.length > 0 ? (
          <TableScroll plain label="Pending and decided, sideways">
            <table className={cx(table.table, table.wrapHead)}>
              <thead>
                <tr>
                  <th scope="col">Application</th>
                  <th scope="col">Filed</th>
                  <th scope="col">Decided</th>
                  <th scope="col" className={table.num}>
                    Odds
                  </th>
                  <th scope="col" className={table.num}>
                    Cost
                  </th>
                </tr>
              </thead>
              <tbody>
                {view.pending.map((entry) => (
                  <tr key={`pending-${String(entry.id)}`}>
                    <th scope="row" className={table.lead}>
                      {APPLICATION_LABELS[entry.kind]}
                      <div className={table.under}>{entry.label}</div>
                    </th>
                    <td>{monthShortAt(now, entry.filed)}</td>
                    <td>{`Pending: due ${monthShortAt(now, entry.decides)}`}</td>
                    <td className={cx(table.num, table.figure)}>
                      {share(entry.odds)}
                      {entry.barred ? <span className={table.under}>{BAR_TEXT[entry.barred]}</span> : null}
                    </td>
                    <td className={table.num}>{formatMoney(entry.cost)}</td>
                  </tr>
                ))}
                {[...view.decided].reverse().map((entry) => (
                  <tr key={`decided-${String(entry.id)}`}>
                    <th scope="row" className={table.lead}>
                      {APPLICATION_LABELS[entry.kind]}
                      <div className={table.under}>{entry.label}</div>
                    </th>
                    <td>{monthShortAt(now, entry.filed)}</td>
                    <td className={entry.granted ? undefined : table.outside}>{`${entry.granted ? 'Granted' : 'Refused'}, ${monthShortAt(now, entry.decided)}`}</td>
                    <td className={table.num}>{share(entry.odds)}</td>
                    <td className={table.num}>{formatMoney(entry.cost)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
        ) : null}
        <p className={table.note}>A branch is applied for as it is started under Network, an approval to lend under a guarantee under Lending, Programs, and membership of the Federal Home Loan Bank under Treasury, Funding. Use <a href="#/play/corporate/structure">Structure</a> for holding company applications and support. Other applications are filed here.</p>
      </Panel>

      <LineReviewsOfGame />

      <Panel title="What each would take, filed today" flush>
        <TableScroll plain label="What each would take, filed today, sideways">
          <table className={cx(table.table, table.wrapHead)}>
            <thead>
              <tr>
                <th scope="col">Application</th>
                <th scope="col" className={table.num}>
                  Months to a decision
                </th>
                <th scope="col" className={table.num}>
                  Costs
                </th>
                <th scope="col" className={table.num}>
                  Odds
                </th>
                <th scope="col">What weighs on them</th>
              </tr>
            </thead>
            <tbody>
              {APPLICATION_KINDS.filter(kind => kind !== 'bhc' && kind !== 'fhc').map((kind) => {
                const entry = ask[kind];
                const weighs = (Object.entries(entry.parts) as [keyof typeof ODDS_PART_NAMES, number][]).filter(([part, value]) => part !== 'kind' && Math.abs(value) > 0.005);
                return (
                  <tr key={kind}>
                    <th scope="row" className={table.lead}>
                      {APPLICATION_LABELS[kind]}
                    </th>
                    <td className={table.num}>{formatNumber(entry.months)}</td>
                    <td className={table.num}>{formatMoney(entry.cost)}</td>
                    <td className={cx(table.num, entry.barred && table.outside)}>{entry.barred ? 'Barred' : share(entry.odds)}</td>
                    <td className={table.prose}>{entry.barred ? BAR_TEXT[entry.barred] : weighs.length > 0 ? weighs.map(([part, value]) => `${ODDS_PART_NAMES[part]} ${value < 0 ? 'lowers' : 'raises'} them`).join('; ') : 'Nothing beyond the kind of application'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableScroll>
      </Panel>

      <Panel title="File an application">
        <div className={table.stack}>
          <div className={table.stack} onFocus={() => setTopic('brokeredWaiver')}>
            {view.waiver.standing === 'open' || queued.brokeredWaiver ? (
              <Checkbox checked={waiver} onCheckedChange={(checked) => setDraft((d) => ({ ...d, waiver: checked }))} label={`Ask the FDIC for its waiver to take brokered deposits (${formatMoney(ask.brokeredWaiver.cost)}, decided in ${String(ask.brokeredWaiver.months)} months, odds ${share(ask.brokeredWaiver.odds)})`} />
            ) : null}
            <p className={table.muted}>{view.waiver.until !== null ? `The bank holds the waiver until ${at(view.waiver.until)}, while it stays adequately capitalized.` : WAIVER_STANDING[view.waiver.standing]}</p>
          </div>
          <div onFocus={() => setTopic('charterConversion')}>
            <Field label="Charter" hint={restricted ? 'Barred while the bank is undercapitalized or under a formal agreement or consent order.' : busy('charter') ? 'A conversion is pending.' : `A conversion is decided in ${String(ask.charter.months)} months; it costs ${formatMoney(ask.charter.cost)}, odds ${share(ask.charter.odds)}.`}>
              {(control) => (
                <Select
                  {...control}
                  className={cx(table.select)}
                  value={charter}
                  disabled={restricted || busy('charter')}
                  onValueChange={(value) => setDraft((d) => ({ ...d, charter: value as Charter | typeof KEEP }))}
                  options={[{ value: KEEP, label: `Keep the charter: ${CHARTER_NAMES[view.charter.charter].toLowerCase()}` }, ...CHARTERS.filter((entry) => entry !== view.charter.charter).map((entry) => ({ value: entry, label: `Convert to a ${CHARTER_NAMES[entry].toLowerCase()}` }))]}
                />
              )}
            </Field>
          </div>
          {view.planAmendable ? (
            <div className={table.stack} onFocus={() => setTopic('planAmendment')}>
              <Checkbox checked={amend} disabled={busy('planAmendment') || ask.planAmendment.barred === 'restricted'} onCheckedChange={(checked) => setDraft((d) => ({ ...d, amend: checked }))} label={`Ask the regulator’s non-objection to an amended business plan (${formatMoney(ask.planAmendment.cost)}, decided in ${String(ask.planAmendment.months)} months, odds ${share(ask.planAmendment.odds)})`} />
              {amend ? (
                <>
                  <div className={table.fields}>
                    <NumberField label="Assets, loans and deposits for the quarters to come, of the plan’s" hint={`100% asks no more growth; at most ${asPercent(mostAssets)}%.`} error={assets === null ? 'Enter a share from 100%.' : undefined} suffix="%" value={assetsText} onChange={(text) => setDraft((d) => ({ ...d, assets: text }))} />
                    <NumberField label="Wholesale funding for a term to add, points of assets" hint={`At most ${asPercent(mostWholesale)} points.`} error={wholesale === null ? 'Enter points of assets.' : undefined} suffix="pts" value={wholesaleText} onChange={(text) => setDraft((d) => ({ ...d, wholesale: text }))} />
                  </div>
                  {addable.map((family) => (
                    <Checkbox key={family} checked={familyOn(family)} onCheckedChange={(checked) => setDraft((d) => ({ ...d, families: { ...d.families, [family]: checked } }))} label={`Add ${LOAN_FAMILY_NAMES[family].toLowerCase()} to the plan`} />
                  ))}
                  {!plan.partners ? <Checkbox checked={partners} onCheckedChange={(checked) => setDraft((d) => ({ ...d, partners: checked }))} label="Add lending through partners to the plan" /> : null}
                </>
              ) : null}
            </div>
          ) : (
            <p className={table.muted}>An amended business plan may be asked for in the de novo period, once the bank has opened.</p>
          )}
        </div>
      </Panel>

      <Panel title="The charter, membership and the discount window">
        <Figures className={NOTED}>
          <Figure label="Charter" value={CHARTER_NAMES[view.charter.charter]}>
            <span>{`${EXAMINER_NAMES[view.charter.examiner]} holds the next exam`}</span>
          </Figure>
          <Figure label="What its supervisor assesses, a year" value={formatMoney(view.charter.fees)}>
            <span>{view.charter.beyondLines > 0.5 ? `${formatMoney(view.charter.beyondLines)} of it beyond what a state charter costs` : 'As a state charter costs'}</span>
          </Figure>
          {view.charter.reserveStock ? (
            <Figure label="Reserve Bank stock" value={formatMoney(view.charter.reserveStock.held)}>
              <span>{`Paying ${share(view.charter.reserveStock.dividendRate)} a year; ${formatMoney(view.charter.reserveStock.required)} is called for`}</span>
            </Figure>
          ) : null}
          <Figure label="Federal Home Loan Bank" value={view.membership.member ? 'A member' : view.membership.granted ? 'Granted: joins this month' : 'Not a member'} />
          <Figure label="The discount window lends on" value={view.window === 'primary' ? 'Primary credit' : view.window === 'secondary' ? 'Secondary credit' : 'Nothing'}>
            <span>{WINDOW_TEXT[view.window]}</span>
          </Figure>
        </Figures>
      </Panel>
    </DecisionPage>
  );
}

export function ApplicationsScreen() {
  const view = useView((engine) => engine.applications(), []);
  const decisions = useView((engine) => engine.decisions(), []);
  const plan = useView((engine) => engine.plan(), []);
  return view && decisions && plan ? <Editor view={view} decisions={decisions} plan={plan} /> : null;
}
