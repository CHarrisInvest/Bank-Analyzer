/** Writes src/styles/tokens.css from src/tokens/tokens.ts. */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { tokensCss } from '../src/tokens/css';

const target = fileURLToPath(new URL('../src/styles/tokens.css', import.meta.url));
writeFileSync(target, tokensCss());
console.log(`Wrote ${target}`);
