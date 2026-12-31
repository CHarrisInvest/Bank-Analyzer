/** The settlement company and the title agency (12_business_lines.md §3, row 38; Stage 35, E11): its files, its fees and the title insurer's money, its mistakes, the states it works in; its order of the month; and what a launch costs. */
import { insurerUi, type ControlMode, type TITLE_TOPICS } from '@denovo/config';
import type { ClosingView, MonthRef } from '@denovo/sim';
import { Checkbox, Field, Figure, Figures, Panel, Select, cx } from '@denovo/ui';
import { useEffect, useState, type ReactNode } from 'react';
import { ModeControl } from '../../../components/ModeControl';
import { asPercent, NumberField } from '../../../components/NumberField';
import { NOTED } from '../../../components/noted';
import { monthNameAt, share } from '../../../figures';
import type { UndatedOrders } from '../../../state/signed';
import { useView } from '../../../state/use-view';
import table from '../../decision-table.module.css';
import styles from '../Businesses.module.css';
import type { FamilyProps } from '../families';
import { FiguresPanel, FigureTable } from '../FamilyFigures';
import { MonthOrder, useMonthAhead } from '../MonthOrder';
import { TermFields, type TermsProps } from '../TermFields';
import { useFamily } from '../use-family';
import { useFamilyTeam } from '../use-family-team';
import { dollars, lineName } from '../words';
import { HowItWorks } from './clients';
import { CompanyOrders } from './company-orders';
import { Saids } from './insurer';
import { licenseTexts, spanText } from './insurer-words';
import { fill } from './lending-words';
import { closersHint, closersNow, closingAhead, closingNotes, closingTeamTexts, draftClosing, fileRows, insurerRows, moneyRows, placeText, priceHint, shareHint, standsText, studyTexts, type ClosingDraft, type TitleDesk } from './title-words';

const { title: words, company } = insurerUi;
type Topic = (typeof TITLE_TOPICS)[number];
const PRICES = ['discount', 'standard', 'premium'] as const;

