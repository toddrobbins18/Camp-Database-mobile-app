import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { supabase } from '../lib/supabase';
import { useParentCompany } from '../hooks/useParentCompany';
import { useRole } from '../hooks/useRole';
import {
  type Absence,
  type AuthorizedPickup,
  campersForCurrentSeason,
  camperFromPortalChild,
  type Camper,
  type ParentPortalView,
  type PickupChange,
  type SwimLesson,
  userIsCampStaff,
} from '../constants/parentPortalConstants';
import { ParentPortalShell, useParentPortalColors } from '../components/parentPortal/ParentPortalShell';
import {
  ParentAbsencesView,
  ParentAuthorizedView,
  ParentCampersView,
  ParentHomeView,
  ParentPickupsView,
  ParentSwimView,
} from '../components/parentPortal/ParentPortalViews';
import { ParentAuthScreen } from './ParentAuthScreen';
import { fetchLatestParentPortalHomeBulletin } from '../lib/parentPortalAnnouncements';
import type { CampAnnouncementContent } from '../components/parentPortal/CampAnnouncement';
import { ParentPortalSandboxStaffPreview } from '../components/parentPortal/ParentPortalSandboxStaffPreview';
import { isNestSandboxParentTraining } from '../lib/nestSandboxParentDemo';
import {
  hasParentPortalHeroBackground,
  resolveParentPortalHeroImageSource,
} from '../lib/parentPortalTheme';
import { linkFamilyChildrenByGuardianEmail, rememberParentCampForSignedInUser } from '../lib/parentFamilyLink';
import { clearSessionHomeChoice } from '../lib/sessionHome';
import { ParentPortalMessagesView } from '../components/parentPortal/ParentPortalMessagesView';

