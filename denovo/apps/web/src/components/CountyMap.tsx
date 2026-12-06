/**
 * The county map (05_markets_and_geography.md §7; 19_ui_ux_spec.md §4.2): every county filled by
 * the group its figure falls in, drawn with deck.gl on the pipeline's flat canvas. It can be
 * panned and zoomed, a county under the pointer is named, and a click selects it. The same
 * counties are in the List tab for a reader who cannot use a map.
 */
import { Deck, OrthographicView, type PickingInfo } from '@deck.gl/core';
import { PolygonLayer } from '@deck.gl/layers';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { CountyShape, CountyShapes } from '../data/shapes';
import styles from './CountyMap.module.css';

type Rgb = readonly [number, number, number];

export interface CountyMapProps {
  readonly label: string;
  readonly shapes: CountyShapes;
  /** By county: the group its figure falls in, or -1 for none. */
  readonly groups: Int8Array;
  /** The fill of each group, lowest first, and of a county with no figure. */
  readonly fills: readonly Rgb[];
  readonly empty: Rgb;
  /** Lines between counties, and the outline of the selected county and of counties the bank has offices in. */
  readonly border: Rgb;
  readonly ink: Rgb;
  readonly accent: Rgb;
  readonly selected: number | null;
  readonly marked: ReadonlySet<number>;
  readonly onSelect: (county: number) => void;
  /** The county under the pointer and where the pointer is in the map, or null when it leaves. */
  readonly onHover: (hover: { readonly county: number; readonly x: number; readonly y: number } | null) => void;
}

const MARGIN = 12;
const MAX_ZOOM = 6;

/** The zoom at which the whole canvas fits a box, and one notch further out as the limit. */
const fit = (shapes: CountyShapes, width: number, height: number) => Math.log2(Math.max(0.05, Math.min((width - 2 * MARGIN) / shapes.width, (height - 2 * MARGIN) / shapes.height)));

export default function CountyMap({ label, shapes, groups, fills, empty, border, ink, accent, selected, marked, onSelect, onHover }: CountyMapProps) {
  const box = useRef<HTMLDivElement>(null);
  const deck = useRef<Deck<OrthographicView> | null>(null);
  // The handlers the map calls are the latest ones, without the map being rebuilt when they change.
  const handlers = useRef({ onSelect, onHover });
  handlers.current = { onSelect, onHover };
  // A browser with no graphics support cannot draw the map; the reader is told so and sent to the list.
  const [failed, setFailed] = useState(false);

  const layers = useMemo(() => {
    const outlined = shapes.shapes.filter((shape) => marked.has(shape.county));
    const chosen = selected === null ? [] : shapes.shapes.filter((shape) => shape.county === selected);
    return [
      new PolygonLayer<CountyShape>({
        id: 'counties',
        data: shapes.shapes as CountyShape[],
        getPolygon: (shape) => shape.polygon,
        getFillColor: (shape) => {
          const group = groups[shape.county] ?? -1;
          const [r, g, b] = group >= 0 ? (fills[Math.min(group, fills.length - 1)] ?? empty) : empty;
          return [r, g, b, 255];
        },
        getLineColor: [border[0], border[1], border[2], 255],
        getLineWidth: 0.5,
        lineWidthUnits: 'pixels',
        stroked: true,
        filled: true,
        pickable: true,
        positionFormat: 'XY',
        updateTriggers: { getFillColor: [groups, fills, empty] },
      }),
      // Counties the bank has an office in, then the selected one on top: outlines, so that neither depends on a color.
      new PolygonLayer<CountyShape>({ id: 'marked', data: outlined, getPolygon: (shape) => shape.polygon, filled: false, stroked: true, getLineColor: [ink[0], ink[1], ink[2], 255], getLineWidth: 1.5, lineWidthUnits: 'pixels', positionFormat: 'XY' }),
      new PolygonLayer<CountyShape>({ id: 'selected', data: chosen, getPolygon: (shape) => shape.polygon, filled: false, stroked: true, getLineColor: [accent[0], accent[1], accent[2], 255], getLineWidth: 3, lineWidthUnits: 'pixels', positionFormat: 'XY' }),
    ];
  }, [shapes, groups, fills, empty, border, ink, accent, selected, marked]);

  useEffect(() => {
    const parent = box.current;
    if (!parent) return undefined;
    const zoom = fit(shapes, parent.clientWidth, parent.clientHeight);
    let made: Deck<OrthographicView>;
    try {
      made = new Deck<OrthographicView>({
        parent,
        views: new OrthographicView({ flipY: true }),
        initialViewState: { target: [shapes.width / 2, shapes.height / 2, 0], zoom, minZoom: zoom - 0.5, maxZoom: MAX_ZOOM },
        controller: { dragRotate: false, doubleClickZoom: true, keyboard: true },
        layers: [],
        getCursor: ({ isDragging, isHovering }) => (isDragging ? 'grabbing' : isHovering ? 'pointer' : 'grab'),
        onHover: (info: PickingInfo<CountyShape>) => handlers.current.onHover(info.object ? { county: info.object.county, x: info.x, y: info.y } : null),
        onClick: (info: PickingInfo<CountyShape>) => {
          if (info.object) handlers.current.onSelect(info.object.county);
        },
        onError: () => setFailed(true),
      });
    } catch {
      setFailed(true);
      return undefined;
    }
    deck.current = made;
    return () => {
      deck.current = null;
      made.finalize();
      // The map leaves nothing of its own behind in the box, so that a new one starts clean.
      parent.replaceChildren();
    };
  }, [shapes]);

  useEffect(() => {
    deck.current?.setProps({ layers });
  }, [layers]);

  if (failed) return <p className={styles.unavailable}>This browser could not draw the map. Every county is in the List tab, with the same figures.</p>;
  return <div ref={box} className={styles.map} role="img" aria-label={label} onPointerLeave={() => handlers.current.onHover(null)} />;
}
