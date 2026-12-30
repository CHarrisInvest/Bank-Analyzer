import { savesConfig } from '@denovo/config';
import { compressInPieces, joined, type CompressionLevel } from '@denovo/sim';
import { within } from '../within';

const { pieceBytes, waits } = savesConfig;

/** Lets the worker answer whatever came while a piece was compressed. A timer would wait four milliseconds each time. */
const pause = () => new Promise<void>((resume) => {
  const { port1, port2 } = new MessageChannel();
  port1.onmessage = () => {
    port1.close();
    resume();
  };
  port2.postMessage(null);
});

/** The browser's own compressor: the zlib form, as fflate writes it. */
async function byBrowser(body: Uint8Array): Promise<Uint8Array> {
  const { readable, writable } = new CompressionStream('deflate');
  const writer = writable.getWriter(), parts: Uint8Array[] = [];
  const next = <T>(answer: Promise<T>) => within(waits.compressSeconds, answer, 'the browser does not compress');
  const read = (async () => {
    const reader = readable.getReader();
    for (let part = await reader.read(); !part.done; part = await reader.read()) parts.push(part.value);
  })();
  try {
    for (let at = 0; at < body.length; at += pieceBytes) {
      await next(writer.write(body.subarray(at, at + pieceBytes) as Uint8Array<ArrayBuffer>));
      await pause();
    }
    await next(writer.close());
    await next(read);
    return joined(parts);
  } catch (error) {
    read.catch(() => undefined);
    writer.abort().catch(() => undefined);
    throw error;
  }
}

/**
 * Compresses a save in the engine's own worker, a piece at a time. It starts no other worker: a
 * site's policy may forbid one, and one that is blocked never says so. The body stays here, so
 * where the browser's compressor is missing, fails or stops, fflate starts again from the same bytes.
 */
export async function compress(body: Uint8Array, level: CompressionLevel): Promise<Uint8Array> {
  if (typeof CompressionStream === 'function') {
    try {
      return await byBrowser(body);
    } catch {
      // The other way follows.
    }
  }
  return compressInPieces(body, level, pieceBytes, pause);
}