export function TitleOrders({ business, now }: FamilyProps) {
  const view = useFamily('title', business.id), rows = useView((engine) => engine.deskTerms(), []);
  const [picked, setPicked] = useState<'terms' | 'license' | null>(null), [topic, setTopic] = useState<Topic>('mode'), [draft, setDraft] = useState<ClosingDraft>({}), [state, setState] = useState<string | null>(null);
  const reset = () => { setDraft({}); setState(null); };
  useEffect(reset, [now.period]);
  const others = view?.places.filter((one) => !one.home) ?? [], free = others.filter((one) => one.why === null), kinds = !view ? [] : [{ id: 'terms' as const, why: view.closed }, { id: 'license' as const, why: view.closed ?? (others.length === 0 ? words.noState : free.length > 0 ? null : (others[0]?.why ?? null)) }];
  const open = kinds.filter((one) => one.why === null), kind = open.find((one) => one.id === picked)?.id ?? open[0]?.id ?? null, shut = kinds.filter((one) => one.why !== null);
  const bar = rows?.find((one) => one.id === business.id)?.takes.mode ?? null, terms = view ? draftClosing(view, draft) : null, asked = free.find((one) => one.state === state);
  const problem = kind === 'terms' && terms && view ? (Object.values(terms.problems)[0] ?? (terms.policy.mode !== view.policy.mode ? bar : null)) : null;
  const order: UndatedOrders | null = !view || !terms || problem ? null : kind === 'license' ? (asked ? { titleCompany: { id: view.id, license: asked.state } } : null) : terms.changed ? { titleCompany: { id: view.id, policy: terms.policy } } : null;
  const { value } = useMonthAhead(business.id, order), told = view ? closingAhead(value, kind === 'license', view.seats, now) : null;
  if (!view || !terms) return null;
  const { policy, problems } = terms, put = (part: ClosingDraft) => setDraft((all) => ({ ...all, ...part })), stands = standsText(view.stands);
  const wrap = (about: Topic, field: ReactNode) => <div key={about} onFocusCapture={() => setTopic(about)}>{field}</div>;
  return (
    <>
      <MonthOrder
        now={now} closed={kind === null ? view.closed : null} kinds={open.map(({ id }) => ({ id, name: words.orders[id].name }))} kind={kind ?? 'terms'} onKind={(next) => { setPicked(next); setTopic(next === 'license' ? 'license' : 'mode'); }}
        topic={words.topics[kind === 'license' ? 'license' : topic === 'license' ? 'mode' : topic]} order={order} problem={problem} apply={words.orders[kind ?? 'terms'].sign} onReset={reset}
      >
        <p className={table.note}>{fill(words.orders[kind ?? 'terms'].says, { cost: dollars(view.stateFee) })}</p>
        {stands ? <p className={cx(table.note, table.outside)}>{stands}</p> : null}
        {kind === 'license' ? (
          <div className={table.noteBlock}>
            <div className={styles.terms}>
              <Field label="State">
                {(control) => <Select {...control} value={asked?.state ?? 'none'} onValueChange={(next) => setState(next === 'none' ? null : next)} options={[{ value: 'none', label: 'Choose a state' }, ...free.map((one) => ({ value: one.state, label: `${one.state}, ${share(one.share)} of the bank’s home lending` }))]} />}
              </Field>
            </div>
          </div>
        ) : (
          <>
            <div className={table.noteBlock}>
              <ModeControl area={`on ${lineName(view.line)}`} saved={view.policy.mode} value={policy.mode} onChange={(mode: ControlMode) => put({ mode })} notes={words.modes} onFocus={() => setTopic('mode')} />
              {bar ? <p className={policy.mode === view.policy.mode ? table.muted : table.outside}>{bar}</p> : null}
              {closingNotes(policy, view.partner).map(({ says, bad }) => <p key={says} className={bad ? table.outside : table.muted}>{says}</p>)}
            </div>
            <div className={table.noteBlock}>
              <div className={styles.terms}>
                {wrap('price', <Field label={words.topics.price.label} hint={priceHint(view, policy.price)}>{(control) => <Select {...control} value={policy.price} onValueChange={(price) => put({ price })} options={PRICES.map((price) => ({ value: price, label: words.prices[price] }))} />}</Field>)}
                {view.partner ? null : wrap('closers', <NumberField label={words.topics.closers.label} inputMode="numeric" value={draft.closers ?? String(policy.closers)} onChange={(closers) => put({ closers })} hint={closersHint(view)} error={problems.closers} />)}
                {wrap('share', <NumberField label={words.topics.share.label} suffix="%" value={draft.share ?? asPercent(policy.share)} onChange={(part) => put({ share: part })} hint={shareHint(view, policy.price)} error={problems.share} />)}
              </div>
              {policy.mode === 'delegated' ? null : wrap('review', <Checkbox checked={policy.review} onCheckedChange={(review) => put({ review })} label={words.topics.review.label} />)}
            </div>
          </>
        )}
        {order ? <Saids says={told ?? []} waiting={told === null} /> : null}
        {shut.length > 0 ? <div className={table.noteBlock}>{shut.map(({ id, why }) => <p key={id} className={table.muted}>{`Not open now: ${words.orders[id].name.replace(/^./, (first) => first.toLowerCase())}. ${why ?? ''}`}</p>)}</div> : null}
      </MonthOrder>
      <CompanyOrders business={business} license={view.license} owner={view.owner} home={company.money.ceiling} now={now} />
    </>
  );
}

/* ---- panels ---- */

