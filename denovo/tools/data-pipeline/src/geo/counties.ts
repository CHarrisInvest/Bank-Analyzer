import * as shapefile from 'shapefile';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { readZipEntry } from '../io/zip';
import type { PolygonRings, RawCounty } from './layout';

export interface ShapeCounty extends RawCounty {
  name: string;
  stateAbbr: string;
  stateName: string;
  /** Land area in square miles (Census ALAND). */
  landSqMi: number;
}

const SQ_METERS_PER_SQ_MILE = 2_589_988.110336;

async function readShapefileParts(rawDir: string): Promise<{ shp: Buffer; dbf: Buffer; source: string }> {
  const zip = path.join(rawDir, 'geo', 'cb_2023_us_county_500k.zip');
  try {
    return { shp: await readZipEntry(zip, /\.shp$/i), dbf: await readZipEntry(zip, /\.dbf$/i), source: zip };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  const folder = path.join(rawDir, 'geo', 'cb_2023_us_county_500k');
  return {
    shp: await readFile(path.join(folder, 'cb_2023_us_county_500k.shp')),
    dbf: await readFile(path.join(folder, 'cb_2023_us_county_500k.dbf')),
    source: folder,
  };
}

function text(properties: Record<string, unknown>, key: string, fips: string): string {
  const value = properties[key];
  if (typeof value !== 'string' || value === '') throw new Error(`County ${fips}: missing ${key} in shapefile`);
  return value;
}

/** Read the Census county boundary file (zip or unzipped folder), sorted by GEOID. */
export async function readCounties(rawDir: string): Promise<{ counties: ShapeCounty[]; source: string }> {
  const { shp, dbf, source } = await readShapefileParts(rawDir);
  const collection = await shapefile.read(shp, dbf, { encoding: 'utf-8' });
  const counties = collection.features.map((feature): ShapeCounty => {
    const properties = (feature.properties ?? {}) as Record<string, unknown>;
    const fips = String(properties['GEOID'] ?? '');
    if (!/^\d{5}$/.test(fips)) throw new Error(`Shapefile feature with bad GEOID: ${fips}`);
    const geometry = feature.geometry;
    let polygons: PolygonRings[];
    if (geometry.type === 'Polygon') polygons = [geometry.coordinates as unknown as PolygonRings];
    else if (geometry.type === 'MultiPolygon') polygons = geometry.coordinates as unknown as PolygonRings[];
    else throw new Error(`County ${fips}: unexpected geometry ${geometry.type}`);
    const land = properties['ALAND'];
    if (typeof land !== 'number') throw new Error(`County ${fips}: missing ALAND in shapefile`);
    return {
      fips,
      state: text(properties, 'STATEFP', fips),
      name: text(properties, 'NAMELSAD', fips),
      stateAbbr: text(properties, 'STUSPS', fips),
      stateName: text(properties, 'STATE_NAME', fips),
      landSqMi: land / SQ_METERS_PER_SQ_MILE,
      polygons,
    };
  });
  counties.sort((a, b) => (a.fips < b.fips ? -1 : a.fips > b.fips ? 1 : 0));
  for (let i = 1; i < counties.length; i += 1) {
    if (counties[i]?.fips === counties[i - 1]?.fips) throw new Error(`Duplicate county ${counties[i]?.fips} in shapefile`);
  }
  return { counties, source };
}
