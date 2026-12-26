import type { SupabaseClient } from "@supabase/supabase-js";
import { resolvePersonAge } from "./birthdayDate";
import {
  getBundledMappointRoutesCsv2026,
  parseMappointRoutesCsv,
  resolveBundledGeocodeResult,
  snapToBundledGeocode,
  mappointRoutesSummary,
  type ParsedMappointRoute,
} from './mappointTransportImport';
import {
  buildAddressHintsFromPriors,
  loadCamperRoutingPriors,
  loadRouteReferenceImport,
} from './routeReferenceWarehouse';
import type { CamperBusRunSchedules } from './transportCamperBusRun';
import {
  filterUnplottedExcludingParentTransport,
  stripParentTransportFromCoreStops,
  type ParentTransportCamper,
} from './transportParentTransport';
import { CAMP_LOCATION } from './transportBoardUtils';
import { getCampLocation, usesNorthShoreMappoint } from '../constants/camps';
import { fetchCompanySlug, isSandboxTransportSlug } from './nestSandboxTransport';
import { riderNamesFromStop } from './transportRouteStops';
import {
  isMalformedTransportGeocodeAddress,
  sanitizeTransportGeocodeAddress,
} from './transportAddressNormalize';
import type { TransportBoardSettings } from './transportBoardSettings';
import { isCounselorPickupStop, isStaffPassengerStop, type BusCounselorPickup } from './transportCounselorPickup';

export {
  getBundledMappointRoutesCsv2026,
  parseMappointRoutesCsv,
  resolveBundledGeocodeResult,
  mappointRoutesSummary,
};
export type { ParsedMappointRoute };

export type TransportEnrolledCamper = {
  id: string;
  name: string;
  age: number | null;
  session: string | null;
  grade: string | null;
  groupName: string | null;
  homeAddress: string | null;
};

export type TransportUnplottedCamper = {
  id: number;
  name: string;
  address: string;
  lat: number;
  lng: number;
  age: number;
  session: string;
};

export type TransportRouteStop = {
  name: string;
  address: string;
  lat: number;
  lng: number;
  pickupTime: string;
  passengers: number;
  camperNames?: string[];
  /** Counselor pickup, or a staff passenger riding the bus (guest). */
  stopRole?: 'counselor' | 'guest';
};

export type TransportRouteMeta = {
  id: number;
  name: string;
  bus: string;
  departure: string;
  status: string;
  color: string;
  capacity: number;
  /** Bus counselor home — routed, not counted as a camper. */
  counselorPickup?: BusCounselorPickup | null;
};

export type TransportRoutesSource = "mappoint2026" | "manual";

export type TransportBoardPayload = {
  coreStops: Record<number, TransportRouteStop[]>;
  routeMeta: TransportRouteMeta[];
  unplottedCampers: TransportUnplottedCamper[];
  parentTransportCampers?: ParentTransportCamper[];
  camperBusRunSchedules?: CamperBusRunSchedules;
  settings?: TransportBoardSettings;
  /** True after explicit MapPoint apply or manual routing for this season. */
  routesConfigured?: boolean;
  routesSeason?: string;
  routesSource?: TransportRoutesSource;
  routesDraftMode?: boolean;
  routesConfirmed?: boolean;
};

const normName = (name: string) => name.trim().toLowerCase();
const normAddressCompareKey = (address: string) =>
  address.trim().toLowerCase().replace(/\s+/g, ' ');

export const countTransportBoardStops = (stops: Record<number, TransportRouteStop[]>) =>
  Object.values(stops).reduce((sum, arr) => sum + (arr?.length || 0), 0);

/** Drop auto-created empty route shells (e.g. legacy 38-bus placeholder boards). */
export function stripEmptyRouteShell(payload: TransportBoardPayload): TransportBoardPayload {
  if (countTransportBoardStops(payload.coreStops) > 0) return payload;
  if (payload.routeMeta.length === 0) return payload;
  return { ...payload, coreStops: {}, routeMeta: [] };
}

