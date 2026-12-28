import { CRA_TESTS, craConfig, lineProductsUi, type CraMeasure, type CraRating } from '@denovo/config';
import type { CraView, DecisionPatch, DecisionsView } from '@denovo/sim';
import { Figure, Figures, Panel, cx, formatMoney, formatMultiple, formatNumber, formatShareSet } from '@denovo/ui';
import { useMemo } from 'react';
import { DecisionPage } from '../../components/DecisionPage';
import { NOTED } from '../../components/noted';
import { NumberField, asPercent, readPercent } from '../../components/NumberField';
import { RuleStatus } from '../../components/PolicyPanel';
import { monthNameAt, share } from '../../figures';
import { CRA_MEASURES, CRA_SIZE_NAMES, CRA_TEST_LABELS, craRatingName, scoreText, testRatingFor } from '../../regulation';
import { CRA_SIZE_PHRASES } from '../../labels';
import { useGame } from '../../state/game';
import { useDecision, useDraft, useTopics } from '../../state/use-decision';
import { useView } from '../../state/use-view';
import lines from '../businesses/Businesses.module.css';
import { catalogLink, lineName } from '../businesses/words';
import { TableScroll } from '../../components/TableScroll';
import table from '../decision-table.module.css';

const TOPICS = {
  craOutreach: 'Outreach',
  craDevelopment: 'Community development',
} as const;

interface Draft {
  readonly outreach: string | null;
  readonly development: string | null;
}
const EMPTY: Draft = { outreach: null, development: null };

const { lowest, highest } = craConfig.programs.level;
const range = { min: lowest * 100, max: highest * 100 };
const RATINGS: readonly CraRating[] = ['outstanding', 'satisfactory', 'needsToImprove', 'substantialNoncompliance'];

