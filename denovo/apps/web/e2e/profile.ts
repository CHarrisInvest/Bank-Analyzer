/** Production profile on one exported game. Only writes to a temporary browser context. */
import { chromium, type Page } from '@playwright/test';
import { preview } from 'vite';
import { globSync, readFileSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { gzipSync } from 'node:zlib';
const rail = (page: Page, section: string) => page.getByRole('navigation', { name: 'Sections' }).getByRole('link', { name: new RegExp('^' + section) });

const file = resolve(process.argv[2] ?? 'profile.denovo');
const samples = Number(process.argv[3] ?? 3);
const sampleWorkers = process.env.DENOVO_PROFILE_MEMORY === '1';
const compressedLoad = process.env.DENOVO_PROFILE_GZIP === '1';
if (compressedLoad && sampleWorkers) throw Error('Run memory and compressed transfer checks separately');
const timings = new Map<string, number[]>();
const record = (name: string, ms: number) => {
  // Keep the per-size observations and the pooled cold/warm quantiles.
  for (const key of new Set([name, name.replace(/^\d+ /, '')])) {
    const values = timings.get(key) ?? [];
    values.push(Math.round(ms));
    timings.set(key, values);
  }
  console.log(name, Math.round(ms));
};
// Vite preview only compresses selected MIME types. For a separate compressed
// transfer check, serve the same binary assets pre-gzipped on loopback.
const server = await preview({
  preview: { port: 4173, strictPort: true },
  plugins: [compressedLoad && {
    name: 'profile-compressed-data',
    configurePreviewServer({ config, middlewares }) {
      console.log('Local gzip enabled for binary assets. Exclude this pass from timing comparisons.');
      const cwd = config.build.outDir;
      const binaries = new Map(globSync('data/**/*.bin', { cwd }).map(path =>
        [config.base + path.split(sep).join('/'), gzipSync(readFileSync(resolve(cwd, path)), { level: 6 })]));
      middlewares.use((req, res, next) => {
        const bytes = binaries.get(req.url ?? '');
        if (!bytes || !req.headers['accept-encoding']?.includes('gzip')) return next();
        res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Encoding': 'gzip', 'Vary': 'Accept-Encoding' });
        res.end(bytes);
      });
    },
  }],
});
const browser = await chromium.launch(process.env.DENOVO_PROFILE_CHROME === '1'
  ? { channel: 'chrome', headless: false }
  : { ...process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}, args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
console.log('browser', browser.version(), process.platform, process.arch);
if (sampleWorkers) console.log('Memory sampling enabled. Exclude this run from timing comparisons.');
const url = 'http://localhost:4173/game/de-novo/';
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const session = await page.context().newCDPSession(page);
page.on('pageerror', console.error);
page.on('console', (m) => { if (m.text().startsWith('trace ')) console.log(m.text()); });
page.setDefaultTimeout(90000);
const button = (name: string | RegExp) => page.getByRole('button', { name, exact: true });
const ready = () => button('Continue').waitFor();
const paint = () => page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
const time = async (name: string, action: () => Promise<unknown>) => {
  const start = performance.now();
  let active = true;
  const poll = async () => {
    while (active) {
      await workers('sample ' + name + ' ' + Math.round(performance.now() - start));
      await page.waitForTimeout(100);
    }
  };
  const run = async () => {
    try {
      await action();
      await paint();
      record(name, performance.now() - start);
    } finally {
      active = false;
    }
  };
  if (sampleWorkers && !/ (title|map)$/.test(name)) await Promise.all([run(), poll()]);
  else await run();
};

// Populate both stores from a single real autosave. Copies are named, leaving the rolling slots alone.
async function populate(page: Page, count: number) {
  await page.evaluate(async (count) => {
    const db = await new Promise<IDBDatabase>((done) => {
      const request = indexedDB.open('de-novo');
      request.onsuccess = () => done(request.result);
    });
    const seed = await new Promise<Record<string, unknown>>((done) => {
      const request = db.transaction('saves').objectStore('saves').get(1);
      request.onsuccess = () => done(request.result);
    });
    for (let id = 4; id <= count; id++) {
      await new Promise<void>((done, fail) => {
        const tx = db.transaction(['saves', 'slots'], 'readwrite');
        tx.oncomplete = () => done();
        tx.onabort = () => fail(tx.error);
        const { bytes, ...fields } = seed;
        const info = { ...fields, kind: 'manual', name: 'Copy ' + id, id };
        tx.objectStore('slots').put({ ...info, size: (bytes as Uint8Array).length });
        tx.objectStore('saves').put({ ...info, bytes });
      });
    }
    db.close();
  }, count);
}

// Runtime.getHeapUsage includes backingStorageSize separately from the used V8 heap.
// Sample the actual dedicated workers. Samples do not establish peak RSS.
const cdp = await browser.newBrowserCDPSession();
async function memory(label: string) {
  console.log(label, 'page', JSON.stringify(await session.send('Runtime.getHeapUsage')));
  await workers(label);
}

// A worker can exit without replying to the nested CDP request.
function heapUsage(sessionId: string) {
  return new Promise<string>((done, fail) => {
    const finish = (message?: string) => {
      clearTimeout(timeout);
      cdp.off('Target.receivedMessageFromTarget', receive);
      cdp.off('Target.detachedFromTarget', detached);
      if (message && JSON.parse(message).result) done(message);
      else if (message) fail(new Error(message));
      else fail(new Error('Worker exited or did not reply'));
    };
    const receive = (event: {sessionId: string; message: string}) => {
      if (event.sessionId === sessionId && JSON.parse(event.message).id === 1) finish(event.message);
    };
    const detached = (event: {sessionId: string}) => {
      if (event.sessionId === sessionId) finish();
    };
    const timeout = setTimeout(finish, 10000);
    cdp.on('Target.receivedMessageFromTarget', receive);
    cdp.on('Target.detachedFromTarget', detached);
    cdp.send('Target.sendMessageToTarget', { sessionId, message: JSON.stringify({ id: 1, method: 'Runtime.getHeapUsage' }) })
      .catch(() => finish());
  });
}

async function workers(label: string) {
  // Include the compression worker (a blob URL). Sample in parallel so a busy
  // engine cannot prevent another worker from being observed before it exits.
  const { targetInfos } = await cdp.send('Target.getTargets');
  await Promise.all(targetInfos.filter(t => t.type === 'worker').map(async ({ targetId, url }) => {
    try {
      const { sessionId } = await cdp.send('Target.attachToTarget', { targetId });
      try {
        console.log(label, url, await heapUsage(sessionId));
      } finally {
        await cdp.send('Target.detachFromTarget', { sessionId });
      }
    } catch (error) {
      // Chromium can drop the session before removing a terminating worker
      // from the target list. Only treat a confirmed disappearance as a gap.
      for (let attempt = 0; ; attempt++) {
        const { targetInfos } = await cdp.send('Target.getTargets');
        if (!targetInfos.some(t => t.targetId === targetId)) break;
        if (attempt === 10) throw error;
        await new Promise(resolve => setTimeout(resolve, 50));
      }
      console.warn('worker exited during sample', label, url, String(error));
    }
  }));
}

// Mark active input in Chrome's Performance trace. Callback cadence alone
// cannot show how many frames were actually presented by the compositor.
async function gesture(name: string, input: () => Promise<void>) {
  const finish = await page.evaluateHandle((name) => {
    const times: number[] = [];
    const frame = (now: number) => {
      times.push(now);
      id = requestAnimationFrame(frame);
    };
    performance.mark(name + ' start');
    let id = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(id);
      performance.measure(name, name + ' start');
      return times.slice(1).map((t, i) => t - (times[i] as number));
    };
  }, name);
  await input();
  const gaps = await finish.evaluate(stop => stop());
  await finish.dispose();
  if (!gaps.length) throw Error('No frame intervals during ' + name);
  console.log(name, 'rAF/s', 1000 * gaps.length / gaps.reduce((a,b) => a+b),
    'intervals', gaps.length, 'p95 gap', gaps.sort((a,b)=>a-b)[Math.ceil(gaps.length * .95) - 1]);
}

async function measure(count: number) {
  await page.goto(url);
  await button('Found a new bank').waitFor();
  await page.locator('input[type=file]').setInputFiles(file);
  await Promise.race([ready(),page.getByRole('alert').waitFor().then(async () => {throw Error(await page.getByRole('alert').innerText());})]);
  const committed = () => page.getByRole('banner').getByText('Saved', { exact: true }).waitFor();
  for (let i = 0; i < 2; i++) {
    await button('Continue').click();
    await page.getByRole('banner').getByText('Saving', { exact: true }).waitFor();
    await committed();
  }
  await populate(page, count);
  for (const kind of ['cold', 'warm']) {
    const prefix = count + ' ' + kind + ' ';
    // A disabled cache alone can still give us revalidated responses with
    // the original encoded body size. This browser has only disposable data.
    if (kind === 'cold') await session.send('Network.clearBrowserCache');
    await session.send('Network.setCacheDisabled', { cacheDisabled: kind === 'cold' });
    console.log('start list', count, kind);
    await time(prefix + 'title', async () => {
      await page.goto('about:blank');
      await page.goto(url);
      await button(/Load .*autosave #3/).waitFor();
      if (await button(/^Load /).count() !== count) throw Error('Wrong slot count');
    });
    console.log('end list', count, kind);
    console.log('title resource bytes', await page.evaluate(() => performance.getEntriesByType('resource').reduce((n, r) => n + (r as PerformanceResourceTiming).encodedBodySize, 0)));
    await memory(prefix + 'title');
    await time(prefix + 'open', async () => {
      await button(/Load .*autosave #/).first().click();
      await ready();
    });
    await memory(prefix + 'open');
    if (kind === 'cold') {
      const entries = await page.evaluate(() => performance.getEntries()
        .filter(r => r.entryType === 'resource' || r.entryType === 'navigation')
        .map(r => {
          const { name, encodedBodySize, decodedBodySize, transferSize } = r as PerformanceResourceTiming;
          return { path: new URL(name).pathname, encodedBodySize, decodedBodySize, transferSize };
        }));
      console.log('assets through open', entries.map(r => r.path).join(' '));
      console.log('cold resource timing', JSON.stringify(entries));
      console.log('cold encoded bytes through open', entries.reduce((total, r) => total + r.encodedBodySize, 0));
      if (entries.some(r => !r.encodedBodySize || r.transferSize <= r.encodedBodySize)) {
        throw Error('Cold transfer contains missing or reused response bodies');
      }
      if (compressedLoad) {
        const binaries = entries.filter(r => r.path.endsWith('.bin'));
        if (!binaries.length || binaries.some(r => !r.encodedBodySize || r.encodedBodySize >= r.decodedBodySize)) {
          throw Error('Missing or uncompressed binary data in compressed transfer pass');
        }
        return;
      }
    }
    await time(prefix + 'write', async () => {
      await rail(page, 'Settings').click();
      await page.getByLabel('Name for the save').fill(kind);
      await button('Save game').click();
      await page.getByText('Saved as "' + kind + '".').waitFor();
    });
    if (process.env.LOOK && kind === 'warm') await page.screenshot({ path: process.env.LOOK + '/' + count + '-saves.png' });
    await button(new RegExp('^Delete the save of .*' + kind + ' #')).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Delete save' }).click();
    await button(new RegExp('^Delete the save of .*' + kind + ' #')).waitFor({ state: 'detached' });
  }
  for (let i = 0; i < samples; i++) {
    if (i) {
      await page.goto('about:blank');
      await page.goto(url);
      await button(/Load .*autosave #/).first().click();
      await ready();
    }
    for (const kind of ['cold', 'warm']) {
      if (process.env.DENOVO_PROFILE_CORPORATE === '1') {
        await time(kind + ' ownership', async () => {
          await rail(page, 'Corporate').click();
          await page.getByRole('link', { name: 'Shareholders & stock' }).click();
          await page.getByRole('grid', { name: 'Voting interests' }).waitFor();
        });
        await time(kind + ' capital plan', async () => {
          await page.getByRole('link', { name: 'Capital plan', exact: true }).click();
          await page.getByRole('grid', { name: 'Capital path' }).waitFor();
        });
        await rail(page, 'Corporate').click();
        await page.getByRole('link', { name: 'Capital actions', exact: true }).click();
        await time(kind + ' corporate preview', async () => {
          await page.getByLabel('Capital instruction').selectOption('placement');
          await page.getByText(/matched months|Unavailable on these terms/).first().waitFor();
        });
        await memory(kind + ' corporate');
        if (process.env.LOOK) await page.screenshot({ path: process.env.LOOK + '/' + kind + '-placement.png' });
      }
      if (!process.env.SKIP_MAP) await time(kind + ' map', async () => {
        await rail(page, 'Markets').click();
        await page.getByRole('img', { name: /^Map of counties shaded by deposits/ }).locator('canvas').waitFor();
      });
      if (!process.env.SKIP_MAP) {
        const canvas = page.getByRole('img', { name: /^Map of counties shaded by deposits/ }).locator('canvas');
        console.log('map renderer', await canvas.evaluate((element: HTMLCanvasElement) => {
          const gl = element.getContext('webgl2');
          const info = gl?.getExtension('WEBGL_debug_renderer_info');
          return gl && info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'unknown';
        }));
        const box = await canvas.boundingBox();
        if (!box) throw Error('Missing map');
        const x = box.x + box.width / 2, y = box.y + box.height / 2;
        await page.mouse.move(x, y);
        await page.mouse.down();
        await gesture(kind + ' drag', () => page.mouse.move(x + 80, y + 40, { steps: 30 }));
        await page.mouse.up();
        await page.waitForTimeout(350);
        await gesture(kind + ' zoom', async () => {
          for (let step = 0; step < 30; step++) await page.mouse.wheel(0, -10);
        });
        await page.waitForTimeout(350);
        await page.mouse.move(x, y, {steps: 12});
        await paint();
      }
      if (process.env.LOOK) await page.screenshot({ path: process.env.LOOK + '/' + kind + '-map.png' });
      await time(kind + ' plan', async () => {
        await rail(page, 'Plan').click();
        await page.getByText(/stays open for all 24 months/).waitFor();
      });
      await time(kind + ' fan', async () => {
        await button('Show the range of outcomes').click();
        await page.getByText(/50 random economies/).first().waitFor();
      });
      await rail(page, 'Deposits').click();
      await page.getByRole('radio', { name: 'Manual', exact: true }).click();
      const rate = page.getByLabel('Money market accounts rate, percent');
      const start = performance.now();
      await rate.fill('4.50');
      await page.getByText(/Not yet in force/).waitFor();
      await paint();
      record(kind + ' edit', performance.now() - start);
      await page.getByText(/Over the next 12 months/).first().waitFor();
      await paint();
      record(kind + ' preview', performance.now() - start);
      await button('Discard changes').click();
      await rail(page, 'Home').click();
      const tick = performance.now();
      await time(kind + ' continue', async () => {
        await button('Continue').click();
        await page.getByRole('banner').getByText('Saving', { exact: true }).waitFor();
        await button('Continue').and(page.locator(':enabled')).waitFor();
      });
      await page.waitForTimeout(450);
      await time(kind + ' concurrent plan', async () => {
        await rail(page, 'Plan').click();
        await page.getByText(/stays open for all 24 months/).waitFor();
      });
      await committed();
      record(count + ' turn through save and plan', performance.now() - tick);
      await memory(kind + ' saved');
      const slots = await page.evaluate(() => new Promise<{ kind: string; stateHash: string }[]>(done => {
        const open = indexedDB.open('de-novo');
        open.onsuccess = () => {
          const request = open.result.transaction('slots').objectStore('slots').getAll();
          request.onsuccess = () => { done(request.result); open.result.close(); };
        };
      }));
      if (slots.length !== count || new Set(slots.filter(s => s.kind === 'auto').map(s => s.stateHash)).size !== 3) throw Error('Lost rolling or named slots');
      await rail(page, 'Home').click();
    }
  }
}

try {
  await page.addInitScript(() => {
    let startMove = 0;
    window.addEventListener('mousemove', () => { startMove = performance.now(); }, true);
    window.addEventListener('mousemove', e => {
      if (e.target instanceof HTMLCanvasElement && !e.buttons) console.log('trace mouse handlers', performance.now() - startMove);
    });
    const pending = new Map<string, [string, number]>();
    const send = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (msg, options?: StructuredSerializeOptions | Transferable[]) {
      if (msg.path?.length) {
        pending.set(msg.id, [msg.path[0], performance.now()]);
        this.addEventListener('message', function trace(event) {
          if (event.data.id !== msg.id) return;
          this.removeEventListener('message', trace);
          const entry = pending.get(msg.id);
          if (entry) console.log('trace rpc', entry[0], Math.round(performance.now() - entry[1]));
          pending.delete(msg.id);
        });
      }
      return Reflect.apply(send, this, [msg, options]);
    };
    for (const proto of [IDBObjectStore.prototype, IDBIndex.prototype]) {
      for (const method of ['get', 'getAll', 'openCursor', 'add', 'delete'] as const) {
        const original = Reflect.get(proto, method);
        if (!original) continue;
        Object.defineProperty(proto, method, { value: function (this: IDBObjectStore | IDBIndex, ...args: unknown[]) {
          const start = performance.now();
          const request = Reflect.apply(original, this, args);
          const store = this instanceof IDBIndex ? this.objectStore : this;
          store.transaction.addEventListener('complete', () => console.log('trace idb', store.name, method, Math.round(performance.now() - start)));
          return request;
        } });
      }
    }
  });
  if (process.env.PREVIOUS) {
    await page.goto(url);
    await button('Found a new bank').waitFor();
    await page.locator('input[type=file]').setInputFiles(resolve(process.env.PREVIOUS));
    await page.getByRole('alert').filter({hasText:'earlier build'}).waitFor();
    console.log('Previous build refused before opening');
    if (process.env.LOOK) await page.screenshot({ path: process.env.LOOK + '/refusal.png' });
  }
  for (const count of process.env.ONE ? [3] : [3, 10, 30]) {
    await session.send('Network.setCacheDisabled', { cacheDisabled: false });
    await measure(count);
    await page.goto('about:blank');
    await session.send('Storage.clearDataForOrigin', { origin: new URL(url).origin, storageTypes: 'indexeddb' });
  }
  for (const [key, values] of timings) {
    values.sort((a, b) => a - b);
    console.log('median/p95', key, values[Math.ceil(values.length / 2) - 1], values[Math.ceil(values.length * .95) - 1], values);
  }
} catch (error) {
  console.log(await page.locator('body').innerText());
  throw error;
} finally {
  await browser.close();
  await server.close();
}
