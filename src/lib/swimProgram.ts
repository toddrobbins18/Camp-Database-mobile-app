import type { SupabaseClient } from "@supabase/supabase-js";
import { compareByLastName } from "./nameSortUtils";
import { filterActiveRoster } from "./rosterStatus";
import { supabase } from "./supabase";

export type BraceletColor =
  | "Non Swimmer/Beginner"
  | "Red"
  | "Orange"
  | "Yellow"
  | "Green"
  | "Blue";
/** A = Achieved, W = Working towards (sheet notation) */
export type SkillStatus = "A" | "W" | "—";
export type LevelStatus = "Complete" | "Incomplete" | "—";

export interface RosterChild {
  id: string;
  name: string;
  person_id: string;
  group_name: string | null;
  leader: { name: string } | null;
  season?: string | null;
}

export interface BraceletRecord {
  id: string;
  personId: string;
  name: string;
  group: string;
  divisionLeader: string;
  currentBracelet: BraceletColor | "";
  proctor1: string;
  date1: string;
  note1: string;
  proctor2: string;
  date2: string;
  note2: string;
  proctor3: string;
  date3: string;
  note3: string;
  emailSent: boolean;
}

export interface LevelRecord {
  id: string;
  personId: string;
  name: string;
  group: string;
  goldfish: SkillStatus[];
  goldfishLevel: LevelStatus;
  minnow: SkillStatus[];
  minnowLevel: LevelStatus;
  tadpole: SkillStatus[];
  tadpoleLevel: LevelStatus;
  redCross: LevelStatus;
  redCross2: LevelStatus;
  redCross3: LevelStatus;
  redCross4: LevelStatus;
  frog: LevelStatus;
  /** Red Cross 1 exit skills (2 required assessments). */
  exitSkills: SkillStatus[];
  rc2Frog: SkillStatus[];
  rc2Toad: SkillStatus[];
  rc2Bullfrog: SkillStatus[];
  rc2Exit: SkillStatus[];
  rc3Perch: SkillStatus[];
  rc3Trout: SkillStatus[];
  rc3Bass: SkillStatus[];
  rc3Exit: SkillStatus[];
  rc4Wahoo: SkillStatus[];
  rc4Barracuda: SkillStatus[];
  rc4Exit: SkillStatus[];
  lastModified: string;
}

export const RC_PROGRESS_SKILL_LENGTHS = {
  rc2Frog: 5,
  rc2Toad: 5,
  rc2Bullfrog: 5,
  rc2Exit: 3,
  rc3Perch: 6,
  rc3Trout: 6,
  rc3Bass: 7,
  rc3Exit: 2,
  rc4Wahoo: 6,
  rc4Barracuda: 7,
  rc4Exit: 4,
} as const;

export type RcProgressSkillField = keyof typeof RC_PROGRESS_SKILL_LENGTHS;

export type RcProgressSkillBand = {
  field: RcProgressSkillField;
  title: string;
  header: (index: number) => string;
};

export function emptySkillRow(length: number): SkillStatus[] {
  return Array.from({ length }, () => "—" as SkillStatus);
}

export function emptyRcProgressSkills(): Record<RcProgressSkillField, SkillStatus[]> {
  return {
    rc2Frog: emptySkillRow(RC_PROGRESS_SKILL_LENGTHS.rc2Frog),
    rc2Toad: emptySkillRow(RC_PROGRESS_SKILL_LENGTHS.rc2Toad),
    rc2Bullfrog: emptySkillRow(RC_PROGRESS_SKILL_LENGTHS.rc2Bullfrog),
    rc2Exit: emptySkillRow(RC_PROGRESS_SKILL_LENGTHS.rc2Exit),
    rc3Perch: emptySkillRow(RC_PROGRESS_SKILL_LENGTHS.rc3Perch),
    rc3Trout: emptySkillRow(RC_PROGRESS_SKILL_LENGTHS.rc3Trout),
    rc3Bass: emptySkillRow(RC_PROGRESS_SKILL_LENGTHS.rc3Bass),
    rc3Exit: emptySkillRow(RC_PROGRESS_SKILL_LENGTHS.rc3Exit),
    rc4Wahoo: emptySkillRow(RC_PROGRESS_SKILL_LENGTHS.rc4Wahoo),
    rc4Barracuda: emptySkillRow(RC_PROGRESS_SKILL_LENGTHS.rc4Barracuda),
    rc4Exit: emptySkillRow(RC_PROGRESS_SKILL_LENGTHS.rc4Exit),
  };
}

export const SWIM_RC_VIEW_SKILL_BANDS: Partial<Record<SwimLevelReportView, RcProgressSkillBand[]>> = {
  "red-cross-2": [
    { field: "rc2Frog", title: "Frog 2A", header: (i) => `Frog 2A${i + 1}` },
    { field: "rc2Toad", title: "Toad 2B", header: (i) => `Toad 2B${i + 1}` },
    { field: "rc2Bullfrog", title: "Bullfrog 2C", header: (i) => `Bullfrog 2C${i + 1}` },
    { field: "rc2Exit", title: "Exit Skills", header: (i) => `Exit ${i + 1}` },
  ],
  "red-cross-3": [
    { field: "rc3Perch", title: "Perch 3A", header: (i) => `Perch 3A${i + 1}` },
    { field: "rc3Trout", title: "Trout 3B", header: (i) => `Trout 3B${i + 1}` },
    { field: "rc3Bass", title: "Bass 3C", header: (i) => `Bass 3C${i + 1}` },
    { field: "rc3Exit", title: "Exit Skills", header: (i) => `Exit ${i + 1}` },
  ],
  "red-cross-4": [
    { field: "rc4Wahoo", title: "Wahoo 4A", header: (i) => `Wahoo 4A${i + 1}` },
    { field: "rc4Barracuda", title: "Barracuda 4B", header: (i) => `Barracuda 4B${i + 1}` },
    { field: "rc4Exit", title: "Exit Skills", header: (i) => `Exit ${i + 1}` },
  ],
};

export const EXIT_SKILL_COUNT = 2;

export interface SwimSeasonHistory {
  season: string;
  childId: string;
  childName: string;
  bracelet: BraceletRecord | null;
  levels: LevelRecord | null;
}

export const PROCTORS = ["MF", "JT", "VS", "KL", "AR"];
export const BRACELETS: BraceletColor[] = [
  "Non Swimmer/Beginner",
  "Red",
  "Orange",
  "Yellow",
  "Green",
  "Blue",
];

/** Todd's bracelet buckets — row picker, counts, and filters. */
export const SWIM_BRACELET_DASHBOARD_COLORS: BraceletColor[] = ["Non Swimmer/Beginner", "Orange"];
export const PASS_OPTIONS = ["Passed", "Did Not Pass", "Retest"] as const;
export type PassStatus = (typeof PASS_OPTIONS)[number];

/** Airtable Swim Records views — column sets mirror Red Cross 1–6 + ALL KIDS. */
export type SwimLevelReportView =
  | 'all'
  | 'red-cross-1'
  | 'red-cross-2'
  | 'red-cross-3'
  | 'red-cross-4'
  | 'red-cross-5'
  | 'red-cross-6';

export const SWIM_LEVEL_REPORT_VIEWS: { value: SwimLevelReportView; label: string }[] = [
  { value: 'red-cross-1', label: 'Red Cross 1' },
  { value: 'red-cross-2', label: 'Red Cross 2' },
  { value: 'red-cross-3', label: 'Red Cross 3' },
  { value: 'red-cross-4', label: 'Red Cross 4' },
  { value: 'red-cross-5', label: 'Red Cross 5' },
  { value: 'red-cross-6', label: 'Red Cross 6' },
  { value: 'all', label: 'ALL KIDS' },
];

