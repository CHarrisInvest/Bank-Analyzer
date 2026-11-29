/**
 * The deposit map as a picture to keep or share: a title and subtitle, the
 * map as drawn on screen, its legend, and the source, framed on white and
 * drawn at twice its size (2x) so it stays sharp on high-density screens and
 * in documents.
 */

const INK = '#1a202c';
const INK_2 = '#4a5568';
const INK_3 = '#718096';
const LINE = '#e2e8f0';
const PLANE = '#f4f6f9';

export const EXPORT_WIDTH = 1200; // CSS pixels; the file is twice this
const PAD = 32;

/** The width of the map within the picture, in CSS pixels (MapView's toImage takes twice this). */
export const EXPORT_MAP_WIDTH = EXPORT_WIDTH - 2 * PAD;

function fontOf(weight, size) {
  const family = getComputedStyle(document.body).fontFamily || 'system-ui, sans-serif';
  return `${weight} ${size}px ${family}`;
}

/** A selected institution's marker (its shape, in a -1.3..1.3 box) at x, y. */
function drawMarker(ctx, marker, x, y, size) {
  const k = size / 2.6;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k, k);
  const path = new Path2D(marker.d);
  ctx.fillStyle = marker.color;
  ctx.fill(path);
  ctx.lineWidth = 0.22;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = marker.edge;
  ctx.stroke(path);
  ctx.restore();
}

/**
 * Lay out the legend's items left to right, wrapping, and either measure
 * (draw = false) or draw them. Returns the height used.
 * Items: { scale: { title, ramp, ticks } } | { swatch, label, outline }
 * | { marker, label } | { dot, label }.
 */
