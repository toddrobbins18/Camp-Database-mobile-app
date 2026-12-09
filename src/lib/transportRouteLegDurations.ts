import { haversineMiles } from './transportBoardUtils';

type LegDurationsResponse = {
  legDurationsSec?: number[];
  error?: string;
  warning?: string;
};

const ROAD_DISTANCE_FACTOR = 1.4;
const SHORT_LEG_MPH = 18;
const LONG_LEG_MPH = 14;
const LONG_LEG_ROAD_MILES = 3;

function isValidCoord(lat: number, lng: number) {
  return Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0);
}

function estimateDrivingLegMinutes(lat1: number, lng1: number, lat2: number, lng2: number): number {
  if (!isValidCoord(lat1, lng1) || !isValidCoord(lat2, lng2)) return 0;
  const miles = haversineMiles(lat1, lng1, lat2, lng2) * ROAD_DISTANCE_FACTOR;
  if (miles <= 0.001) return 0;
  const mph = miles >= LONG_LEG_ROAD_MILES ? LONG_LEG_MPH : SHORT_LEG_MPH;
  return (miles / mph) * 60;
}

export function routeStopCoordinateSignature(stops: { lat: number; lng: number }[]): string {
  return stops
    .filter((s) => isValidCoord(s.lat, s.lng))
    .map((s) => `${s.lat.toFixed(5)},${s.lng.toFixed(5)}`)
    .join('|');
}

export function legDurationsSecToMinutes(sec: number[]): number[] {
  return sec.map((s) => Math.max(0, s) / 60);
}

export function routeLegMinutesLookCollapsed(minutes: number[]): boolean {
  return minutes.length > 0 && minutes.every((m) => !Number.isFinite(m) || m < 1);
}

function haversineLegSeconds(coordinates: [number, number][]): number[] {
  const legs: number[] = [];
  for (let i = 1; i < coordinates.length; i++) {
    const [lng1, lat1] = coordinates[i - 1];
    const [lng2, lat2] = coordinates[i];
    legs.push(Math.round(estimateDrivingLegMinutes(lat1, lng1, lat2, lng2) * 60));
  }
  return legs;
}

/** Road seconds between stops. Falls back to a driving estimate in seconds, not minutes. */
export async function fetchRouteLegDurationsSec(
  invoke: (body: {
    action: 'legDurations';
    coordinates: [number, number][];
  }) => Promise<{ data: LegDurationsResponse | null; error: { message?: string } | null }>,
  coordinates: [number, number][],
): Promise<number[]> {
  if (coordinates.length < 2) return [];
  try {
    const { data, error } = await invoke({ action: 'legDurations', coordinates });
    if (error || data?.error) return haversineLegSeconds(coordinates);
    const legs = data?.legDurationsSec;
    if (!Array.isArray(legs) || legs.length !== coordinates.length - 1 || legs.every((s) => s === 0)) {
      return haversineLegSeconds(coordinates);
    }
    return legs;
  } catch {
    return haversineLegSeconds(coordinates);
  }
}
