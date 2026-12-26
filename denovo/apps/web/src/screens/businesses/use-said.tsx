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