const SWIM_LEVEL_VIEW_COLUMNS: Record<Exclude<SwimLevelReportView, 'all'>, Set<string>> = {
  'red-cross-1': new Set([
    'goldfish-0',
    'goldfish-1',
    'goldfish-2',
    'goldfish-3',
    'minnow-0',
    'minnow-1',
    'minnow-2',
    'minnow-3',
    'minnow-4',
    'minnow-5',
    'tadpole-0',
    'tadpole-1',
    'tadpole-2',
    'tadpole-3',
    'exit-0',
    'exit-1',
  ]),
  'red-cross-2': new Set([
    ...(['rc2Frog', 'rc2Toad', 'rc2Bullfrog', 'rc2Exit'] as const).flatMap((field) =>
      Array.from({ length: RC_PROGRESS_SKILL_LENGTHS[field] }, (_, i) => `${field}-${i}`),
    ),
    'redCross2',
  ]),
  'red-cross-3': new Set([
    ...(['rc3Perch', 'rc3Trout', 'rc3Bass', 'rc3Exit'] as const).flatMap((field) =>
      Array.from({ length: RC_PROGRESS_SKILL_LENGTHS[field] }, (_, i) => `${field}-${i}`),
    ),
    'redCross3',
  ]),
  'red-cross-4': new Set([
    ...(['rc4Wahoo', 'rc4Barracuda', 'rc4Exit'] as const).flatMap((field) =>
      Array.from({ length: RC_PROGRESS_SKILL_LENGTHS[field] }, (_, i) => `${field}-${i}`),
    ),
    'redCross4',
  ]),
  'red-cross-5': new Set(['redCross3']),
  'red-cross-6': new Set(['redCross4']),
};

export function swimLevelColumnVisible(view: SwimLevelReportView, column: string): boolean {
  if (column === 'name' || column === 'group' || column === 'lastModified') return true;
  if (view === 'all') {
    return !Object.keys(RC_PROGRESS_SKILL_LENGTHS).some((field) => column.startsWith(`${field}-`));
  }
  return SWIM_LEVEL_VIEW_COLUMNS[view].has(column);
}

export function staffNameToInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
  }
  return parts[0]?.slice(0, 2).toUpperCase() ?? "";
}

export function mergeProctorOptions(base: string[], extra: string[]): string[] {
  const seen = new Map<string, string>();
  for (const raw of [...base, ...extra]) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) seen.set(key, trimmed);
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b));
}

export function normalizePassStatus(raw: unknown): PassStatus | "" {
  const s = String(raw ?? "").trim();
  if (!s) return "";
  if (s === "Passed" || /^passed$/i.test(s)) return "Passed";
  if (s === "Did Not Pass" || /^did not pass$/i.test(s) || /^fail(ed)?$/i.test(s)) return "Did Not Pass";
  if (s === "Retest" || /^retest$/i.test(s)) return "Retest";
  return "";
}

export function normalizeBraceletColor(raw: unknown): BraceletColor | "" {
  const s = String(raw ?? "").trim();
  if (!s) return "";
  const match = BRACELETS.find((c) => c.toLowerCase() === s.toLowerCase());
  if (match) return match;
  if (/^non\s*swimmer/i.test(s) || /^beginner$/i.test(s) || /^purple$/i.test(s)) return "Non Swimmer/Beginner";
  return "";
}

export function swimBraceletColorLabel(color: BraceletColor | ""): string {
  if (color === "Non Swimmer/Beginner") return "Purple (Non-Swimmer/Beginner)";
  return color || "—";
}

export function mergePassOptions(extra: string[]): string[] {
  return mergeProctorOptions([...PASS_OPTIONS], extra);
}
export const SKILL_OPTIONS: SkillStatus[] = ["—", "A", "W"];
export const LEVEL_OPTIONS: LevelStatus[] = ["—", "Complete", "Incomplete"];
export const DATE_FMT = "MMMM d, yyyy";
export const CAMPERS_PAGE_SIZE = 1000;

const emptySkills4 = (): SkillStatus[] => ["—", "—", "—", "—"];
const emptySkills6 = (): SkillStatus[] => ["—", "—", "—", "—", "—", "—"];
const emptyExitSkills = (): SkillStatus[] =>
  Array.from({ length: EXIT_SKILL_COUNT }, () => "—" as SkillStatus);

