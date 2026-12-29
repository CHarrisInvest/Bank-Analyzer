import type { Page } from '@playwright/test';

/** What a test does to the messages between the page and its two workers (Stage 35, H1): the worker stops, or its answers wait until they are let through, in the order the test gives. */
interface Wire {
  /** The call at which the worker stops, and whether it had done what was asked. */
  stop: { readonly call: string; readonly done: boolean } | null;
  /** The calls whose answers wait. */
  hold: readonly string[];
  readonly held: { readonly call: string; readonly deliver: () => void }[];
}
declare global {
  interface Window {
    wire: Wire;
  }
}

/** To be called before the page is opened: until a test asks for something, every message goes through. */
export async function wired(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const wire: Wire = { stop: null, hold: [], held: [] };
    window.wire = wire;
    const calls = new Map<string, string>(), lost = new Set<string>();
    const post = Worker.prototype.postMessage as (this: Worker, ...args: unknown[]) => void;
    const listen = Worker.prototype.addEventListener as (this: Worker, ...args: unknown[]) => void;
    Worker.prototype.postMessage = function (this: Worker, ...args: unknown[]) {
      const { id = '', path = [] } = (args[0] ?? {}) as { id?: string; path?: string[] }, call = path.at(-1) ?? '';
      if (wire.stop?.call === call) {
        const { done } = wire.stop;
        wire.stop = null;
        if (!done) {
          this.dispatchEvent(new Event('messageerror'));
          return;
        }
        lost.add(id);
      }
      if (wire.hold.includes(call)) calls.set(id, call);
      post.apply(this, args);
    };
    Worker.prototype.addEventListener = function (this: Worker, ...args: unknown[]) {
      const [type, heard, ...rest] = args as [string, (event: MessageEvent<{ id?: string }>) => void, ...unknown[]];
      if (type !== 'message') return listen.apply(this, args);
      const pass = (event: MessageEvent<{ id?: string }>) => {
        const id = event.data?.id ?? '', call = calls.get(id);
        if (lost.delete(id)) this.dispatchEvent(new Event('messageerror'));
        else if (call !== undefined) wire.held.push({ call, deliver: () => { heard.call(this, event); } });
        else heard.call(this, event);
      };
      listen.call(this, type, pass, ...rest);
    } as typeof Worker.prototype.addEventListener;
  });
}

/** The worker stops at its next call of this name: before it has it, or with it done and its answer lost. */
export const stopAt = (page: Page, call: string, done: boolean) => page.evaluate(([name, was]) => { window.wire.stop = { call: name, done: was }; }, [call, done] as const);
/** Answers to these calls wait from now on; to none, and those that come go through again. */
export const holdBack = (page: Page, ...calls: readonly string[]) => page.evaluate((names) => { window.wire.hold = names; }, calls);
/** How many answers to a call wait. */
export const waiting = (page: Page, call: string) => page.evaluate((name) => window.wire.held.filter((one) => one.call === name).length, call);
/** Lets through the answer that came last of those that wait, or the one that came first. */
export const letThrough = (page: Page, which: 'last' | 'first') => page.evaluate((at) => { (at === 'last' ? window.wire.held.pop() : window.wire.held.shift())?.deliver(); }, which);
