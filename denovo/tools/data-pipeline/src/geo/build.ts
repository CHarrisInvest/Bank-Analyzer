/**
 * Geography stage (02_data_pipeline.md §2): county boundaries -> projected TopoJSON at two levels
 * of detail, the county index (centroids, adjacency, neighbor lists), states and CBSA/CSA lists.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import {
  encodeNeighbors,
  geoIndexSchema,
  geoMsasSchema,
  geoStatesSchema,
  type GeoCounty,
  type GeoIndex,
  type GeoMsas,
  type GeoStates,
} from '@denovo/data-schema';
import type { GeographyConfig } from './config';
import { buildGeoContext, type GeoContext } from './context';
import { readCounties, type ShapeCounty } from './counties';
import { readDelineation, type DelineationRow } from './delineation';
import { buildLayout, findFrameCollisions, type Layout, type XY } from './layout';
import { neighborPairs, polygonArea, polygonCentroid } from './metrics';
import { renderGeographyReport } from './report';
import {
  adjacency,
  buildLod,
  buildTopology,
  circleParts,
  countyAreas,
  projectCounties,
  type CountyTopology,
  type ProjectedParts,
} from './topology';

export interface GeographyInputs {
  counties: readonly ShapeCounty[];
  delineation: readonly DelineationRow[];
}

export interface LodSummary {
  id: string;
  file: string;
  bytes: number;
  gzipBytes: number;
  maxGzipBytes: number;
  arcs: number;
  collapsedCounties: number;
}

export interface GeographySummary {
  shapefileCounties: number;
  pointMarkets: number;
  droppedParts: number;
  states: number;
  cbsas: number;
  metros: number;
  micros: number;
  csas: number;
  countiesInCbsa: number;
  borderPairs: number;
  /** Counties with no bordering county (islands and point markets). */
  isolated: { fips: string; name: string }[];
  neighborPairs: number;
  maxNeighbors: number;
  neighborsBytes: number;
  neighborsGzipBytes: number;
  lods: LodSummary[];
  geoIndexBytes: number;
  geoIndexGzipBytes: number;
}

export interface GeographyAssets {
  geoIndex: GeoIndex;
  states: GeoStates;
  msas: GeoMsas;
  neighbors: Uint8Array;
  lods: { id: string; file: string; topology: CountyTopology }[];
  layout: Layout;
  summary: GeographySummary;
}

const round = (value: number, digits: number): number => {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};

interface Market {
  fips: string;
  name: string;
  state: string;
  frame: string;
  pointMarket: boolean;
  landSqMi: number | null;
  parts: ProjectedParts;
  centroidXY: XY;
  lonLat: [number, number];
}

function largestPart(parts: ProjectedParts): XY[][] {
  let best = parts[0];
  let bestArea = -1;
  for (const part of parts) {
    const area = polygonArea(part);
    if (area > bestArea) {
      best = part;
      bestArea = area;
    }
  }
  if (!best) throw new Error('County has no polygon parts');
  return best;
}

