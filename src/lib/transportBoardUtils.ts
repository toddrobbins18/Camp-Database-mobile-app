import type { TransportRouteStop } from './transportRoster';
import {
  BUS_COUNSELOR_STOP_LABEL,
  STAFF_PASSENGER_STOP_LABEL,
  isCounselorPickupStop,
  isStaffPassengerStop,
  staffPassengerStopTitle,
} from './transportCounselorPickup';
import { NORTH_SHORE_CAMP_LOCATION } from '../constants/camps';

export const ROUTE_COLORS = [
  '#3eb8a0', '#4a9eff', '#f59e0b', '#ef4444', '#a855f7',
  '#ec4899', '#22c55e', '#eab308', '#06b6d4', '#f97316',
  '#8b5cf6', '#14b8a6', '#6366f1', '#84cc16', '#d946ef',
  '#0ea5e9', '#dc2626', '#facc15', '#10b981', '#f43f5e',
  '#7c3aed', '#0891b2', '#65a30d', '#ea580c', '#be123c',
  '#2563eb', '#16a34a', '#ca8a04', '#9333ea', '#0d9488',
  '#db2777', '#4f46e5', '#059669', '#b45309', '#9f1239',
  '#1d4ed8', '#15803d', '#a16207', '#7e22ce', '#0f766e',
  '#be185d', '#4338ca', '#047857', '#92400e', '#881337',
  '#1e40af', '#166534', '#854d0e', '#6b21a8', '#134e4a',
];

/** Default camp pin (North Shore). Use `getCampLocation(slug)` for the active camp. */
export const CAMP_LOCATION = NORTH_SHORE_CAMP_LOCATION;

export type TransportRouteMeta = {
  id: number;
  name: string;
  bus: string;
  departure: string;
  status: string;
  color: string;
  capacity: number;
  counselorPickup?: import('./transportCounselorPickup').BusCounselorPickup | null;
};

export type TransportDisplayRoute = TransportRouteMeta & {
  stops: TransportRouteStop[];
  campers: number;
  direction: string;
};

export const haversineMiles = (lat1: number, lng1: number, lat2: number, lng2: number): number => {
  const R = 3958.8;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

const ROAD_DISTANCE_FACTOR = 1.4;
const SHORT_LEG_MPH = 18;
const LONG_LEG_MPH = 14;
const LONG_LEG_ROAD_MILES = 3;

const isValidCoord = (lat: number, lng: number) =>
  Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0);

const drivingLegMinutes = (lat1: number, lng1: number, lat2: number, lng2: number): number => {
  if (!isValidCoord(lat1, lng1) || !isValidCoord(lat2, lng2)) return 0;
  const miles = haversineMiles(lat1, lng1, lat2, lng2) * ROAD_DISTANCE_FACTOR;
  if (miles <= 0.001) return 0;
  const mph = miles >= LONG_LEG_ROAD_MILES ? LONG_LEG_MPH : SHORT_LEG_MPH;
  return (miles / mph) * 60;
};

/** Parse route departure (e.g. "7:00 AM") to minutes since midnight. */
export function parseDepartureToMinutes(departure: string | null | undefined): number | null {
  if (!departure) return null;
  const t = departure.trim();
  if (!t || t.toUpperCase() === 'TBD') return null;

  const ampmMatch = t.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (ampmMatch) {
    let hour = parseInt(ampmMatch[1], 10);
    const min = parseInt(ampmMatch[2], 10);
    const ampm = ampmMatch[3].toUpperCase();
    if (ampm === 'PM' && hour !== 12) hour += 12;
    if (ampm === 'AM' && hour === 12) hour = 0;
    return hour * 60 + min;
  }

  const h24Match = t.match(/^(\d{1,2}):(\d{2})$/);
  if (h24Match) {
    const hour = parseInt(h24Match[1], 10);
    const min = parseInt(h24Match[2], 10);
    if (hour >= 0 && hour < 24 && min >= 0 && min < 60) {
      return hour * 60 + min;
    }
  }

  return null;
}

