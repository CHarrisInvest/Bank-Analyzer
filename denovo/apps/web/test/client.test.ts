import { expect, it, vi } from 'vitest';

vi.mock('comlink', () => ({ wrap: () => ({ home: () => new Promise(() => undefined) }) }));

it.each(['error', 'messageerror'])('settles every live request on %s and refuses more work until it is started again', async (event) => {
  vi.resetModules();
  const client = await import('../src/engine/client');
  const thread = Object.assign(new EventTarget(), { terminate: vi.fn() });
  vi.stubGlobal('Worker', vi.fn(function () { return thread; }));
  const notify = vi.fn();
  client.onEngineFailure(notify);
  try {
    const api = client.engine();
    const calls = [api.home(), api.home()];
    thread.dispatchEvent(new Event(event));
    thread.dispatchEvent(new Event('error'));
    const outcome = await Promise.race([Promise.allSettled([...calls, api.home()]), new Promise(resolve => setTimeout(resolve, 100))]);
    expect(outcome).toEqual(Array(3).fill(expect.objectContaining({ status: 'rejected', reason: expect.any(Error) })));
    expect(thread.terminate).toHaveBeenCalledOnce();
    expect(notify).toHaveBeenCalledOnce();
    expect(Worker).toHaveBeenCalledOnce();
    client.restartEngine();
    void client.engine().home();
    expect(Worker).toHaveBeenCalledTimes(2);
  } finally {
    vi.unstubAllGlobals();
  }
});