/** Pure build: everything except reading raw files and writing outputs. Throws on a failed gate. */
export function buildGeography(inputs: GeographyInputs, config: GeographyConfig): GeographyAssets {
  const { counties } = inputs;
  if (counties.length !== config.expectedShapefileCounties) {
    throw new Error(`Shapefile has ${counties.length} counties, expected ${config.expectedShapefileCounties}`);
  }

  // 1. Project counties into their frames.
  const layout = buildLayout(config, counties);
  const { parts, droppedParts } = projectCounties(counties, layout);
  const markets: Market[] = counties.map((county, i) => {
    const frame = layout.frameFor(county);
    const countyParts = parts[i] ?? [];
    const centroidXY = polygonCentroid(largestPart(countyParts));
    return {
      fips: county.fips,
      name: county.name,
      state: county.state,
      frame: frame.id,
      pointMarket: false,
      landSqMi: county.landSqMi,
      parts: countyParts,
      centroidXY,
      lonLat: frame.invert(centroidXY),
    };
  });

  const mainFrameRings: XY[][] = [];
  for (const market of markets) {
    if (market.frame !== config.mainFrame) continue;
    for (const part of market.parts) if (part[0]) mainFrameRings.push(part[0]);
  }
  const fasBox = config.pointMarketFrame.box;
  const allFrames: Layout = {
    ...layout,
    frames: [
      ...layout.frames,
      {
        id: config.pointMarketFrame.id,
        label: config.pointMarketFrame.label,
        box: fasBox,
        keeps: () => true,
        project: () => {
          throw new Error('The point-market frame has no projection');
        },
        invert: () => {
          throw new Error('The point-market frame has no projection');
        },
      },
    ],
  };
  const collisions = findFrameCollisions(allFrames, config.mainFrame, mainFrameRings);
  if (collisions.length > 0) throw new Error(`Map frames collide:\n  ${collisions.join('\n  ')}`);

  // 2. Point markets: circles spaced evenly along the frame.
  const known = new Set(markets.map((m) => m.fips));
  config.pointMarkets.forEach((point, i) => {
    if (known.has(point.fips)) throw new Error(`Point market ${point.fips} is already a shapefile county`);
    const center: XY = [
      fasBox[0] + ((fasBox[2] - fasBox[0]) * (i + 0.5)) / config.pointMarkets.length,
      (fasBox[1] + fasBox[3]) / 2,
    ];
    markets.push({
      fips: point.fips,
      name: point.name,
      state: point.state,
      frame: config.pointMarketFrame.id,
      pointMarket: true,
      landSqMi: null,
      parts: circleParts(center, config.pointMarketFrame.radius),
      centroidXY: center,
      lonLat: [point.lon, point.lat],
    });
  });
  markets.sort((a, b) => (a.fips < b.fips ? -1 : a.fips > b.fips ? 1 : 0));
  const indexOf = new Map(markets.map((m, i) => [m.fips, i]));

  // 3. Topology, adjacency, neighbor lists.
  const topology = buildTopology(markets.map((m) => m.parts));
  const adjacent = adjacency(topology);
  const pairs = neighborPairs(markets.map((m) => m.lonLat), config.neighbors.maxMiles);
  const neighborCounts = markets.map(() => 0);
  for (const pair of pairs) {
    neighborCounts[pair.a] = (neighborCounts[pair.a] ?? 0) + 1;
    neighborCounts[pair.b] = (neighborCounts[pair.b] ?? 0) + 1;
  }
  const neighborsBin = encodeNeighbors(pairs);

  // 4. States.
  const stateInfo = new Map<string, { abbr: string; name: string; freelyAssociated: boolean }>();
  for (const county of counties) {
    if (!stateInfo.has(county.state)) stateInfo.set(county.state, { abbr: county.stateAbbr, name: county.stateName, freelyAssociated: false });
  }
  for (const state of config.freelyAssociatedStates) {
    if (stateInfo.has(state.fips)) throw new Error(`Freely associated state ${state.fips} collides with a shapefile state`);
    stateInfo.set(state.fips, { abbr: state.abbr, name: state.name, freelyAssociated: true });
  }
  const stateFips = [...stateInfo.keys()].sort();
  const stateIndex = new Map(stateFips.map((fips, i) => [fips, i]));
  const states: GeoStates = {
    schemaVersion: 1,
    states: stateFips.map((fips, idx) => {
      const info = stateInfo.get(fips);
      if (!info) throw new Error(`State ${fips} has no attributes`);
      return { idx, fips, ...info, counties: markets.flatMap((m, i) => (m.state === fips ? [i] : [])) };
    }),
  };
  for (const market of markets) {
    if (!stateIndex.has(market.state)) throw new Error(`Market ${market.fips}: state ${market.state} is not defined`);
  }

  // 5. CBSAs and CSAs from the delineation file.
  const unknownCounties = inputs.delineation.filter((row) => !indexOf.has(row.fips)).map((row) => row.fips);
  if (unknownCounties.length > 0) {
    throw new Error(`Delineation file lists counties missing from the shapefile: ${unknownCounties.join(', ')}`);
  }
  const csaCodes = [...new Set(inputs.delineation.flatMap((row) => (row.csaCode ? [row.csaCode] : [])))].sort();
  const csaIndex = new Map(csaCodes.map((code, i) => [code, i]));
  const cbsaCodes = [...new Set(inputs.delineation.map((row) => row.cbsaCode))].sort();
  const cbsaIndex = new Map(cbsaCodes.map((code, i) => [code, i]));
  const countyCbsa = new Map<number, number>();
  const msas: GeoMsas = {
    schemaVersion: 1,
    cbsas: cbsaCodes.map((code, idx) => {
      const rows = inputs.delineation.filter((row) => row.cbsaCode === code);
      const first = rows[0];
      if (!first) throw new Error(`CBSA ${code} has no rows`);
      const members = rows.map((row) => indexOf.get(row.fips) ?? -1).sort((a, b) => a - b);
      for (const member of members) {
        if (countyCbsa.has(member)) throw new Error(`County ${markets[member]?.fips} is in more than one CBSA`);
        countyCbsa.set(member, idx);
      }
      const divisionCodes = [...new Set(rows.flatMap((row) => (row.divisionCode ? [row.divisionCode] : [])))].sort();
      return {
        idx,
        code,
        title: first.cbsaTitle,
        type: first.type,
        csa: first.csaCode ? (csaIndex.get(first.csaCode) ?? null) : null,
        counties: members,
        centralCounties: rows
          .filter((row) => row.central)
          .map((row) => indexOf.get(row.fips) ?? -1)
          .sort((a, b) => a - b),
        divisions: divisionCodes.map((divisionCode) => {
          const divisionRows = rows.filter((row) => row.divisionCode === divisionCode);
          return {
            code: divisionCode,
            title: divisionRows[0]?.divisionTitle ?? divisionCode,
            counties: divisionRows.map((row) => indexOf.get(row.fips) ?? -1).sort((a, b) => a - b),
          };
        }),
      };
    }),
    csas: csaCodes.map((code, idx) => {
      const rows = inputs.delineation.filter((row) => row.csaCode === code);
      return {
        idx,
        code,
        title: rows[0]?.csaTitle ?? code,
        cbsas: [...new Set(rows.map((row) => cbsaIndex.get(row.cbsaCode) ?? -1))].sort((a, b) => a - b),
      };
    }),
  };

  // 6. County index.
  const geoCounties: GeoCounty[] = markets.map((market, idx) => ({
    idx,
    fips: market.fips,
    name: market.name,
    state: stateIndex.get(market.state) ?? -1,
    cbsa: countyCbsa.get(idx) ?? null,
    frame: market.frame,
    lon: round(market.lonLat[0], 4),
    lat: round(market.lonLat[1], 4),
    x: round(market.centroidXY[0], 2),
    y: round(market.centroidXY[1], 2),
    landSqMi: market.landSqMi === null ? null : round(market.landSqMi, 1),
    pointMarket: market.pointMarket,
    adjacent: adjacent[idx] ?? [],
  }));
  const geoIndex: GeoIndex = {
    schemaVersion: 1,
    canvas: config.canvas,
    frames: allFrames.frames.map((frame) => ({ id: frame.id, label: frame.label, box: [...frame.box] })),
    lods: config.lods.map((lod) => ({ id: lod.id, file: lod.file })),
    neighbors: { file: config.neighbors.file, radiusMiles: config.neighbors.maxMiles, pairs: pairs.length },
    counties: geoCounties,
  };

  // 7. Levels of detail, with size and coverage gates.
  const problems: string[] = [];
  const lods = config.lods.map((lod) => ({ id: lod.id, file: lod.file, topology: buildLod(topology, lod) }));
  const lodSummaries: LodSummary[] = lods.map((lod, i) => {
    const lodConfig = config.lods[i];
    if (!lodConfig) throw new Error('LOD config mismatch');
    const json = Buffer.from(JSON.stringify(lod.topology));
    const gzipBytes = gzipSync(json).length;
    const missing = lod.topology.objects.counties.geometries.filter((g) => g.type === null).length;
    if (missing > 0) problems.push(`LOD ${lod.id}: ${missing} counties lost their geometry`);
    if (gzipBytes > lodConfig.maxGzipBytes) {
      problems.push(`LOD ${lod.id}: ${gzipBytes} bytes gzipped exceeds the ${lodConfig.maxGzipBytes} budget`);
    }
    return {
      id: lod.id,
      file: lod.file,
      bytes: json.length,
      gzipBytes,
      maxGzipBytes: lodConfig.maxGzipBytes,
      arcs: lod.topology.arcs.length,
      collapsedCounties: countyAreas(lod.topology).filter((area) => area <= 0).length,
    };
  });
  if ((lodSummaries[0]?.collapsedCounties ?? 0) > 0) {
    problems.push(`LOD ${lodSummaries[0]?.id}: ${lodSummaries[0]?.collapsedCounties} counties collapsed to zero area`);
  }
  if (problems.length > 0) throw new Error(`Geography gates failed:\n  ${problems.join('\n  ')}`);

  const indexJson = Buffer.from(JSON.stringify(geoIndex));
  const summary: GeographySummary = {
    shapefileCounties: counties.length,
    pointMarkets: config.pointMarkets.length,
    droppedParts,
    states: states.states.length,
    cbsas: msas.cbsas.length,
    metros: msas.cbsas.filter((c) => c.type === 'metro').length,
    micros: msas.cbsas.filter((c) => c.type === 'micro').length,
    csas: msas.csas.length,
    countiesInCbsa: countyCbsa.size,
    borderPairs: adjacent.reduce((sum, list) => sum + list.length, 0) / 2,
    isolated: markets.flatMap((m, i) => ((adjacent[i]?.length ?? 0) === 0 ? [{ fips: m.fips, name: m.name }] : [])),
    neighborPairs: pairs.length,
    maxNeighbors: Math.max(...neighborCounts),
    neighborsBytes: neighborsBin.length,
    neighborsGzipBytes: gzipSync(neighborsBin).length,
    lods: lodSummaries,
    geoIndexBytes: indexJson.length,
    geoIndexGzipBytes: gzipSync(indexJson).length,
  };

  return {
    geoIndex: geoIndexSchema.parse(geoIndex),
    states: geoStatesSchema.parse(states),
    msas: geoMsasSchema.parse(msas),
    neighbors: neighborsBin,
    lods,
    layout: allFrames,
    summary,
  };
}