/** Format minutes since midnight as a pickup clock time (e.g. "8:02 AM"). */
export function formatMinutesAsPickupTime(totalMinutes: number): string {
  const normalized = ((totalMinutes % (24 * 60)) + 24 * 60) % (24 * 60);
  const hour24 = Math.floor(normalized / 60);
  const min = normalized % 60;
  const ampm = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 || 12;
  return `${hour12}:${String(min).padStart(2, '0')} ${ampm}`;
}

const isCampStopAddress = (address: string, campAddress: string = CAMP_LOCATION.address) =>
  address === campAddress;

const assignDrivingTimes = (
  stops: TransportRouteStop[],
  departureTime?: string | null,
  dwellMinutesPerStop = 0,
  campAddress: string = CAMP_LOCATION.address,
  legMinutes?: number[],
): TransportRouteStop[] => {
  if (stops.length === 0) return stops;
  const startMinutes = parseDepartureToMinutes(departureTime);
  const useClock = startMinutes != null;
  let cumulativeMin = 0;

  const useRoadLegs =
    !!legMinutes &&
    legMinutes.length === stops.length - 1 &&
    legMinutes.some((minutes) => Number.isFinite(minutes) && minutes >= 1);
  let lastValid = stops[0];
  return stops.map((stop, i) => {
    if (i > 0) {
      const prev = lastValid ?? stops[i - 1];
      const road = useRoadLegs ? legMinutes![i - 1] ?? 0 : drivingLegMinutes(prev.lat, prev.lng, stop.lat, stop.lng);
      cumulativeMin += road;
      const dwellFrom = stops[i - 1];
      if (
        dwellMinutesPerStop > 0 &&
        dwellFrom &&
        !isCampStopAddress(dwellFrom.address, campAddress) &&
        !isCounselorPickupStop(dwellFrom)
      ) {
        cumulativeMin += dwellMinutesPerStop;
      }
      if (isValidCoord(stop.lat, stop.lng)) lastValid = stop;
    }
    if (i === 0) {
      return {
        ...stop,
        pickupTime: useClock && startMinutes != null ? formatMinutesAsPickupTime(startMinutes) : 'Start',
      };
    }
    const displayMinutes = useClock && startMinutes != null
      ? Math.ceil(startMinutes + cumulativeMin)
      : Math.ceil(cumulativeMin);
    return {
      ...stop,
      pickupTime: useClock
        ? formatMinutesAsPickupTime(displayMinutes)
        : `+${displayMinutes} min`,
    };
  });
};

export type BuildRouteStopsOptions = {
  dwellMinutesPerStop?: number;
  campLocation?: typeof CAMP_LOCATION;
  legMinutes?: number[];
};

export const buildAMStops = (
  stops: TransportRouteStop[],
  departureTime?: string | null,
  options?: BuildRouteStopsOptions,
): TransportRouteStop[] => {
  const camp = options?.campLocation ?? CAMP_LOCATION;
  return assignDrivingTimes(
    [...stops, { ...camp, pickupTime: '', passengers: 0 }],
    departureTime,
    options?.dwellMinutesPerStop ?? 0,
    camp.address,
    options?.legMinutes,
  );
};

export const buildPMStops = (
  stops: TransportRouteStop[],
  departureTime?: string | null,
  options?: BuildRouteStopsOptions,
): TransportRouteStop[] => {
  const camp = options?.campLocation ?? CAMP_LOCATION;
  return assignDrivingTimes(
    [{ ...camp, pickupTime: '', passengers: 0 }, ...stops],
    departureTime,
    options?.dwellMinutesPerStop ?? 0,
    camp.address,
    options?.legMinutes,
  );
};

export const displayStopToCoreIndex = (displayIdx: number, isAM: boolean): number =>
  isAM ? displayIdx : displayIdx - 1;

export const routeMiles = (
  stops: TransportRouteStop[],
  camp: { lat: number; lng: number } = CAMP_LOCATION,
): number => {
  if (stops.length === 0) return 0;
  const seq = [...stops, { lat: camp.lat, lng: camp.lng } as TransportRouteStop];
  let total = 0;
  let prev = seq[0];
  for (let i = 1; i < seq.length; i++) {
    total += haversineMiles(prev.lat, prev.lng, seq[i].lat, seq[i].lng) * 1.4;
    prev = seq[i];
  }
  return total;
};

