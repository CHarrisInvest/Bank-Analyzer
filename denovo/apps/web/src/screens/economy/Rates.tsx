import type { RateSeries, RatesView } from '@denovo/sim';
import { Figure, Figures, Panel, PointChart, TimeSeriesChart } from '@denovo/ui';
import { useView } from '../../state/use-view';
import styles from './Economy.module.css';
import { Guidance, Unavailable, bps, drivenSentence, monthLabel, monthsFrom, note, rate } from './shared';

const maturity = (months: number) => (months < 12 ? `${months} mo` : `${months / 12} yr`);

/** The rates drawn over time, in a fixed order so each keeps its color. */
const CHARTED: readonly { readonly id: RateSeries; readonly label: string; readonly slot: number }[] = [
  { id: 'policyRate', label: 'Policy rate', slot: 0 },
  { id: 'treasury2y', label: '2-year Treasury', slot: 1 },
  { id: 'treasury10y', label: '10-year Treasury', slot: 2 },
  { id: 'mortgage30y', label: '30-year mortgage', slot: 3 },
];

const DRIVEN: readonly { readonly id: string; readonly subject: string }[] = [
  { id: 'treasury10y', subject: 'The 10-year Treasury yield' },
  { id: 'mortgage30y', subject: 'The 30-year mortgage rate' },
  { id: 'bbbYield', subject: 'The BBB corporate yield' },
  { id: 'primeRate', subject: 'The prime rate' },
];

function slopeReading(view: RatesView): string {
  if (view.slope < 0) return view.monthsInverted > 1 ? `Inverted for ${view.monthsInverted} months` : 'Inverted this month';
  return view.slope < 0.005 ? 'Nearly flat' : 'Sloping up';
}

export function RatesScreen() {
  const answer = useView(async (engine) => ({ view: await engine.rates() }), []);
  if (!answer) return null;
  const view = answer.view;
  if (!view) return <Unavailable what="economy" />;
  const past = view.history.series.policyRate.length;
  const ahead = view.consensus.series.policyRate.length;
  const x = [...monthsFrom(view.history.firstMonth, past), ...monthsFrom(view.consensus.firstMonth, ahead)];
  return (
    <div className={styles.page}>
      <div className={styles.split}>
        <Panel title={`Treasury yield curve, ${monthLabel(view.month)}`}>
          <PointChart
            label="Treasury yields by maturity"
            categories={view.curve.months.map(maturity)}
            xHeader="Maturity"
            format={(v) => rate(v)}
            series={[
              { label: 'Now', slot: 0, values: view.curve.now },
              { label: 'A month ago', slot: 1, values: view.curve.monthAgo, dashed: true },
              { label: 'A year ago', slot: 2, values: view.curve.yearAgo, dashed: true },
            ]}
            height={280}
          />
        </Panel>
        <Panel title="Reading the curve">
          <Figures>
            <Figure label="10-year less 3-month yield" value={bps(view.slope)}>
              <span>{slopeReading(view)}</span>
            </Figure>
          </Figures>
          <Guidance title="What it is">
            <p>{note('curve')}</p>
          </Guidance>
          <Guidance title="What it affects">
            <ul>
              <li>Yields on securities the bank buys, by maturity</li>
              <li>Rates on new certificates of deposit and loans</li>
              <li>The value of bonds the bank already holds</li>
            </ul>
          </Guidance>
        </Panel>
      </div>

      <div className={styles.pair}>
        <Panel title="Policy and money market rates">
          <Figures>
            <Figure label="Federal funds target range" value={`${rate(view.policy.lower)} to ${rate(view.policy.upper)}`} />
            <Figure label="Effective federal funds rate" value={rate(view.policy.effective)} />
            <Figure label="Interest on reserve balances, earned on the bank's cash at the Federal Reserve" value={rate(view.policy.reserves)} />
            <Figure label="Discount rate" value={rate(view.policy.discount)} />
            <Figure label="Secured overnight financing rate" value={rate(view.policy.sofr)} />
            <Figure label="Prime rate" value={rate(view.policy.prime)} />
          </Figures>
        </Panel>
        <Panel title="Long-term rates and spreads">
          <Figures>
            <Figure label="30-year mortgage rate" value={rate(view.mortgage30y)}>
              <span>{bps(view.mortgageSpread)} over 10-year</span>
            </Figure>
            <Figure label="BBB corporate yield" value={rate(view.bbbYield)}>
              <span>{bps(view.bbbSpread)} over 10-year</span>
            </Figure>
          </Figures>
          <Guidance title="What is driving this">
            {DRIVEN.map(({ id, subject }) => (
              <p key={id}>{drivenSentence(subject, view.drivers[id] ?? [])}</p>
            ))}
          </Guidance>
        </Panel>
      </div>

      <Panel title="Rates over time">
        <TimeSeriesChart
          label="Policy rate, Treasury yields and the mortgage rate by month"
          x={x}
          series={CHARTED.map(({ id, label, slot }) => ({ label, slot, values: [...view.history.series[id], ...view.consensus.series[id]] }))}
          format={(v) => rate(v)}
          splitAt={past}
          height={300}
          note={`Left of the rule: what happened, to ${monthLabel(view.month)}. Right of it: the consensus survey's path for the next ${ahead} months.`}
        />
      </Panel>
    </div>
  );
}