function legend(ctx, items, x0, y0, width, draw) {
  const rowH = 20;
  const gap = 18;
  let x = x0;
  let y = y0;
  let rowMax = rowH;
  const place = (w, h) => {
    if (x > x0 && x + w > x0 + width) {
      x = x0;
      y += rowMax + 10;
      rowMax = rowH;
    }
    const at = [x, y];
    x += w + gap;
    rowMax = Math.max(rowMax, h);
    return at;
  };
  for (const item of items) {
    if (item.scale) {
      const { title, ramp, ticks } = item.scale;
      ctx.font = fontOf(600, 12);
      const tw = ctx.measureText(title).width;
      const sw = 46;
      const w = tw + 12 + sw * ramp.length;
      const [ix, iy] = place(w, 34);
      if (!draw) continue;
      ctx.fillStyle = INK;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillText(title, ix, iy + 6);
      const sx = ix + tw + 12;
      ramp.forEach((c, i) => {
        ctx.fillStyle = c;
        ctx.fillRect(sx + i * sw, iy, sw - 1, 12);
      });
      ctx.font = fontOf(400, 11);
      ctx.fillStyle = INK_2;
      ctx.textAlign = 'center';
      ticks.forEach((t, i) => ctx.fillText(t, sx + (i + 1) * sw - 0.5, iy + 25));
      continue;
    }
    ctx.font = fontOf(item.marker ? 600 : 400, 12);
    const w = 16 + ctx.measureText(item.label).width;
    const [ix, iy] = place(w, rowH);
    if (!draw) continue;
    const cy = iy + 6;
    if (item.marker) drawMarker(ctx, item.marker, ix + 5.5, cy, 12);
    else if (item.dot) {
      ctx.fillStyle = item.dot;
      ctx.beginPath();
      ctx.arc(ix + 5, cy, 3.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = item.swatch;
      ctx.fillRect(ix, cy - 5, 10, 10);
      if (item.outline) {
        ctx.strokeStyle = '#cbd5e0';
        ctx.lineWidth = 1;
        ctx.strokeRect(ix + 0.5, cy - 4.5, 9, 9);
      }
    }
    ctx.fillStyle = item.marker ? INK : INK_2;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(item.label, ix + 16, cy);
  }
  return y + rowMax - y0;
}

/** Wrap text to a width; returns its lines. */
function wrapText(ctx, text, width) {
  const words = String(text).split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (line && ctx.measureText(next).width > width) {
      lines.push(line);
      line = w;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * The finished picture, as a canvas 2x EXPORT_WIDTH wide.
 * Without a title it's the map and legend alone (for the print layout,
 * which has its own heading and source line).
 * mapWidth (CSS pixels) and scale (pixels per CSS pixel) size it: the
 * download is the map EXPORT_MAP_WIDTH wide at 2x; the printout's is drawn
 * narrower at a higher scale, so its legend prints at a readable size.
 * @param {{ canvas: HTMLCanvasElement, width: number, height: number }} map
 *   - MapView's toImage(mapWidth * scale)
 * @param {{ title?: string, subtitle?: string, legend: object[], source?: string, site?: string,
 *   mapWidth?: number, scale?: number }} text
 */
export function composeMapImage(map, {
  title, subtitle, legend: items, source, site, mapWidth = EXPORT_MAP_WIDTH, scale = 2,
}) {
  const mapW = mapWidth;
  const W = title ? EXPORT_WIDTH : mapW;
  const mapH = Math.round((map.height / map.width) * mapW);
  const measure = document.createElement('canvas').getContext('2d');
  measure.font = fontOf(400, 13);
  const subLines = wrapText(measure, subtitle || '', mapW);
  measure.font = fontOf(400, 11);
  const sourceLines = wrapText(measure, source || '', mapW - 160);
  const legendH = items.length ? legend(measure, items, 0, 0, mapW, false) : 0;

  const pad = title ? PAD : 0;
  const headH = title ? 28 + 6 + subLines.length * 18 + 16 : 0;
  const footH = source ? 18 + 1 + 14 + sourceLines.length * 15 - 6 : 0;
  const H = pad + headH + mapH + (legendH ? 16 + legendH : 0) + footH + pad;

  const canvas = document.createElement('canvas');
  canvas.width = W * scale;
  canvas.height = Math.round(H * scale);
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);

  let y = pad;
  if (title) {
    ctx.fillStyle = INK;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = fontOf(700, 22);
    ctx.fillText(title, pad, y);
    y += 34;
    ctx.font = fontOf(400, 13);
    ctx.fillStyle = INK_3;
    for (const line of subLines) { ctx.fillText(line, pad, y); y += 18; }
    y += 16;
  }

  // The map, on the page's map background, in a hairline frame
  ctx.fillStyle = PLANE;
  ctx.fillRect(pad, y, mapW, mapH);
  ctx.drawImage(map.canvas, pad, y, mapW, mapH);
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 1;
  ctx.strokeRect(pad + 0.5, y + 0.5, mapW - 1, mapH - 1);
  y += mapH;

  if (legendH) {
    y += 16;
    legend(ctx, items, pad, y, mapW, true);
    y += legendH;
  }
  if (!source) return canvas;
  y += 18;
  ctx.fillStyle = LINE;
  ctx.fillRect(PAD, y, mapW, 1);
  y += 14;
  ctx.font = fontOf(400, 11);
  ctx.fillStyle = INK_3;
  ctx.textBaseline = 'top';
  for (const line of sourceLines) { ctx.fillText(line, PAD, y); y += 15; }
  ctx.font = fontOf(700, 12);
  ctx.fillStyle = INK_2;
  ctx.textAlign = 'right';
  ctx.fillText(site, W - PAD, y - 15 * sourceLines.length);
  return canvas;
}

/** Save a canvas as a PNG file. */
export function downloadCanvas(canvas, filename) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) { reject(new Error('The image could not be made')); return; }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      resolve();
    }, 'image/png');
  });
}

/** Copy text to the clipboard, with a fallback for browsers without the API. */
export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    ta.remove();
    return ok;
  }
}
