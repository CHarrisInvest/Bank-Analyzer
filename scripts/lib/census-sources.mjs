/**
 * The Census Bureau sources behind the deposit map, as committed to the repo.
 *
 * Both files are written by scripts/prep-census-sources.mjs from the official
 * downloads and only change when that script is re-run on a new release, so
 * the map's build scripts never need the network or the original files.
 */

import { readFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const dataDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'data', 'census');

/** County boundaries: unprojected TopoJSON from cb_2023_us_county_500k.zip. */
export const COUNTIES_PATH = join(dataDir, 'counties-2023.json');

/** County -> core based statistical area, from OMB's July 2023 delineation file (list1_2023.xlsx). */
export const CBSA_PATH = join(dataDir, 'cbsa-2023.json');

let counties;
let cbsa;

/**
 * County topology: objects.counties holds one geometry per county, id = five-
 * digit FIPS code, properties.name = the Census short name ("San Benito").
 */
export function loadCountyTopology() {
  counties ||= JSON.parse(readFileSync(COUNTIES_PATH, 'utf-8'));
  return counties;
}

/**
 * County FIPS -> [CBSA code, 'metro' | 'micro'] for every county in a core
 * based statistical area; counties outside one are absent. Also cbsaNames:
 * CBSA code -> official title.
 */
export function loadCbsaTable() {
  cbsa ||= JSON.parse(readFileSync(CBSA_PATH, 'utf-8'));
  return cbsa;
}
