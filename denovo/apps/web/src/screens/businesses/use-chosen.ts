/** A list beside the one of its rows told in full (Businesses > Catalog, Add-ons, Partnerships): which row that is, by the address, and how the reader is moved between the two. */
import { useNavigate, useRouterState } from '@tanstack/react-router';
import { useEffect, useRef, useState, type RefObject } from 'react';

/** The panel something scrolls in. Only it is moved: `scrollIntoView` would shift the shell round it too. */
function scrollerOf(of: HTMLElement) {
  let box = of.parentElement;
  while (box && !(box.scrollHeight > box.clientHeight && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
  return box;
}
/** Brings what is told in full into view where it stands over the list, on a narrow screen. Beside the list it is in view already. */
export function show(detail: HTMLElement) {
  const box = scrollerOf(detail);
  const away = box ? detail.getBoundingClientRect().top - box.getBoundingClientRect().top : 0;
  if (box && (away < 0 || away > box.clientHeight / 2)) box.scrollBy({ top: away });
}
/** Brings a row to the middle of the panel it scrolls in. */
export function center(row: HTMLElement) {
  const box = scrollerOf(row);
  box?.scrollBy({ top: row.getBoundingClientRect().top - box.getBoundingClientRect().top - (box.clientHeight - row.offsetHeight) / 2 });
}
export const rowId = (id: string) => `line-${id}`;

/** The part of the address after `?` that names what is asked for. */
export function useAsked(key: 'line' | 'step' | 'with' | 'order'): string | null {
  const asked = useRouterState({ select: (s) => (s.location.search as Readonly<Record<string, unknown>>)[key] });
  return typeof asked === 'string' ? asked : null;
}

/** `asked`: what the address names. `onLed`: another screen, or a link here, has led to one: the whole list is to be shown. */
export function useChosen(asked: string | null, onLed: () => void) {
  const navigate = useNavigate();
  // The address names the row chosen. One a link led to is found in the whole list and takes the focus; one picked here does not.
  const picked = useRef<string | null>(null);
  const [led, setLed] = useState<string | null>(null);
  const beside = useRef<HTMLDivElement>(null);
  const told = useRef(onLed);
  useEffect(() => {
    told.current = onLed;
  });
  useEffect(() => {
    if (asked === null || picked.current === asked) return;
    picked.current = null;
    told.current();
    setLed(asked);
  }, [asked]);
  return {
    led, beside,
    choose(to: string, search: Readonly<Record<string, string>>, id: string) {
      picked.current = id;
      setLed(null);
      void navigate({ to, search, replace: true });
      beside.current?.focus({ preventScroll: true });
      if (beside.current) show(beside.current);
    },
    /** Back from what is told in full to its row. */
    back(id: string) {
      const button = document.getElementById(rowId(id));
      button?.focus({ preventScroll: true });
      if (button) center(button);
    },
  };
}
/** Another row is read from its beginning. */
export function useFromTop(beside: RefObject<HTMLDivElement | null>, chosen: string | null) {
  useEffect(() => {
    if (beside.current) beside.current.scrollTop = 0;
  }, [beside, chosen]);
}
/**
 * The heading of a page a link leads to: it takes the focus as the page is reached, and again as another of its kind is, so
 * that a reader by keyboard goes on from there and not from the top of the shell. Give the heading `tabIndex={-1}`.
 */
export function useArrival(at: string | number): RefObject<HTMLHeadingElement> {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, [at]);
  return heading;
}
/** The heading of a row: it takes the focus where a link led to it. */
export function useRowHeading(asked: boolean): RefObject<HTMLTableCellElement> {
  const heading = useRef<HTMLTableCellElement>(null);
  useEffect(() => {
    if (!asked) return;
    heading.current?.focus({ preventScroll: true });
    if (heading.current) center(heading.current);
  }, [asked]);
  return heading;
}