export function normalizeSkillStatus(raw: unknown): SkillStatus {
  const s = String(raw ?? "").trim();
  if (!s || s === "—" || s === "-") return "—";
  if (/^https?:\/\//i.test(s) || /airtableusercontent|\.jpe?g|\.png/i.test(s)) return "—";
  if (s === "A" || s.toUpperCase() === "A") return "A";
  if (s === "W" || s.toUpperCase() === "W") return "W";
  if (/^achieved$/i.test(s)) return "A";
  if (/^working/i.test(s)) return "W";
  return "—";
}

export function normalizeLevelStatus(raw: unknown): LevelStatus {
  const s = String(raw ?? "").trim();
  if (!s || /^https?:\/\//i.test(s) || /airtableusercontent|\.jpe?g|\.png/i.test(s)) return "—";
  if (s === "Complete" || /^complete$/i.test(s)) return "Complete";
  if (s === "Incomplete" || /^incomplete$/i.test(s)) return "Incomplete";
  return "—";
}

export function skillStatusLabel(status: SkillStatus): string {
  if (status === "A") return "Achieved";
  if (status === "W") return "Working towards";
  return "—";
}

export function levelFromSkills(skills: SkillStatus[]): LevelStatus {
  if (skills.length > 0 && skills.every((s) => s === "A")) return "Complete";
  if (skills.some((s) => s === "A" || s === "W")) return "Incomplete";
  return "—";
}

export function rosterGroup(child: RosterChild): string {
  return child.group_name?.trim() || "—";
}

export function rosterDivisionLeader(child: RosterChild): string {
  return child.leader?.name?.trim() || "—";
}

export function braceletFromChild(child: RosterChild): BraceletRecord {
  return {
    id: child.id,
    personId: child.person_id,
    name: child.name,
    group: rosterGroup(child),
    divisionLeader: rosterDivisionLeader(child),
    currentBracelet: "",
    proctor1: "",
    date1: "",
    note1: "",
    proctor2: "",
    date2: "",
    note2: "",
    proctor3: "",
    date3: "",
    note3: "",
    emailSent: false,
  };
}

export function levelFromChild(child: RosterChild): LevelRecord {
  const goldfish = emptySkills4();
  const minnow = emptySkills6();
  const tadpole = emptySkills4();
  return {
    id: child.id,
    personId: child.person_id,
    name: child.name,
    group: rosterGroup(child),
    goldfish,
    goldfishLevel: levelFromSkills(goldfish),
    minnow,
    minnowLevel: levelFromSkills(minnow),
    tadpole,
    tadpoleLevel: levelFromSkills(tadpole),
    redCross: "—",
    redCross2: "—",
    redCross3: "—",
    redCross4: "—",
    frog: "—",
    exitSkills: emptyExitSkills(),
    ...emptyRcProgressSkills(),
    lastModified: "—",
  };
}

function parseSkillArray(raw: unknown, length: number): SkillStatus[] {
  if (!Array.isArray(raw)) return Array.from({ length }, () => "—" as SkillStatus);
  return Array.from({ length }, (_, i) => normalizeSkillStatus(raw[i]));
}

function braceletFromJson(child: RosterChild, raw: Record<string, unknown>): BraceletRecord {
  const base = braceletFromChild(child);
  const color = String(raw.currentBracelet ?? "").trim();
  const importedGroup = String(raw.group ?? "").trim();
  return {
    ...base,
    group: importedGroup || base.group,
    currentBracelet: normalizeBraceletColor(color),
    proctor1: String(raw.proctor1 ?? "").trim(),
    date1: String(raw.date1 ?? ""),
    note1: normalizePassStatus(raw.note1) || String(raw.note1 ?? "").trim(),
    proctor2: String(raw.proctor2 ?? "").trim(),
    date2: String(raw.date2 ?? ""),
    note2: normalizePassStatus(raw.note2) || String(raw.note2 ?? "").trim(),
    proctor3: String(raw.proctor3 ?? "").trim(),
    date3: String(raw.date3 ?? ""),
    note3: normalizePassStatus(raw.note3) || String(raw.note3 ?? "").trim(),
    emailSent: Boolean(raw.emailSent),
  };
}

function levelFromJson(child: RosterChild, raw: Record<string, unknown>, updatedAt?: string): LevelRecord {
  const goldfish = parseSkillArray(raw.goldfish, 4);
  const minnow = parseSkillArray(raw.minnow, 6);
  const tadpole = parseSkillArray(raw.tadpole, 4);
  const importedGroup = String(raw.group ?? "").trim();
  return {
    id: child.id,
    personId: child.person_id,
    name: child.name,
    group: importedGroup || rosterGroup(child),
    goldfish,
    goldfishLevel: normalizeLevelStatus(raw.goldfishLevel) !== "—"
      ? normalizeLevelStatus(raw.goldfishLevel)
      : levelFromSkills(goldfish),
    minnow,
    minnowLevel: normalizeLevelStatus(raw.minnowLevel) !== "—"
      ? normalizeLevelStatus(raw.minnowLevel)
      : levelFromSkills(minnow),
    tadpole,
    tadpoleLevel: normalizeLevelStatus(raw.tadpoleLevel) !== "—"
      ? normalizeLevelStatus(raw.tadpoleLevel)
      : levelFromSkills(tadpole),
    redCross: normalizeLevelStatus(raw.redCross),
    redCross2: normalizeLevelStatus(raw.redCross2),
    redCross3: normalizeLevelStatus(raw.redCross3),
    redCross4: normalizeLevelStatus(raw.redCross4),
    frog: normalizeLevelStatus(raw.frog),
    exitSkills: parseSkillArray(raw.exitSkills, EXIT_SKILL_COUNT),
    rc2Frog: parseSkillArray(raw.rc2Frog, RC_PROGRESS_SKILL_LENGTHS.rc2Frog),
    rc2Toad: parseSkillArray(raw.rc2Toad, RC_PROGRESS_SKILL_LENGTHS.rc2Toad),
    rc2Bullfrog: parseSkillArray(raw.rc2Bullfrog, RC_PROGRESS_SKILL_LENGTHS.rc2Bullfrog),
    rc2Exit: parseSkillArray(raw.rc2Exit, RC_PROGRESS_SKILL_LENGTHS.rc2Exit),
    rc3Perch: parseSkillArray(raw.rc3Perch, RC_PROGRESS_SKILL_LENGTHS.rc3Perch),
    rc3Trout: parseSkillArray(raw.rc3Trout, RC_PROGRESS_SKILL_LENGTHS.rc3Trout),
    rc3Bass: parseSkillArray(raw.rc3Bass, RC_PROGRESS_SKILL_LENGTHS.rc3Bass),
    rc3Exit: parseSkillArray(raw.rc3Exit, RC_PROGRESS_SKILL_LENGTHS.rc3Exit),
    rc4Wahoo: parseSkillArray(raw.rc4Wahoo, RC_PROGRESS_SKILL_LENGTHS.rc4Wahoo),
    rc4Barracuda: parseSkillArray(raw.rc4Barracuda, RC_PROGRESS_SKILL_LENGTHS.rc4Barracuda),
    rc4Exit: parseSkillArray(raw.rc4Exit, RC_PROGRESS_SKILL_LENGTHS.rc4Exit),
    lastModified: updatedAt ? formatSwimTimestamp(updatedAt) : String(raw.lastModified ?? "—"),
  };
}

export function braceletToJson(record: BraceletRecord): Record<string, unknown> {
  return {
    group: record.group !== "—" ? record.group : "",
    currentBracelet: record.currentBracelet,
    proctor1: record.proctor1,
    date1: record.date1,
    note1: record.note1,
    proctor2: record.proctor2,
    date2: record.date2,
    note2: record.note2,
    proctor3: record.proctor3,
    date3: record.date3,
    note3: record.note3,
    emailSent: record.emailSent,
  };
}

export function levelToJson(record: LevelRecord): Record<string, unknown> {
  return {
    group: record.group !== "—" ? record.group : "",
    goldfish: record.goldfish,
    goldfishLevel: record.goldfishLevel,
    minnow: record.minnow,
    minnowLevel: record.minnowLevel,
    tadpole: record.tadpole,
    tadpoleLevel: record.tadpoleLevel,
    redCross: record.redCross,
    redCross2: record.redCross2,
    redCross3: record.redCross3,
    redCross4: record.redCross4,
    frog: record.frog,
    exitSkills: record.exitSkills,
    rc2Frog: record.rc2Frog,
    rc2Toad: record.rc2Toad,
    rc2Bullfrog: record.rc2Bullfrog,
    rc2Exit: record.rc2Exit,
    rc3Perch: record.rc3Perch,
    rc3Trout: record.rc3Trout,
    rc3Bass: record.rc3Bass,
    rc3Exit: record.rc3Exit,
    rc4Wahoo: record.rc4Wahoo,
    rc4Barracuda: record.rc4Barracuda,
    rc4Exit: record.rc4Exit,
  };
}

export function formatSwimTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-US", {
    month: "numeric",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function resolveDisplayGroup(roster: string, saved?: string): string {
  if (roster && roster !== "—") return roster;
  if (saved?.trim()) return saved.trim();
  return roster || "—";
}

export function mergeBracelets(
  saved: Map<string, BraceletRecord>,
  children: RosterChild[],
): BraceletRecord[] {
  return children.map((child) => {
    const prev = saved.get(child.id);
    const rosterFields = {
      name: child.name,
      personId: child.person_id,
      group: resolveDisplayGroup(rosterGroup(child), prev?.group),
      divisionLeader: rosterDivisionLeader(child),
    };
    return prev ? { ...prev, ...rosterFields } : braceletFromChild(child);
  });
}

export function mergeLevels(saved: Map<string, LevelRecord>, children: RosterChild[]): LevelRecord[] {
  return children.map((child) => {
    const prev = saved.get(child.id);
    const rosterFields = {
      name: child.name,
      personId: child.person_id,
      group: resolveDisplayGroup(rosterGroup(child), prev?.group),
    };
    if (!prev) return levelFromChild(child);
    const exitSkills =
      prev.exitSkills?.length === EXIT_SKILL_COUNT ? prev.exitSkills : emptyExitSkills();
    const emptyRc = emptyRcProgressSkills();
    const merged: LevelRecord = { ...emptyRc, ...prev, ...rosterFields, exitSkills };
    (Object.keys(RC_PROGRESS_SKILL_LENGTHS) as RcProgressSkillField[]).forEach((field) => {
      if (merged[field]?.length !== RC_PROGRESS_SKILL_LENGTHS[field]) merged[field] = emptyRc[field];
    });
    return merged;
  });
}

export type SwimRosterLoadResult = {
  children: RosterChild[];
  inactiveHidden: number;
};

/** Active campers for season (matches CampMinder enrolled roster). */
export async function fetchSwimRosterChildren(
  supabase: SupabaseClient,
  companyId: string,
  season: string,
): Promise<SwimRosterLoadResult> {
  type RowWithLeader = RosterChild & { leader_id?: string | null; status?: string | null };
  const rows: RowWithLeader[] = [];
  let from = 0;

  for (;;) {
    const to = from + CAMPERS_PAGE_SIZE - 1;
    const { data, error } = await supabase
      .from("children")
      .select("id, name, person_id, group_name, season, leader_id, status")
      .eq("company_id", companyId)
      .eq("season", season)
      .order("name")
      .range(from, to);

    if (error) throw error;
    const batch: RowWithLeader[] = (data ?? []).map((row) => ({
      id: row.id,
      name: row.name,
      person_id: String(row.person_id ?? row.id),
      group_name: row.group_name,
      season: row.season,
      leader_id: row.leader_id,
      status: row.status,
      leader: null,
    }));
    rows.push(...batch);
    if (batch.length < CAMPERS_PAGE_SIZE) break;
    from += CAMPERS_PAGE_SIZE;
  }

  const children = filterActiveRoster(rows);
  const inactiveHidden = rows.length - children.length;

  const leaderIds = [
    ...new Set(
      children
        .map((r) => (r as RowWithLeader).leader_id)
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  if (leaderIds.length) {
    const { data: leaders } = await supabase.from("staff").select("id, name").in("id", leaderIds);
    const leaderById = new Map((leaders ?? []).map((s) => [s.id, s.name]));
    for (const row of children) {
      const lid = (row as RowWithLeader).leader_id;
      if (lid && leaderById.has(lid)) {
        row.leader = { name: leaderById.get(lid)! };
      }
    }
  }

  children.sort(compareByLastName);
  return { children, inactiveHidden };
}

type SwimDbRow = {
  child_id: string;
  person_id: string | null;
  bracelet: Record<string, unknown> | null;
  levels: Record<string, unknown> | null;
  updated_at: string | null;
};

/** True when migration 20260921160000_swim_program_records has not been applied yet. */
export function isSwimTableMissingError(error: unknown): boolean {
  const e = error as { code?: string; message?: string; status?: number };
  const msg = String(e?.message ?? "").toLowerCase();
  return (
    e?.code === "42P01" ||
    e?.code === "PGRST205" ||
    e?.status === 404 ||
    (msg.includes("swim_program_records") &&
      (msg.includes("does not exist") || msg.includes("could not find") || msg.includes("not found")))
  );
}

/** Saved swim rows for one season (no roster fetch). */
export async function loadSwimSavedRecords(
  supabase: SupabaseClient,
  companyId: string,
  season: string,
  childById: Map<string, RosterChild>,
): Promise<{ bracelets: Map<string, BraceletRecord>; levels: Map<string, LevelRecord> }> {
  const { data, error } = await supabase
    .from("swim_program_records")
    .select("child_id, person_id, bracelet, levels, updated_at")
    .eq("company_id", companyId)
    .eq("season", season);

  if (error) {
    if (isSwimTableMissingError(error)) {
      console.warn("[swimProgram] swim_program_records not found — apply migration 20260921160000");
      return { bracelets: new Map(), levels: new Map() };
    }
    throw error;
  }

  const bracelets = new Map<string, BraceletRecord>();
  const levels = new Map<string, LevelRecord>();

  for (const row of (data ?? []) as SwimDbRow[]) {
    const child = childById.get(row.child_id);
    if (!child) continue;
    if (row.bracelet && typeof row.bracelet === "object") {
      bracelets.set(row.child_id, braceletFromJson(child, row.bracelet));
    }
    if (row.levels && typeof row.levels === "object") {
      levels.set(row.child_id, levelFromJson(child, row.levels, row.updated_at ?? undefined));
    }
  }

  return { bracelets, levels };
}

export async function loadSwimProgramData(
  supabase: SupabaseClient,
  companyId: string,
  season: string,
): Promise<{ bracelets: Map<string, BraceletRecord>; levels: Map<string, LevelRecord> }> {
  const { children } = await fetchSwimRosterChildren(supabase, companyId, season);
  const childById = new Map(children.map((c) => [c.id, c]));
  return loadSwimSavedRecords(supabase, companyId, season, childById);
}

export type SwimHistoryReportRow = {
  personId: string;
  name: string;
  seasons: Array<{
    season: string;
    childId: string;
    bracelet: BraceletRecord | null;
    levels: LevelRecord | null;
  }>;
};

/** All prior + current swim data grouped by camper (person_id) for reporting. */
export async function fetchSwimHistoryReport(
  supabase: SupabaseClient,
  companyId: string,
): Promise<SwimHistoryReportRow[]> {
  const { data: childRows, error: childErr } = await supabase
    .from("children")
    .select("id, name, person_id, season, group_name, leader_id")
    .eq("company_id", companyId)
    .order("season", { ascending: false });

  if (childErr) throw childErr;

  const { data: swimRows, error: swimErr } = await supabase
    .from("swim_program_records")
    .select("child_id, season, bracelet, levels, updated_at, person_id")
    .eq("company_id", companyId);

  if (swimErr) {
    if (isSwimTableMissingError(swimErr)) return [];
    throw swimErr;
  }

  const swimByChild = new Map((swimRows ?? []).map((r) => [r.child_id as string, r]));
  const byPerson = new Map<string, SwimHistoryReportRow>();

  for (const child of childRows ?? []) {
    const personId = String(child.person_id ?? child.id);
    const rosterChild: RosterChild = {
      id: child.id,
      name: child.name,
      person_id: personId,
      group_name: child.group_name,
      leader: null,
    };
    const swim = swimByChild.get(child.id);
    const bracelet =
      swim?.bracelet && typeof swim.bracelet === "object"
        ? braceletFromJson(rosterChild, swim.bracelet as Record<string, unknown>)
        : null;
    const levels =
      swim?.levels && typeof swim.levels === "object"
        ? levelFromJson(rosterChild, swim.levels as Record<string, unknown>, swim.updated_at ?? undefined)
        : null;

    const hasData =
      Boolean(bracelet?.currentBracelet) ||
      (levels?.goldfish.some((s) => s !== "—") ?? false) ||
      (levels?.minnow.some((s) => s !== "—") ?? false) ||
      (levels?.tadpole.some((s) => s !== "—") ?? false) ||
      (levels?.exitSkills.some((s) => s !== "—") ?? false) ||
      (levels?.rc2Frog.some((s) => s !== "—") ?? false) ||
      (levels?.rc2Toad.some((s) => s !== "—") ?? false) ||
      (levels?.rc2Bullfrog.some((s) => s !== "—") ?? false) ||
      (levels?.rc2Exit.some((s) => s !== "—") ?? false) ||
      (levels?.rc3Perch.some((s) => s !== "—") ?? false) ||
      (levels?.rc3Trout.some((s) => s !== "—") ?? false) ||
      (levels?.rc3Bass.some((s) => s !== "—") ?? false) ||
      (levels?.rc3Exit.some((s) => s !== "—") ?? false) ||
      (levels?.rc4Wahoo.some((s) => s !== "—") ?? false) ||
      (levels?.rc4Barracuda.some((s) => s !== "—") ?? false) ||
      (levels?.rc4Exit.some((s) => s !== "—") ?? false) ||
      (levels
        ? [
            levels.goldfishLevel,
            levels.minnowLevel,
            levels.tadpoleLevel,
            levels.redCross,
            levels.redCross2,
            levels.redCross3,
            levels.redCross4,
            levels.frog,
          ].some((status) => status !== "—")
        : false);

    if (!hasData) continue;

    let row = byPerson.get(personId);
    if (!row) {
      row = { personId, name: child.name, seasons: [] };
      byPerson.set(personId, row);
    }
    row.seasons.push({
      season: String(child.season ?? swim?.season ?? "—"),
      childId: child.id,
      bracelet,
      levels,
    });
  }

  return [...byPerson.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** Distinct seasons with campers (for season selector). */
export async function fetchSwimSeasons(
  supabase: SupabaseClient,
  companyId: string,
): Promise<string[]> {
  const { data, error } = await supabase
    .from("children")
    .select("season")
    .eq("company_id", companyId)
    .not("season", "is", null);

  if (error) throw error;
  const seasons = [...new Set((data ?? []).map((r) => String(r.season)).filter(Boolean))];
  seasons.sort((a, b) => b.localeCompare(a));
  return seasons;
}

/** All campers across all seasons (for Airtable / historical CSV import). */
export async function fetchAllSwimRosterChildren(
  supabase: SupabaseClient,
  companyId: string,
): Promise<RosterChild[]> {
  const rows: RosterChild[] = [];
  let from = 0;

  for (;;) {
    const to = from + CAMPERS_PAGE_SIZE - 1;
    const { data, error } = await supabase
      .from("children")
      .select("id, name, person_id, group_name, season, leader_id")
      .eq("company_id", companyId)
      .order("season", { ascending: false })
      .order("name")
      .range(from, to);

    if (error) throw error;
    const batch = (data ?? []).map((row) => ({
      id: row.id,
      name: row.name,
      person_id: String(row.person_id ?? row.id),
      group_name: row.group_name,
      leader: null,
      season: row.season as string | null,
    })) as (RosterChild & { season: string | null })[];
    rows.push(...batch);
    if (batch.length < CAMPERS_PAGE_SIZE) break;
    from += CAMPERS_PAGE_SIZE;
  }

  return rows;
}

async function fetchExistingSwimRow(
  supabase: SupabaseClient,
  companyId: string,
  childId: string,
  season: string,
): Promise<{ bracelet: Record<string, unknown>; levels: Record<string, unknown>; source: string } | null> {
  const { data, error } = await supabase
    .from("swim_program_records")
    .select("bracelet, levels, source")
    .eq("company_id", companyId)
    .eq("child_id", childId)
    .eq("season", season)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return {
    bracelet: (data.bracelet as Record<string, unknown>) ?? {},
    levels: (data.levels as Record<string, unknown>) ?? {},
    source: String(data.source ?? "manual"),
  };
}

export async function saveSwimBracelet(
  supabase: SupabaseClient,
  companyId: string,
  season: string,
  record: BraceletRecord,
  source = "manual",
): Promise<void> {
  const existing = await fetchExistingSwimRow(supabase, companyId, record.id, season);
  const { error } = await supabase.from("swim_program_records").upsert(
    {
      company_id: companyId,
      child_id: record.id,
      season,
      person_id: record.personId,
      bracelet: braceletToJson(record),
      levels: existing?.levels ?? {},
      source: existing?.source ?? source,
    },
    { onConflict: "company_id,child_id,season" },
  );
  if (error) throw error;
}

export async function saveSwimLevel(
  supabase: SupabaseClient,
  companyId: string,
  season: string,
  record: LevelRecord,
  source = "manual",
): Promise<void> {
  const existing = await fetchExistingSwimRow(supabase, companyId, record.id, season);
  const { error } = await supabase.from("swim_program_records").upsert(
    {
      company_id: companyId,
      child_id: record.id,
      season,
      person_id: record.personId,
      bracelet: existing?.bracelet ?? {},
      levels: levelToJson(record),
      source: existing?.source ?? source,
    },
    { onConflict: "company_id,child_id,season" },
  );
  if (error) throw error;
}

export async function fetchSwimHistoryByPerson(
  supabase: SupabaseClient,
  companyId: string,
  personId: string,
): Promise<SwimSeasonHistory[]> {
  const { data: childRows, error: childErr } = await supabase
    .from("children")
    .select("id, name, season")
    .eq("company_id", companyId)
    .eq("person_id", personId)
    .order("season", { ascending: false });

  if (childErr) throw childErr;
  if (!childRows?.length) return [];

  const childIds = childRows.map((c) => c.id);
  const { data: swimRows, error: swimErr } = await supabase
    .from("swim_program_records")
    .select("child_id, season, bracelet, levels, updated_at")
    .eq("company_id", companyId)
    .in("child_id", childIds);

  if (swimErr) throw swimErr;

  const swimByChild = new Map((swimRows ?? []).map((r) => [r.child_id as string, r]));

  return childRows.map((child) => {
    const swim = swimByChild.get(child.id);
    const rosterChild: RosterChild = {
      id: child.id,
      name: child.name,
      person_id: personId,
      group_name: null,
      leader: null,
    };
    const bracelet =
      swim?.bracelet && typeof swim.bracelet === "object"
        ? braceletFromJson(rosterChild, swim.bracelet as Record<string, unknown>)
        : null;
    const levels =
      swim?.levels && typeof swim.levels === "object"
        ? levelFromJson(rosterChild, swim.levels as Record<string, unknown>, swim.updated_at ?? undefined)
        : null;
    return {
      season: String(child.season ?? swim?.season ?? "—"),
      childId: child.id,
      childName: child.name,
      bracelet,
      levels,
    };
  });
}

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
      continue;
    }
    if (ch === "," && !inQuotes) {
      out.push(cur.trim());
      cur = "";
      continue;
    }
    cur += ch;
  }
  out.push(cur.trim());
  return out;
}

function normHeader(h: string): string {
  return h
    .trim()
    .toLowerCase()
    .replace(/[''`.]/g, "")
    .replace(/\s+/g, "_")
    .replace(/-/g, "_");
}

export function isAirtableSwimRecordsCsv(headers: string[]): boolean {
  const normalized = headers.map(normHeader);
  const hasChild = normalized.some((h) => h.includes("child") && h.includes("name"));
  const hasGoldfish = normalized.some((h) => h.startsWith("goldfish_1a"));
  return hasChild && hasGoldfish;
}

function resolveSkillHeader(h: string): { group: "goldfish" | "minnow" | "tadpole"; index: number } | null {
  const n = normHeader(h);
  if (SKILL_HEADER_MAP[n]) return SKILL_HEADER_MAP[n];
  const m = n.match(/^(goldfish|minnow|tadpole).*?(1[abc])([1-6])$/);
  if (!m) return null;
  const group = m[1] as "goldfish" | "minnow" | "tadpole";
  const index = Number(m[3]) - 1;
  if (group === "goldfish" && index >= 4) return null;
  if (group === "tadpole" && index >= 4) return null;
  if (group === "minnow" && index >= 6) return null;
  return { group, index };
}

const SKILL_HEADER_MAP: Record<string, { group: "goldfish" | "minnow" | "tadpole"; index: number }> = {
  goldfish_1a1: { group: "goldfish", index: 0 },
  goldfish_1a2: { group: "goldfish", index: 1 },
  goldfish_1a3: { group: "goldfish", index: 2 },
  goldfish_1a4: { group: "goldfish", index: 3 },
  minnow_1b1: { group: "minnow", index: 0 },
  minnow_1b2: { group: "minnow", index: 1 },
  minnow_1b3: { group: "minnow", index: 2 },
  minnow_1b4: { group: "minnow", index: 3 },
  minnow_1b5: { group: "minnow", index: 4 },
  minnow_1b6: { group: "minnow", index: 5 },
  tadpole_1c1: { group: "tadpole", index: 0 },
  tadpole_1c2: { group: "tadpole", index: 1 },
  tadpole_1c3: { group: "tadpole", index: 2 },
  tadpole_1c4: { group: "tadpole", index: 3 },
};

const LEVEL_HEADER_MAP: Partial<Record<string, keyof LevelRecord>> = {
  goldfish_level: "goldfishLevel",
  minnow_level: "minnowLevel",
  tadpole_level: "tadpoleLevel",
  red_cross_level_1: "redCross",
  red_cross_level_2: "redCross2",
  red_cross_level_3: "redCross3",
  red_class_level_3: "redCross3",
  frog_level: "frog",
};

const EXIT_SKILL_HEADER_MAP: Record<string, number> = {
  exit_skill_1: 0,
  exit_skill_2: 1,
  exit_skills_1: 0,
  exit_skills_2: 1,
  exit1: 0,
  exit2: 1,
};

function resolveExitSkillHeader(h: string): number | null {
  if (h in EXIT_SKILL_HEADER_MAP) return EXIT_SKILL_HEADER_MAP[h]!;
  const m = h.match(/^exit(?:_skill)?s?[_ ]?([12])$/);
  if (m) return Number(m[1]) - 1;
  return null;
}

function buildSwimChildIndex(children: RosterChild[], defaultSeason: string) {
  const byId = new Map<string, RosterChild>();
  const bySeasonName = new Map<string, RosterChild>();
  const bySeasonPerson = new Map<string, RosterChild>();
  const byPersonId = new Map<string, RosterChild>();

  for (const c of children) {
    const season = String(c.season ?? "");
    byId.set(c.id, c);
    bySeasonName.set(`${season}|${c.name.trim().toLowerCase()}`, c);
    bySeasonPerson.set(`${season}|${c.person_id}`, c);

    const existing = byPersonId.get(c.person_id);
    if (!existing || (season === defaultSeason && String(existing.season) !== defaultSeason)) {
      byPersonId.set(c.person_id, c);
    }
  }
  return { byId, bySeasonName, bySeasonPerson, byPersonId };
}

function findNameColumnIndex(headers: string[]): number {
  return headers.findIndex(
    (h) =>
      h === "name" ||
      h === "child_name" ||
      h === "childs_name" ||
      h === "camper" ||
      (h.includes("child") && h.includes("name")),
  );
}

function findPersonColumnIndex(headers: string[]): number {
  return headers.findIndex(
    (h) => h === "person_id" || h === "campminder_id" || h === "personid",
  );
}

/** When CSV has no Season column, use year in filename (e.g. Todd's "2026-Grid view.csv"). */
export function inferImportSeasonFromFileName(fileName: string, fallback: string): string {
  const m = fileName.match(/\b(20\d{2})\b/);
  return m?.[1] ?? fallback;
}

function headerColIndex(headers: string[], ...candidates: string[]): number {
  for (const c of candidates) {
    const n = normHeader(c);
    const idx = headers.indexOf(n);
    if (idx >= 0) return idx;
  }
  return -1;
}

function colAt(headers: string[], cols: string[], ...candidates: string[]): string {
  const idx = headerColIndex(headers, ...candidates);
  return idx >= 0 ? (cols[idx]?.trim() ?? "") : "";
}

/** Swim Bracelets 2026 grid — Division Leader, tests 1–5, note field, Send Email. */
function parseAirtableBraceletImport(
  headers: string[],
  cols: string[],
  csvGroup: string,
): Partial<BraceletRecord> | undefined {
  const currentBracelet = normalizeBraceletColor(
    colAt(headers, cols, "Current Bracelet", "current_bracelet", "bracelet"),
  );
  const divisionLeaderRaw = colAt(headers, cols, "Division Leader", "division_leader");
  const divisionLeader = divisionLeaderRaw ? normalizeDivisionLeader(divisionLeaderRaw) : "";
  const generalNote = colAt(headers, cols, "Note Field", "note_field", "note");

  const proctor1 = colAt(headers, cols, "1st Test Proctor", "1st_test_proctor");
  const date1 = colAt(headers, cols, "1st Testing Date", "1st_testing_date");
  const note1Raw = colAt(headers, cols, "1st Note", "1st_note");
  const note1 = normalizeSwimTestNote(note1Raw) || note1Raw;

  const proctor2 = colAt(headers, cols, "2nd Test Proctor", "2nd_test_proctor");
  const date2 = colAt(headers, cols, "2nd Testing Date", "2nd_testing_date");
  const note2Raw = colAt(headers, cols, "2nd Note", "2nd_note");
  const note2 = normalizeSwimTestNote(note2Raw) || note2Raw;

  const proctor3 = colAt(headers, cols, "3rd Test Proctor", "3rd_test_proctor");
  const date3 = colAt(headers, cols, "3rd Testing Date", "3rd_testing_date");
  const note3Raw = colAt(headers, cols, "3rd Note", "3rd_note");
  const note3 = normalizeSwimTestNote(note3Raw) || note3Raw;

  const proctor4 = colAt(headers, cols, "4th Test Proctor", "4th_test_proctor");
  const date4 = colAt(headers, cols, "4th Testing Date", "4th_testing_date");
  const note4Raw = colAt(headers, cols, "4th note", "4th_note");
  const note4 = normalizeSwimTestNote(note4Raw) || note4Raw;

  const proctor5 = colAt(headers, cols, "5th Test Proctor", "5th_test_proctor");
  const date5 = colAt(headers, cols, "5th Testing Date", "5th_testing_date");
  const note5Raw = colAt(headers, cols, "5th note", "5th_note");
  const note5 = normalizeSwimTestNote(note5Raw) || note5Raw;

  const sendEmail = colAt(headers, cols, "Send Email", "send_email");
  const emailSent = /^(checked|true|yes|1)$/i.test(sendEmail);

  const hasLeader = Boolean(divisionLeader && !isBlankDivisionLeader(divisionLeader));
  const hasTests =
    Boolean(proctor1 || date1 || note1) ||
    Boolean(proctor2 || date2 || note2) ||
    Boolean(proctor3 || date3 || note3) ||
    Boolean(proctor4 || date4 || note4) ||
    Boolean(proctor5 || date5 || note5);

  if (!currentBracelet && !hasLeader && !generalNote && !hasTests && !emailSent && !csvGroup) {
    return undefined;
  }

  return {
    ...(csvGroup ? { group: csvGroup } : {}),
    ...(currentBracelet ? { currentBracelet } : {}),
    ...(hasLeader ? { divisionLeader } : {}),
    ...(generalNote ? { generalNote } : {}),
    ...(proctor1 ? { proctor1 } : {}),
    ...(date1 ? { date1 } : {}),
    ...(note1 ? { note1 } : {}),
    ...(proctor2 ? { proctor2 } : {}),
    ...(date2 ? { date2 } : {}),
    ...(note2 ? { note2 } : {}),
    ...(proctor3 ? { proctor3 } : {}),
    ...(date3 ? { date3 } : {}),
    ...(note3 ? { note3 } : {}),
    ...(proctor4 ? { proctor4 } : {}),
    ...(date4 ? { date4 } : {}),
    ...(note4 ? { note4 } : {}),
    ...(proctor5 ? { proctor5 } : {}),
    ...(date5 ? { date5 } : {}),
    ...(note5 ? { note5 } : {}),
    ...(emailSent ? { emailSent } : {}),
  };
}

function resolveChildForImportRow(
  cols: string[],
  headers: string[],
  index: ReturnType<typeof buildSwimChildIndex>,
  importSeason: string,
): RosterChild | null {
  const nameIdx = findNameColumnIndex(headers);
  const childIdIdx = headers.findIndex((h) => h === "child_id" || h === "id");
  const personIdx = findPersonColumnIndex(headers);

  const childId = childIdIdx >= 0 ? cols[childIdIdx]?.trim() : "";
  const personId = personIdx >= 0 ? cols[personIdx]?.trim() : "";
  const name = nameIdx >= 0 ? cols[nameIdx]?.trim() : "";

  if (childId && index.byId.has(childId)) {
    const c = index.byId.get(childId)!;
    if (!importSeason || String(c.season) === importSeason) return c;
  }
  if (personId) {
    const seasonHit = index.bySeasonPerson.get(`${importSeason}|${personId}`);
    if (seasonHit) return seasonHit;
    const anySeason = index.byPersonId.get(personId);
    if (anySeason) return anySeason;
  }
  if (name) {
    const seasonHit = index.bySeasonName.get(`${importSeason}|${name.toLowerCase()}`);
    if (seasonHit) return seasonHit;
  }
  return null;
}

export type SwimCsvImportRow = {
  child: RosterChild;
  season: string;
  bracelet?: Partial<BraceletRecord>;
  levels?: Partial<LevelRecord>;
  guardianEmail?: string;
};

export function normalizeSwimImportParentEmail(raw?: string | null): string | null {
  const value = (raw ?? "").trim();
  if (!value || value.includes("http://") || value.includes("https://")) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return null;
  return value;
}

function findParentEmailColumnIndex(headers: string[]): number {
  return headers.findIndex(
    (h) => h === "email" || h === "guardian_email" || h === "parent_email",
  );
}

/** Parse Airtable / sheet CSV — supports season + person_id columns for prior years. */
export function parseSwimProgramCsv(
  csvText: string,
  children: RosterChild[],
  defaultSeason: string,
): { rows: SwimCsvImportRow[]; unmatched: string[] } {
  const lines = csvText.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return { rows: [], unmatched: [] };

  const rawHeaders = parseCsvLine(lines[0]);
  const headers = rawHeaders.map(normHeader);
  const nameIdx = findNameColumnIndex(headers);
  const seasonIdx = headers.findIndex((h) => h === "season" || h === "year");
  const groupIdx = headers.findIndex((h) => h === "group");
  const personIdx = findPersonColumnIndex(headers);
  const emailIdx = findParentEmailColumnIndex(headers);

  const index = buildSwimChildIndex(children, defaultSeason);
  const rows: SwimCsvImportRow[] = [];
  const unmatched: string[] = [];

  for (let li = 1; li < lines.length; li++) {
    const cols = parseCsvLine(lines[li]);
    const name = nameIdx >= 0 ? cols[nameIdx]?.trim() : "";
    const personId = personIdx >= 0 ? cols[personIdx]?.trim() : "";
    if (!name && !personId) continue;

    const importSeason = (seasonIdx >= 0 ? cols[seasonIdx]?.trim() : "") || defaultSeason;
    const child = resolveChildForImportRow(cols, headers, index, importSeason);
    const csvGroup = groupIdx >= 0 ? cols[groupIdx]?.trim() : "";

    if (!child) {
      if (name) unmatched.push(importSeason ? `${name} (${importSeason})` : name);
      continue;
    }

    const importRow: SwimCsvImportRow = { child, season: importSeason };

    if (emailIdx >= 0) {
      const guardianEmail = normalizeSwimImportParentEmail(cols[emailIdx]);
      if (guardianEmail) importRow.guardianEmail = guardianEmail;
    }

    const braceletPartial = parseAirtableBraceletImport(headers, cols, csvGroup);
    if (braceletPartial) {
      importRow.bracelet = braceletPartial;
    }

    const goldfish = emptySkills4();
    const minnow = emptySkills6();
    const tadpole = emptySkills4();
    const exitSkills = emptyExitSkills();
    const levelFields: Partial<LevelRecord> = {};
    let hasSkill = false;
    let hasLevelField = false;

    headers.forEach((h, idx) => {
      const exitIdx = resolveExitSkillHeader(h);
      if (exitIdx !== null && exitIdx >= 0 && exitIdx < EXIT_SKILL_COUNT) {
        const val = normalizeSkillStatus(cols[idx]);
        if (val !== "—") hasSkill = true;
        exitSkills[exitIdx] = val;
        return;
      }

      const skillMap = resolveSkillHeader(h);
      if (skillMap) {
        const val = normalizeSkillStatus(cols[idx]);
        if (val !== "—") hasSkill = true;
        if (skillMap.group === "goldfish") goldfish[skillMap.index] = val;
        if (skillMap.group === "minnow") minnow[skillMap.index] = val;
        if (skillMap.group === "tadpole") tadpole[skillMap.index] = val;
        return;
      }

      const levelKey = LEVEL_HEADER_MAP[h];
      if (!levelKey) return;
      const val = normalizeLevelStatus(cols[idx]);
      if (val === "—") return;
      (levelFields as Record<string, LevelStatus>)[levelKey] = val;
      hasLevelField = true;
    });

    if (hasSkill || hasLevelField) {
      importRow.levels = {
        goldfish,
        goldfishLevel:
          levelFields.goldfishLevel ??
          (hasSkill ? levelFromSkills(goldfish) : "—"),
        minnow,
        minnowLevel:
          levelFields.minnowLevel ??
          (hasSkill ? levelFromSkills(minnow) : "—"),
        tadpole,
        tadpoleLevel:
          levelFields.tadpoleLevel ??
          (hasSkill ? levelFromSkills(tadpole) : "—"),
        redCross: levelFields.redCross ?? "—",
        redCross2: levelFields.redCross2 ?? "—",
        redCross3: levelFields.redCross3 ?? "—",
        redCross4: levelFields.redCross4 ?? "—",
        frog: levelFields.frog ?? "—",
        exitSkills,
        ...emptyRcProgressSkills(),
        ...(csvGroup ? { group: csvGroup } : {}),
      };
    }

    if (importRow.bracelet || importRow.levels || importRow.guardianEmail) rows.push(importRow);
  }

  return { rows, unmatched };
}

export type SwimImportProgress = {
  phase: "parsing" | "matching" | "saving";
  current: number;
  total: number;
  message: string;
};

const SWIM_IMPORT_BATCH_SIZE = 50;

type MergedImportRow = {
  child: RosterChild;
  season: string;
  bracelet?: Partial<BraceletRecord>;
  levels?: Partial<LevelRecord>;
  guardianEmail?: string;
};

function mergeImportRows(parsed: SwimCsvImportRow[]): MergedImportRow[] {
  const byKey = new Map<string, MergedImportRow>();
  for (const row of parsed) {
    const key = `${row.season}|${row.child.id}`;
    const prev = byKey.get(key) ?? { child: row.child, season: row.season };
    if (row.bracelet) prev.bracelet = { ...prev.bracelet, ...row.bracelet };
    if (row.levels) prev.levels = { ...prev.levels, ...row.levels };
    if (row.guardianEmail) prev.guardianEmail = row.guardianEmail;
    byKey.set(key, prev);
  }
  return [...byKey.values()];
}

async function backfillGuardianEmailsFromSwimImport(
  supabase: SupabaseClient,
  companyId: string,
  merged: MergedImportRow[],
  onProgress?: (progress: SwimImportProgress) => void,
): Promise<number> {
  const emailByChildId = new Map<string, string>();
  for (const row of merged) {
    if (row.guardianEmail) emailByChildId.set(row.child.id, row.guardianEmail);
  }
  if (emailByChildId.size === 0) return 0;

  const childIds = [...emailByChildId.keys()];
  const existingRows: { id: string; guardian_email: string | null }[] = [];
  for (let i = 0; i < childIds.length; i += SWIM_IMPORT_BATCH_SIZE) {
    const idBatch = childIds.slice(i, i + SWIM_IMPORT_BATCH_SIZE);
    const { data, error: loadError } = await supabase
      .from("children")
      .select("id, guardian_email")
      .eq("company_id", companyId)
      .in("id", idBatch);
    if (loadError) throw loadError;
    existingRows.push(...(data ?? []));
  }

  const toUpdate: { id: string; guardian_email: string }[] = [];
  for (const row of existingRows) {
    if (row.guardian_email?.trim()) continue;
    const email = emailByChildId.get(String(row.id));
    if (email) toUpdate.push({ id: String(row.id), guardian_email: email });
  }
  if (toUpdate.length === 0) return 0;

  onProgress?.({
    phase: "saving",
    current: 0,
    total: toUpdate.length,
    message: `Updating ${toUpdate.length} parent email${toUpdate.length === 1 ? "" : "s"}…`,
  });

  let updated = 0;
  for (let i = 0; i < toUpdate.length; i += SWIM_IMPORT_BATCH_SIZE) {
    const batch = toUpdate.slice(i, i + SWIM_IMPORT_BATCH_SIZE);
    await Promise.all(
      batch.map(async ({ id, guardian_email }) => {
        const { error } = await supabase
          .from("children")
          .update({ guardian_email })
          .eq("id", id)
          .eq("company_id", companyId);
        if (!error) updated += 1;
      }),
    );
  }
  return updated;
}

async function loadExistingSwimRowsForSeason(
  supabase: SupabaseClient,
  companyId: string,
  season: string,
): Promise<Map<string, { bracelet: Record<string, unknown>; levels: Record<string, unknown>; source: string }>> {
  const map = new Map<
    string,
    { bracelet: Record<string, unknown>; levels: Record<string, unknown>; source: string }
  >();
  const { data, error } = await supabase
    .from("swim_program_records")
    .select("child_id, bracelet, levels, source")
    .eq("company_id", companyId)
    .eq("season", season);
  if (error) {
    if (isSwimTableMissingError(error)) return map;
    throw error;
  }
  for (const row of data ?? []) {
    map.set(String(row.child_id), {
      bracelet: (row.bracelet as Record<string, unknown>) ?? {},
      levels: (row.levels as Record<string, unknown>) ?? {},
      source: String(row.source ?? "manual"),
    });
  }
  return map;
}

/** Import parsed CSV rows into swim_program_records (supports prior seasons). */
export async function importSwimProgramRows(
  supabase: SupabaseClient,
  companyId: string,
  parsed: SwimCsvImportRow[],
  onProgress?: (progress: SwimImportProgress) => void,
): Promise<{ bracelets: number; levels: number; guardianEmails: number }> {
  const merged = mergeImportRows(parsed);
  let bracelets = 0;
  let levels = 0;
  if (!merged.length) return { bracelets, levels, guardianEmails: 0 };

  const guardianEmails = await backfillGuardianEmailsFromSwimImport(
    supabase,
    companyId,
    merged,
    onProgress,
  );

  const bySeason = new Map<string, MergedImportRow[]>();
  for (const row of merged) {
    const list = bySeason.get(row.season) ?? [];
    list.push(row);
    bySeason.set(row.season, list);
  }

  let saved = 0;
  const total = merged.length;

  for (const [season, rows] of bySeason) {
    onProgress?.({
      phase: "saving",
      current: saved,
      total,
      message: `Loading existing ${season} records…`,
    });
    const existingByChild = await loadExistingSwimRowsForSeason(supabase, companyId, season);
    const payloads: Record<string, unknown>[] = [];

    for (const row of rows) {
      const existing = existingByChild.get(row.child.id);
      const hasBracelet = Boolean(row.bracelet);
      const hasLevels = Boolean(row.levels);
      if (hasBracelet) bracelets++;
      if (hasLevels) levels++;

      const braceletRecord = hasBracelet
        ? { ...braceletFromChild(row.child), ...row.bracelet }
        : null;
      const levelRecord = hasLevels
        ? { ...levelFromChild(row.child), ...row.levels, lastModified: "Imported" }
        : null;

      if (!hasBracelet && !hasLevels) continue;

      payloads.push({
        company_id: companyId,
        child_id: row.child.id,
        season,
        person_id: row.child.person_id,
        bracelet: braceletRecord ? braceletToJson(braceletRecord) : (existing?.bracelet ?? {}),
        levels: levelRecord ? levelToJson(levelRecord) : (existing?.levels ?? {}),
        source: existing?.source ?? "airtable",
      });
    }

    for (let i = 0; i < payloads.length; i += SWIM_IMPORT_BATCH_SIZE) {
      const batch = payloads.slice(i, i + SWIM_IMPORT_BATCH_SIZE);
      const { error } = await supabase
        .from("swim_program_records")
        .upsert(batch, { onConflict: "company_id,child_id,season" });
      if (error) throw error;
      saved = Math.min(saved + batch.length, total);
      onProgress?.({
        phase: "saving",
        current: saved,
        total,
        message: `Saving ${saved} of ${total} campers…`,
      });
    }
  }

  return { bracelets, levels, guardianEmails };
}

export async function importSwimProgramCsv(
  supabase: SupabaseClient,
  companyId: string,
  csvText: string,
  defaultSeason: string,
  onProgress?: (progress: SwimImportProgress) => void,
  options?: { fileName?: string },
): Promise<{
  bracelets: number;
  levels: number;
  guardianEmails: number;
  unmatched: string[];
  csvRows: number;
  matched: number;
}> {
  onProgress?.({
    phase: "parsing",
    current: 0,
    total: 1,
    message: "Reading CSV…",
  });
  const seasonDefault = options?.fileName
    ? inferImportSeasonFromFileName(options.fileName, defaultSeason)
    : defaultSeason;
  const children = await fetchAllSwimRosterChildren(supabase, companyId);
  onProgress?.({
    phase: "matching",
    current: 0,
    total: 1,
    message: `Matching campers to roster (${children.length} on file)…`,
  });
  const { rows, unmatched } = parseSwimProgramCsv(csvText, children, seasonDefault);
  const counts = await importSwimProgramRows(supabase, companyId, rows, onProgress);
  return { ...counts, unmatched, csvRows: rows.length, matched: rows.length };
}

export function swimProgramCsvTemplate(): string {
  return [
    "Child's Name,Group,PersonID,Email,Goldfish 1A1,Goldfish 1A2,Goldfish 1A3,Goldfish 1A4,Goldfish Level,Minnow 1B1,Minnow 1B2,Minnow 1B3,Minnow 1B4,Minnow 1B5,Minnow 1B6,Minnow Level,Tadpole 1C1,Tadpole 1C2,Tadpole 1C3,Tadpole 1C4,Tadpole Level,Red Cross Level 1,Frog Level",
    "Jane Doe,Syracuse,12345678,parent@example.com,Achieved,Achieved,Working Towards,—,Incomplete,A,—,—,—,—,—,—,—,—,—,—,—,—,—,—",
  ].join("\n");
}

export async function fetchSwimProctorOptions(
  supabase: SupabaseClient,
  companyId: string,
  season: string,
): Promise<string[]> {
  const [{ data: staffRows }, { data: swimRows }] = await Promise.all([
    supabase
      .from("staff")
      .select("name")
      .eq("company_id", companyId)
      .eq("season", season)
      .neq("status", "inactive")
      .order("name"),
    supabase
      .from("swim_program_records")
      .select("bracelet")
      .eq("company_id", companyId)
      .eq("season", season),
  ]);

  const options: string[] = [...PROCTORS];
  for (const row of staffRows ?? []) {
    const name = String(row.name ?? "").trim();
    if (!name) continue;
    options.push(name);
    const initials = staffNameToInitials(name);
    if (initials) options.push(initials);
  }
  for (const row of swimRows ?? []) {
    const bracelet = row.bracelet as Record<string, unknown> | null;
    if (!bracelet || typeof bracelet !== "object") continue;
    for (const key of ["proctor1", "proctor2", "proctor3"] as const) {
      const val = String(bracelet[key] ?? "").trim();
      if (val) options.push(val);
    }
  }

  return mergeProctorOptions([], options);
}

export async function fetchWsiProctorOptions(
  supabase: SupabaseClient,
  companyId: string,
): Promise<string[]> {
  const { data: tags, error } = await supabase
    .from("user_tags")
    .select("user_id")
    .eq("company_id", companyId)
    .eq("tag", "wsi");

  if (error) {
    console.warn("[SwimProgram] WSI tag lookup failed:", error.message);
    return [];
  }

  const ids = [...new Set((tags ?? []).map((row) => row.user_id).filter(Boolean))];
  if (!ids.length) return [];

  const { data: profiles, error: profileError } = await supabase
    .from("profiles")
    .select("full_name, email")
    .in("id", ids);

  if (profileError) {
    console.warn("[SwimProgram] WSI profile lookup failed:", profileError.message);
    return [];
  }

  const names = (profiles ?? [])
    .map((profile) => {
      const full = String(profile.full_name ?? "").trim();
      if (full) return full;
      const email = String(profile.email ?? "").trim();
      return email.includes("@") ? email.split("@")[0] : email;
    })
    .filter(Boolean);

  return [...new Set(names)].sort((a, b) => a.localeCompare(b));
}

/** Mobile app helpers — bind shared supabase client. */
export function fetchSwimRosterChildrenForCompany(companyId: string, season: string) {
  return fetchSwimRosterChildren(supabase, companyId, season);
}

export function loadSwimProgramDataForCompany(companyId: string, season: string) {
  return loadSwimProgramData(supabase, companyId, season);
}

export function saveSwimBraceletForCompany(companyId: string, season: string, record: BraceletRecord) {
  return saveSwimBracelet(supabase, companyId, season, record);
}

export function saveSwimLevelForCompany(companyId: string, season: string, record: LevelRecord) {
  return saveSwimLevel(supabase, companyId, season, record);
}

export function fetchSwimHistoryReportForCompany(companyId: string) {
  return fetchSwimHistoryReport(supabase, companyId);
}

export function fetchSwimSeasonsForCompany(companyId: string) {
  return fetchSwimSeasons(supabase, companyId);
}

export function fetchSwimHistoryByPersonForCompany(companyId: string, personId: string) {
  return fetchSwimHistoryByPerson(supabase, companyId, personId);
}

export function fetchSwimProctorOptionsForCompany(companyId: string, season: string) {
  return fetchSwimProctorOptions(supabase, companyId, season);
}

export function fetchWsiProctorOptionsForCompany(companyId: string) {
  return fetchWsiProctorOptions(supabase, companyId);
}