/** Ensure unplotted campers match enrolled roster for the active season. */
export async function normalizeTransportBoardForSeason(
  supabase: SupabaseClient,
  companyId: string,
  season: string,
  payload: TransportBoardPayload,
): Promise<TransportBoardPayload> {
  let board: TransportBoardPayload = { ...payload };
  const slug = await fetchCompanySlug(supabase, companyId);

  // North Shore MapPoint templates must never stay on another camp's board.
  if (!usesNorthShoreMappoint(slug) && board.routesSource === 'mappoint2026') {
    board = {
      ...board,
      coreStops: {},
      routeMeta: [],
      routesConfigured: undefined,
      routesSeason: undefined,
      routesSource: undefined,
    };
  }

  // 2027+ default: no routes until explicitly configured (MapPoint apply or manual routing).
  const routesAllowed =
    season === "2026"
    || (board.routesConfigured === true && board.routesSeason === season);

  if (!routesAllowed) {
    board = {
      ...board,
      coreStops: {},
      routeMeta: [],
      unplottedCampers: board.unplottedCampers ?? [],
      routesConfigured: undefined,
      routesSeason: undefined,
      routesSource: undefined,
    };
  }

  board = stripEmptyRouteShell(board);

  const enrolled = await loadEnrolledCampersForTransport(supabase, companyId, season);
  const useBundledMappoint = usesNorthShoreMappoint(slug);
  const hints = await loadHistoricalAddressHints(supabase, companyId, '2026');
  const parentTransportCampers = board.parentTransportCampers ?? [];
  const enrolledNames = new Set(enrolled.map((c) => normName(c.name)));
  const prunedStops = stripParentTransportFromCoreStops(
    pruneEmptyPassengerStops(
      pruneCoreStopsToSeasonRoster(board.coreStops, enrolledNames),
      getCampLocation(slug).address,
    ),
    parentTransportCampers,
  );

  const unplottedCampers = filterUnplottedExcludingParentTransport(
    buildUnplottedFromEnrollment({
      enrolled,
      coreStops: prunedStops,
      existingUnplotted: board.unplottedCampers,
      addressHints: hints,
      useBundledMappoint,
    }),
    parentTransportCampers,
  );

  const rewritten = sanitizeTransportBoardPins({
    coreStops: prunedStops,
    unplottedCampers,
    useBundledMappoint,
  });

  const repinned = repinTransportBoardCoordinates({
    coreStops: rewritten.coreStops,
    unplottedCampers: rewritten.unplottedCampers,
    useBundledMappoint,
  });

  return {
    ...board,
    coreStops: repinned.coreStops,
    parentTransportCampers,
    unplottedCampers: repinned.unplottedCampers,
  };
}

/** True when season normalize changed stored stops or unplotted (ghost riders removed). */
export function transportBoardSeasonSyncChanged(
  before: TransportBoardPayload,
  after: TransportBoardPayload,
): boolean {
  if (JSON.stringify(before.coreStops) !== JSON.stringify(after.coreStops)) return true;
  const unplottedKey = (p: TransportBoardPayload) =>
    p.unplottedCampers
      .map((c) =>
        [
          c.name.trim().toLowerCase(),
          (c.address || '').trim().toLowerCase(),
          Number(c.lat).toFixed(5),
          Number(c.lng).toFixed(5),
        ].join('\t'),
      )
      .sort()
      .join('\0');
  return unplottedKey(before) !== unplottedKey(after);
}

/** Remove leftover empty stops after some campers are assigned. Keep a fresh template intact. */
export function pruneEmptyPassengerStops(
  coreStops: Record<number, TransportRouteStop[]>,
  campAddress: string = CAMP_LOCATION.address,
): Record<number, TransportRouteStop[]> {
  const hasAssignedRiders = Object.values(coreStops).some((stops) =>
    (stops ?? []).some((stop) => riderNamesFromStop(stop).length > 0),
  );
  if (!hasAssignedRiders) return coreStops;

  const normCamp = campAddress.trim().toLowerCase();
  const out: Record<number, TransportRouteStop[]> = {};
  for (const [routeId, stops] of Object.entries(coreStops)) {
    out[Number(routeId)] = (stops ?? []).filter((stop) => {
      if (stop.address.trim().toLowerCase() === normCamp) return true;
      if (isCounselorPickupStop(stop) || isStaffPassengerStop(stop)) return true;
      return riderNamesFromStop(stop).length > 0;
    });
  }
  return out;
}

