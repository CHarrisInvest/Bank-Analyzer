/**
 * What every decision screen does the same way (19_ui_ux_spec.md §6; 26_automation_and_delegation.md §1):
 * it holds a draft of what has been chosen and not yet applied, works the draft into a patch,
 * shows the patch's projected effect, and applies or discards it. A screen is written against
 * these pieces:
 *
 *   const [draft, setDraft, reset] = useDraft(EMPTY);
 *   const [guide, setTopic] = useTopics(TOPICS, 'first');
 *   const who = useWhoDecides('funding', view.modes, draft.mode);
 *   const patch = useMemo(() => ({ ...who.patch, ... }), [who.patch, ...]);
 *   const decision = useDecision(patch, reset, { problem });
 *   return <DecisionPage {...guide} {...decision} applyLabel="Set funding policy">...</DecisionPage>;
 */
import type { ControlMode, DecisionArea } from '@denovo/config';
import type { DecisionPatch } from '@denovo/sim';
import { useCallback, useMemo, useState, type Dispatch, type SetStateAction } from 'react';
import type { DecisionPageProps } from '../components/DecisionPage';
import { useGame } from './game';
import { useImpact } from './use-impact';

/**
 * A screen's draft: what has been chosen on it and is not yet in force. `empty` is the draft with
 * nothing chosen, which must be the same object on every render; `reset` goes back to it.
 */
export function useDraft<D>(empty: D): readonly [draft: D, setDraft: Dispatch<SetStateAction<D>>, reset: () => void] {
  const [draft, setDraft] = useState<D>(empty);
  const reset = useCallback(() => setDraft(empty), [empty]);
  return [draft, setDraft, reset];
}

/** The control the guidance panel explains, as `DecisionPage` takes it. */
export type Guide = Pick<DecisionPageProps, 'topic' | 'topicLabel'>;

/**
 * The guidance topic of a screen whose topics are a fixed list: each a key of the guidance config
 * with the heading it is explained under. The topic follows the control in focus.
 */
export function useTopics<T extends Readonly<Record<string, string>>>(topics: T, first: keyof T & string): readonly [guide: Guide, setTopic: (topic: keyof T & string) => void] {
  const [topic, setTopic] = useState<keyof T & string>(first);
  return [{ topic, topicLabel: topics[topic] as string }, setTopic];
}

/**
 * The guidance topic of a screen whose headings name the row in focus (an account, a loan type):
 * a key of the guidance config, and the heading to explain it under.
 */
export function useTopic(first: string, firstLabel: string): readonly [guide: Guide, setTopic: (topic: string, label: string) => void] {
  const [guide, setGuide] = useState<Guide>({ topic: first, topicLabel: firstLabel });
  const setTopic = useCallback((topic: string, topicLabel: string) => setGuide({ topic, topicLabel }), []);
  return [guide, setTopic];
}

/** The part of a patch that changes who decides an area. */
export type ModePatch = Pick<DecisionPatch, 'modes'>;

export interface WhoDecides {
  /** The mode in force. */
  readonly saved: ControlMode;
  /** The mode on screen: the one drafted here, or the one in force. */
  readonly mode: ControlMode;
  /** True where the mode on screen is the one in force, so what the game says its rule is doing holds for it. */
  readonly inForce: boolean;
  /**
   * True where the draft takes the area back into the player's own hands from a policy or a
   * department head: its settings then start from what is in force, not from where the player
   * left them (26_automation_and_delegation.md §1: no reset).
   */
  readonly takenBack: boolean;
  /** What puts the mode on screen in force: the start of the screen's patch. Empty where it already is. */
  readonly patch: ModePatch;
}

/**
 * Who decides an area as its screen has it, given the modes in force and the mode drafted on the
 * screen (null: none). The same object, and the same `patch`, until one of them changes.
 */
export function useWhoDecides(area: DecisionArea, modes: Readonly<Record<DecisionArea, ControlMode>>, drafted: ControlMode | null): WhoDecides {
  const saved = modes[area];
  const mode = drafted ?? saved;
  return useMemo(() => ({ saved, mode, inForce: mode === saved, takenBack: mode === 'manual' && saved !== 'manual', patch: mode === saved ? {} : { modes: { [area]: mode } } }), [area, saved, mode]);
}

export interface DecisionOptions {
  /** What stops the draft from being applied, if anything. While there is one, no projection is asked for. */
  readonly problem?: string | null | undefined;
  /** Whether the draft differs from what is in force. Left out: there is a patch to send, or a problem to fix. */
  readonly dirty?: boolean;
  /** Offers five years beside the projection's usual one, for what takes longer than a year to pay. */
  readonly fiveYears?: boolean;
}

/** What `DecisionPage` needs of a draft once the screen has worked it into a patch. */
export type Decision = Pick<DecisionPageProps, 'impact' | 'dirty' | 'problem' | 'onApply' | 'onReset'>;

/**
 * The projected effect of a screen's patch, whether there is anything to apply, and what applying
 * and discarding do: the patch is submitted, and the draft is reset once the game has taken it.
 * `patch` is null when the draft changes nothing.
 */
export function useDecision(patch: DecisionPatch | null, reset: () => void, { problem, dirty, fiveYears }: DecisionOptions = {}): Decision {
  const submit = useGame((s) => s.submit);
  const impact = useImpact(problem ? null : patch, fiveYears);
  return {
    impact,
    dirty: dirty ?? (patch !== null || Boolean(problem)),
    problem: problem ?? null,
    onApply: () => {
      if (patch) void submit(patch).then((result) => (result.ok ? reset() : undefined));
    },
    onReset: reset,
  };
}
