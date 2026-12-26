/** The group's insurer (12_business_lines.md §4.5; Stage 35, E11): its first payment, the capital its state asks for, whom it covers, its claims and storms, its cover and its bonds; its order of the month; and what a launch costs. */
import { insurerUi, type ControlMode, type InsurerOrder, type INSURER_TOPICS } from '@denovo/config';
import type { InsurerView, MonthRef } from '@denovo/sim';
import { Button, Checkbox, Field, Figure, Figures, Panel, Select, cx } from '@denovo/ui';
import { useEffect, useState, type ReactNode } from 'react';
import { ModeControl } from '../../../components/ModeControl';
import { asPercent, NumberField } from '../../../components/NumberField';
import { NOTED } from '../../../components/noted';
import { TableScroll } from '../../../components/TableScroll';
import { useCountyNames } from '../../../data/county-names';
import { monthNameAt, rate, share } from '../../../figures';
import type { UndatedOrders } from '../../../state/signed';
import { useAsk } from '../../../state/use-ask';
import { useView } from '../../../state/use-view';
import table from '../../decision-table.module.css';
import styles from '../Businesses.module.css';
import type { FamilyProps } from '../families';
import { FamilyTrend, FiguresPanel, FigureTable } from '../FamilyFigures';
import { MonthOrder, useMonthAhead } from '../MonthOrder';
import { TermFields, type TermsProps } from '../TermFields';
import { useFamily } from '../use-family';
import { useFamilyTeam } from '../use-family-team';
import { dollars, lineName, type Business } from '../words';
import { HowItWorks } from './clients';
import { short } from './clients-words';
import { CompanyOrders } from './company-orders';
import {
  bondTexts, capitalRows, coverTexts, draftTerms, failsText, firstTexts, insurerAhead, insurerTeamTexts, layerOf, levelText, licenseTexts, noBonds, NOTHING, outlookTexts, partRows, peopleTexts, policiesText, policyRows, quarterOf, ratioRows, resultRows, roomTexts, spanText, termsNotes, type InsurerBook, type Said, type TermsDraft,
} from './insurer-words';
import { asDollars, fill } from './lending-words';

const { insurer: words, company } = insurerUi;
type Topic = (typeof INSURER_TOPICS)[number];
type Kind = 'terms' | 'cover' | 'appointment';
type Order = Omit<InsurerOrder, 'month'>;

export function Saids({ says, waiting = false }: { readonly says: readonly Said[]; /** Whether the month is still being played on a copy. */ readonly waiting?: boolean }) {
  return (
    <div className={table.noteBlock} role="status">
      {says.map((one) => (
        <p key={one.says} className={one.bad ? table.outside : table.muted}>
          {one.says}
        </p>
      ))}
      {waiting ? <p className={table.muted}>Being worked out</p> : null}
    </div>
  );
}

/* ---- the order of the month ---- */