/** The level of community development set beside what is on the books, and what of the two counts. Pure, so that its words are tested. */
export function Development({ programs }: { readonly programs: CraView['programs'] }) {
  const { development: set, standard, developmentBooked: booked, bookedLevel, developmentLevel: counts, developmentExpected: expected, developmentCost: cost } = programs;
  const { lines: count, outside } = lineProductsUi.development;
  const rows = [
    { what: 'The level set, in force', asked: true, level: set, amount: (set / standard) * expected },
    { what: 'On the books: loans, deposits and tax credit funds', level: bookedLevel, amount: booked },
    { what: 'What counts for the rating', level: counts, amount: (counts / standard) * expected },
  ];
  return (
    <div>
      <table className={cx(table.table, table.wrapHead)}>
        <caption className={lines.caption}>Community development: what is set beside what is on the books</caption>
        <thead>
          <tr>
            <th scope="col">
              <span className="sr-only">What is measured</span>
            </th>
            <th scope="col" className={table.num}>
              Of what is expected
            </th>
            <th scope="col" className={table.num}>
              In dollars
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ what, asked, level, amount }) => (
            <tr key={what}>
              <th scope="row" className={table.wrap}>
                {what}
              </th>
              <td className={table.num}>{asked ? formatShareSet(level) : share(level)}</td>
              <td className={table.num}>{formatMoney(amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className={table.note}>
        {bookedLevel >= set && booked > 0
          ? `What is on the books covers the level set, so nothing more is paid for it${counts > set ? `, and lifts what counts over it${bookedLevel > counts ? `, to ${share(counts)}, the most that counts` : ''}` : ''}. `
          : `What is on the books counts first. The rest of the level set costs ${formatMoney(cost)} a year. `}
        {'Such loans, deposits and funds come with two lines of business: '}
        {count.map((line, i) => (
          <span key={line}>
            {i > 0 ? ' and ' : ''}
            <a className={lines.link} href={catalogLink(line)}>
              {lineName(line)}
            </a>
          </span>
        ))}
        {`. What the ${lineName(outside).toLowerCase()} holds is not the bank’s, and does not count.`}
      </p>
    </div>
  );
}

function Editor({ view, decisions }: { readonly view: CraView; readonly decisions: DecisionsView }) {
  const shell = useGame((s) => s.shell);
  const [draft, setDraft, reset] = useDraft(EMPTY);
  const [guide, setTopic] = useTopics(TOPICS, 'craOutreach');
  const now = shell?.month ?? { period: 0, year: 2026, monthOfYear: 7 };
  const at = (period: number) => monthNameAt(now, period);
  const delegated = decisions.modes.compliance === 'delegated';
  const { programs } = view;
  // The fields edit the player's own levels; what the coming month runs on is beside them.
  const own = decisions.policies.compliance.reinvestment;
  const outreachText = draft.outreach ?? asPercent(own.outreach);
  const developmentText = draft.development ?? asPercent(own.development);
  const outreach = readPercent(outreachText, range);
  const development = readPercent(developmentText, range);
  const error = `Enter a level from ${asPercent(lowest)}% to ${asPercent(highest)}% of what is expected of a bank the bank’s size.`;
  const problem = delegated ? null : outreach === null ? `Outreach: ${error}` : development === null ? `Community development: ${error}` : null;
  const patch = useMemo<DecisionPatch | null>(() => {
    if (delegated) return null;
    const changed = { ...(outreach !== null && Math.abs(outreach - own.outreach) > 1e-9 ? { outreach } : {}), ...(development !== null && Math.abs(development - own.development) > 1e-9 ? { development } : {}) };
    return Object.keys(changed).length > 0 ? { communityReinvestment: changed } : null;
  }, [delegated, outreach, development, own.outreach, own.development]);
  const decision = useDecision(patch, reset, { problem });
  const result = view.today?.result ?? null;
  const tests = CRA_TESTS.filter((test) => view.tests[test] !== undefined);

  return (
    <DecisionPage {...guide} {...decision} applyLabel="Set outreach and community development">
      <Panel title="The bank’s rating under the Community Reinvestment Act">
        <div className={table.stack}>
          <Figures className={NOTED}>
            <Figure label="Rating, from the last evaluation" value={view.ratings ? craRatingName(view.ratings.rating) : 'Not yet evaluated'}>
              <span>{view.ratings && view.ratedAt !== null && view.ratedSize ? `Evaluated in ${at(view.ratedAt)} as ${CRA_SIZE_NAMES[view.ratedSize].toLowerCase()}; made public` : ''}</span>
            </Figure>
            {view.ratings
              ? tests
                  .filter((test) => view.ratings?.tests[test] !== undefined)
                  .map((test) => <Figure key={test} label={CRA_TEST_LABELS[test]} value={craRatingName(testRatingFor(view.ratedSize ?? view.size, view.ratings?.tests[test] ?? 'lowSatisfactory'))} />)
              : null}
            {view.reportDue !== null ? (
              <Figure label="The report" value={`Due in ${at(view.reportDue)}`} />
            ) : view.nextExam !== null ? (
              <Figure label={view.lastExam === null ? 'First evaluation' : 'Next evaluation'} value={at(view.nextExam)} />
            ) : null}
            <Figure label="Evaluated as" value={CRA_SIZE_NAMES[view.size]}>
              <span>{view.nextSizeFrom !== null ? `As ${CRA_SIZE_PHRASES[view.size === 'small' ? 'intermediate' : 'large'] ?? ''} from ${formatMoney(view.nextSizeFrom)} of assets` : ''}</span>
            </Figure>
          </Figures>
          <p className={table.muted}>A rating is made public and weighs on the bank’s applications. One below satisfactory brings the next evaluation sooner and makes approvals harder to win.</p>
        </div>
      </Panel>

      <Panel title={`An evaluation today, on the record of ${String(view.months)} ${view.months === 1 ? 'month' : 'months'}`} flush>
        {result ? (
          <TableScroll plain label="An evaluation today, sideways">
            <table className={cx(table.table, table.wrapHead)}>
              <thead>
                <tr>
                  <th scope="col">What examiners measure</th>
                  <th scope="col" className={table.num}>
                    The bank
                  </th>
                  <th scope="col" className={table.num}>
                    Scores
                  </th>
                </tr>
              </thead>
              <tbody>
                {tests.flatMap((test) => [
                  ...(view.tests[test] ?? []).map((measure: CraMeasure, i: number) => {
                    const value = view.today?.figures[measure] ?? null;
                    const score = result.measures[measure];
                    return (
                      <tr key={`${test}-${measure}`}>
                        <th scope="row" className={table.lead}>
                          {CRA_MEASURES[measure].name}
                          {i === 0 ? <div className={table.under}>{CRA_TEST_LABELS[test]}</div> : null}
                        </th>
                        <td className={table.num}>{value === null ? 'Not judged' : CRA_MEASURES[measure].format(value)}</td>
                        <td className={table.num}>{score === undefined ? '' : scoreText(score)}</td>
                      </tr>
                    );
                  }),
                  <tr key={`${test}-sum`} className={table.sum}>
                    <th scope="row">{`${CRA_TEST_LABELS[test]}: ${craRatingName(testRatingFor(view.size, result.testRatings[test] ?? 'lowSatisfactory'))}`}</th>
                    <td />
                    <td className={table.num}>{result.tests[test] === undefined ? '' : scoreText(result.tests[test] ?? 0)}</td>
                  </tr>,
                ])}
              </tbody>
            </table>
          </TableScroll>
        ) : null}
        <p className={table.note}>
          {result
            ? `Today the record would be rated ${craRatingName(result.rating)}${result.points !== null ? `, on ${formatNumber(result.points)} points` : ''}. Each criterion scores from 1, outstanding, to 5 against its lines; a test is scored between the mean of its criteria and the worst of them.`
            : 'Nothing has been recorded yet: the record starts with the bank’s first month of lending.'}
        </p>
      </Panel>

      <Panel title="The assessment area" flush>
        <TableScroll plain label="The assessment area, sideways">
          <table className={cx(table.table, table.wrapHead)}>
            <thead>
              <tr>
                <th scope="col">County</th>
                <th scope="col" className={table.num}>
                  Branches
                </th>
                <th scope="col" className={table.num}>
                  Median household income, of its area’s
                </th>
                <th scope="col" className={table.num}>
                  Households in low- and moderate-income geographies
                </th>
              </tr>
            </thead>
            <tbody>
              {view.area.map((county) => (
                <tr key={county.label}>
                  <th scope="row">{county.label}</th>
                  <td className={table.num}>{formatNumber(county.branches)}</td>
                  <td className={table.num}>{county.relativeIncome === null ? 'Not known' : share(county.relativeIncome)}</td>
                  <td className={table.num}>{share(county.lowModerate)}</td>
                </tr>
              ))}
              {view.outside.map((county) => (
                <tr key={county.label}>
                  <th scope="row">
                    {county.label}
                    <div className={table.under}>{`Outside the area: ${String(county.loanOffices)} loan production ${county.loanOffices === 1 ? 'office' : 'offices'} alone`}</div>
                  </th>
                  <td className={table.num}>0</td>
                  <td />
                  <td />
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
        <p className={table.note}>{`The area is the bank’s home county and every county where it has a branch. Its households in low- and moderate-income geographies come to ${share(view.areaLowModerate)}: lending there and to such borrowers is set against that.`}</p>
      </Panel>

      <Panel title="Outreach and community development">
        <div className={table.stack}>
          <RuleStatus>{delegated ? 'Compliance is delegated: the compliance officer keeps outreach and community development at what is expected of a bank the bank’s size. Take compliance back under Compliance programs to set them here.' : null}</RuleStatus>
          {delegated ? null : (
            <div className={table.fields}>
              <div onFocus={() => setTopic('craOutreach')}>
                <NumberField label="Outreach, of what is expected" hint={`Marketing and loan programs for low- and moderate-income neighborhoods and borrowers. ${asPercent(lowest)}% to ${asPercent(highest)}%.`} error={outreach === null ? error : undefined} suffix="%" value={outreachText} onChange={(text) => setDraft((d) => ({ ...d, outreach: text }))} />
              </div>
              <div onFocus={() => setTopic('craDevelopment')}>
                <NumberField label="Community development, of what is expected" hint={`Loans, investments and services for affordable housing, small businesses and services in such areas. ${asPercent(lowest)}% to ${asPercent(highest)}%.`} error={development === null ? error : undefined} suffix="%" value={developmentText} onChange={(text) => setDraft((d) => ({ ...d, development: text }))} />
              </div>
            </div>
          )}
          <Figures className={NOTED}>
            <Figure label="Outreach, in force" value={`${formatShareSet(programs.outreach)} of what is expected`}>
              <span>{`Costs ${formatMoney(programs.outreachCost)} a year`}</span>
            </Figure>
            <Figure label="What outreach does to lending" value={formatMultiple(programs.lean)}>
              <span>The pace at which the bank’s lending reaches such neighborhoods and borrowers, against the market’s</span>
            </Figure>
          </Figures>
          <Development programs={programs} />
          <p className={table.muted}>At what is expected, the cost is already in the bank’s operating costs; more or less moves them. Both are kept with the compliance programs, and decided as compliance is.</p>
        </div>
      </Panel>

      {view.history.length > 0 ? (
        <Panel title="Past evaluations" flush>
          <table className={table.table}>
            <thead>
              <tr>
                <th scope="col">Evaluated</th>
                <th scope="col">As</th>
                <th scope="col">Rating</th>
              </tr>
            </thead>
            <tbody>
              {view.history.map((entry) => (
                <tr key={entry.month}>
                  <th scope="row">{monthNameAt(now, entry.month)}</th>
                  <td>{CRA_SIZE_NAMES[entry.size]}</td>
                  <td>{craRatingName(entry.ratings.rating)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      ) : null}

      {view.industry ? (
        <Panel title="The other banks’ ratings, which are public">
          <Figures className={NOTED}>
            {RATINGS.map((rating) => (
              <Figure key={rating} label={craRatingName(rating)} value={formatNumber(view.industry?.[rating] ?? 0)} />
            ))}
          </Figures>
        </Panel>
      ) : null}
    </DecisionPage>
  );
}

export function CraScreen() {
  const view = useView((engine) => engine.cra(), []);
  const decisions = useView((engine) => engine.decisions(), []);
  return view && decisions ? <Editor view={view} decisions={decisions} /> : null;
}
