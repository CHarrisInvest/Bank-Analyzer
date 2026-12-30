import { expect, it } from 'vitest';
import { rotation, type SaveInfo } from '../src/persist/db';

/** Which autosaves a new one takes the place of: progress is never erased by playing on another line. */
const slot = (id: number, line: string | undefined, stateHash: string): SaveInfo => ({
  id, gameId: 'game', ...(line === undefined ? {} : { line }), kind: 'auto', name: '', bankName: 'Kestrel Bank', charterNumber: 1,
  monthIndex: id, year: 2026, monthOfYear: 7, status: 'active', savedAt: '2026-12-30T00:00:00.000Z', stateHash, size: 1,
});
const next = (line: string | undefined, stateHash: string) => ({ gameId: 'game', ...(line === undefined ? {} : { line }), stateHash });
/** The slots there are, newest first. */
const [a1, a2, a3, b4, b5, c6] = [slot(1, 'a', '1'), slot(2, 'a', '2'), slot(3, 'a', '3'), slot(4, 'b', '4'), slot(5, 'b', '5'), slot(6, 'c', '6')];

it('keeps the last three of the line played, and the newest of every other one', () => {
  expect(rotation([a3, a2, a1], next('a', '7'))).toEqual({ there: null, drop: [1] });
  expect(rotation([a2, a1], next('a', '7'))).toEqual({ there: null, drop: [] });
  expect(rotation([c6, b5, b4, a3, a2, a1], next('a', '7'))).toEqual({ there: null, drop: [4, 1] });
  expect(rotation([c6, b5, b4, a3, a2, a1], next('d', '7'))).toEqual({ there: null, drop: [4, 2, 1] });
});

it('writes a position once on its line, wherever another line stands', () => {
  expect(rotation([a3, a2, a1], next('a', '3'))).toEqual({ there: 3, drop: [] });
  // Another line at the same position keeps its own.
  expect(rotation([b5, a3], next('a', '5'))).toEqual({ there: null, drop: [] });
  // One come back to after others is the newest again, so that it is the one gone on with.
  expect(rotation([a3, a2, a1], next('a', '1'))).toEqual({ there: null, drop: [1] });
});

it('takes slots that name no line for the game’s first', () => {
  const old = [slot(3, undefined, '3'), slot(2, undefined, '2'), slot(1, undefined, '1')];
  expect(rotation(old, next(undefined, '4'))).toEqual({ there: null, drop: [1] });
  expect(rotation(old, next('game', '4'))).toEqual({ there: null, drop: [1] });
  expect(rotation(old, next('b', '4'))).toEqual({ there: null, drop: [2, 1] });
});
