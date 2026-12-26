import type { SupabaseClient, User } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CAMP_SLUG } from '../constants/camps';
import { PARENT_PORTAL_COMPANY_SLUG_KEY } from '../constants/parentPortalConstants';

export const PARENT_EMAIL_CONFIRM_URL = 'https://thenest.camp/parents';

export type ParentCampMatch = {
  company_id: string;
  slug: string;
  name: string;
  theme_color: string | null;
};

export function parentEmailIsConfirmed(user: User | null | undefined): boolean {
  if (!user) return false;
  return Boolean(user.email_confirmed_at || user.confirmed_at);
}

/** Camp on the camper with this guardian email. Parents do not pick a camp. */
export async function lookupParentCampByEmail(
  supabase: SupabaseClient,
  email: string,
): Promise<ParentCampMatch | null> {
  const trimmed = email.trim();
  if (!trimmed.includes('@')) return null;
  const { data, error } = await supabase.rpc('lookup_parent_camp_by_email', { _email: trimmed });
  if (error) return null;
  const row = (Array.isArray(data) ? data[0] : data) as ParentCampMatch | undefined;
  if (!row?.company_id || !row.slug) return null;
  return row;
}

/** Match roster campers to a parent family by guardian email (+ siblings). */
export async function linkFamilyChildrenByGuardianEmail(
  supabase: SupabaseClient,
  familyId: string,
): Promise<number> {
  const { data, error } = await supabase.rpc('link_family_children_by_guardian_email', {
    _family_id: familyId,
  });
  if (error) throw error;
  return typeof data === 'number' ? data : 0;
}

/** Create the family after the parent verifies their email, then link this season's campers. */
export async function ensureParentAccount(
  supabase: SupabaseClient,
  companyId: string,
): Promise<void> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || !parentEmailIsConfirmed(user) || !companyId) return;

  const { data: existing } = await supabase
    .from('families')
    .select('id')
    .eq('user_id', user.id)
    .eq('company_id', companyId)
    .maybeSingle();

  if (existing?.id) {
    await linkFamilyChildrenByGuardianEmail(supabase, existing.id);
    return;
  }

  const meta = (user.user_metadata ?? {}) as {
    family_name?: string;
    full_name?: string;
    phone?: string;
  };
  const { error } = await supabase.rpc('register_parent_account', {
    _company_id: companyId,
    _family_name: meta.family_name?.trim() || 'My Family',
    _primary_contact_name: meta.full_name ?? null,
    _phone: meta.phone ?? null,
  });
  if (error) throw error;
}

async function rememberSlug(slug: string): Promise<void> {
  await AsyncStorage.setItem(PARENT_PORTAL_COMPANY_SLUG_KEY, slug);
}

/** Camp already tied to this signed-in email. No camp picker. */
export async function rememberParentCampForSignedInUser(
  supabase: SupabaseClient,
): Promise<{ slug: string; companyId: string } | null> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: families } = await supabase
    .from('families')
    .select('company_id')
    .eq('user_id', user.id)
    .limit(1);

  const familyCompanyId = families?.[0]?.company_id as string | undefined;
  if (familyCompanyId) {
    for (const slug of Object.values(CAMP_SLUG)) {
      const { data } = await supabase.rpc('get_parent_portal_company', { _slug: slug });
      const row = Array.isArray(data) ? data[0] : null;
      if (row?.id === familyCompanyId) {
        await rememberSlug(slug);
        return { slug, companyId: familyCompanyId };
      }
    }
  }

  const { data: matched, error } = await supabase.rpc('parent_camp_for_my_email');
  if (error) return null;
  const row = Array.isArray(matched) ? matched[0] : null;
  if (!row?.slug || !row?.company_id) return null;
  await rememberSlug(row.slug);
  return { slug: row.slug, companyId: row.company_id };
}