/** Strip prior-season / MapPoint ghost riders; keep open stops (no names). */
export function pruneCoreStopsToSeasonRoster(
  coreStops: Record<number, TransportRouteStop[]>,
  enrolledNames: Set<string>,
): Record<number, TransportRouteStop[]> {
  const out: Record<number, TransportRouteStop[]> = {};
  for (const [routeId, stops] of Object.entries(coreStops)) {
    out[Number(routeId)] = (stops ?? []).map((stop) => {
      if (isCounselorPickupStop(stop) || isStaffPassengerStop(stop)) return stop;
      const riders = riderNamesFromStop(stop).filter((name) => enrolledNames.has(normName(name)));
      if (riders.length === 0) {
        return {
          ...stop,
          camperNames: [],
          passengers: 0,
          name: stop.address.split(',')[0]?.trim() || stop.name,
        };
      }
      if (riders.length === 1) {
        return {
          ...stop,
          camperNames: riders,
          passengers: 1,
          name: riders[0],
        };
      }
      return {
        ...stop,
        camperNames: riders,
        passengers: riders.length,
        name: `${riders[0]} +${riders.length - 1}`,
      };
    });
  }
  return out;
}

/** Strip unconfigured routes before persisting (2027+ safety). */
export function prepareBoardForPersist(
  payload: TransportBoardPayload,
  season: string,
): TransportBoardPayload {
  const hasStops = countTransportBoardStops(payload.coreStops) > 0 && payload.routeMeta.length > 0;
  const hasConfiguredRoutes = payload.routesConfigured === true && payload.routeMeta.length > 0;
  const hasRoutes = hasStops || hasConfiguredRoutes;

  if (!hasRoutes) {
    return {
      ...payload,
      routesConfigured: undefined,
      routesSeason: undefined,
      routesSource: undefined,
    };
  }

  if (season !== "2026" && !payload.routesConfigured) {
    return {
      ...payload,
      coreStops: {},
      routeMeta: [],
      routesConfigured: undefined,
      routesSeason: undefined,
      routesSource: undefined,
    };
  }

  return {
    ...payload,
    routesSeason: payload.routesConfigured ? season : payload.routesSeason,
  };
}

/** @deprecated Use prepareBoardForPersist */
export const markBoardRoutesForSeason = prepareBoardForPersist;

export function stableUnplottedId(seed: string, fallback: number): number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) {
    h = (h << 5) - h + seed.charCodeAt(i);
    h |= 0;
  }
  const n = Math.abs(h);
  return n > 0 ? n : fallback;
}

export async function loadEnrolledCampersForTransport(
  supabase: SupabaseClient,
  companyId: string,
  season: string,
): Promise<TransportEnrolledCamper[]> {
  const { data, error } = await supabase
    .from("children")
    .select("id, name, age, date_of_birth, session, grade, group_name, home_address")
    .eq("company_id", companyId)
    .eq("season", season)
    .neq("status", "inactive")
    .order("name");

  if (error) {
    console.error("[Transport] Load enrolled campers failed:", error.message);
    return [];
  }

  return (data ?? []).map((row) => ({
    id: row.id as string,
    name: (row.name as string)?.trim() ?? "",
    age: resolvePersonAge(row.date_of_birth, row.age),
    session: row.session as string | null,
    grade: row.grade as string | null,
    groupName: row.group_name as string | null,
    homeAddress: (row.home_address as string | null)?.trim() || null,
  })).filter((c) => c.name);
}

function rewriteBoardPoint<T extends { address?: string; lat: number; lng: number }>(
  point: T,
  useBundledMappoint: boolean,
): { point: T; rewritten: boolean } {
  const raw = point.address?.trim() || '';
  if (!raw) return { point, rewritten: false };
  const address = sanitizeTransportGeocodeAddress(raw) || raw;
  const malformed = isMalformedTransportGeocodeAddress(raw);
  const addressChanged = normAddressCompareKey(address) !== normAddressCompareKey(raw);
  if (!addressChanged && !malformed) {
    return address === point.address ? { point, rewritten: false } : { point: { ...point, address }, rewritten: false };
  }
  const bundled = useBundledMappoint ? resolveBundledGeocodeResult(address) : null;
  return {
    point: {
      ...point,
      address,
      lat: bundled?.lat ?? (malformed ? 0 : point.lat),
      lng: bundled?.lng ?? (malformed ? 0 : point.lng),
    },
    rewritten: true,
  };
}

