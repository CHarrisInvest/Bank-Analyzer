import { existsSync, readFileSync } from 'node:fs';
import { dirname, extname, relative, resolve } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

/**
 * What the workers load (Stage 35): no component and no style, for a worker has no document. The built app drops what is not used and
 * would not show it; the development server loads each file as it stands, and the engine stops.
 */
const SRC = resolve(import.meta.dirname, '../src'), PACKAGES = resolve(import.meta.dirname, '../../../packages');
/** The files one file brings with it as it runs: what is imported for its type alone is not among them. */
function brings(file: string): string[] {
  const out: string[] = [];
  const visit = (node: ts.Node): void => {
    const from = (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier) ? node.moduleSpecifier.text : null;
    if (from !== null) {
      const clause = ts.isImportDeclaration(node) ? node.importClause : undefined, named = ts.isImportDeclaration(node) ? clause?.namedBindings : ts.isExportDeclaration(node) ? node.exportClause : undefined;
      const typed = ts.isExportDeclaration(node) ? node.isTypeOnly : (clause?.isTypeOnly ?? false);
      const all = named && (ts.isNamedImports(named) || ts.isNamedExports(named)) && named.elements.length > 0 && named.elements.every((one) => one.isTypeOnly) && !clause?.name;
      if (!typed && !all) out.push(from);
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword && node.arguments[0] && ts.isStringLiteral(node.arguments[0])) out.push(node.arguments[0].text);
    ts.forEachChild(node, visit);
  };
  visit(ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS));
  return out;
}
function find(from: string, name: string): string | null {
  if (name.startsWith('.')) { const base = resolve(dirname(from), name); return [`${base}.ts`, `${base}.tsx`, base].find((one) => existsSync(one) && extname(one) !== '') ?? null; }
  const [, pack, rest] = /^@denovo\/([a-z-]+)(\/.+)?$/.exec(name) ?? [];
  if (!pack) return null;
  const { exports } = JSON.parse(readFileSync(resolve(PACKAGES, pack, 'package.json'), 'utf8')) as { readonly exports: Readonly<Record<string, string>> }, to = exports[rest ? `.${rest}` : '.'];
  return to ? resolve(PACKAGES, pack, to) : null;
}
/** Every file a worker loads, each by the file that first brought it. */
function loads(entry: string): Map<string, string> {
  const seen = new Map([[entry, '']]), next = [entry];
  for (let file = next.pop(); file; file = next.pop()) if (/\.tsx?$/.test(file)) for (const name of brings(file)) { const to = find(file, name); if (to && !seen.has(to)) { seen.set(to, file); next.push(to); } }
  return seen;
}

describe('what the workers load', () => {
  it.each(['engine.worker.ts', 'forecast.worker.ts'])('is no component and no style: %s', (worker) => {
    const files = loads(resolve(SRC, 'workers', worker)), short = (file: string) => relative(resolve(PACKAGES, '..'), file);
    // It reaches the host, the engine and, for the game's own, Home's rule of what waits.
    expect(files.has(resolve(SRC, 'engine/host.ts'))).toBe(true);
    expect(files.has(resolve(SRC, 'screens/businesses/words.ts'))).toBe(true);
    expect(files.has(resolve(PACKAGES, 'sim/src/game/loop.ts'))).toBe(true);
    expect([...files].filter(([file]) => /\.(?:tsx|css)$/.test(file)).map(([file, by]) => `${short(file)}, brought by ${short(by)}`)).toEqual([]);
  });
});