/** Read raw inputs, build, and write `geo/*` assets plus the validation report. */
export async function runGeographyStage(
  rawDir: string,
  processedDir: string,
  config: GeographyConfig,
): Promise<{ summary: GeographySummary; files: string[]; context: GeoContext }> {
  const [{ counties }, delineation] = await Promise.all([readCounties(rawDir), readDelineation(rawDir)]);
  const assets = buildGeography({ counties, delineation }, config);

  const geoDir = path.join(processedDir, 'geo');
  const reportDir = path.join(processedDir, 'reports');
  await mkdir(geoDir, { recursive: true });
  await mkdir(reportDir, { recursive: true });
  const outputs: [string, string | Uint8Array][] = [
    [path.join(geoDir, 'geo-index.json'), JSON.stringify(assets.geoIndex)],
    [path.join(geoDir, 'states.json'), JSON.stringify(assets.states)],
    [path.join(geoDir, 'msas.json'), JSON.stringify(assets.msas)],
    [path.join(geoDir, assets.geoIndex.neighbors.file), assets.neighbors],
    ...assets.lods.map((lod): [string, string | Uint8Array] => [path.join(geoDir, lod.file), JSON.stringify(lod.topology)]),
    [path.join(reportDir, 'geography.html'), renderGeographyReport(assets)],
  ];
  for (const [file, content] of outputs) await writeFile(file, content);
  return {
    summary: assets.summary,
    files: outputs.map(([file]) => file),
    context: buildGeoContext(counties, assets.layout, assets),
  };
}
