/** One line of the catalog in full: whether the bank may enter it now and what stops it, who must approve it, the ways into it with their cost and months, and what each must reach to cover its costs. */
import { addOnsUi, businessCatalogUi, businessesUi } from '@denovo/config';
import type { CatalogLine, LineCatalog, MonthRef, WayStudy } from '@denovo/sim';
import { Button, Figure, Figures, Panel } from '@denovo/ui';
import type { Stop } from '../../business-words';
import { NOTED } from '../../components/noted';
import { monthNameAt } from '../../figures';
import { useGame } from '../../state/game';
import { TableScroll } from '../../components/TableScroll';
import table from '../decision-table.module.css';
import { countedText } from './family/capital-markets-words';
import styles from './Businesses.module.css';
import { NEVER, keepsText, measureText, monthsText, notOffered, ownerText, permitsOf, reviewsOf, sizeText, stopsOf, stopsOfWay, teamText, volumeText } from './catalog-words';
import { heldTexts } from './restart-words';
import { catalogLink, dollars, hasText, isPurchase, lineName, pageLink, placeOf, stageOf, startLink, stepLink, type Business, type Line } from './words';

const { owners, routes } = businessesUi;
const { basis, ways: likes } = businessCatalogUi;

export interface DetailProps {
  readonly view: LineCatalog;
  readonly profile: Line;
  readonly line: CatalogLine;
  /** The business the bank has in it, if any. */
  readonly own: Business | undefined;
  /** What each way must reach; null while the engine works it out. */
  readonly studies: readonly WayStudy[] | null;
  readonly now: MonthRef;
}

