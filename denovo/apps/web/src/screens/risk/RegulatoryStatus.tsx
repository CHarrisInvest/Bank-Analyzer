import { TableScroll } from '../../components/TableScroll';
import { enforcementConfig } from '@denovo/config';
import type { ApplicationsView, CapitalView, CraView, EnforcementView, FailuresView, InsuranceView, SupervisionView, ThresholdsView, BusinessPlanView } from '@denovo/sim';
import { Figure, Figures, Panel, cx, formatMoney, formatNumber, formatPercent } from '@denovo/ui';
import { NOTED } from '../../components/noted';
import { monthNameAt, share } from '../../figures';
import { ACTION_TERMS, CAPITAL_CATEGORY_NAMES, THRESHOLD_PHRASES, monthsText } from '../../labels';
import { ACTION_NAMES, ACTION_REASONS, ASSESSMENT_TERM_NAMES, categoryText, craRatingName, EXAMINER_NAMES, GROWTH_HOLDER_NAMES, PRICING_NAMES, ratingText } from '../../regulation';
import { useGame } from '../../state/game';
import { useView } from '../../state/use-view';
import table from '../decision-table.module.css';
import styles from '../Markets.module.css';

/** Basis points a year, to a tenth. */
const bps = (value: number) => `${formatNumber(value, { decimals: 1 })} bps`;
const rateBps = (rate: number) => bps(rate * 10_000);

/** A threshold as a row names it: the line and what it brings, from the alert's phrase. */
function thresholdName(id: string, assets: number): string {
  const phrase = THRESHOLD_PHRASES[id] ?? '';
  const brings = phrase.includes(', where') ? phrase.slice(phrase.indexOf(', where') + 2) : phrase.includes(', past') ? phrase.slice(phrase.indexOf(', past') + 2) : phrase;
  return `${formatMoney(assets)}: ${brings.charAt(0).toUpperCase()}${brings.slice(1)}`;
}

interface Views {
  readonly capital: CapitalView;
  readonly supervision: SupervisionView;
  readonly enforcement: EnforcementView;
  readonly cra: CraView;
  readonly insurance: InsuranceView;
  readonly thresholds: ThresholdsView;
  readonly plan: BusinessPlanView;
  readonly applications: ApplicationsView;
  readonly failures: FailuresView | null;
}

