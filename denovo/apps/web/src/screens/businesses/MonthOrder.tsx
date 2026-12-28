/**
 * The orders of a desk that takes one of its own a month (Stage 35, E; the desks of capital markets, syndications, swaps,
 * securitization, community development, the insurer, the title companies and the processor): one draft, one of several kinds,
 * with its guidance, its projection and what the coming month would make of it, and one button that signs it. While something is
 * signed already, or the desk takes no order, it says so in its place. A family hands it the draft it has worked out and draws
 * the form of the kind chosen inside.
 *
 *   const ahead = useMonthAhead(business.id, patch);
 *   <MonthOrder business now closed kinds kind onKind topic order problem apply onReset>...</MonthOrder>
 */
import type { FamilyTopic } from '@denovo/config';
import type { MonthRef } from '@denovo/sim';
import { Panel, SegmentedControl } from '@denovo/ui';
import { useMemo, type ReactNode } from 'react';
import { stopOf } from '../../business-words';
import { DecisionPage } from '../../components/DecisionPage';
import { monthName } from '../../labels';
import { useGame } from '../../state/game';
import { useSigned, type UndatedOrders } from '../../state/signed';
import { useAsk } from '../../state/use-ask';
import { useImpact } from '../../state/use-impact';
import table from '../decision-table.module.css';
import styles from './Businesses.module.css';
import { Stops } from './LineDetail';
import { useSaid, useSettled } from './use-said';

/** What the coming month would make of an order, or of nothing signed: the month played on a copy by the game itself (`Engine.monthAhead`). */
export function useMonthAhead(business: number, order: UndatedOrders | null) {
  const signed = useSigned(), key = JSON.stringify([business, order]);
  return useAsk((engine) => engine.monthAhead(business, order ? signed(order) : {}), key, order ? 150 : 0);
}

export interface MonthOrderProps<K extends string> {
  readonly now: MonthRef;
  /** Why no order can be signed for the desk now; null where one may be. */
  readonly closed: string | null;
  /** The kinds of order open to it. */
  readonly kinds: readonly { readonly id: K; readonly name: string }[];
  readonly kind: K;
  readonly onKind: (kind: K) => void;
  /** What the guidance panel explains: the control in focus. */
  readonly topic: FamilyTopic;
  /** The order drafted; null while nothing is. */
  readonly order: UndatedOrders | null;
  readonly problem?: string | null;
  /** What the button does, and what is said once it is signed. */
  readonly apply: string;
  readonly onReset: () => void;
  /** Why no projection stands for the order, with what it is known to do: it takes the projection's place, where a forecast always plays the order otherwise than the game may. */
  readonly untold?: string | null;
  readonly children: ReactNode;
}

export function MonthOrder<K extends string>({ now, closed, kinds, kind, onKind, topic, order, problem = null, apply, onReset, untold = null, children }: MonthOrderProps<K>) {
  const signed = useSigned(), submit = useGame((s) => s.submit), key = JSON.stringify(order);
  // The same order is the same patch, however often the form is drawn.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const patch = useMemo(() => (order ? signed(order) : null), [signed, key]);
  const projected = useImpact(problem ? null : patch, true), impact = untold ? { view: null, pending: projected.pending, refused: projected.refused ?? null } : projected;
  const { line, say, done } = useSaid(now, closed !== null), name = kinds.find((one) => one.id === kind)?.name ?? apply;
  const draft = order ? key : (problem ?? ''), { settled, settle } = useSettled(draft), signedNow = done !== null && settled;
  const title = `Its order for ${monthName(now)}`;
  return (
    <section className={table.stack} aria-label={`${title}, with what it comes to`}>
      {line}
      {closed !== null ? (
        done === null ? (
          <Panel title={title}>
            <Stops stops={[stopOf(closed)]} />
          </Panel>
        ) : null
      ) : (
        <DecisionPage
          topic={topic.label} topicLabel={topic.label} guidance={topic} impact={impact} dirty={!signedNow && (patch !== null || Boolean(problem))} problem={problem} applyLabel={apply} onReset={onReset} preview={untold && patch ? <p>{untold}</p> : null}
          onApply={() => {
            if (!patch) return;
            void submit(patch).then((result) => {
              if (!result.ok) return;
              // What was changed while the engine answered is a draft of its own.
              if (settle(draft)) onReset();
              say(`${name}.`);
            });
          }}
        >
          <Panel title={title} flush>
            {/* One kind of order leaves nothing to choose. */}
            <div className={table.noteBlock}>
              <p className={table.muted}>The desk takes one order of its own a month.</p>
              {kinds.length > 1 ? <div><SegmentedControl label="What to order" value={kind} onValueChange={onKind} options={kinds.map((one) => ({ value: one.id, label: one.name }))} /></div> : null}
            </div>
            <div className={styles.family}>{children}</div>
          </Panel>
        </DecisionPage>
      )}
    </section>
  );
}
