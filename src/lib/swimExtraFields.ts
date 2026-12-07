import type { SupabaseClient } from '@supabase/supabase-js';
import type { SkillStatus } from './swimProgram';

export type SwimExtraField = {
  id: string;
  label: string;
  sort_order: number;
};

const SKILL_STATUS = new Set<SkillStatus>(['—', 'A', 'W']);

function asSkillStatus(value: unknown): SkillStatus {
  const text = String(value ?? '—');
  return SKILL_STATUS.has(text as SkillStatus) ? (text as SkillStatus) : '—';
}

export async function fetchSwimExtraFields(
  supabase: SupabaseClient,
  companyId: string,
): Promise<SwimExtraField[]> {
  const { data, error } = await supabase
    .from('swim_extra_fields')
    .select('id, label, sort_order')
    .eq('company_id', companyId)
    .order('sort_order');
  if (error) throw error;
  return (data ?? []) as SwimExtraField[];
}

export async function addSwimExtraField(
  supabase: SupabaseClient,
  companyId: string,
  label: string,
): Promise<SwimExtraField> {
  const trimmed = label.trim();
  if (!trimmed) throw new Error('Enter a field name.');

  const { data: existing, error: loadError } = await supabase
    .from('swim_extra_fields')
    .select('sort_order')
    .eq('company_id', companyId);
  if (loadError) throw loadError;
  const sortOrder = Math.max(0, ...(existing ?? []).map((row) => Number(row.sort_order) || 0)) + 1;

  const { data, error } = await supabase
    .from('swim_extra_fields')
    .insert({ company_id: companyId, label: trimmed, sort_order: sortOrder })
    .select('id, label, sort_order')
    .single();
  if (error) throw error;
  return data as SwimExtraField;
}

export async function renameSwimExtraField(
  supabase: SupabaseClient,
  fieldId: string,
  label: string,
): Promise<void> {
  const trimmed = label.trim();
  if (!trimmed) throw new Error('Enter a field name.');
  const { error } = await supabase.from('swim_extra_fields').update({ label: trimmed }).eq('id', fieldId);
  if (error) throw error;
}

/** child id -> field id -> status */
export async function fetchSwimExtraMarks(
  supabase: SupabaseClient,
  companyId: string,
  season: string,
): Promise<Record<string, Record<string, SkillStatus>>> {
  const { data, error } = await supabase
    .from('swim_extra_marks')
    .select('child_id, field_id, status')
    .eq('company_id', companyId)
    .eq('season', season);
  if (error) throw error;
  const marks: Record<string, Record<string, SkillStatus>> = {};
  for (const row of data ?? []) {
    const childId = String(row.child_id);
    const fieldId = String(row.field_id);
    if (!marks[childId]) marks[childId] = {};
    marks[childId][fieldId] = asSkillStatus(row.status);
  }
  return marks;
}

export async function saveSwimExtraMark(
  supabase: SupabaseClient,
  companyId: string,
  season: string,
  childId: string,
  fieldId: string,
  status: SkillStatus,
): Promise<void> {
  const { error } = await supabase.from('swim_extra_marks').upsert(
    {
      company_id: companyId,
      child_id: childId,
      season,
      field_id: fieldId,
      status,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'child_id,season,field_id' },
  );
  if (error) throw error;
}
