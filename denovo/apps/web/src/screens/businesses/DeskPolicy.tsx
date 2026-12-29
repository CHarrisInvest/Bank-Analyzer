/**
 * The terms a service desk works on (26_automation_and_delegation.md §§1–2; Stage 35, B3), one panel for every line that has
 * such a desk: who decides on it, its price, its growth and its people, each beside what is in force. It holds a draft of its
 * own and signs one order. A family that adds terms of its own puts its panel beside this one.
 */
import { businessOrdersUi, type ControlMode, type ServicePolicy } from '@denovo/config';
import type { DeskTerms, MonthRef } from '@denovo/sim';
import { Panel, Select, TextField, cx } from '@denovo/ui';
import { useId, useMemo, type ReactNode } from 'react';
import { DecisionPage } from '../../components/DecisionPage';
import { ModeControl } from '../../components/ModeControl';
import { asPercent } from '../../components/NumberField';
import { TableScroll } from '../../components/TableScroll';
import { monthNameAt } from '../../figures';
import { AREA_NAMES } from '../../labels';
import { useSigned } from '../../state/signed';
import { useAsk } from '../../state/use-ask';
import { useDecision, useDraft, useTopics } from '../../state/use-decision';
import { useView } from '../../state/use-view';
import table from '../decision-table.module.css';
import styles from './Businesses.module.css';
import { MODE_NAMES, POSTURE_OPTIONS, PRICE_OPTIONS, ruleText, termText } from './terms-words';
import { activePath, lineName } from './words';

const words = businessOrdersUi;
const TOPICS = {
  businessMode: 'Who decides',
  businessPrice: 'Price',
  businessGrowth: 'Most new customers a month',
  businessPosture: 'People kept',
  businessPeople: 'People who bring in customers',
  businessMost: 'Most of them',
  businessUtilization: 'Time customers may fill',
} as const;

/** What has been chosen and not applied. Figures are kept as typed. */
interface Draft {
  readonly mode?: ControlMode;
  readonly pricing?: ServicePolicy['pricing'];
  readonly posture?: ServicePolicy['posture'];
  readonly growth?: string;
  /** Whether an exact number of people is held; its figure is in `producers`. */
  readonly exact?: boolean;
  readonly producers?: string;
  readonly maximum?: string;
  readonly utilization?: string;
}
const EMPTY: Draft = {};
const MOST_PEOPLE = 500, MOST_GROWTH = 1_000_000;
const whole = (text: string, most: number): number | null => {
  const value = Number(text.replace(/[\s,]/g, ''));
  return text.trim() !== '' && Number.isInteger(value) && value >= 0 && value <= most ? value : null;
};

/** What the draft comes to: the policy it would sign, and what is wrong with a figure. Pure, so that its bounds are tested. */
export function draftPolicy(service: NonNullable<DeskTerms['service']>, draft: Draft): { readonly policy: ServicePolicy; readonly problems: Partial<Record<'growth' | 'producers' | 'maximum' | 'utilization', string>> } {
  const mode = draft.mode ?? service.policy.mode, base = mode === service.policy.mode ? service.policy : service.handed[mode];
  const problems: { -readonly [K in 'growth' | 'producers' | 'maximum' | 'utilization']?: string } = {};
  const read = (key: 'growth' | 'maximum', most: number): number => {
    const text = draft[key], value = text === undefined ? base[key] : whole(text, most);
    if (value === null) problems[key] = `Enter a whole number up to ${most.toLocaleString('en-US')}.`;
    return value ?? base[key];
  };
  const growth = read('growth', MOST_GROWTH), maximum = read('maximum', MOST_PEOPLE);
  const exact = mode === 'manual' && !service.outside && (draft.exact ?? base.producers !== null);
  const typed = draft.producers === undefined ? (base.producers ?? service.team.producers) : whole(draft.producers, MOST_PEOPLE);
  if (exact && typed === null) problems.producers = `Enter a whole number up to ${MOST_PEOPLE.toLocaleString('en-US')}.`;
  else if (exact && typed !== null && typed > maximum) problems.producers = `Enter no more than the most allowed, ${maximum.toLocaleString('en-US')}.`;
  const share = draft.utilization === undefined ? base.utilization : Number(draft.utilization) / 100;
  const holds = draft.utilization === undefined || (draft.utilization.trim() !== '' && share >= 0 && share <= 1);
  if (!holds) problems.utilization = 'Enter a figure from 0% to 100%.';
  return {
    problems,
    policy: { ...base, mode, producers: exact ? typed : null, maximum, growth, pricing: draft.pricing ?? base.pricing, posture: draft.posture ?? base.posture, utilization: holds ? Math.round(share * 1e6) / 1e6 : base.utilization },
  };
}

