import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { createInterface } from 'node:readline';

/** Call `onLine` for every line of a text stream. */
export async function forEachLine(stream: NodeJS.ReadableStream, onLine: (line: string) => void): Promise<void> {
  const reader = createInterface({ input: stream, crlfDelay: Infinity });
  for await (const line of reader) onLine(line);
}

/** Files in `data/raw/<dir>` whose names match, sorted by name. Throws when there are none. */
export async function findRawFiles(rawDir: string, dir: string, pattern: RegExp): Promise<string[]> {
  const names = (await readdir(path.join(rawDir, dir))).filter((name) => pattern.test(name)).sort();
  if (names.length === 0) throw new Error(`Missing raw file: data/raw/${dir}/ has nothing matching ${String(pattern)}`);
  return names.map((name) => path.join(rawDir, dir, name));
}