export function Stops({ stops }: { readonly stops: readonly Stop[] }) {
  return (
    <ul className={styles.stops}>
      {stops.map(({ says, mend, to }) => (
        <li key={says}>
          {says}{' '}
          {mend ? (
            <span className={styles.mend}>
              {mend}
              {to ? (
                <>
                  {' '}
                  <a className={styles.link} href={to}>
                    {`Go to ${placeOf(to)}`}
                  </a>
                </>
              ) : null}
            </span>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

/** Why the bank cannot propose a line: its own past in it first, with who refused it and from when it may be asked again, or that it is closed for good; then what is to be mended. */
export function Closed({ line, heading = true }: { readonly line: Pick<CatalogLine, 'bars' | 'held'>; /** Left out where the panel round it says it. */ readonly heading?: boolean }) {
  const now = useGame((s) => s.shell?.month.period) ?? 0;
  const { held } = line, all = stopsOf(line.bars.filter((bar) => bar !== held?.why)), final = all.some((stop) => stop.final);
  // Where one thing closes it for good, nothing else is left to mend.
  const stops = final ? all.filter((stop) => stop.final) : all;
  const past = held && heldTexts(held, now), waits = past || final ? 'This stands in the way as well.' : 'This must be mended first.';
  return (
    <>
      {past ? (
        <p>
          {heading ? <strong>{past.title}</strong> : null} {past.says.join(' ')}{' '}
          {held.what === 'once' || held.what === 'refused' ? null : (
            <a className={styles.link} href={pageLink(held.business)}>
              {`Go to ${lineName(held.line)}`}
            </a>
          )}
        </p>
      ) : (
        <p>
          {heading ? <strong>{final ? 'Closed to the bank for good.' : 'Closed to the bank now.'}</strong> : null} {final ? '' : stops.length > 1 ? 'Each of these must be mended first.' : waits}
        </p>
      )}
      {past && stops.length > 0 ? <p>{stops.length > 1 ? 'Each of these stands in the way as well.' : waits}</p> : null}
      <Stops stops={stops} />
    </>
  );
}

/** Whether the bank could sign for it today, and everything that stops it with the way to mend each. */
function Standing({ line, own }: DetailProps) {
  if (own)
    return (
      <p>
        <strong>{`${hasText(own)}.`}</strong> {stageOf(own).says}{' '}
        <a className={styles.link} href={pageLink(own.id)}>
          {isPurchase(own) ? businessesUi.purchase.leads : 'Go to its page'}
        </a>
      </p>
    );
  if (line.open) return <p><strong>Open to the bank now.</strong> It could be proposed this month, in any way marked open below.</p>;
  return <Closed line={line} />;
}

function Approvals({ line, view }: DetailProps) {
  const reviews = reviewsOf(line);
  const own = line.ways.filter((way) => way.mode !== 'buy');
  const slowest = Math.max(0, ...reviews.map((review) => review.months));
  return (
    <div className={styles.block}>
      <TableScroll plain label="Who must approve it, sideways">
        <table className={table.table}>
          <caption className={styles.caption}>Who must approve it</caption>
          <thead>
            <tr>
              <th scope="col">Approval</th>
              <th scope="col" className={table.num}>
                Takes
              </th>
              <th scope="col" className={table.num}>
                Filing costs
              </th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row" className={table.wrap}>
                The board of its owner
              </th>
              <td className={table.num}>As it is signed</td>
              <td className={table.num}>Nothing</td>
            </tr>
            {reviews.map(({ what, months, cost }) => (
              <tr key={what}>
                <th scope="row" className={table.wrap}>
                  {what}
                </th>
                <td className={table.num}>{monthsText(months)}</td>
                <td className={table.num}>{cost > 0 ? dollars(cost) : 'Nothing'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableScroll>
      <p className={table.muted}>
        {reviews.length > 1 ? `The reviews run side by side: ${monthsText(slowest)} in all. ` : ''}
        {`Setting it up begins ${reviews.length > 0 ? 'once they are answered' : 'as it is filed'}.`}
        {own.some((way) => way.renewal) ? ` The board’s approval stands for ${monthsText(view.approval)}: where a way takes as long or longer, it is renewed once before the business opens.` : ''}
      </p>
    </div>
  );
}

const Cell = ({ lines }: { readonly lines: readonly string[] }) => (
  <td className={styles.way}>
    {lines.map((text) => (
      <span key={text} className={styles.said}>
        {text}
      </span>
    ))}
  </td>
);

function Ways({ profile, line, own, studies, now, view }: DetailProps) {
  const { ways } = line;
  const measured = studies?.[0]?.measure;
  const capital = ways.some((way) => way.capital > 0);
  const studied = (mode: string) => studies?.find((study) => study.mode === mode);
  /** A row of what the studies say, way by way. */
  const reached = (label: string, says: (study: WayStudy) => readonly string[]) => (
    <tr>
      <th scope="row" className={table.wrap}>
        {label}
      </th>
      {ways.map((way) => {
        const study = studied(way.mode);
        return <Cell key={way.mode} lines={way.mode === 'buy' ? ['No seller yet'] : studies === null ? ['Being worked out'] : study ? says(study) : ['Not known']} />;
      })}
    </tr>
  );
  const at = (study: WayStudy, which: 'usual' | 'adverse') => {
    const { breakEven } = study[which];
    return breakEven ? volumeText(study.measure, breakEven) : [NEVER];
  };
  const row = (label: string, says: (way: (typeof ways)[number]) => readonly string[]) => (
    <tr>
      <th scope="row" className={table.wrap}>
        {label}
      </th>
      {ways.map((way) => (
        <Cell key={way.mode} lines={says(way)} />
      ))}
    </tr>
  );
  const alone = ways.map((way) => ({ way, stops: stopsOfWay(line, way) })).filter(({ stops }) => stops.length > 0);
  return (
    <div className={styles.block}>
      <TableScroll plain label="Ways to start, sideways">
        <table className={`${table.table} ${styles.ways}`} aria-busy={studies === null}>
          <caption className={styles.caption}>Ways to start</caption>
          <thead>
            <tr>
              <td />
              {ways.map((way) => (
                <th key={way.mode} scope="col">
                  {routes[way.mode]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row" className={table.wrap}>
                Now
              </th>
              {ways.map((way) => (
                <td key={way.mode} className={styles.way}>
                  {way.open ? (way.proposal ? 'As a proposal' : 'Open') : 'Closed'}
                  {way.open && !own ? (
                    <a className={`${styles.link} ${styles.said}`} href={startLink(line.id, way.mode)} aria-label={`${way.proposal ? 'Propose a purchase' : 'Start this business'}: ${lineName(line.id)}, ${routes[way.mode].toLowerCase()}`}>
                      {way.proposal ? 'Propose a purchase' : 'Start this business'}
                    </a>
                  ) : null}
                </td>
              ))}
            </tr>
            {row('To set it up', (way) => [dollars(way.setup)])}
            {capital ? row('Kept in the company', (way) => [dollars(way.capital)]) : null}
            {row('Share the bank keeps', (way) => [keepsText(line.id, way)])}
            {row('People', (way) => [teamText(way)])}
            {row('Approved in', (way) => [monthsText(way.months), monthNameAt(now, view.month + way.months)])}
            {row('At work from', (way) => (way.proposal ? ['It does not close'] : [monthsText(way.works), monthNameAt(now, view.month + way.works)]))}
            {studies?.length === 0 ? null : (
              <>
                {measured ? (
                  <tr>
                    <th scope="rowgroup" colSpan={ways.length + 1} className={styles.measured}>
                      {`Its size, in ${measureText(measured)}`}
                    </th>
                  </tr>
                ) : null}
                {reached('Covers its costs at', (study) => at(study, 'usual'))}
                {reached('In a bad year, at', (study) => at(study, 'adverse'))}
                {reached('The most it can carry', (study) => volumeText(study.measure, study.usual.most))}
                {studies?.some((study) => study.usual.here) ? reached('What this bank could bring it today', (study) => (study.usual.here ? volumeText(study.measure, study.usual.here) : ['Not known'])) : null}
              </>
            )}
          </tbody>
        </table>
      </TableScroll>
      <p className={table.muted}>{studies?.length === 0 ? basis.unknown : `${studies?.some((study) => study.common) ? basis.common : basis.own} ${basis.adverse}`}</p>
      {studies?.map(({ mode, counted }) =>
        counted ? <p key={mode}>{studies.length > 1 ? `${routes[mode]}: ${countedText(counted).replace(/^./, (letter) => letter.toLowerCase())}` : countedText(counted)}</p> : null,
      )}
      {studies?.some((study) => !study.usual.breakEven || !study.adverse.breakEven) && ways.some((way) => way.team > 0) ? <p className={table.muted}>{basis.team}</p> : null}
      {alone.map(({ way, stops }) => (
        <div key={way.mode}>
          {`${routes[way.mode]}:`}
          <Stops stops={stops} />
        </div>
      ))}
      <dl className={styles.likes}>
        {ways.map((way) => (
          <div key={way.mode}>
            <dt>{routes[way.mode]}</dt>
            <dd>{likes[way.mode]}</dd>
          </div>
        ))}
        {notOffered(profile).map(({ mode, says }) => (
          <div key={mode}>
            <dt>{`${routes[mode]} (not offered)`}</dt>
            <dd>{says}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function LineDetail({ onBack, ...props }: DetailProps & { readonly onBack: () => void }) {
  const { profile, line, view } = props;
  const permits = permitsOf(line);
  const size = sizeText(line.id, view);
  return (
    <Panel
      title={lineName(line.id)}
      actions={
        <Button variant="quiet" onClick={onBack}>
          Back to the list
        </Button>
      }
    >
      <div className={table.stack}>
        <Standing {...props} />
        <Figures className={NOTED} label="What it asks">
          <Figure label="Who may own it" value={owners[profile.entity].name}>
            {profile.addonOf ? (
              <a className={styles.link} href={catalogLink(profile.addonOf)}>
                {ownerText(profile)}
              </a>
            ) : (
              owners[profile.entity].says
            )}
          </Figure>
          <Figure label="License" value={permits.length > 0 ? 'Needed' : 'None'}>
            {permits.join('. ')}
          </Figure>
        </Figures>
        <p>
          <strong>Advised size:</strong> {size.says} <span className={table.muted}>{size.stands}</span>
        </p>
        {addOnsUi.steps[line.id] ? (
          <p>
            <a className={styles.link} href={stepLink(line.id)}>
              See its place among the add-ons
            </a>
          </p>
        ) : null}
        <Approvals {...props} />
        <Ways {...props} />
      </div>
    </Panel>
  );
}