function Status({ capital, supervision, enforcement, cra, insurance, thresholds, plan, applications, failures }: Views) {
  const shell = useGame((s) => s.shell);
  const now = shell?.month ?? { period: 0, year: 2026, monthOfYear: 7 };
  const at = (period: number) => monthNameAt(now, period);
  const { restrictions } = enforcement;
  const findings = supervision.findings.standing.filter((finding) => finding.status === 'open' || finding.status === 'pastDue');
  const pastDue = findings.filter((finding) => finding.status === 'pastDue').length;
  const brokered = capital.category === 'wellCapitalized' && !enforcement.terms?.capitalDirective ? 'Allowed' : applications.waiver.until !== null ? `Allowed under the FDIC’s waiver until ${at(applications.waiver.until)}` : restrictions.category === 'adequatelyCapitalized' ? 'Only with the FDIC’s waiver, asked for under Applications' : 'Not allowed';
  const special = failures?.special;
  return (
    <div className={styles.page}>
      <Panel title="Where the bank stands with its regulators">
        <Figures className={NOTED}>
          <Figure label="Capital category" value={categoryText(capital.category, capital.cblr.status)}>
            <span>{enforcement.terms?.capitalDirective ? 'Held to adequately capitalized at best by the consent order' : 'Its ratios, components and targets are under Bank, Capital'}</span>
          </Figure>
          <Figure label="Composite rating, from the last examination" value={supervision.ratings ? ratingText(supervision.ratings.composite) : 'Not yet examined'}>
            <span>{`${supervision.ratings && supervision.ratedAt !== null ? `Examined in ${at(supervision.ratedAt)}; the ratings are confidential` : supervision.nextExam !== null ? `The first exam is in ${at(supervision.nextExam)}` : supervision.reportDue !== null ? `The report is due in ${at(supervision.reportDue)}` : ''}. ${EXAMINER_NAMES[supervision.examiner]} holds the next; each component is under Exams and findings`}</span>
          </Figure>
          <Figure label="Enforcement action" value={ACTION_NAMES[enforcement.action]}>
            <span>{enforcement.since !== null ? `Since ${at(enforcement.since)}${enforcement.terms?.public ? '; made public' : ''}` : 'None in force'}</span>
          </Figure>
          <Figure label="The FDIC’s list of problem banks" value={enforcement.problemBank ? 'On it' : 'Not on it'}>
            <span>{enforcement.problemBank ? 'A bank rated 4 or 5 is examined more closely' : 'A report rating the bank 4 or 5 puts it there'}</span>
          </Figure>
          <Figure label="Examiners’ findings standing" value={formatNumber(findings.length)}>
            <span>{findings.length > 0 ? `${pastDue > 0 ? `${String(pastDue)} past ${pastDue === 1 ? 'its' : 'their'} deadline; each` : 'Each'} is listed under Exams and findings` : 'None to meet'}</span>
          </Figure>
          <Figure label="Rating under the Community Reinvestment Act" value={cra.ratings ? craRatingName(cra.ratings.rating) : 'Not yet evaluated'}>
            <span>{cra.ratings && cra.ratedAt !== null ? `Evaluated in ${at(cra.ratedAt)}; made public` : cra.nextExam !== null ? `The first evaluation is in ${at(cra.nextExam)}` : ''}</span>
          </Figure>
          <Figure label="Deposit insurance, a year" value={rateBps(insurance.rate)}>
            <span>{`${formatMoney(insurance.yearly)} on ${formatMoney(insurance.base)} of assessment base`}</span>
          </Figure>
          {plan.approved && plan.monthsLeft > 0 ? (
            <Figure label="The de novo period" value={`${monthsText(plan.monthsLeft)} left`}>
              <span>{`The business plan holds the bank till ${at(now.period + plan.monthsLeft - 1)}; it stands beside the plan on Home`}</span>
            </Figure>
          ) : null}
        </Figures>
      </Panel>

      <Panel title="What holds the bank in the coming month" flush>
        <TableScroll>
          <table className={cx(table.table, table.wrapHead)}>
            <thead>
              <tr>
                <th scope="col">What the bank does</th>
                <th scope="col">Where it stands</th>
                <th scope="col">Why</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row" className={table.lead}>
                  Grow its assets
                </th>
                <td className={restrictions.growthCap !== null && restrictions.growthBy !== 'plan' ? table.outside : undefined}>{restrictions.growthCap !== null ? `Held to ${formatMoney(restrictions.growthCap)}` : 'Not held'}</td>
                <td className={table.prose}>
                  {restrictions.growthBy === 'plan'
                    ? `The de novo business plan: assets more than ${share(plan.assetBand)} over it need the regulator’s non-objection. Its assets were ${formatMoney(restrictions.assets)} last month.`
                    : restrictions.growthBy
                      ? `${GROWTH_HOLDER_NAMES[restrictions.growthBy]}. Its assets were ${formatMoney(restrictions.assets)} last month.`
                      : `Its assets were ${formatMoney(restrictions.assets)} last month.`}
                </td>
              </tr>
              <tr>
                <th scope="row" className={table.lead}>
                  Add a kind of lending, a partner, an approval or an office
                </th>
                <td className={restrictions.activitiesBarredBy ? table.outside : undefined}>{restrictions.activitiesBarredBy ? 'Barred' : plan.limits ? 'Within its business plan' : 'Allowed'}</td>
                <td className={table.prose}>
                  {restrictions.activitiesBarredBy === 'pca'
                    ? 'Prompt corrective action, while the bank is undercapitalized: nothing new without the regulator’s approval.'
                    : restrictions.activitiesBarredBy
                      ? `${GROWTH_HOLDER_NAMES[restrictions.activitiesBarredBy]}: nothing new until it is lifted.`
                      : plan.limits
                        ? 'A kind of lending or a partner the plan does not cover needs the regulator’s non-objection, asked for under Applications.'
                        : 'An office and an approval each need the regulator’s approval, asked for as they are added.'}
                </td>
              </tr>
              <tr>
                <th scope="row" className={table.lead}>
                  Raise wholesale funding for a term
                </th>
                <td>{restrictions.wholesaleCap !== null ? `Up to ${share(restrictions.wholesaleCap)} of assets` : 'Not held'}</td>
                <td className={table.prose}>{restrictions.wholesaleCap !== null ? 'The de novo business plan’s share and its band. More needs the regulator’s non-objection.' : 'The board’s limits on wholesale funding still hold, under Bank, Liquidity.'}</td>
              </tr>
              <tr>
                <th scope="row" className={table.lead}>
                  Take brokered deposits
                </th>
                <td className={brokered === 'Not allowed' ? table.outside : undefined}>{brokered}</td>
                <td className={table.prose}>A bank must be well capitalized to take, renew or roll over brokered deposits; an adequately capitalized one may with the FDIC’s waiver.</td>
              </tr>
              <tr>
                <th scope="row" className={table.lead}>
                  Pay what it likes on deposits
                </th>
                <td className={restrictions.prevailingRates ? table.outside : undefined}>{restrictions.prevailingRates ? 'Held to the national rate cap' : 'Not held'}</td>
                <td className={table.prose}>A bank that is not well capitalized may pay no more than the national rate cap on deposits.</td>
              </tr>
              <tr>
                <th scope="row" className={table.lead}>
                  Its capital
                </th>
                <td className={restrictions.restorationSince !== null || (enforcement.orderCapital && !enforcement.orderCapital.met) ? table.outside : undefined}>
                  {restrictions.restorationSince !== null ? 'A capital restoration plan is called for' : enforcement.orderCapital ? (enforcement.orderCapital.met ? 'Meets the consent order’s levels' : 'Short of the consent order’s levels') : CAPITAL_CATEGORY_NAMES[restrictions.category]}
                </td>
                <td className={table.prose}>
                  {restrictions.restorationSince !== null
                    ? `Since ${at(restrictions.restorationSince)}: the law calls for one from an undercapitalized bank until its capital is restored.`
                    : enforcement.orderCapital
                      ? `The consent order calls for leverage of ${share(enforcement.orderCapital.leverage, 1)} and total capital of ${share(enforcement.orderCapital.total, 1)}.`
                      : 'Nothing is called for beyond the regulators’ lines and the bank’s own targets.'}
                </td>
              </tr>
            </tbody>
          </table>
        </TableScroll>
      </Panel>

      <Panel title="Enforcement" flush>
        <div className={table.noteBlock}>
          <Figures className={NOTED}>
            <Figure label="In force" value={ACTION_NAMES[enforcement.action]}>
              <span>{enforcement.action === 'none' ? 'A report rating the bank 3 brings a memorandum, 4 a formal agreement, 5 a consent order' : (ACTION_TERMS[enforcement.action] ?? '')}</span>
            </Figure>
            <Figure label="Civil money penalty due with the consent order" value={formatMoney(enforcement.penaltyDue)} />
            {enforcement.penalties.length > 0 ? <Figure label="Penalties paid under consent orders" value={formatMoney(enforcement.penalties.reduce((total, entry) => total + entry.amount, 0))} /> : null}
          </Figures>
        </div>
        {enforcement.history.length > 0 ? (
          <TableScroll>
            <table className={table.table}>
              <thead>
                <tr>
                  <th scope="col">Month</th>
                  <th scope="col">Action</th>
                  <th scope="col">Why</th>
                </tr>
              </thead>
              <tbody>
                {enforcement.history.map((event, i) => (
                  <tr key={i}>
                    <th scope="row">{monthNameAt(now, event.month)}</th>
                    <td>{ACTION_NAMES[event.action]}</td>
                    <td>{ACTION_REASONS[event.reason]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
        ) : (
          <p className={table.note}>The bank has been under no action. A finding left past its deadline raises the action a step, one on the Bank Secrecy Act to a consent order; a report that calls for less lifts it a step, and none while a finding stands past its deadline.</p>
        )}
      </Panel>

      <Panel title="Deposit insurance" flush>
        <div className={table.noteBlock}>
          <Figures className={NOTED}>
            <Figure label="Priced as" value={PRICING_NAMES[insurance.pricing]}>
              <span>{insurance.pricing === 'newSmall' ? `Risk category ${String(insurance.riskCategory)}${insurance.newlyInsuredMonthsLeft !== null ? `; newly insured for ${String(insurance.newlyInsuredMonthsLeft)} more months` : ''}` : ''}</span>
            </Figure>
            <Figure label="The rate in force this quarter" value={rateBps(insurance.rate)} />
            <Figure label="Priced on its books today" value={bps(insurance.today.priced.total)}>
              <span>{insurance.today.priced.bounds[1] > insurance.today.priced.bounds[0] + 0.05 ? `Held within ${bps(insurance.today.priced.bounds[0])} to ${bps(insurance.today.priced.bounds[1])} for its rating; repriced at each quarter end` : 'Repriced at each quarter end'}</span>
            </Figure>
            {special && special.playerYearly > 0 ? <Figure label="Special assessment, a year" value={formatMoney(special.playerYearly)} /> : null}
          </Figures>
        </div>
        {Object.keys(insurance.today.priced.terms).length > 0 ? (
          <table className={table.table}>
            <thead>
              <tr>
                <th scope="col">On the scorecard</th>
                <th scope="col" className={table.num}>
                  {insurance.today.priced.pricing === 'large' ? 'Points' : 'Basis points'}
                </th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(insurance.today.priced.terms).map(([id, value]) => (
                <tr key={id}>
                  <th scope="row">{ASSESSMENT_TERM_NAMES[id as keyof typeof ASSESSMENT_TERM_NAMES] ?? id}</th>
                  <td className={table.num}>{formatNumber(value ?? 0, { decimals: 2, signed: true })}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
        <p className={table.note}>
          The FDIC prices a bank at each quarter end on that quarter’s figures and its last examination, and it pays that rate on its assets less its tangible equity through the next quarter. A problem bank pays the highest rates. The fund’s reserve ratio is {share(insurance.reserveRatio, 2)}
          {insurance.fund?.restoring ? ', under the line at which every bank pays more until it is restored' : ''}.
        </p>
      </Panel>

      <Panel title="Size thresholds" flush>
        <TableScroll>
          <table className={cx(table.table, table.wrapHead)}>
            <thead>
              <tr>
                <th scope="col">Threshold</th>
                <th scope="col">Where the bank stands</th>
                <th scope="col" className={table.num}>
                  Once, on crossing
                </th>
                <th scope="col" className={table.num}>
                  A year over it
                </th>
              </tr>
            </thead>
            <tbody>
              {thresholds.thresholds.map((line) => (
                <tr key={line.id}>
                  <th scope="row" className={table.lead}>
                    {thresholdName(line.id, line.assets)}
                  </th>
                  <td>{line.over ? 'Over it' : line.below !== null ? `At ${formatPercent(1 - line.below, { kind: 'ratio', decimals: 1 - line.below < 0.1 ? 1 : 0 })} of it` : ''}</td>
                  <td className={table.num}>{formatMoney(line.oneTime)}</td>
                  <td className={table.num}>{formatMoney(line.yearly)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
        <p className={table.note}>
          {`Assets at the last quarter end: ${formatMoney(thresholds.assets)}${thresholds.averageAssets !== null ? `; the average of the last four, ${formatMoney(thresholds.averageAssets)}` : ''}. What a threshold costs is reckoned at the bank’s size, or at the threshold’s for one it is under. The thresholds the bank stands over cost ${formatMoney(thresholds.yearly)} a year. Lines are fixed as of July 1, 2026.`}
        </p>
      </Panel>
      <p className={table.muted}>{`A memorandum of understanding is private; a formal agreement and a consent order are public. Under a consent order the bank is at best adequately capitalized, and pays a civil money penalty of ${formatMoney(enforcementConfig.consentOrder.penalty.fixed)} and more with its size.`}</p>
    </div>
  );
}

export function RegulatoryStatusScreen() {
  const capital = useView((engine) => engine.capital(), []);
  const supervision = useView((engine) => engine.supervision(), []);
  const enforcement = useView((engine) => engine.enforcement(), []);
  const cra = useView((engine) => engine.cra(), []);
  const insurance = useView((engine) => engine.insurance(), []);
  const thresholds = useView((engine) => engine.thresholds(), []);
  const plan = useView((engine) => engine.plan(), []);
  const applications = useView((engine) => engine.applications(), []);
  const failures = useView(async (engine) => ({ view: await engine.failures() }), []);
  return capital && supervision && enforcement && cra && insurance && thresholds && plan && applications && failures ? (
    <Status capital={capital} supervision={supervision} enforcement={enforcement} cra={cra} insurance={insurance} thresholds={thresholds} plan={plan} applications={applications} failures={failures.view} />
  ) : null;
}
