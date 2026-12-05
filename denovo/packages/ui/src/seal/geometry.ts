/**
 * The bank's guilloché seal (19_ui_ux_spec.md §1.2): a rosette of trochoid curves drawn the way
 * a geometric lathe engraves a banknote, every parameter taken from the bank's charter number.
 * The same charter always gives the same seal, and different charters give visibly different
 * ones, so a seal identifies its bank.
 *
 * Pure geometry: no DOM. Coordinates are in a box from −100 to 100.
 */

/** How much of the seal to draw: `mark` for sizes under about 64 px, `full` above. */
export type SealDetail = 'mark' | 'full';

export interface SealPath {
  /** SVG path data. */
  readonly d: string;
  /** Stroke width as a multiple of the seal's base stroke. */
  readonly weight: number;
  readonly opacity: number;
}

export interface SealGeometry {
  readonly paths: readonly SealPath[];
  /** Radii of the plain rings that frame the bands. */
  readonly rings: readonly { readonly r: number; readonly weight: number }[];
  /** The parameters drawn from the charter, for tests and for describing the seal. */
  readonly traits: SealTraits;
}

export interface SealTraits {
  /** Petals of the main rosette. */
  readonly lobes: number;
  /** Revolutions the rosette takes to close. */
  readonly turns: number;
  /** Waves around the outer band. */
  readonly waves: number;
  /** Interlaced strands in the outer band. */
  readonly strands: number;
  /** Petals of the inner rosette. */
  readonly innerLobes: number;
  /** Revolutions of the small mark's rosette: with the petal count, what tells two marks apart. */
  readonly markTurns: number;
  /** Whether the small mark has a dot at its center. */
  readonly markEye: boolean;
}

/** A small seeded generator (mulberry32). Cosmetic only: the engine's streams are not involved. */
function generator(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** FNV-1a, so that charter numbers one apart give unrelated seals. */
function seedOf(charter: number | string): number {
  const text = String(charter);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
const fixed = (n: number) => (Math.abs(n) < 0.005 ? '0' : n.toFixed(2).replace(/\.?0+$/, ''));

function closedPath(points: number, at: (t: number) => readonly [number, number], revolutions = 1): string {
  let d = '';
  for (let i = 0; i < points; i++) {
    const [x, y] = at((i / points) * revolutions * 2 * Math.PI);
    d += `${i === 0 ? 'M' : 'L'}${fixed(x)} ${fixed(y)}`;
  }
  return `${d}Z`;
}

/**
 * A hypotrochoid scaled to fit between two radii: the curve a point traces when carried by a
 * circle rolling inside another. `lobes` petals, closing after `turns` revolutions.
 */
function rosette(lobes: number, turns: number, inner: number, outer: number, phase: number, samplesPerLobe: number): string {
  // With R/r = lobes/turns the pen is at distance |R − r| ± d from the center.
  const ratio = (lobes - turns) / turns;
  const mid = (outer + inner) / 2;
  const reach = (outer - inner) / 2;
  return closedPath(lobes * samplesPerLobe, (t) => [mid * Math.cos(t + phase) + reach * Math.cos(ratio * t - phase), mid * Math.sin(t + phase) - reach * Math.sin(ratio * t - phase)], turns);
}

/** One strand of the woven band: a circle whose radius rises and falls `waves` times. */
function strand(radius: number, amplitude: number, waves: number, phase: number, samplesPerWave: number): string {
  return closedPath(waves * samplesPerWave, (t) => {
    const r = radius + amplitude * Math.sin(waves * t + phase);
    return [r * Math.cos(t), r * Math.sin(t)];
  });
}

const pick = <T>(random: () => number, options: readonly T[]): T => options[Math.floor(random() * options.length)] as T;

export function sealTraits(charter: number | string): SealTraits {
  const random = generator(seedOf(charter));
  const lobes = pick(random, [7, 8, 9, 10, 11, 12, 13, 14, 16]);
  // The rosette closes after `turns` revolutions; it must share no factor with the petal count.
  const turns = pick(
    random,
    [2, 3, 4, 5].filter((n) => n < lobes / 2 && gcd(lobes, n) === 1),
  );
  const waves = pick(random, [18, 20, 24, 28, 30, 36]);
  const strands = pick(random, [3, 4, 5]);
  const innerLobes = pick(
    random,
    [5, 6, 7, 8, 9].filter((n) => n !== lobes),
  );
  const markTurns = pick(
    random,
    [1, 2, 3].filter((n) => n < innerLobes / 2 && gcd(innerLobes, n) === 1),
  );
  const markEye = random() < 0.5;
  return { lobes, turns, waves, strands, innerLobes, markTurns, markEye };
}

export function sealGeometry(charter: number | string, detail: SealDetail = 'full'): SealGeometry {
  const traits = sealTraits(charter);
  const { lobes, turns, waves, strands, innerLobes } = traits;
  const paths: SealPath[] = [];
  if (detail === 'mark') {
    // At small sizes fine lace turns to mud: one ring and one plain rosette whose petal count
    // and winding differ from bank to bank.
    const { markTurns, markEye } = traits;
    paths.push({ d: rosette(innerLobes, markTurns, markTurns === 1 ? 26 : 10, 78, -Math.PI / 2, 20), weight: 1, opacity: 1 });
    return { paths, rings: markEye ? [{ r: 95, weight: 1 }, { r: 9, weight: 1 }] : [{ r: 95, weight: 1 }], traits };
  }
  // Outer band: strands a fraction of a wave apart, which weave into a chain.
  for (let k = 0; k < strands; k++) {
    paths.push({ d: strand(86, 6, waves, (k * 2 * Math.PI) / strands, 16), weight: 1, opacity: 0.9 });
  }
  // The main rosette, drawn at stepped phases so the petals fill into lace.
  const copies = 6;
  for (let k = 0; k < copies; k++) {
    const phase = (k / copies) * ((2 * Math.PI) / lobes);
    paths.push({ d: rosette(lobes, turns, 30, 74, phase, 28), weight: 1, opacity: 0.8 });
  }
  // The inner rosette turns the other way round a small eye.
  for (let k = 0; k < 4; k++) {
    const phase = (k / 4) * ((2 * Math.PI) / innerLobes);
    paths.push({ d: rosette(innerLobes, 1, 6, 28, -phase, 28), weight: 1, opacity: 0.85 });
  }
  return {
    paths,
    rings: [
      { r: 97.5, weight: 2 },
      { r: 94.5, weight: 1 },
      { r: 77, weight: 1 },
    ],
    traits,
  };
}
