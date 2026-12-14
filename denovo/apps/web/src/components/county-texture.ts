import { BitmapLayer } from '@deck.gl/layers';
import type { CountyShapes } from '../data/shapes';
import type { CountyMapProps } from './CountyMap';

/** SwiftShader can spend seconds drawing hundreds of thousands of extruded border
 * segments. Keep deck's camera and controls, but pan a cached image. Pick the actual
 * polygon (including holes), never a colour or a downsampled ID. */
export function countyTexture(shapes: CountyShapes) {
  const pieces = shapes.shapes.map(({ county, polygon }) => {
    const path = new Path2D();
    let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
    for (const ring of polygon) {
      for (let i = 0; i < ring.length; i++) {
        const [x, y] = ring[i] as [number, number];
        if (i) path.lineTo(x, y);
        else path.moveTo(x, y);
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
      path.closePath();
    }
    return { county, path, left, right, top, bottom };
  });
  const probe = document.createElement('canvas').getContext('2d');
  function pick(x: number, y: number) {
    for (const p of pieces) {
      if (x >= p.left && x <= p.right && y >= p.top && y <= p.bottom && probe?.isPointInPath(p.path, x, y, 'evenodd')) return p.county;
    }
    return null;
  }
  function draw({ groups, fills, empty, border }: Pick<CountyMapProps, 'groups' | 'fills' | 'empty' | 'border'>,
    scale: number, left = 0, top = 0, right = shapes.width, bottom = shapes.height) {
    const image = document.createElement('canvas');
    image.width = Math.ceil((right - left) * scale);
    image.height = Math.ceil((bottom - top) * scale);
    const ctx = image.getContext('2d');
    if (!ctx) throw new Error('Map canvas unavailable');
    ctx.scale(scale, scale);
    ctx.translate(-left, -top);
    ctx.strokeStyle = 'rgb(' + border.join(',') + ')';
    ctx.lineWidth = 1 / scale;
    for (const p of pieces) {
      if (p.right < left || p.bottom < top || p.left > right || p.top > bottom) continue;
      const fill = fills[Math.min(groups[p.county] ?? -1, fills.length - 1)] ?? empty;
      ctx.fillStyle = 'rgb(' + fill.join(',') + ')';
      ctx.fill(p.path, 'evenodd');
      ctx.stroke(p.path);
    }
    return new BitmapLayer({
      id: scale === 2 ? 'overview' : 'detail',
      image, bounds: [left, top + image.height / scale, left + image.width / scale, top],
    });
  }
  return { pick, draw };
}