const people = (count: number) => `${count.toLocaleString('en-US', { maximumFractionDigits: 1 })} ${count === 1 ? 'person' : 'people'}`;
/** The team as it stands: "3 people at work, and 2 more start in August 2028." Those who support count for the part of their time they give. */
export function teamText({ team, joining }: Pick<NonNullable<DeskTerms['service']>, 'team' | 'joining'>, now: MonthRef): string {
  const starts = joining.map(({ month, people: count }) => `${people(count)} more ${count === 1 ? 'starts' : 'start'} in ${monthNameAt(now, month)}`);
  const there = team.producers === 0 ? 'Nobody is at work yet.' : `${people(team.producers)} at work, with ${people(team.support + team.managers)} in support.`;
  return `${there}${starts.length > 0 ? ` ${starts.join(', and ')}.` : ''}`;
}

/** What a term would run on with the draft, where a rule keeps it from what is set or it changes. */
export function thenText(what: 'pricing' | 'growth' | 'posture', now: DeskTerms, then: DeskTerms | null): string | null {
  if (!then) return null;
  const [was, runs, set] = [now.inForce[what], then.inForce[what], then.set[what]];
  if (runs === null || set === null || was === null) return null;
  if (runs !== set) return `With your changes: ${was === runs ? 'still ' : ''}${termText(what, runs)}, while ${ruleText(then.mode)} decides.`;
  return was === runs ? null : `With your changes: ${termText(what, runs)}.`;
}

function Row({ label, force, children }: { readonly label: string; readonly force: ReactNode; readonly children: ReactNode }) {
  return (
    <tr>
      <th scope="row" className={table.wrap}>
        {label}
      </th>
      <td className={table.controls}>
        <div className={table.stacked}>{children}</div>
      </td>
      <td className={table.prose}>{force}</td>
    </tr>
  );
}

/** A figure in the table, whose row names it. */
function Typed({ label, value, onChange, hint, error, suffix }: { readonly label: string; readonly value: string; readonly onChange: (text: string) => void; readonly hint?: string; readonly error?: string | undefined; readonly suffix?: string }) {
  const id = useId();
  return (
    <>
      <TextField numeric inputMode={suffix ? 'decimal' : 'numeric'} aria-label={label} aria-describedby={hint || error ? id : undefined} aria-invalid={error ? true : undefined} value={value} onChange={(event) => onChange(event.target.value)} {...(suffix ? { suffix } : {})} />
      <div id={id} role={error ? 'alert' : undefined} className={error ? table.error : table.under}>
        {error ?? hint}
      </div>
    </>
  );
}

