import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

/** Repository root: denovo/tools/data-pipeline/src -> four levels up. */
export const repoRoot = path.resolve(here, '..', '..', '..', '..');

/** User-supplied raw files. Override with DENOVO_RAW_DIR (used by tests). */
export function rawDir(): string {
  return process.env['DENOVO_RAW_DIR'] ?? path.join(repoRoot, 'data', 'raw');
}

/** Where the web app serves shipped assets from. Override with DENOVO_APP_DATA_DIR (used by tests). */
export function appDataDir(): string {
  return process.env['DENOVO_APP_DATA_DIR'] ?? path.join(repoRoot, 'denovo', 'apps', 'web', 'public', 'data');
}

/** Generated assets and reports. Override with DENOVO_PROCESSED_DIR (used by tests). */
export function processedDir(): string {
  return process.env['DENOVO_PROCESSED_DIR'] ?? path.join(repoRoot, 'data', 'processed');
}
