import type { MonthRef } from '@denovo/sim';
import { useEffect, useRef, useState } from 'react';
import { monthName } from '../../labels';

/** Says that an order is signed, and takes the focus from the button that is gone with it. `stands`: whether the engine has it signed; once it is taken back, nothing says so any more. */
export function useSaid(now: MonthRef, stands: boolean) {
  const [signed, setSigned] = useState<{ readonly period: number; readonly text: string } | null>(null);
  const said = useRef<HTMLParagraphElement>(null);
  const done = signed?.period === now.period ? signed.text : null;
  const stood = useRef(false);
  useEffect(() => {
    if (stood.current && !stands) setSigned(null);
    stood.current = stands;
  }, [stands]);
  return {
    done,
    say(text: string) {
      setSigned({ period: now.period, text: `Signed for ${monthName(now)}: ${text} It stands in the list of orders signed until the month is played.` });
      requestAnimationFrame(() => said.current?.focus());
    },
    line: (
      <p ref={said} tabIndex={-1} role="status" className={done === null ? 'sr-only' : undefined}>
        {done}
      </p>
    ),
  };
}

/**
 * What was just signed is no draft left unsaved. The engine has it, but the page is drawn from its last answer until the next is in: the form
 * still holds the order, or draws up another by itself. `settled` says so until the draft is changed from there. `draft` is the draft as text.
 */
export function useSettled(draft: string) {
  // The draft as the form was left by the signing; null until it is drawn again.
  const [left, setLeft] = useState<{ readonly draft: string | null } | null>(null), latest = useRef(draft);
  if (left?.draft === null) setLeft({ draft });
  useEffect(() => {
    latest.current = draft;
  });
  return {
    settled: left !== null && (left.draft === null || left.draft === draft),
    /** The engine has taken `signed`. True where nothing was changed while it answered, so that the form may be cleared. */
    settle(signed: string): boolean {
      const same = latest.current === signed;
      setLeft({ draft: same ? null : signed });
      return same;
    },
  };
}