export function ParentPortalScreen({ navigation, route }: { navigation: any; route?: any }) {
  const { companyId, companySlug, companyName, themeColor, loading: companyLoading, chooseCamp } = useParentCompany();
  const colors = useParentPortalColors(themeColor, companySlug);
  const { data: roleData } = useRole(companyId);
  const standalone = route?.params?.standalone === true;

  const [authed, setAuthed] = useState<boolean | null>(null);
  const [activeView, setActiveView] = useState<ParentPortalView>('home');
  const [messageThreadOpen, setMessageThreadOpen] = useState(false);
  const [pushOpenThreadRootId, setPushOpenThreadRootId] = useState<string | null>(null);
  const [familyId, setFamilyId] = useState<string | null>(null);
  const [familyName, setFamilyName] = useState('');
  const [contactName, setContactName] = useState<string | null>(null);
  const [campers, setCampers] = useState<Camper[]>([]);
  const [pickups, setPickups] = useState<PickupChange[]>([]);
  const [absences, setAbsences] = useState<Absence[]>([]);
  const [authPickups, setAuthPickups] = useState<AuthorizedPickup[]>([]);
  const [swimLessons, setSwimLessons] = useState<SwimLesson[]>([]);
  const [campUpdate, setCampUpdate] = useState<CampAnnouncementContent | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const tab = route?.params?.initialTab;
    if (tab === 'messages') setActiveView('messages');
    const rootId = route?.params?.openMessageThreadRootId;
    if (typeof rootId === 'string' && rootId.trim()) {
      setActiveView('messages');
      setPushOpenThreadRootId(rootId.trim());
    }
  }, [route?.params?.initialTab, route?.params?.openMessageThreadRootId]);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setAuthed(!!session);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setAuthed(!!session);
    });
    return () => subscription.unsubscribe();
  }, []);

  const loadAll = useCallback(async () => {
    if (!companyId) return;
    setLoading(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      setAuthed(false);
      setLoading(false);
      return;
    }

    const { data: fam } = await supabase
      .from('families')
      .select('id, family_name, primary_contact_name')
      .eq('user_id', user.id)
      .eq('company_id', companyId)
      .maybeSingle();

    if (!fam) {
      setFamilyId(null);
      setLoading(false);
      return;
    }

    setFamilyId(fam.id);
    setFamilyName(fam.family_name);
    setContactName(fam.primary_contact_name);

    try {
      await linkFamilyChildrenByGuardianEmail(supabase, fam.id);
    } catch (err) {
      console.warn('[ParentPortal] auto-link by guardian email failed:', err);
    }

    const { data: fc } = await supabase
      .from('family_children')
      .select('child_id, children:child_id(id, name, grade, photo_url, status, season, person_id, divisions(name))')
      .eq('family_id', fam.id);

    const linked: Camper[] = (fc ?? [])
      .map((row: { children: Parameters<typeof camperFromPortalChild>[0] }) =>
        camperFromPortalChild(row.children),
      )
      .filter((c): c is Camper => !!c)
      .sort((a, b) => a.name.localeCompare(b.name));
    const visible = campersForCurrentSeason(linked);
    const visibleIdByPerson = new Map(
      visible.map((camper) => [camper.person_id?.trim() || camper.name.trim().toLowerCase(), camper.id]),
    );
    const lessonCamperId = (id: string) => {
      const source = linked.find((camper) => camper.id === id);
      if (!source) return id;
      const key = source.person_id?.trim() || source.name.trim().toLowerCase();
      return visibleIdByPerson.get(key) ?? id;
    };

    const swimPromise = supabase
      .from('swim_lessons')
      .select('*')
      .order('scheduled_at', { ascending: true });

    const [{ data: p }, { data: a }, { data: ap }, { data: sl }, publishedUpdate] = await Promise.all([
      supabase.from('pickup_changes').select('*').eq('family_id', fam.id).order('change_date', { ascending: false }),
      supabase.from('absences').select('*').eq('family_id', fam.id).order('absence_date', { ascending: false }),
      supabase.from('authorized_pickups').select('*').eq('family_id', fam.id).order('full_name'),
      swimPromise,
      fetchLatestParentPortalHomeBulletin(supabase, companyId).catch(() => null),
    ]);

    setCampers(visible);
    setPickups((p ?? []) as PickupChange[]);
    setAbsences((a ?? []) as Absence[]);
    setAuthPickups((ap ?? []) as AuthorizedPickup[]);
    setSwimLessons(
      ((sl ?? []) as SwimLesson[])
        .map((lesson) => ({
          ...lesson,
          camper_id: lessonCamperId(lesson.camper_id),
        }))
        .filter((lesson) => visible.some((camper) => camper.id === lesson.camper_id)),
    );
    setCampUpdate(
      publishedUpdate?.body?.trim()
        ? {
            title: publishedUpdate.title,
            body: publishedUpdate.body,
            publishedAt: publishedUpdate.published_at,
          }
        : null,
    );
    setLoading(false);
  }, [companyId]);

  useEffect(() => {
    if (!standalone || !authed) return;
    void rememberParentCampForSignedInUser(supabase).then((linked) => {
      if (linked) void chooseCamp(linked.slug);
    });
  }, [standalone, authed]);

  useEffect(() => {
    if (authed && companyId) void loadAll();
  }, [authed, companyId, loadAll]);

  const handleSignOut = async () => {
    const staffRoles = roleData?.globalRoles ?? [];
    if (!standalone && userIsCampStaff(staffRoles)) {
      navigation.navigate('Dashboard');
      return;
    }
    await clearSessionHomeChoice();
    await supabase.auth.signOut();
    setAuthed(false);
    setFamilyId(null);
    if (standalone) navigation.reset({ index: 0, routes: [{ name: 'Login' }] });
  };

  const linkAccount = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user || !companyId) return;
    const defaultName = user.email?.split('@')[0] ?? 'My';
    const { error } = await supabase.rpc('register_parent_account', {
      _company_id: companyId,
      _family_name: defaultName,
      _primary_contact_name: (user.user_metadata as { full_name?: string })?.full_name ?? null,
      _phone: null,
    });
    if (error) Alert.alert('Error', error.message);
    else {
      setLoading(true);
      await loadAll();
    }
  };

  const sandboxTraining = isNestSandboxParentTraining(companySlug);
  const isCampStaff = userIsCampStaff(roleData?.globalRoles ?? []);

  if (sandboxTraining && isCampStaff && companyId && companySlug) {
    return (
      <ParentPortalSandboxStaffPreview
        companyId={companyId}
        companySlug={companySlug}
        companyName={companyName}
        themeColor={themeColor}
        onSignOut={() => void handleSignOut()}
        onBackToNest={() => navigation.navigate('Dashboard')}
      />
    );
  }

  if (authed === null || companyLoading) {
    return (
      <View style={[styles.centered, { backgroundColor: colors.bg }]}>
        <ActivityIndicator color={colors.brand} />
      </View>
    );
  }

  if (!authed) {
    return (
      <ParentAuthScreen
        navigation={navigation}
        embedded
        onAuthenticated={() => setAuthed(true)}
        onOpenFamilyPortal={() => setAuthed(true)}
        onBack={standalone ? () => navigation.navigate('Login') : undefined}
      />
    );
  }

  if (loading) {
    return (
      <View style={[styles.centered, { backgroundColor: colors.bg }]}>
        <Text style={{ color: colors.textMuted }}>Loading your portal…</Text>
      </View>
    );
  }

  if (!familyId || !companyId) {
    return (
      <View style={[styles.centered, { backgroundColor: colors.bg, padding: 24 }]}>
        <View style={[styles.linkCard, { backgroundColor: colors.elevated, borderColor: colors.border }]}>
          <Text style={[styles.linkTitle, { color: colors.text }]}>Welcome to {companyName}</Text>
          <Text style={[styles.linkBody, { color: colors.textMuted }]}>
            Your account isn&apos;t linked to a family yet. Create your family profile to get started.
          </Text>
          <TouchableOpacity style={[styles.primaryBtn, { backgroundColor: colors.brand }]} onPress={linkAccount}>
            <Text style={styles.primaryBtnText}>Create family & continue</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.outlineBtn, { borderColor: colors.border }]} onPress={handleSignOut}>
            <Text style={[styles.outlineBtnText, { color: colors.text }]}>Sign out</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const camperName = (id: string) => campers.find((c) => c.id === id)?.name ?? '—';
  const heroBackdrop = hasParentPortalHeroBackground(companySlug);
  const heroImageSource = resolveParentPortalHeroImageSource(companySlug);
  const sharedProps = {
    campName: companyName,
    contactName,
    companyId,
    familyId,
    campers,
    pickups,
    absences,
    authPickups,
    swimLessons,
    campUpdate,
    heroBackdrop,
    onSaved: loadAll,
    onNavigate: setActiveView,
    camperName,
    colors,
  };

  return (
    <ParentPortalShell
      campName={companyName}
      familyName={familyName}
      contactName={contactName}
      themeColor={themeColor}
      companySlug={companySlug}
      activeView={activeView}
      onNavigate={setActiveView}
      onSignOut={handleSignOut}
      showDrawer={false}
      mainScroll={!(activeView === 'messages' && messageThreadOpen)}
      mainBackdropImage={activeView === 'home' ? heroImageSource : null}
    >
      {activeView === 'home' && <ParentHomeView {...sharedProps} />}
      {activeView === 'campers' && <ParentCampersView {...sharedProps} />}
      {activeView === 'messages' && (
        <ParentPortalMessagesView
          companyId={companyId}
          companySlug={companySlug}
          colors={colors}
          onThreadActive={setMessageThreadOpen}
          initialOpenThreadRootId={pushOpenThreadRootId}
        />
      )}
      {activeView === 'pickups' && <ParentPickupsView {...sharedProps} />}
      {activeView === 'absences' && <ParentAbsencesView {...sharedProps} />}
      {activeView === 'authorized' && <ParentAuthorizedView {...sharedProps} />}
      {activeView === 'swim' && <ParentSwimView {...sharedProps} />}
    </ParentPortalShell>
  );
}

const styles = StyleSheet.create({
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  linkCard: { width: '100%', maxWidth: 420, borderRadius: 24, borderWidth: 1, padding: 24 },
  linkTitle: { fontSize: 20, fontWeight: '700' },
  linkBody: { fontSize: 14, lineHeight: 20, marginTop: 8, marginBottom: 16 },
  primaryBtn: { borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  primaryBtnText: { color: '#fff', fontWeight: '700' },
  outlineBtn: { marginTop: 10, borderWidth: 1, borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  outlineBtnText: { fontWeight: '600' },
});
