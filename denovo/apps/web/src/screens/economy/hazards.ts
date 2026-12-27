/** The plain names of what may strike a county. */
const HAZARD_NAMES: Record<string, string> = {
  hurricane: 'Hurricane',
  coastalFlood: 'Coastal flooding',
  inlandFlood: 'Inland flooding',
  tornado: 'Tornado',
  hail: 'Hail',
  wildfire: 'Wildfire',
  earthquake: 'Earthquake',
  winterWeather: 'Winter weather',
};
export const hazardName = (id: string) => HAZARD_NAMES[id] ?? 'Another hazard';