export function Places({ view, now }: { readonly view: Pick<ClosingView, 'places'>; readonly now: MonthRef }) {
  const { places: said } = words;
  return (
    <Panel title={said.title} flush>
      <table className={cx(table.table, table.wrapHead)}>
        <thead>
          <tr>
            <th scope="col">State</th>
            <th scope="col" className={table.num}>Of the bank’s home lending</th>
            <th scope="col">Its license there</th>
          </tr>
        </thead>
        <tbody>
          {view.places.map((one) => (
            <tr key={one.state}>
              <th scope="row" className={table.lead}>
                {one.state}
                {one.home ? <span className={styles.what}>{said.home}</span> : null}
              </th>
              <td className={table.num}>{share(one.share)}</td>
              <td className={cx(table.prose, !one.works && table.outside)}>{placeText(one, now)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}
export function Mistakes({ claims, sells, now }: { readonly claims: TitleDesk['claims']; readonly sells: boolean; readonly now: MonthRef }) {
  const { claims: said } = words, due = [...new Set(claims.map((one) => one.due))].sort((a, b) => a - b);
  return (
    <Panel title={said.title} flush>
      <p className={table.note}>{due.length === 0 ? said.none : said.says}</p>
      {due.length === 0 ? null : (
        <table className={cx(table.table, table.wrapHead)}>
          <thead>
            <tr>
              <th scope="col">{said.due}</th>
              <th scope="col" className={table.num}>{said.own}</th>
              {sells ? <th scope="col" className={table.num}>{said.insurer}</th> : null}
            </tr>
          </thead>
          <tbody>
            {due.map((month) => {
              const mine = claims.filter((one) => one.due === month);
              return (
                <tr key={month}>
                  <th scope="row" className={table.lead}>
                    {monthNameAt(now, month)}
                    {month < now.period ? <span className={cx(styles.what, table.outside)}>{said.late}</span> : null}
                  </th>
                  <td className={table.num}>{dollars(mine.reduce((sum, one) => sum + one.amount, 0))}</td>
                  {sells ? <td className={table.num}>{dollars(mine.reduce((sum, one) => sum + one.memo, 0))}</td> : null}
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </Panel>
  );
}

export function TitlePanels({ business, now }: FamilyProps) {
  const view = useFamily('title', business.id), desk = business.titleCompany, over = business.standing.finished;
  if (!view || !desk) return null;
  const { months, stage } = view, last = months.at(-1), working = stage === 'open' || stage === 'stopped', { insurerMoney: insured } = words;
  return (
    <>
      {over ? null : (
        <Panel title="What it does">
          <div className={table.stack}>
            <p>{words.stages[stage]}</p>
            <Figures className={NOTED}>
              <Figure label="Files open" value={String(desk.open)}>{last ? words.files.open.how : 'It opens its first as the bank takes on applications.'}</Figure>
              <Figure label="Closers" value={view.partner ? 'The partner’s' : String(view.seats)}>{closersNow(view, desk.change, last?.room ?? 0, now)}</Figure>
              {working ? <Figure label="Its fee" value={dollars(desk.fees[view.price])}>{view.price === view.policy.price ? 'For each closing, as you set it.' : 'For each closing. More than you set, after months at a loss.'}</Figure> : null}
              {desk.due > 0 ? <Figure label="Past its date" value={dollars(desk.due)}>Bills, mistakes and tax it has not paid.</Figure> : null}
              {working ? <Figure label="Its license runs until" value={monthNameAt(now, view.license.expires)}>{licenseTexts(view.license, now, stage === 'stopped')}</Figure> : null}
            </Figures>
          </div>
        </Panel>
      )}
      {last ? <Panel title="Its files" flush><FigureTable label="Its files" last={monthNameAt(now, last.month)} year={spanText(months)} rows={fileRows(months)} /></Panel> : null}
      <FiguresPanel business={business.id} now={now} months={months.map((m) => m.month)} over={over || !working} rows={moneyRows(months)} income={months.map((m) => m.fees + m.commission)} costs={months.map((m) => m.fees + m.commission - m.result)} />
      {view.sells ? (
        <Panel title={insured.title} flush>
          <p className={table.note}>{fill(insured.says, { who: desk.insurer ?? 'The title insurer' })}</p>
          {last ? <FigureTable label={insured.title} last={monthNameAt(now, last.month)} year={spanText(months)} rows={insurerRows(months)} /> : null}
        </Panel>
      ) : null}
      {over ? null : <Mistakes claims={desk.claims} sells={view.sells} now={now} />}
      {working && !over ? <Places view={view} now={now} /> : null}
      {desk.study && working && !over ? <Panel title={words.study.title}><div className={table.stack}>{studyTexts(desk.study, months).map((says) => <p key={says}>{says}</p>)}</div></Panel> : null}
      {over ? null : <HowItWorks points={stage === 'closing' ? words.closing : words.how} />}
    </>
  );
}

/** The agreement of a launch, with what its people cost and can do on the terms as they are drafted. */
export function TitleTerms(props: TermsProps) {
  const { terms } = props, team = useFamilyTeam('title', terms);
  return (
    <div className={table.stack}>
      <TermFields {...props} />
      {team ? (
        <section aria-label="What the business takes on">
          <ul className={table.plainText}>{closingTeamTexts(team, terms.route.mode === 'partner').map((says) => <li key={says}>{says}</li>)}</ul>
        </section>
      ) : null}
    </div>
  );
}
