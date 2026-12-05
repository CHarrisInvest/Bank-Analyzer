/**
 * Branch dots written straight into a canvas's pixels, for the deposit map
 * (see drawDots in MapView.jsx). No imports and no DOM, so the unit tests run
 * it under plain Node.
 */

/**
 * For a dot `side` device pixels across, the [from, to) columns it covers in
 * each of its rows: a square up to 2 px, a disc beyond.
 */
const discs = new Map();
export function discSpans(side) {
  let spans = discs.get(side);
  if (!spans) {
    spans = [];
    const c = side / 2;
    for (let y = 0; y < side; y++) {
      if (side <= 2) { spans.push([0, side]); continue; }
      const dy = y + 0.5 - c;
      const half = Math.sqrt(Math.max(0, (c + 0.15) ** 2 - dy * dy));
      spans.push([Math.max(0, Math.round(c - half)), Math.min(side, Math.round(c + half))]);
    }
    discs.set(side, spans);
  }
  return spans;
}

/**
 * Dots of one color written into a pixel buffer (one 32-bit word a pixel,
 * `width` by `height`), over whatever it already holds: layers stamped one
 * after another all stay, the later ones on top.
 * @param {Uint32Array} buf
 * @param {number} width - of the buffer, in device pixels
 * @param {number} height
 * @param {ArrayLike<number>} xy - dot centers in frame units, interleaved x, y
 * @param {{ k: number, x: number, y: number }} t - the map's zoom transform
 * @param {number} dpr - device pixels per CSS pixel
 * @param {number} size - dot diameter in device pixels
 * @param {number} word - the color as the buffer stores it
 */
export function stampInto(buf, width, height, xy, t, dpr, size, word) {
  const side = Math.max(1, Math.round(size));
  const spans = discSpans(side);
  const off = side / 2;
  for (let i = 0; i < xy.length; i += 2) {
    const x0 = Math.round((xy[i] * t.k + t.x) * dpr - off);
    const y0 = Math.round((xy[i + 1] * t.k + t.y) * dpr - off);
    if (x0 >= width || y0 >= height || x0 + side <= 0 || y0 + side <= 0) continue;
    for (let j = 0; j < side; j++) {
      const y = y0 + j;
      if (y < 0 || y >= height) continue;
      const xa = Math.max(0, x0 + spans[j][0]);
      const xb = Math.min(width, x0 + spans[j][1]);
      if (xb > xa) buf.fill(word, y * width + xa, y * width + xb);
    }
  }
}