export const nearestNeighborOrder = (
  stops: TransportRouteStop[],
  camp: { lat: number; lng: number } = CAMP_LOCATION,
): TransportRouteStop[] => {
  if (stops.length <= 1) return [...stops];
  const remaining = [...stops];
  const ordered: TransportRouteStop[] = [];
  let curLat = camp.lat;
  let curLng = camp.lng;
  while (remaining.length) {
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const d = haversineMiles(curLat, curLng, remaining[i].lat, remaining[i].lng);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    const next = remaining.splice(bestIdx, 1)[0];
    ordered.push(next);
    curLat = next.lat;
    curLng = next.lng;
  }
  return ordered.reverse();
};

export const countBoardStops = (stops: Record<number, TransportRouteStop[]>) =>
  Object.values(stops).reduce((sum, arr) => sum + (arr?.length || 0), 0);

export const normAddr = (a: string) =>
  a.toLowerCase().replace(/[.,#]/g, ' ').replace(/\s+/g, ' ').trim();

const STREET_SUFFIX_MAP: Record<string, string> = {
  st: 'street', str: 'street', street: 'street',
  rd: 'road', road: 'road',
  ln: 'lane', lane: 'lane',
  ave: 'avenue', av: 'avenue', avenue: 'avenue',
  blvd: 'boulevard', boulevard: 'boulevard',
  dr: 'drive', drive: 'drive',
  ct: 'court', court: 'court',
  pl: 'place', place: 'place',
  pkwy: 'parkway', parkway: 'parkway',
  hwy: 'highway', highway: 'highway',
  ter: 'terrace', terr: 'terrace', terrace: 'terrace',
  cir: 'circle', circle: 'circle',
  trl: 'trail', trail: 'trail',
  way: 'way',
  sq: 'square', square: 'square',
  hl: 'hill', hill: 'hill',
  hts: 'heights', heights: 'heights',
  pt: 'point', point: 'point',
  cv: 'cove', cove: 'cove',
  xing: 'crossing', crossing: 'crossing',
  n: 'north', s: 'south', e: 'east', w: 'west',
  north: 'north', south: 'south', east: 'east', west: 'west',
  ne: 'northeast', nw: 'northwest', se: 'southeast', sw: 'southwest',
};

/** Normalize address tokens so abbreviations match full words (Ln↔Lane, etc.). */
export const normalizeAddress = (raw: string): string =>
  raw
    .toLowerCase()
    .replace(/[.,#]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .map((tok) => STREET_SUFFIX_MAP[tok] ?? tok)
    .join(' ');

export const isCampStop = (stop: TransportRouteStop, campAddress: string = CAMP_LOCATION.address) =>
  normAddr(stop.address) === normAddr(campAddress);

/** Stop label for route lists: 1, 2, 3… or C for camp. */
export function shortStopStreet(address: string): string {
  const first = address.split(',')[0]?.trim();
  return first || address.trim() || '—';
}

export type RouteStopListLines = {
  title: string;
  subtitle: string | null;
  isOpenStop: boolean;
  camperNames: string[];
};

export const BLANK_OPEN_STOP_SUBTITLE = 'Open stop · no campers assigned';

export function isBlankOpenRouteStop(lines: RouteStopListLines): boolean {
  return lines.isOpenStop && lines.camperNames.length === 0 && lines.subtitle === BLANK_OPEN_STOP_SUBTITLE;
}

export function countBlankOpenStopsOnRoute(
  stops: { name: string; address: string; camperNames?: string[]; stopRole?: string | null }[],
  campAddress: string = CAMP_LOCATION.address,
): number {
  let count = 0;
  for (const stop of stops) {
    if (isCounselorPickupStop(stop)) continue;
    const isCamp = isCampStop(stop as TransportRouteStop, campAddress);
    const lines = routeStopListLines(stop, { isCamp });
    if (isBlankOpenRouteStop(lines)) count += 1;
  }
  return count;
}

const normAddrForPending = (address: string) =>
  address.toLowerCase().replace(/[.,#]/g, ' ').replace(/\s+/g, ' ').trim();

export function buildPendingNamesByAddress(
  unplotted: { name: string; address: string }[],
): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const camper of unplotted) {
    const key = normAddrForPending(camper.address);
    if (!key) continue;
    const list = map.get(key) ?? [];
    list.push(camper.name);
    map.set(key, list);
  }
  return map;
}

export function filterRouteStopsForMapDisplay<T extends TransportRouteStop>(
  stops: T[],
  options: {
    campAddress: string;
    showBlankOpenStops: boolean;
    pendingNamesByAddress?: Map<string, string[]>;
  },
): T[] {
  if (options.showBlankOpenStops) return stops;
  return stops.filter((stop) => {
    if (normAddr(stop.address) === normAddr(options.campAddress) || isCounselorPickupStop(stop)) return true;
    const pending =
      options.pendingNamesByAddress?.get(normAddrForPending(stop.address)) ?? [];
    const lines = routeStopListLines(stop, { isCamp: false, pendingNames: pending });
    return !isBlankOpenRouteStop(lines);
  });
}

export function filterRoutesForMapDisplay<R extends { stops: TransportRouteStop[] }>(
  routes: R[],
  options: {
    campAddress: string;
    showBlankOpenStops: boolean;
    pendingNamesByAddress?: Map<string, string[]>;
  },
): R[] {
  return routes.map((route) => ({
    ...route,
    stops: filterRouteStopsForMapDisplay(route.stops, options),
  }));
}

export function routeStopListLines(
  stop: { name: string; address: string; passengers?: number; camperNames?: string[]; stopRole?: string | null },
  options: { isCamp: boolean; pendingNames?: string[] },
): RouteStopListLines {
  if (options.isCamp) {
    return { title: stop.name, subtitle: null, isOpenStop: false, camperNames: [] };
  }
  if (isCounselorPickupStop(stop)) {
    const street = shortStopStreet(stop.address);
    return {
      title: stop.name?.trim() || 'Bus counselor',
      subtitle: street ? `${street} · counselor pickup` : 'Counselor pickup',
      isOpenStop: false,
      camperNames: [],
    };
  }
  if (isStaffPassengerStop(stop)) {
    const street = shortStopStreet(stop.address);
    return {
      title: staffPassengerStopTitle(stop),
      subtitle: street ? `${street} · staff passenger` : 'Staff passenger',
      isOpenStop: false,
      camperNames: [],
    };
  }

  const street = shortStopStreet(stop.address);
  const storedNames = (stop.camperNames ?? []).map((n) => n.trim()).filter(Boolean);
  const fallbackName = stop.name?.trim() ?? '';
  const fallbackIsStreet =
    !fallbackName || fallbackName === street || fallbackName === stop.address.trim();
  const names =
    storedNames.length > 0
      ? storedNames
      : !fallbackIsStreet && fallbackName.includes(' ')
        ? [fallbackName]
        : [];
  const pending = (options.pendingNames ?? []).filter(Boolean);

  if (pending.length > 0) {
    return {
      title: pending.join(', '),
      subtitle: `${street} · not on route yet`,
      isOpenStop: true,
      camperNames: pending,
    };
  }

  if (names.length > 0) {
    return {
      title: names.join(', '),
      subtitle: street,
      isOpenStop: false,
      camperNames: names,
    };
  }

  return {
    title: street,
    subtitle: BLANK_OPEN_STOP_SUBTITLE,
    isOpenStop: true,
    camperNames: [],
  };
}

export function getRouteStopLabel(
  stops: Pick<TransportRouteStop, 'address' | 'stopRole'>[],
  index: number,
  campAddress: string = CAMP_LOCATION.address,
): string {
  const stop = stops[index];
  if (normAddr(stop.address) === normAddr(campAddress)) return 'C';
  if (isCounselorPickupStop(stop)) return BUS_COUNSELOR_STOP_LABEL;
  if (isStaffPassengerStop(stop)) return STAFF_PASSENGER_STOP_LABEL;
  let num = 0;
  for (let j = 0; j <= index; j++) {
    if (
      normAddr(stops[j].address) === normAddr(campAddress)
      || isCounselorPickupStop(stops[j])
      || isStaffPassengerStop(stops[j])
    ) continue;
    num++;
  }
  return String(num);
}