export function sanitizeTransportBoardPins(options: {
  coreStops: Record<number, TransportRouteStop[]>;
  unplottedCampers: TransportUnplottedCamper[];
  useBundledMappoint?: boolean;
}): {
  coreStops: Record<number, TransportRouteStop[]>;
  unplottedCampers: TransportUnplottedCamper[];
  rewrittenCount: number;
} {
  const useBundledMappoint = options.useBundledMappoint !== false;
  let rewrittenCount = 0;
  const coreStops: Record<number, TransportRouteStop[]> = {};
  for (const [routeId, stops] of Object.entries(options.coreStops)) {
    coreStops[Number(routeId)] = (stops ?? []).map((stop) => {
      const next = rewriteBoardPoint(stop, useBundledMappoint);
      if (next.rewritten) rewrittenCount += 1;
      return next.point;
    });
  }
  const unplottedCampers = options.unplottedCampers.map((camper) => {
    const next = rewriteBoardPoint(camper, useBundledMappoint);
    if (next.rewritten) rewrittenCount += 1;
    return next.point;
  });
  return { coreStops, unplottedCampers, rewrittenCount };
}

/** Re-pin every stop/unplotted camper from its street address (MapPoint first). */
export function repinTransportBoardCoordinates(options: {
  coreStops: Record<number, TransportRouteStop[]>;
  unplottedCampers: TransportUnplottedCamper[];
  useBundledMappoint?: boolean;
}): {
  coreStops: Record<number, TransportRouteStop[]>;
  unplottedCampers: TransportUnplottedCamper[];
  movedCount: number;
} {
  const useBundledMappoint = options.useBundledMappoint !== false;
  let movedCount = 0;
  const coreStops: Record<number, TransportRouteStop[]> = {};
  for (const [routeId, stops] of Object.entries(options.coreStops)) {
    coreStops[Number(routeId)] = (stops ?? []).map((stop) => {
      if (!useBundledMappoint || isStaffPassengerStop(stop) || isCounselorPickupStop(stop)) return stop;
      const snapped = snapToBundledGeocode(stop.address || '', stop.lat, stop.lng);
      if (snapped.lat === stop.lat && snapped.lng === stop.lng) return stop;
      movedCount += 1;
      return { ...stop, lat: snapped.lat, lng: snapped.lng };
    });
  }
  const unplottedCampers = options.unplottedCampers.map((camper) => {
    if (!useBundledMappoint) return camper;
    const snapped = snapToBundledGeocode(camper.address || '', camper.lat, camper.lng);
    if (snapped.lat === camper.lat && snapped.lng === camper.lng) return camper;
    movedCount += 1;
    return { ...camper, lat: snapped.lat, lng: snapped.lng };
  });
  return { coreStops, unplottedCampers, movedCount };
}

/** Names currently assigned to any route stop. */
export function camperNamesOnBoard(coreStops: Record<number, TransportRouteStop[]>): Set<string> {
  const names = new Set<string>();
  for (const stops of Object.values(coreStops)) {
    for (const stop of stops ?? []) {
      if (isCounselorPickupStop(stop) || isStaffPassengerStop(stop)) continue;
      for (const n of stop.camperNames?.length ? stop.camperNames : [stop.name]) {
        if (n.trim()) names.add(normName(n));
      }
    }
  }
  return names;
}

