import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';
import { userIsCampStaff } from '../constants/parentPortalConstants';

const SESSION_HOME_CHOICE_KEY = 'session_home_choice';

/** Parent sign-in stays on the family portal, even when that person is also camp staff. */
export async function rememberSessionHome(home: 'staff' | 'parent') {
  await AsyncStorage.setItem(SESSION_HOME_CHOICE_KEY, home);
}

export async function clearSessionHomeChoice() {
  await AsyncStorage.removeItem(SESSION_HOME_CHOICE_KEY);
}

const SESSION_HOME_RESOLVED_KEY = 'session_home_resolved';

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

/** Where a signed-in person belongs. An explicit Parent or Staff choice wins over their other role. */
export async function resolveSessionHome(): Promise<'staff' | 'parent' | null> {
  const { data: { session } } = await supabase.auth.getSession();
  const userId = session?.user?.id;
  if (!userId) return null;

  const choice = await AsyncStorage.getItem(SESSION_HOME_CHOICE_KEY);
  if (choice === 'parent' || choice === 'staff') return choice;

  try {
    const [{ data: roleRows }, { data: profile }] = await withTimeout(
      Promise.all([
        supabase.from('user_roles').select('role').eq('user_id', userId),
        supabase.from('profiles').select('role').eq('id', userId).maybeSingle(),
      ]),
      6000,
    );

    const roles = [
      ...(roleRows ?? []).map((row) => String(row.role)),
      profile?.role ? String(profile.role) : '',
    ].filter(Boolean);

    const home = userIsCampStaff(roles) ? 'staff' : 'parent';
    await AsyncStorage.setItem(SESSION_HOME_RESOLVED_KEY, home);
    return home;
  } catch {
    const cached = await AsyncStorage.getItem(SESSION_HOME_RESOLVED_KEY);
    if (cached === 'parent' || cached === 'staff') return cached;
    return 'staff';
  }
}
