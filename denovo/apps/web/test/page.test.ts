import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const vite = readFileSync(new URL('../vite.config.ts', import.meta.url), 'utf8');

describe('the game’s page on the site', () => {
  it('is served at /game/de-novo/ and kept out of search engines’ indexes until the game is launched (the owner, 2026-12-13)', () => {
    expect(vite).toContain("base: process.env.DENOVO_BASE ?? '/game/de-novo/'");
    expect(page).toMatch(/<meta name="robots" content="noindex, nofollow" \/>/);
  });
});