function Terms({ view, book, draft, put, explain, bar }: { readonly view: InsurerView; readonly book: InsurerBook | undefined; readonly draft: TermsDraft; readonly put: (part: TermsDraft) => void; readonly explain: (topic: Topic) => void; /** Why a rule cannot decide this month. */ readonly bar: string | null }) {
  if (!view.policy || !view.handed) return null;
  const { policy, problems } = draftTerms(view.policy, view.handed, draft), { topics, ask } = words, w = policy.writing ?? NOTHING, x = policy.invest ?? noBonds;
  const wrap = (topic: Topic, field: ReactNode) => (
    <div key={topic} onFocusCapture={() => explain(topic)}>
      {field}
    </div>
  );
  const put_ = { each: short(view.each), teams: String(view.teams), float: short(book?.bonds.float ?? 0) };
  const field = (topic: Exclude<Topic, 'mode' | 'price' | 'review' | 'cover' | 'appointment'>, shown: string, adorn: { readonly prefix?: string; readonly suffix?: string } = {}) =>
    wrap(topic, <NumberField label={topics[topic].label} value={draft[topic] ?? shown} onChange={(text) => put({ [topic]: text })} hint={fill(ask[topic], put_)} error={problems[topic]} {...adorn} />);
  return (
    <>
      <div className={table.noteBlock}>
        <ModeControl area={`on ${lineName(view.line)}`} saved={view.policy.mode} value={policy.mode} onChange={(mode: ControlMode) => put({ mode })} notes={words.modes} onFocus={() => explain('mode')} />
        {bar ? <p className={policy.mode === view.policy.mode ? table.muted : table.outside}>{bar}</p> : null}
        {termsNotes(policy, book?.room?.watched ?? null).map(({ says, bad }) => (
          <p key={says} className={bad ? table.outside : table.muted}>
            {says}
          </p>
        ))}
      </div>
      <div className={table.noteBlock}>
        <div className={styles.terms}>
          {wrap('price', <Field label={topics.price.label} hint={ask.price}>{(control) => <Select {...control} value={w.price} onValueChange={(price) => put({ price })} options={(['discount', 'standard', 'premium'] as const).map((price) => ({ value: price, label: words.prices[price] }))} />}</Field>)}
          {field('premium', asDollars(w.premium), { prefix: '$' })}
          {field('utilization', asPercent(w.utilization), { suffix: '%' })}
          {field('margin', String(policy.margin))}
          {field('share', asPercent(x.share), { suffix: '%' })}
          {field('own', asPercent(x.own ?? 0), { suffix: '%' })}
          {field('other', asPercent(x.other), { suffix: '%' })}
          {field('months', String(x.months), { suffix: 'months' })}
        </div>
        {policy.mode === 'delegated' ? null : wrap('review', <Checkbox checked={policy.review} onCheckedChange={(review) => put({ review })} label={topics.review.label} />)}
      </div>
    </>
  );
}