function Editor({ row, service, now }: { readonly row: DeskTerms; readonly service: NonNullable<DeskTerms['service']>; readonly now: MonthRef }) {
  const signed = useSigned();
  const [draft, setDraft, reset] = useDraft<Draft>(EMPTY);
  const [guide, setTopic] = useTopics(TOPICS, 'businessMode');
  const { policy, problems } = draftPolicy(service, draft);
  // A mode the month would not keep is no draft to sign.
  const problem = Object.values(problems)[0] ?? (policy.mode !== service.policy.mode ? row.takes.mode : null);
  const { inForce, set } = row;
  const changed = JSON.stringify(policy) !== JSON.stringify(service.policy);
  const key = JSON.stringify(policy);
  // The policy is made anew as the form is drawn: the patch changes with what it says.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const patch = useMemo(() => (changed ? signed({ service: { lines: [{ id: row.id, policy }] } }) : null), [signed, changed, key, row.id]);
  const decision = useDecision(patch, reset, { problem, fiveYears: true });
  // What the coming month would run on is the engine's answer to the draft itself.
  const after = useAsk((engine) => engine.termsAfter(row.id, patch ?? {}), patch && !problem ? key : '').value;
  const then = (what: 'pricing' | 'growth' | 'posture') => {
    const text = thenText(what, row, after);
    return text ? <span className={styles.what}>{text}</span> : null;
  };
  const put = (part: Draft) => setDraft((all) => ({ ...all, ...part }));
  const shown = <K extends 'growth' | 'maximum'>(name: K) => draft[name] ?? policy[name].toLocaleString('en-US');
  const held = inForce.growth !== null && set.growth !== null && inForce.growth !== set.growth;
  const lean = inForce.posture !== null && set.posture !== null && inForce.posture !== set.posture;
  const exact = policy.producers !== null || Boolean(problems.producers);
  return (
    <DecisionPage {...guide} {...decision} applyLabel="Set its terms">
      <Panel title="Terms it works on" flush>
        <div className={table.noteBlock}>
          <ModeControl area={`on ${lineName(row.line)}`} saved={service.policy.mode} value={policy.mode} onChange={(mode) => setDraft((all) => ({ ...all, mode }))} notes={words.modes} onFocus={() => setTopic('businessMode')} />
          {policy.mode !== 'manual' && row.takes.mode ? <p className={table.outside}>{row.takes.mode}</p> : row.takes.mode ? <p className={table.muted}>{row.takes.mode}</p> : null}
        </div>
        <TableScroll label="Terms it works on">
          <table className={table.table}>
            <thead>
              <tr>
                <th scope="col">Term</th>
                <th scope="col">What you set</th>
                <th scope="col">In force</th>
              </tr>
            </thead>
            <tbody>
              <Row label={TOPICS.businessPrice} force={<>{inForce.pricing ? termText('pricing', inForce.pricing) : ''}{then('pricing')}</>}>
                <div onFocus={() => setTopic('businessPrice')}>
                  <Select aria-label={TOPICS.businessPrice} className={cx(table.select)} value={policy.pricing} onValueChange={(pricing) => put({ pricing })} options={PRICE_OPTIONS} />
                </div>
              </Row>
              <Row
                label={TOPICS.businessGrowth}
                force={
                  <>
                    {(inForce.growth ?? 0).toLocaleString('en-US')}
                    {held ? <span className={styles.what}>{words.nobody[service.policy.mode === 'delegated' ? 'delegated' : 'policy']}</span> : null}
                    {then('growth')}
                  </>
                }
              >
                <div onFocus={() => setTopic('businessGrowth')}>
                  <Typed label={TOPICS.businessGrowth} hint={words.counted[service.pool]} value={shown('growth')} onChange={(growth) => put({ growth })} error={problems.growth} />
                </div>
              </Row>
              {service.outside ? null : (
                <>
                  <Row
                    label={TOPICS.businessPosture}
                    force={
                      <>
                        {inForce.posture ? termText('posture', inForce.posture) : ''}
                        {lean ? <span className={styles.what}>The rule for staffing has the bank run lean.</span> : null}
                        {then('posture')}
                      </>
                    }
                  >
                    <div onFocus={() => setTopic('businessPosture')}>
                      <Select aria-label={TOPICS.businessPosture} className={cx(table.select)} value={policy.posture} onValueChange={(posture) => put({ posture })} options={POSTURE_OPTIONS} />
                    </div>
                  </Row>
                  <Row label={TOPICS.businessPeople} force={teamText(service, now)}>
                    <div onFocus={() => setTopic('businessPeople')} className={table.stacked}>
                      {policy.mode === 'manual' ? (
                        <>
                          <Select aria-label={TOPICS.businessPeople} className={cx(table.select)} value={exact ? 'exact' : 'work'} onValueChange={(next) => put({ exact: next === 'exact' })} options={[{ value: 'work', label: 'As the work calls for' }, { value: 'exact', label: 'An exact number' }]} />
                          {exact ? <Typed label="Exact number" value={draft.producers ?? String(policy.producers ?? service.team.producers)} onChange={(producers) => put({ producers })} error={problems.producers} /> : null}
                        </>
                      ) : (
                        <span>As the work calls for</span>
                      )}
                    </div>
                  </Row>
                  <Row label={TOPICS.businessMost} force={service.policy.maximum.toLocaleString('en-US')}>
                    <div onFocus={() => setTopic('businessMost')}>
                      <Typed label={TOPICS.businessMost} value={shown('maximum')} onChange={(maximum) => put({ maximum })} error={problems.maximum} />
                    </div>
                  </Row>
                </>
              )}
              <Row label={TOPICS.businessUtilization} force={`${asPercent(service.policy.utilization)}%`}>
                <div onFocus={() => setTopic('businessUtilization')}>
                  <Typed label={TOPICS.businessUtilization} suffix="%" value={draft.utilization ?? asPercent(policy.utilization)} onChange={(utilization) => put({ utilization })} error={problems.utilization} />
                </div>
              </Row>
            </tbody>
          </table>
        </TableScroll>
        {service.outside ? <p className={table.note}>{row.takes.posture}</p> : null}
      </Panel>
    </DecisionPage>
  );
}

/** Who decides on a business whose terms are of its own kind, and where that is changed. */
function Decides({ row }: { readonly row: DeskTerms }) {
  if (row.mode === null && row.follows === null) return null;
  return (
    <Panel title="Who decides on it">
      <div className={table.stack}>
        <p>{row.mode ? `${MODE_NAMES[row.mode]}. ${words.decided[row.mode]}` : row.takes.mode}</p>
        <p>
          {row.follows ? (
            <a className={styles.link} href="#/play/delegation">{`Go to who decides ${AREA_NAMES[row.follows].toLowerCase()}`}</a>
          ) : row.takes.mode === null ? (
            <a className={styles.link} href={`#${activePath}`}>
              Change it in the list of the bank’s businesses
            </a>
          ) : (
            row.takes.mode
          )}
        </p>
      </div>
    </Panel>
  );
}

/** The terms of one business, whatever kind of desk it has; nothing for one that is not set up. */
export function DeskPolicy({ business, now, decides = true }: { readonly business: number; readonly now: MonthRef; /** Left out where a family's own orders say who decides (`FAMILY_ORDERS`). */ readonly decides?: boolean }) {
  const terms = useView((engine) => engine.deskTerms(), []);
  const row = terms?.find((one) => one.id === business);
  if (!row) return null;
  if (!row.service) return decides ? <Decides row={row} /> : null;
  if (row.takes.pricing === null) return <Editor key={row.id} row={row} service={row.service} now={now} />;
  return (
    <Panel title="Terms it works on">
      <p className={table.muted}>{row.takes.mode}</p>
    </Panel>
  );
}
