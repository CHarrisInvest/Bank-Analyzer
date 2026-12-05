import type { FedView } from '@denovo/sim';
import { Figure, Figures, Gauge, Panel, TimeSeriesChart } from '@denovo/ui';
import { useView } from '../../state/use-view';
import styles from './Economy.module.css';
import { Guidance, MONTH_NAMES, Unavailable, bps, monthLabel, monthShortLabel, monthsFrom, note, points, rate, share } from './shared';

/** The lean in words: the gauge never speaks by position alone. */
function toneReading(tone: number): string {
  const size = Math.abs(tone);
  if (size < 0.15) return 'Neutral';
  const side = tone > 0 ? 'hawkish' : 'dovish';
  return size < 0.5 ? `Leaning ${side}` : `Strongly ${side}`;
}

function leanSentence(view: FedView): string {
  const middle = (view.range.lower + view.range.upper) / 2;
  if (Math.abs(view.lean) < 0.0005) return `Its rule of thumb points to about ${rate(view.ruleRate)}, where the target range already is.`;
  return `Without its lean, its rule of thumb would point to about ${rate(view.ruleRate - view.lean)}. It is leaning ${bps(Math.abs(view.lean)).replace('+', '')} ${view.lean > 0 ? 'higher' : 'lower'}, toward ${rate(view.ruleRate)}; the middle of the target range is ${rate(middle)}.`;
}

export function FedScreen() {
  const answer = useView(async (engine) => ({ view: await engine.fed() }), []);
  if (!answer) return null;
  const view = answer.view;
  if (!view) return <Unavailable what="economy" />;
  const past = view.history.values.length;
  const ahead = view.consensus.values.length;
  const x = [...monthsFrom(view.history.firstMonth, past), ...monthsFrom(view.consensus.firstMonth, ahead)];
  const projections = view.projections;
  const published = view.projectionMonths.map((m) => MONTH_NAMES[m - 1]).join(', ');
  return (
    <div className={styles.page}>
      <div className={styles.pair}>
        <Panel title={`The Federal Reserve, ${monthLabel(view.month)}`}>
          <Figures>
            <Figure label="Federal funds target range" value={`${rate(view.range.lower)} to ${rate(view.range.upper)}`} />
            <Figure label={`Next of its ${view.meetingsPerYear} scheduled meetings a year`} value={monthLabel(view.nextMeeting)} />
            <Figure label={`Inflation over twelve months, against a target of ${rate(view.inflationTarget, 1)}`} value={rate(view.inflation)}>
              <span>{points(view.inflation - view.inflationTarget)}</span>
            </Figure>
            <Figure label="Unemployment rate" value={rate(view.unemployment)} />
          </Figures>
        </Panel>
        <Panel title="Tone">
          <Gauge label="The Federal Reserve's lean" value={view.tone} low="Dovish" high="Hawkish" reading={toneReading(view.tone)} />
          <Figures>
            <Figure label="Reading" value={toneReading(view.tone)} />
          </Figures>
          <p className={styles.prose}>{leanSentence(view)}</p>
          <Guidance title="What it is">
            <p>{note('fedTone')}</p>
          </Guidance>
          <Guidance title="What it affects">
            <ul>
              <li>How soon and how far the target range moves</li>
              <li>Every short-term rate, and through them deposit costs and floating-rate loan yields</li>
            </ul>
          </Guidance>
        </Panel>
      </div>

      <div className={styles.pair}>
        <Panel title={projections ? `Its projections, published after ${monthLabel(projections.madeIn)}` : 'Its projections'}>
          {projections ? (
            <div className={styles.scroll}>
              <table className={styles.ledger}>
                <thead>
                  <tr>
                    <th scope="col">At the end of</th>
                    <th scope="col">Real growth</th>
                    <th scope="col">Unemployment</th>
                    <th scope="col">Inflation</th>
                    <th scope="col">Policy rate</th>
                  </tr>
                </thead>
                <tbody>
                  {projections.years.map((year) => (
                    <tr key={year.year}>
                      <th scope="row">{year.year}</th>
                      <td>{share(year.growth, { signed: true })}</td>
                      <td>{rate(year.unemployment, 1)}</td>
                      <td>{rate(year.inflation, 1)}</td>
                      <td>{rate(year.policyRate)}</td>
                    </tr>
                  ))}
                  <tr>
                    <th scope="row">Longer run</th>
                    <td>{share(projections.longerRun.growth, { signed: true })}</td>
                    <td>{rate(projections.longerRun.unemployment, 1)}</td>
                    <td>{rate(projections.longerRun.inflation, 1)}</td>
                    <td>{rate(projections.longerRun.policyRate)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          ) : (
            <p className={styles.muted}>None published yet. The next come in {published.split(', ').find((name) => MONTH_NAMES.indexOf(name as (typeof MONTH_NAMES)[number]) + 1 > view.month.monthOfYear) ?? published.split(', ')[0]}.</p>
          )}
          <p className={styles.small}>{note('fedProjections')}</p>
        </Panel>
        <Panel title="Changes to the target range">
          {view.decisions.length === 0 ? (
            <p className={styles.muted}>None since the bank opened.</p>
          ) : (
            <ul className={styles.news}>
              {view.decisions.slice(0, 10).map((decision, i) => (
                <li key={i}>
                  <span className={styles.when}>{monthShortLabel(decision.when)}</span>
                  <span>
                    {decision.to > decision.from ? 'Raised' : 'Cut'} {bps(Math.abs(decision.to - decision.from)).replace('+', '')}, to {rate(decision.to)} to {rate(decision.to + (view.range.upper - view.range.lower))}
                    {decision.emergency ? ', between meetings' : ''}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <Panel title="Policy rate over time">
        <TimeSeriesChart
          label="The middle of the federal funds target range by month"
          x={x}
          series={[{ label: 'Policy rate', slot: 0, values: [...view.history.values, ...view.consensus.values] }]}
          format={(v) => rate(v)}
          splitAt={past}
          height={260}
          note={`Left of the rule: what happened, to ${monthLabel(view.month)}. Right of it: the consensus survey's path for the next ${ahead} months.`}
        />
      </Panel>
    </div>
  );
}