/** Load camper→address hints from warehouse (falls back to bundled 2026 CSV). */
export async function loadHistoricalAddressHints(
  supabase: SupabaseClient,
  companyId: string,
  referenceSeason = "2026",
): Promise<Map<string, { address: string; lat: number; lng: number }>> {
  const slug = await fetchCompanySlug(supabase, companyId);
  const importRecord = await loadRouteReferenceImport(supabase, companyId, referenceSeason);
  if (!importRecord) {
    return usesNorthShoreMappoint(slug) && !isSandboxTransportSlug(slug)
      ? buildMappoint2026AddressHints()
      : new Map();
  }

  const priors = await loadCamperRoutingPriors(supabase, companyId, {
    referenceSeason,
    direction: "AM",
  });
  if (!priors.length) {
    return usesNorthShoreMappoint(slug) && !isSandboxTransportSlug(slug)
      ? buildMappoint2026AddressHints()
      : new Map();
  }

  const withBus = buildAddressHintsFromPriors(priors);
  const hints = new Map<string, { address: string; lat: number; lng: number }>();
  for (const [key, value] of withBus) {
    hints.set(key, { address: value.address, lat: value.lat, lng: value.lng });
  }
  if (usesNorthShoreMappoint(slug) && !isSandboxTransportSlug(slug)) {
    const bundled = await buildMappoint2026AddressHints();
    for (const [key, value] of bundled) hints.set(key, value);
    for (const [key, existing] of hints) {
      const pin = resolveBundledGeocodeResult(existing.address);
      if (!pin) continue;
      hints.set(key, { ...existing, lat: pin.lat, lng: pin.lng });
    }
  }
  return hints;
}

/** Build address hints from 2026 MapPoint CSV (historical learning — bundled fallback). */
export async function buildMappoint2026AddressHints(): Promise<Map<string, { address: string; lat: number; lng: number }>> {
  const csv = await getBundledMappointRoutesCsv2026();
  const routes = parseMappointRoutesCsv(csv, { direction: "AM" });
  const hints = new Map<string, { address: string; lat: number; lng: number }>();

  for (const route of routes) {
    for (const stop of route.stops) {
      const geo = resolveBundledGeocodeResult(stop.address);
      if (!geo) continue;
      for (const camperName of stop.camperNames) {
        const key = normName(camperName);
        if (!key || hints.has(key)) continue;
        hints.set(key, { address: stop.address, lat: geo.lat, lng: geo.lng });
      }
    }
  }

  return hints;
}

export function buildUnplottedFromEnrollment(options: {
  enrolled: TransportEnrolledCamper[];
  coreStops: Record<number, TransportRouteStop[]>;
  existingUnplotted?: TransportUnplottedCamper[];
  addressHints?: Map<string, { address: string; lat: number; lng: number }>;
  useBundledMappoint?: boolean;
}): TransportUnplottedCamper[] {
  const { enrolled, coreStops, existingUnplotted = [], addressHints } = options;
  const useBundledMappoint = options.useBundledMappoint !== false;
  const onBoard = camperNamesOnBoard(coreStops);
  const existingByName = new Map(existingUnplotted.map((c) => [normName(c.name), c]));

  const out: TransportUnplottedCamper[] = [];
  enrolled.forEach((child, index) => {
    const key = normName(child.name);
    if (onBoard.has(key)) return;

    const resolvedAge = child.age ?? null;
    const kept = existingByName.get(key);
    const hint = addressHints?.get(key);
    const syncedAddress = sanitizeTransportGeocodeAddress(child.homeAddress?.trim() || "")
      || child.homeAddress?.trim()
      || "";
    if (kept) {
      const rawAddress = syncedAddress || kept.address?.trim() || hint?.address || "";
      const address = sanitizeTransportGeocodeAddress(rawAddress) || rawAddress;
      const addressChanged =
        normAddressCompareKey(address) !== normAddressCompareKey(kept.address || "");
      const malformed = isMalformedTransportGeocodeAddress(kept.address || "")
        || isMalformedTransportGeocodeAddress(rawAddress);
      const bundled = address && useBundledMappoint ? resolveBundledGeocodeResult(address) : null;
      let lat = kept.lat;
      let lng = kept.lng;
      if (bundled) {
        lat = bundled.lat;
        lng = bundled.lng;
      } else if (addressChanged || malformed) {
        lat = 0;
        lng = 0;
      } else if (useBundledMappoint) {
        const snapped = snapToBundledGeocode(address, lat, lng);
        lat = snapped.lat;
        lng = snapped.lng;
      }
      out.push({
        ...kept,
        address,
        lat,
        lng,
        age: resolvedAge ?? kept.age,
        session: child.session ?? child.grade ?? kept.session,
      });
      return;
    }

    const address = syncedAddress || sanitizeTransportGeocodeAddress(hint?.address || "") || hint?.address || "";
    const bundled = address && useBundledMappoint ? resolveBundledGeocodeResult(address) : null;
    out.push({
      id: stableUnplottedId(child.id, index + 1),
      name: child.name,
      address,
      lat: bundled?.lat ?? hint?.lat ?? 0,
      lng: bundled?.lng ?? hint?.lng ?? 0,
      age: resolvedAge ?? 10,
      session: child.session ?? child.grade ?? "",
    });
  });

  return out.sort((a, b) => a.name.localeCompare(b.name));
}