type Offer = NonNullable<InsurerOrder['cover']>;
/** What each reinsurer asks for the layer drawn up, and the one chosen. */
function Offers({ offers, chosen, cash, choose }: { readonly offers: readonly Offer[]; readonly chosen: number | null; readonly cash: number; readonly choose: (reinsurer: number) => void }) {
  const { offers: said } = words;
  if (offers.length === 0) return <p className={table.outside}>{said.none}</p>;
  return (
    <>
      <TableScroll label={said.title}>
        <table className={cx(table.table, table.wrapHead)}>
          <thead>
            <tr>
              <th scope="col">{said.who}</th>
              <th scope="col" className={table.num}>{said.premium}</th>
              <th scope="col" className={table.num}>{said.quarter}</th>
              <th scope="col" className={table.num}>{said.fails}</th>
            </tr>
          </thead>
          <tbody>
            {offers.map((offer) => {
              const over = quarterOf(offer) > cash;
              return (
                <tr key={offer.reinsurer}>
                  <th scope="row">
                    <Button variant={chosen === offer.reinsurer ? 'primary' : 'secondary'} aria-pressed={chosen === offer.reinsurer} disabled={over} onClick={() => choose(offer.reinsurer)}>{`Reinsurer ${String(offer.reinsurer)}`}</Button>
                  </th>
                  <td className={table.num}>{dollars(offer.premium)}</td>
                  <td className={cx(table.num, table.figure, over && table.outside)}>
                    {dollars(quarterOf(offer))}
                    {over ? <span className={table.under}>{said.over}</span> : null}
                  </td>
                  <td className={table.num}>{failsText(offer)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </TableScroll>
      <p className={table.muted}>{fill(said.cash, { cash: short(cash) })}</p>
    </>
  );
}

export function InsurerOrders({ business, now }: FamilyProps) {
  const view = useFamily('insurer', business.id), rows = useView((engine) => engine.deskTerms(), []), book = business.insurer?.book;
  const [picked, setPicked] = useState<Kind | null>(null), [topic, setTopic] = useState<Topic>('mode'), [draft, setDraft] = useState<TermsDraft>({}), [keeps, setKeeps] = useState<string | null>(null), [limit, setLimit] = useState<string | null>(null), [who, setWho] = useState<number | null>(null), [agency, setAgency] = useState<string | null>(null), [part, setPart] = useState<string | null>(null);
  const reset = () => { setDraft({}); setKeeps(null); setLimit(null); setWho(null); setAgency(null); setPart(null); };
  useEffect(reset, [now.period]);

  const able = view?.agencies.filter((one) => one.why === null || one.share > 0) ?? [], appointed = view?.agencies.find((one) => one.share > 0);
  const kinds: { readonly id: Kind; readonly why: string | null }[] = !view ? [] : [
    { id: 'terms', why: view.closed }, { id: 'cover', why: view.cover },
    { id: 'appointment', why: view.closed ?? (able.length > 0 ? null : view.agencies[0] ? view.agencies[0].why : words.bar.noAgency) },
  ];
  // One that is winding down has cover alone to ask for: its terms are done with.
  const closing = view?.stage === 'closing', open = kinds.filter((one) => one.why === null && !(closing && one.id !== 'cover')), kind = open.find((one) => one.id === picked)?.id ?? open[0]?.id ?? null, shut = kinds.filter((one) => one.why !== null && !(closing && one.id !== 'cover'));
  const typed = { keeps: keeps ?? asDollars(view?.layer?.retention ?? 0), limit: limit ?? asDollars(view?.layer?.limit ?? 0) }, { layer, problems } = layerOf(typed.keeps, typed.limit);
  const asked = useAsk((engine) => engine.insurerCover(business.id, layer ?? { retention: 1, limit: 1 }), kind === 'cover' && layer ? JSON.stringify([now.period, layer]) : '', 150), offers = asked.value ?? [];
  const offer = offers.find((one) => one.reinsurer === who && one.retention === layer?.retention && one.limit === layer.limit);

  const terms = view?.policy && view.handed ? draftTerms(view.policy, view.handed, draft) : null, bar = rows?.find((one) => one.id === business.id)?.takes.mode ?? null;
  const placed = able.find((one) => String(one.id) === agency) ?? appointed ?? able[0], portion = part ?? asPercent(placed && placed.share > 0 ? placed.share : 0.5), given = /^\d*\.?\d+%?$/.test(portion.trim()) && parseFloat(portion) <= 100 ? Math.round(parseFloat(portion) * 10) / 1000 : null;
  let problem: string | null = null, order: Order | null = null;
  if (view && kind === 'terms' && terms) {
    problem = Object.values(terms.problems)[0] ?? (terms.policy.mode !== view.policy?.mode ? bar : null);
    if (terms.changed && !problem) order = { id: view.id, policy: terms.policy };
  }
  if (view && kind === 'cover') { problem = problems.keeps ?? problems.limit ?? null; if (offer && !problem) order = { id: view.id, cover: offer }; }
  if (view && kind === 'appointment' && placed) {
    problem = given === null ? 'Enter a share from 0% to 100%.' : given === 0 && placed.share === 0 && part !== null ? 'Nothing is placed yet. Enter more than 0%.' : null;
    if (!problem && given !== null && given !== placed.share && (part !== null || agency !== null)) order = { id: view.id, appointment: { agency: placed.id, share: given } };
  }
  const signed: UndatedOrders | null = order ? { insurer: order } : null, { value } = useMonthAhead(business.id, signed), told = insurerAhead(value, order, now);
  if (!view || view.stage === 'forming' || view.stage === 'funded' || view.stage === 'seized') return null;
  const about: Topic = kind === 'cover' || kind === 'appointment' ? kind : topic === 'cover' || topic === 'appointment' ? 'mode' : topic;
  const { margin = 1 } = view.policy ?? {}, { ask } = words;
  return (
    <>
      <MonthOrder
        now={now} closed={kind === null ? (view.closed ?? view.cover) : null} kinds={open.map(({ id }) => ({ id, name: words.orders[id].name }))} kind={kind ?? 'terms'} onKind={(next) => { setPicked(next); setTopic(next === 'terms' ? 'mode' : next); }}
        topic={words.topics[about]} order={signed} problem={problem} apply={words.orders[kind ?? 'terms'].sign} onReset={reset}
      >
        <p className={table.note}>{words.orders[kind ?? 'terms'].says}</p>
        {kind === 'terms' ? <Terms view={view} book={book} draft={draft} put={(more) => setDraft((all) => ({ ...all, ...more }))} explain={setTopic} bar={bar} /> : null}
        {kind === 'cover' ? (
          <div className={table.noteBlock}>
            <div className={styles.terms}>
              <NumberField label="Kept of each storm" prefix="$" value={typed.keeps} onChange={(text) => { setKeeps(text); setWho(null); }} hint={ask.retention} error={problems.keeps} />
              <NumberField label="Borne over that, up to" prefix="$" value={typed.limit} onChange={(text) => { setLimit(text); setWho(null); }} hint={view.layer && view.layer.worst > 0 ? fill(ask.limit, { worst: short(view.layer.worst) }) : undefined} error={problems.limit} />
            </div>
            {layer === null ? null : asked.value ? <Offers offers={offers} chosen={who} cash={view.layer?.cash ?? 0} choose={setWho} /> : <p className={table.muted}>Being worked out</p>}
          </div>
        ) : null}
        {kind === 'appointment' && placed ? (
          <div className={table.noteBlock}>
            <div className={styles.terms}>
              {able.length > 1 && !appointed ? <Field label="Agency">{(control) => <Select {...control} value={String(placed.id)} onValueChange={setAgency} options={able.map((one) => ({ value: String(one.id), label: lineName(one.line) }))} />}</Field> : null}
              <NumberField label={words.topics.appointment.label} suffix="%" value={portion} onChange={setPart} hint={ask.agency} />
            </div>
            {given === 0 && placed.share > 0 ? <p>{words.notes.ends}</p> : null}
          </div>
        ) : null}
        {order ? <Saids says={told ?? []} waiting={told === null} /> : null}
        {shut.length > 0 ? (
          <div className={table.noteBlock}>
            {shut.map(({ id, why }) => (
              <p key={id} className={table.muted}>{`Not open now: ${words.orders[id].name.replace(/^./, (first) => first.toLowerCase())}. ${why ?? ''}`}</p>
            ))}
          </div>
        ) : null}
      </MonthOrder>
      <CompanyOrders
        business={business} license={view.license} owner={view.owner} now={now}
        home={fill(company.money.marginOf, { margin: String(margin) })}
      />
    </>
  );
}

/* ---- panels ---- */

function CapitalPanel({ desk, view, now }: { readonly desk: NonNullable<Business['insurer']>; readonly view: InsurerView; readonly now: MonthRef }) {
  const x = desk.statutory, { months } = view;
  if (!x) return null;
  const level = levelText(x.level, view.stage), known = months.filter((m) => m.surplus !== null && m.required !== null);
  return (
    <Panel title="The capital its state asks for" flush>
      <div className={table.noteBlock}>
        <p className={level.bad ? table.outside : undefined}>{level.says}</p>
        <Figures className={NOTED}>
          {capitalRows(desk).map((row) => (
            <Figure key={row.id} label={row.name} value={row.value}>
              {row.says}
            </Figure>
          ))}
        </Figures>
        {known.length > 1 ? <FamilyTrend label="Its capital beside the required minimum, month by month" now={now} months={known.map((m) => m.month)} series={[{ label: 'Its capital', values: known.map((m) => m.surplus ?? 0) }, { label: 'Required minimum', values: known.map((m) => m.required ?? 0) }]} /> : null}
      </div>
      <div className={styles.family}>
      <table className={cx(table.table, table.wrapHead)}>
        <caption className={styles.caption}>{words.capital.caption}</caption>
        <thead>
          <tr>
            <th scope="col">What</th>
            <th scope="col" className={table.num}>Counts as</th>
            <th scope="col">How it is weighed</th>
          </tr>
        </thead>
        <tbody>
          {partRows(desk).map((row) => (
            <tr key={row.name}>
              <th scope="row" className={table.wrap}>{row.name}</th>
              <td className={table.num}>{row.value}</td>
              <td className={cx(table.prose, styles.prose)}>{row.how}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </Panel>
  );
}
const COUNTIES = 15;
export function Counties({ rows, name }: { readonly rows: InsurerBook['counties']; readonly name: (county: number) => string }) {
  const { counties: said } = words, order = [...rows].sort((a, b) => b.premium - a.premium || b.market - a.market), shown = order.slice(0, COUNTIES), rest = order.slice(COUNTIES);
  return (
    <Panel title={said.title} flush>
      {rows.some((row) => row.premium > 0) ? null : <p className={table.note}>{said.none}</p>}
      <div className={styles.family}>
        <TableScroll label={said.title}>
          <table className={cx(table.table, table.wrapHead)}>
            <thead>
              <tr>
                <th scope="col">County</th>
                <th scope="col" className={table.num}>Its premium a year</th>
                <th scope="col" className={table.num}>All insurers’ premium</th>
                <th scope="col" className={table.num}>Its part</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((row) => (
                <tr key={row.county}>
                  <th scope="row">{name(row.county)}</th>
                  <td className={table.num}>{short(row.premium)}</td>
                  <td className={table.num}>{short(row.market)}</td>
                  <td className={table.num}>{share(row.market > 0 ? row.premium / row.market : 0, 2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
      </div>
      {rest.length > 0 ? <p className={table.note}>{fill(said.rest, { count: String(rest.length), premium: short(rest.reduce((sum, row) => sum + row.premium, 0)) })}</p> : null}
    </Panel>
  );
}
export function ClaimYears({ rows }: { readonly rows: InsurerView['claims'] }) {
  const { claims: said } = words;
  return (
    <Panel title={said.title} flush>
      {rows.length === 0 ? <p className={table.note}>{said.none}</p> : (
        <>
          <div className={styles.family}>
            <TableScroll label={said.title}>
              <table className={cx(table.table, table.wrapHead)}>
                <thead>
                  <tr>
                    <th scope="col">Year and kind</th>
                    <th scope="col" className={table.num}>First estimate</th>
                    <th scope="col" className={table.num}>Estimate now</th>
                    <th scope="col" className={table.num}>Paid</th>
                    <th scope="col" className={table.num}>Set aside</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={`${String(row.year)}.${row.line}`}>
                      <th scope="row">{`${String(row.year)}, ${words.lines[row.line].toLowerCase()}`}</th>
                      <td className={table.num}>{short(row.first)}</td>
                      <td className={table.num}>{short(row.now)}</td>
                      <td className={table.num}>{short(row.paid)}</td>
                      <td className={table.num}>{short(row.reserve)}</td>
                    </tr>
                  ))}
                  <tr className={table.sum}>
                    <th scope="row">Together</th>
                    {(['first', 'now', 'paid', 'reserve'] as const).map((key) => <td key={key} className={table.num}>{short(rows.reduce((sum, row) => sum + row[key], 0))}</td>)}
                  </tr>
                </tbody>
              </table>
            </TableScroll>
          </div>
          <p className={table.note}>{said.says}</p>
        </>
      )}
    </Panel>
  );
}
export function Storms({ rows, now }: { readonly rows: InsurerView['storms']; readonly now: MonthRef }) {
  const { storms: said } = words;
  return (
    <Panel title={said.title} flush>
      {rows.length === 0 ? <p className={table.note}>{said.none}</p> : (
        <>
          <p className={table.note}>{said.says}</p>
          <div className={styles.family}>
            <TableScroll label={said.title}>
              <table className={cx(table.table, table.wrapHead)}>
                <thead>
                  <tr>
                    <th scope="col">Month</th>
                    <th scope="col" className={table.num}>First estimate</th>
                    <th scope="col" className={table.num}>Before cover</th>
                    <th scope="col" className={table.num}>Reinsurer’s part</th>
                    <th scope="col" className={table.num}>After cover</th>
                    <th scope="col" className={table.num}>Reinsurer has paid</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, i) => (
                    <tr key={i}>
                      <th scope="row" className={table.lead}>
                        {monthNameAt(now, row.month)}
                        <span className={styles.what}>{row.by ?? said.own}</span>
                      </th>
                      <td className={table.num}>{short(row.first)}</td>
                      <td className={table.num}>{short(row.now)}</td>
                      <td className={table.num}>{short(row.borne)}</td>
                      <td className={table.num}>{short(row.kept)}</td>
                      <td className={table.num}>{short(row.received)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableScroll>
          </div>
        </>
      )}
    </Panel>
  );
}
export function GrossAndNet({ cover, months }: { readonly cover: InsurerBook['cover']; readonly months: InsurerView['months'] }) {
  const { gross: said } = words, { year } = cover;
  return (
    <TableScroll label={said.title}>
      <table className={cx(table.table, table.wrapHead)}>
        <caption className={styles.caption}>{`${said.title}, ${spanText(months).toLowerCase()}`}</caption>
        <thead>
          <tr>
            <th scope="col">What</th>
            <th scope="col" className={table.num}>Premium earned</th>
            <th scope="col" className={table.num}>Claims</th>
          </tr>
        </thead>
        <tbody>
          {(['gross', 'ceded', 'net'] as const).map((key) => (
            <tr key={key} className={key === 'net' ? table.sum : undefined}>
              <th scope="row">{said[key]}</th>
              <td className={table.num}>{short(year[key].earned)}</td>
              <td className={table.num}>{short(year[key].claims)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </TableScroll>
  );
}
export function Bonds({ bonds, view, spare, now }: { readonly bonds: InsurerBook['bonds']; readonly view: Pick<InsurerView, 'buys' | 'stage'>; /** Its surplus over the required minimum. */ readonly spare: number; readonly now: MonthRef }) {
  const { bonds: said } = words, rows = [...bonds.rows].sort((a, b) => a.due - b.due);
  return (
    <Panel title={said.title} flush>
      <div className={table.noteBlock}>
        {view.stage === 'closing' || view.stage === 'seized' ? <p>{words.closing[3]?.says}</p> : bondTexts(bonds, view.buys, spare).map((says) => <p key={says}>{says}</p>)}
        {rows.length === 0 ? <p className={table.muted}>{said.none}</p> : null}
      </div>
      {rows.length === 0 ? null : (
        <div className={styles.family}>
          <TableScroll label={said.title}>
            <table className={cx(table.table, table.wrapHead)}>
              <thead>
                <tr>
                  <th scope="col">Comes due</th>
                  <th scope="col">Whose</th>
                  <th scope="col" className={table.num}>Paid for it</th>
                  <th scope="col" className={table.num}>Worth now</th>
                  <th scope="col" className={table.num}>Interest a year</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, i) => (
                  <tr key={i}>
                    <th scope="row">{monthNameAt(now, row.due)}</th>
                    <td>{said[row.kind]}</td>
                    <td className={table.num}>{short(row.par)}</td>
                    <td className={table.num}>{short(row.value)}</td>
                    <td className={table.num}>{rate(row.rate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
        </div>
      )}
    </Panel>
  );
}

export function InsurerPanels({ business, now }: FamilyProps) {
  const view = useFamily('insurer', business.id), desk = business.insurer, over = business.standing.finished, name = useCountyNames();
  if (!view || !desk) return null;
  const { months, stage, license } = view, { book, outlook } = desk, last = months.at(-1), working = stage === 'open' || stage === 'stopped', covers = (last?.force ?? 0) > 0, room = book?.room;
  const results = [...resultRows(months), ...ratioRows(months)];
  return (
    <>
      {view.first && !over ? (
        <Panel title={words.first.title}>
          <div className={table.stack}>
            {firstTexts(view.first, view.owner).map(({ says, bad }) => <p key={says} className={bad ? table.outside : undefined}>{says}</p>)}
          </div>
        </Panel>
      ) : null}
      {view.estate !== null ? <Panel title="How it ended"><p>{fill(words.estate[view.estate > 0 ? 'cost' : 'gain'], { amount: dollars(Math.abs(view.estate)) })}</p></Panel> : null}
      {over || stage === 'forming' ? null : (
        <Panel title="What it does">
          <div className={table.stack}>
            <p>{words.stages[stage]}</p>
            {desk.takenOver !== null ? <p className={table.outside}>{fill(words.taken, { month: monthNameAt(now, desk.takenOver) })}</p> : null}
            {desk.taxLate > 0 ? <p className={table.outside}>{fill(words.taxLate, { amount: dollars(desk.taxLate) })}</p> : null}
            {book || stage === 'funded' || !working ? null : <p>{words.market[last ? 'none' : 'soon']}</p>}
            {room && last && working ? roomTexts(room, stage, last.month, now, last.force).map((says) => <p key={says}>{says}</p>) : null}
            <Figures className={NOTED}>
              {book ? <Figure label="Policies in force" value={policiesText(book.policies)}>{`${short(book.premium)} of premium a year, ${share(book.share, 2)} of the state’s.`}</Figure> : null}
              <Figure label="People" value={String(desk.team.reduce((sum, n) => sum + n, 0))}>{peopleTexts(desk.team, view, now)}</Figure>
              {working ? <Figure label="Its license runs until" value={monthNameAt(now, license.expires)}>{licenseTexts(license, now, stage === 'stopped')}</Figure> : null}
            </Figures>
          </div>
        </Panel>
      )}
      {over || !desk.statutory ? null : <CapitalPanel desk={desk} view={view} now={now} />}
      {last && policyRows(months).length > 0 && months.some((m) => m.force > 0) ? (
        <Panel title="What moved its premium" flush>
          <FigureTable label="What moved its premium" last={monthNameAt(now, last.month)} year={spanText(months)} rows={policyRows(months)} />
        </Panel>
      ) : null}
      <FiguresPanel
        business={business.id} now={now} months={months.map((m) => m.month)} over={over || !working} rows={results}
        income={months.map((m) => m.earned - m.ceded + m.interest + m.realized)} costs={months.map((m) => m.fresh + m.learned - m.borne + m.selling + m.office)}
      />
      {book && !over && (working || covers) ? <Counties rows={book.counties} name={name} /> : null}
      {book && !over ? <ClaimYears rows={view.claims} /> : null}
      {book && !over ? <Storms rows={view.storms} now={now} /> : null}
      {book && !over ? (
        <Panel title={words.cover.title} flush>
          <div className={table.noteBlock}>{coverTexts(book.cover, covers || working, now).map((says) => <p key={says}>{says}</p>)}</div>
          {months.length > 0 ? <div className={styles.family}><GrossAndNet cover={book.cover} months={months} /></div> : null}
        </Panel>
      ) : null}
      {book && !over ? <Bonds bonds={book.bonds} view={view} spare={desk.statutory?.excess ?? 0} now={now} /> : null}
      {outlook && (working || stage === 'funded' || stage === 'forming') && !over ? (
        <Panel title={words.outlook.title}>
          <div className={table.stack}>{outlookTexts(outlook, last ? last.force : null, view.teams).map((says) => <p key={says}>{says}</p>)}</div>
        </Panel>
      ) : null}
      {over ? null : <HowItWorks points={stage === 'seized' ? words.seized : stage === 'closing' ? words.closing : words.how} />}
    </>
  );
}

/** The agreement of a launch, with what its people cost and can do, and the first payment, on the terms as they are drafted. */
export function InsurerTerms(props: TermsProps) {
  const { terms } = props, team = useFamilyTeam('insurer', terms);
  return (
    <div className={table.stack}>
      <TermFields {...props} />
      {team ? (
        <section aria-label="What the business takes on">
          <ul className={table.plainText}>
            {insurerTeamTexts(team, terms.route.mode === 'partner').map((says) => <li key={says}>{says}</li>)}
            {team.first ? firstTexts(team.first, null).map(({ says, bad }) => <li key={says} className={bad ? table.outside : undefined}>{says}</li>) : null}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
