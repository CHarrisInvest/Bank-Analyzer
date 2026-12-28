import { businessesUi, capitalMarketsUi, poolsUi, processingUi, swapsUi } from '@denovo/config';

/** Nothing of the engine's in what the player reads of a business: no raw cents, key, code or arrow. */
const LEFT = /[→_{}#]|undefined|NaN|\bnull\b|\bcents\b|\b[a-z]+[A-Z]\w*|\d{6,}/;
const FUNDS = ['community development fund {number}', 'community development bank {number}', 'housing tax credit fund {number}', 'new markets tax credit fund {number}'];
/** Those with no name but a label and a number, which their own pages call them by too: a dealer's clients, a fund or a bank a desk puts money in, each with the month it asked in, a processor's client banks. */
const NAMED = new RegExp(`\\b(?:${[...Object.values(capitalMarketsUi.clients), ...FUNDS].map((name) => name.replace('{number}', '\\d+ of [A-Z][a-z]+ 20\\d\\d')).join('|')}|${processingUi.requests.client.replace('{number}', '\\d+')})\\b`, 'gi');
/** A number the engine tells one thing from another by: a long one that is no year, no sum and no count with its commas, or any after the word for the thing. */
const RAW = /(?<![\d$,.])\d{4,}(?![\d,.]*\d|%)/g, YEAR = /^20[2-9]\d$/, COUNTED = /(?<!\b(?!The |Its |An? )[A-Z][a-z]+ )\b(?:[Cc]lient|[Cc]lient bank|[Cc]ontract|[Cc]ompany|[Mm]andate|[Ff]ile|[Bb]orrower|[Ii]ssuer|[Ff]und|[Hh]olding|[Oo]ffer|[Oo]rder|[Bb]usiness|[Aa]gency|[Dd]esk|[Dd]eal|[Cc]ase|[Pp]art|[Ii]ssue|[Ss]wap|[Oo]ffice) #?\d+\b(?!%)/;
/** The same of several at once: "to clients 1, 2", "of files 3 and 4". */
const COUNTED_MORE = /\b(?:clients|(?:client )?banks|contracts|companies|mandates|files|borrowers|issuers|funds|holdings|offers|orders|businesses|agencies|desks|deals|cases|parts|issues|swaps|loans|offices) #?\d+\b(?!%)/i;
/** A sentence with a piece missing: two stops, one after a space or a colon, a clause that is a bare number and a colon, or nothing where it begins or ends. */
const BROKEN = /\.\s*\.| [.,;:]| {2}|:\s*(?:[.,;]|$)|\(\s*\)|,\s*[.;]|(?:^|[.,;] |\bleft )\d+: |(?<!\b(?:is|are|was|were) )\bsigned\s*(?:\.|$)|^\s*[.,;:]/i;
/** The engine's own words for how a desk stands and why it took nothing, which its sentences carry and the player never reads as they are. "Refused" is as good a word for a review's answer as any. */
const OWN = new Set([...businessesUi.reasons, ...businessesUi.refusals, ...businessesUi.bars].filter(({ code, says }) => code !== says).map(({ code }) => code).concat(Object.keys(businessesUi.stages), Object.keys(swapsUi.refused), Object.keys(poolsUi.refused), 'open to clients', 'ready', 'leading').map((word) => word.toLowerCase()).filter((word) => word !== 'refused'));
/** The sentence's clauses, after its name: what stands between two stops or behind a colon. */
const clausesOf = (text: string): string[] => text.split(/[.:;](?:\s+|$)/).map((clause) => clause.trim().toLowerCase()).filter(Boolean);
/** What is wrong with a sentence as the player reads it; null where nothing is. */
export function faultOf(text: string): string | null {
  const rest = text.replace(NAMED, 'it');
  if (LEFT.test(text)) return 'a key, a code or a raw sum';
  if ([...rest.matchAll(RAW)].some(([number]) => !YEAR.test(number)) || COUNTED.test(rest) || COUNTED_MORE.test(rest)) return 'a raw number';
  if (clausesOf(text).some((clause) => OWN.has(clause))) return 'a word of the engine’s own';
  return BROKEN.test(rest) ? 'a broken sentence' : null;
}