/** Stops-only route template from 2026 MapPoint — no camper names on routes. */
export async function build2026MappointRouteTemplate(routeColors: string[]): Promise<{
  coreStops: Record<number, TransportRouteStop[]>;
  routeMeta: TransportRouteMeta[];
}> {
  const csv = await getBundledMappointRoutesCsv2026();
  const routes = parseMappointRoutesCsv(csv, { direction: "AM" });
  return buildRouteTemplateFromParsedRoutes(routes, routeColors);
}

export function buildRouteTemplateFromParsedRoutes(
  routes: ParsedMappointRoute[],
  routeColors: string[],
): {
  coreStops: Record<number, TransportRouteStop[]>;
  routeMeta: TransportRouteMeta[];
} {
  const coreStops: Record<number, TransportRouteStop[]> = {};
  const routeMeta: TransportRouteMeta[] = [];

  for (const route of routes) {
    const stops: TransportRouteStop[] = [];
    for (const stop of route.stops) {
      const geo = resolveBundledGeocodeResult(stop.address);
      if (!geo) continue;
      stops.push({
        name: stop.label,
        address: stop.address,
        lat: geo.lat,
        lng: geo.lng,
        pickupTime: "",
        passengers: 0,
        camperNames: [],
      });
    }
    if (!stops.length) continue;

    coreStops[route.busNumber] = stops;
    routeMeta.push({
      id: route.busNumber,
      name: `${route.routeName} · Bus ${route.busNumber}`,
      bus: route.busCounselor
        ? `Bus ${route.busNumber} (${route.busCounselor})`
        : `Bus ${route.busNumber}`,
      departure: "7:00 AM",
      status: "Confirmed",
      color: routeColors[(route.busNumber - 1) % routeColors.length],
      capacity: 22,
    });
  }

  return { coreStops, routeMeta };
}

/** Load a prior season board and strip camper assignments (stops-only template). */
export async function loadStopsOnlyTemplateFromSeason(
  supabase: SupabaseClient,
  companyId: string,
  fromSeason: string,
  routeColors: string[],
): Promise<{ coreStops: Record<number, TransportRouteStop[]>; routeMeta: TransportRouteMeta[] } | null> {
  const { data, error } = await supabase
    .from("transport_boards")
    .select("data")
    .eq("company_id", companyId)
    .eq("season", fromSeason)
    .maybeSingle();

  if (error || !data?.data || typeof data.data !== "object") return null;

  const saved = data.data as {
    coreStops?: Record<number, TransportRouteStop[]>;
    routeMeta?: TransportRouteMeta[];
  };

  if (!saved.coreStops || !saved.routeMeta?.length) return null;

  const coreStops: Record<number, TransportRouteStop[]> = {};
  for (const [k, stops] of Object.entries(saved.coreStops)) {
    coreStops[Number(k)] = (stops as TransportRouteStop[]).map((s) => ({
      ...s,
      name: s.address.split(",")[0]?.trim() || s.name,
      passengers: 0,
      camperNames: [],
    }));
  }

  const routeMeta = saved.routeMeta.map((r, i) => ({
    ...r,
    id: Number(r.id),
    color: r.color || routeColors[i % routeColors.length],
  }));

  return { coreStops, routeMeta };
}
