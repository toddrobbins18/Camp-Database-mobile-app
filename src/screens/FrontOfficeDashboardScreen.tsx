import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    ActivityIndicator,
    Alert,
    RefreshControl,
    Platform,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { SafeAreaView } from 'react-native-safe-area-context';
import { format } from 'date-fns';
import { Ionicons } from '@expo/vector-icons';
import { theme } from '../theme/theme';
import { supabase } from '../lib/supabase';
import { useCompany } from '../contexts/CompanyContext';
import { useCampOperationalDate } from '../hooks/useCampOperationalDate';
import { getFrontOfficeTransportMenuItems } from '../constants/dayCampMenu';
import { northShoreBusTransportEnabled } from '../constants/camps';
import { useCampBrandTheme } from '../hooks/useCampBrandTheme';
import {
    ABSENCE_TYPE_LABELS,
    approveDismissalAbsence,
    approveDismissalNurse,
    approveDismissalPickup,
    approveDismissalSwim,
    DISMISSAL_REALTIME_TABLES,
    fetchDismissalDashboard,
    PICKUP_CHANGE_LABELS,
    toggleOfficeChangeDone,
    type DismissalDashboardData,
} from '../lib/dismissalDashboard';

export function FrontOfficeDashboardScreen({ navigation }: { navigation: any }) {
    const { companyId, season, companySlug } = useCompany();
    const { brand } = useCampBrandTheme();
    const { operationalDateString } = useCampOperationalDate();
    const [selectedDate, setSelectedDate] = useState(operationalDateString);
    const [showDatePicker, setShowDatePicker] = useState(false);

    useEffect(() => {
        setSelectedDate(operationalDateString);
    }, [operationalDateString]);
    const [data, setData] = useState<DismissalDashboardData | null>(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [live, setLive] = useState(false);
    const showTransport = northShoreBusTransportEnabled({ slug: companySlug, camp_type: 'day_camp' });
    const frontOfficeTransportLinks = useMemo(
        () => getFrontOfficeTransportMenuItems({ slug: companySlug, camp_type: 'day_camp' }),
        [companySlug],
    );

    const load = useCallback(async () => {
        if (!companyId || !season) return;
        try {
            const next = await fetchDismissalDashboard(supabase, companyId, season, selectedDate);
            setData(next);
        } catch (err) {
            console.error('[FrontOfficeDashboard] load error:', err);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [companyId, season, selectedDate]);

    useEffect(() => {
        void load();
    }, [load]);

    useEffect(() => {
        if (!companyId) return;
        const channel = supabase.channel(`front-office-mobile-${companyId}`);
        for (const table of DISMISSAL_REALTIME_TABLES) {
            channel.on(
                'postgres_changes',
                { event: '*', schema: 'public', table, filter: `company_id=eq.${companyId}` },
                () => {
                    void load();
                },
            );
        }
        channel.subscribe((status) => setLive(status === 'SUBSCRIBED'));
        return () => {
            void supabase.removeChannel(channel);
        };
    }, [companyId, load]);

    const pendingTodayCount = useMemo(() => {
        if (!data) return 0;
        return (
            data.pendingPickups.length +
            data.pendingAbsences.length +
            data.pendingNurse.length +
            data.pendingSwim.length
        );
    }, [data]);

    const openOfficeCount = useMemo(
        () => data?.officeChanges.filter((r) => !r.done).length ?? 0,
        [data],
    );

    const approvePickup = (id: string, name: string) => {
        Alert.alert('Approve pickup change', `Approve change for ${name}?`, [
            { text: 'Cancel', style: 'cancel' },
            {
                text: 'Approve',
                onPress: async () => {
                    const { error } = await approveDismissalPickup(supabase, id);
                    if (error) Alert.alert('Error', error.message);
                    else void load();
                },
            },
        ]);
    };

    const approveAbsence = (id: string, name: string) => {
        Alert.alert('Approve absence', `Approve absence for ${name}?`, [
            { text: 'Cancel', style: 'cancel' },
            {
                text: 'Approve',
                onPress: async () => {
                    const { error } = await approveDismissalAbsence(supabase, id);
                    if (error) Alert.alert('Error', error.message);
                    else void load();
                },
            },
        ]);
    };

    const approveNurse = (id: string, name: string) => {
        Alert.alert('Approve sent home', `Approve nurse sent-home for ${name}?`, [
            { text: 'Cancel', style: 'cancel' },
            {
                text: 'Approve',
                onPress: async () => {
                    const { error } = await approveDismissalNurse(supabase, id);
                    if (error) Alert.alert('Error', error.message);
                    else void load();
                },
            },
        ]);
    };

    const approveSwim = (id: string, name: string) => {
        Alert.alert('Approve swim lesson', `Approve swim transport change for ${name}?`, [
            { text: 'Cancel', style: 'cancel' },
            {
                text: 'Approve',
                onPress: async () => {
                    const { error } = await approveDismissalSwim(supabase, id);
                    if (error) Alert.alert('Error', error.message);
                    else void load();
                },
            },
        ]);
    };

    const toggleOffice = async (id: string, done: boolean) => {
        const { error } = await toggleOfficeChangeDone(supabase, id, done);
        if (error) Alert.alert('Error', error.message);
        else void load();
    };

    if (loading && !data) {
        return (
            <SafeAreaView style={styles.centered} edges={['top', 'left', 'right']}>
                <ActivityIndicator size="large" color={theme.colors.primary} />
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
            <View style={styles.headerBar}>
                <TouchableOpacity
                    onPress={() => navigation.openDrawer()}
                    accessibilityRole="button"
                    accessibilityLabel="Open menu"
                    style={styles.menuButton}
                >
                    <Ionicons name="menu-outline" size={26} color={theme.colors.text} />
                </TouchableOpacity>
                <View style={styles.headerText}>
                    <Text style={styles.title}>Front Office</Text>
                    <Text style={styles.subtitle}>Live dismissal control</Text>
                </View>
                <View style={[styles.liveBadge, live && styles.liveBadgeOn]}>
                    <View style={[styles.liveDot, live && styles.liveDotOn]} />
                    <Text style={[styles.liveText, live && styles.liveTextOn]}>{live ? 'Live' : '…'}</Text>
                </View>
            </View>
            <ScrollView
                contentContainerStyle={styles.scroll}
                refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} />
                }
            >
                <View style={styles.dateRow}>
                    <TouchableOpacity style={styles.dateBtn} onPress={() => setShowDatePicker(true)}>
                        <Ionicons name="calendar-outline" size={18} color={brand} />
                        <Text style={styles.dateBtnText}>
                            {format(new Date(`${selectedDate}T12:00:00`), 'MMM d, yyyy')}
                        </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={[styles.todayBtn, { backgroundColor: brand }]}
                        onPress={() => setSelectedDate(operationalDateString)}
                    >
                        <Text style={styles.todayBtnText}>Today</Text>
                    </TouchableOpacity>
                </View>
                {showDatePicker && (
                    <DateTimePicker
                        value={new Date(`${selectedDate}T12:00:00`)}
                        mode="date"
                        display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                        onChange={(_, d) => {
                            setShowDatePicker(Platform.OS === 'ios');
                            if (d) setSelectedDate(format(d, 'yyyy-MM-dd'));
                        }}
                    />
                )}

                <View style={styles.statsGrid}>
                    <View style={styles.statsPair}>
                        <View style={[styles.statCard, pendingTodayCount > 0 && styles.statCardAlert]}>
                            <Text style={styles.statValue}>{pendingTodayCount}</Text>
                            <Text style={styles.statLabel}>Needs approval</Text>
                            {(data?.allPendingCount ?? 0) > pendingTodayCount ? (
                                <Text style={styles.statHint}>
                                    +{(data?.allPendingCount ?? 0) - pendingTodayCount} other dates
                                </Text>
                            ) : null}
                        </View>
                        <View style={styles.statCard}>
                            <Text style={styles.statValue}>{openOfficeCount}</Text>
                            <Text style={styles.statLabel}>Office open</Text>
                        </View>
                    </View>
                    <View style={styles.statsPair}>
                        <View style={styles.statCard}>
                            <Text style={styles.statValue}>
                                {(data?.approvedPickups.length ?? 0) +
                                    (data?.approvedAbsences.length ?? 0) +
                                    (data?.approvedNurse.length ?? 0) +
                                    (data?.approvedSwim.length ?? 0)}
                            </Text>
                            <Text style={styles.statLabel}>Approved</Text>
                        </View>
                        {showTransport ? (
                            <View style={styles.statCard}>
                                <Text style={styles.statValue}>{data?.routeCount ?? 0}</Text>
                                <Text style={styles.statLabel}>Routes</Text>
                                <Text style={styles.statHint}>
                                    AM {data?.busAmSubmitted ? 'in' : '—'} · PM {data?.busPmSubmitted ? 'in' : '—'}
                                </Text>
                            </View>
                        ) : (
                            <View style={styles.statCardSpacer} />
                        )}
                    </View>
                </View>

                <Text style={styles.sectionTitle}>Tools</Text>
                <View style={styles.toolGrid}>
                    {showTransport
                        ? frontOfficeTransportLinks.map((item) => (
                              <TouchableOpacity
                                  key={item.key}
                                  style={styles.toolSlot}
                                  onPress={() => {
                                      if (item.params) {
                                          navigation.navigate(item.screen, item.params);
                                      } else {
                                          navigation.navigate(item.screen);
                                      }
                                  }}
                              >
                                  <View style={styles.toolCell}>
                                      <Ionicons name={item.icon as any} size={18} color={brand} />
                                      <Text style={styles.toolLabel}>{item.label}</Text>
                                  </View>
                              </TouchableOpacity>
                          ))
                        : null}
                    <TouchableOpacity
                        style={styles.toolSlot}
                        onPress={() =>
                            navigation.navigate('DayCampModule', { moduleId: 'office-changes' })
                        }
                    >
                        <View style={styles.toolCell}>
                            <Ionicons name="add-circle-outline" size={18} color={brand} />
                            <Text style={styles.toolLabel}>Log office change</Text>
                        </View>
                    </TouchableOpacity>
                </View>

                <View style={styles.dayPanel}>
                <View style={styles.dayRow}>
                    <Text style={styles.dayRowTitle}>Needs approval</Text>
                    {!data?.pendingPickups.length &&
                    !data?.pendingAbsences.length &&
                    !data?.pendingNurse.length &&
                    !data?.pendingSwim.length ? (
                        <Text style={styles.dayRowMeta}>None today</Text>
                    ) : (
                        <Text style={styles.dayRowMeta}>{pendingTodayCount}</Text>
                    )}
                </View>
                {data?.pendingPickups.map((p) => (
                    <View key={p.id} style={styles.pendingCard}>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.cardName}>{p.camperName}</Text>
                            <Text style={styles.cardType}>
                                Pickup · {PICKUP_CHANGE_LABELS[p.change_type] ?? p.change_type}
                            </Text>
                            <Text style={styles.cardMeta}>{p.familyName}</Text>
                        </View>
                        <TouchableOpacity style={styles.approveBtn} onPress={() => approvePickup(p.id, p.camperName)}>
                            <Ionicons name="checkmark-circle" size={18} color="#fff" />
                            <Text style={styles.approveBtnText}>Approve</Text>
                        </TouchableOpacity>
                    </View>
                ))}
                {data?.pendingAbsences.map((a) => (
                    <View key={a.id} style={styles.pendingCard}>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.cardName}>{a.camperName}</Text>
                            <Text style={styles.cardType}>
                                Absence · {ABSENCE_TYPE_LABELS[a.absence_type] ?? a.absence_type}
                            </Text>
                            <Text style={styles.cardMeta}>{a.familyName}</Text>
                        </View>
                        <TouchableOpacity style={styles.approveBtn} onPress={() => approveAbsence(a.id, a.camperName)}>
                            <Ionicons name="checkmark-circle" size={18} color="#fff" />
                            <Text style={styles.approveBtnText}>Approve</Text>
                        </TouchableOpacity>
                    </View>
                ))}
                {data?.pendingNurse.map((n) => (
                    <View key={n.id} style={styles.pendingCard}>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.cardName}>{n.camper_name}</Text>
                            <Text style={styles.cardType}>Nurse · Sent home</Text>
                            {n.reason ? <Text style={styles.cardMeta}>{n.reason}</Text> : null}
                        </View>
                        <TouchableOpacity style={styles.approveBtn} onPress={() => approveNurse(n.id, n.camper_name)}>
                            <Ionicons name="checkmark-circle" size={18} color="#fff" />
                            <Text style={styles.approveBtnText}>Approve</Text>
                        </TouchableOpacity>
                    </View>
                ))}
                {data?.pendingSwim.map((s) => (
                    <View key={s.id} style={styles.pendingCard}>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.cardName}>{s.camperName}</Text>
                            <Text style={styles.cardType}>Swim · Parent confirmed</Text>
                            {s.instructor ? <Text style={styles.cardMeta}>{s.instructor}</Text> : null}
                        </View>
                        <TouchableOpacity style={styles.approveBtn} onPress={() => approveSwim(s.id, s.camperName)}>
                            <Ionicons name="checkmark-circle" size={18} color="#fff" />
                            <Text style={styles.approveBtnText}>Approve</Text>
                        </TouchableOpacity>
                    </View>
                ))}

                <View style={styles.dayDivider} />
                <View style={styles.dayRow}>
                    <Text style={styles.dayRowTitle}>Office changes</Text>
                    {!data?.officeChanges.length ? <Text style={styles.dayRowMeta}>None today</Text> : null}
                </View>
                {!data?.officeChanges.length ? null : (
                    data.officeChanges.map((row) => (
                        <TouchableOpacity
                            key={row.id}
                            style={[styles.officeRow, row.done && styles.officeRowDone]}
                            onPress={() => void toggleOffice(row.id, !row.done)}
                        >
                            <Ionicons
                                name={row.done ? 'checkbox' : 'square-outline'}
                                size={22}
                                color={row.done ? theme.colors.success : theme.colors.textSecondary}
                            />
                            <View style={{ flex: 1, marginLeft: 10 }}>
                                <Text style={[styles.cardName, row.done && styles.doneText]}>{row.camper_name}</Text>
                                <Text style={styles.cardMeta}>{row.note}</Text>
                            </View>
                        </TouchableOpacity>
                    ))
                )}

                <View style={styles.dayDivider} />
                <View style={styles.dayRow}>
                    <Text style={styles.dayRowTitle}>Approved</Text>
                    {!data?.approvedPickups.length &&
                    !data?.approvedAbsences.length &&
                    !data?.approvedNurse.length &&
                    !data?.approvedSwim.length ? (
                        <Text style={styles.dayRowMeta}>None today</Text>
                    ) : null}
                </View>
                {data?.approvedPickups.map((p) => (
                    <View key={p.id} style={styles.approvedCard}>
                        <Text style={styles.approvedText}>
                            <Text style={styles.cardName}>{p.camperName}</Text>
                            {' — '}
                            {PICKUP_CHANGE_LABELS[p.change_type] ?? p.change_type}
                        </Text>
                    </View>
                ))}
                {data?.approvedAbsences.map((a) => (
                    <View key={a.id} style={styles.approvedCard}>
                        <Text style={styles.approvedText}>
                            <Text style={styles.cardName}>{a.camperName}</Text>
                            {' — '}
                            {ABSENCE_TYPE_LABELS[a.absence_type] ?? a.absence_type}
                        </Text>
                    </View>
                ))}
                {data?.approvedNurse.map((n) => (
                    <View key={n.id} style={styles.approvedCard}>
                        <Text style={styles.approvedText}>
                            <Text style={styles.cardName}>{n.camper_name}</Text>
                            {' — Nurse sent home'}
                        </Text>
                    </View>
                ))}
                {data?.approvedSwim.map((s) => (
                    <View key={s.id} style={styles.approvedCard}>
                        <Text style={styles.approvedText}>
                            <Text style={styles.cardName}>{s.camperName}</Text>
                            {' — Swim lesson (no bus)'}
                        </Text>
                    </View>
                ))}
                </View>
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safe: { flex: 1, backgroundColor: theme.colors.background },
    scroll: { padding: 16, paddingBottom: 32 },
    centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    headerBar: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingLeft: 8,
        paddingRight: 16,
        paddingVertical: 8,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: theme.colors.border,
        backgroundColor: theme.colors.background,
    },
    menuButton: {
        width: 44,
        height: 44,
        alignItems: 'center',
        justifyContent: 'center',
    },
    headerText: { flex: 1, marginLeft: 4, marginRight: 8 },
    title: { fontSize: 20, fontWeight: '700', color: theme.colors.text },
    subtitle: { fontSize: 13, color: theme.colors.textSecondary, marginTop: 1 },
    liveBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: theme.colors.border,
    },
    liveBadgeOn: { borderColor: '#10b981', backgroundColor: '#ecfdf5' },
    liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#9ca3af' },
    liveDotOn: { backgroundColor: '#10b981' },
    liveText: { fontSize: 12, color: theme.colors.textSecondary },
    liveTextOn: { color: '#047857', fontWeight: '600' },
    dateRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
    dateBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface,
    },
    dateBtnText: { fontSize: 14, color: theme.colors.text, fontWeight: '500' },
    todayBtn: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 8 },
    todayBtnText: { color: '#fff', fontWeight: '600', fontSize: 14 },
    statsGrid: { gap: 10, marginBottom: 8 },
    statsPair: { flexDirection: 'row', gap: 10 },
    statCard: {
        flex: 1,
        backgroundColor: theme.colors.surface,
        borderRadius: 12,
        padding: 14,
        borderWidth: 1,
        borderColor: theme.colors.border,
        minHeight: 88,
    },
    statCardSpacer: { flex: 1 },
    statCardAlert: { borderColor: '#fcd34d', backgroundColor: '#fffbeb' },
    statValue: { fontSize: 22, fontWeight: '700', color: theme.colors.text },
    statLabel: { fontSize: 11, color: theme.colors.textSecondary, marginTop: 2 },
    statHint: { fontSize: 10, color: '#b45309', marginTop: 4 },
    dayPanel: {
        marginTop: 12,
        backgroundColor: theme.colors.surface,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: theme.colors.border,
        paddingHorizontal: 14,
        paddingBottom: 8,
    },
    dayRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 14,
        gap: 12,
    },
    dayRowTitle: { fontSize: 16, fontWeight: '700', color: theme.colors.text },
    dayRowMeta: { fontSize: 14, color: theme.colors.textSecondary },
    dayDivider: { height: StyleSheet.hairlineWidth, backgroundColor: theme.colors.border },
    approvedCard: {
        padding: 10,
        marginBottom: 8,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#a7f3d0',
        backgroundColor: '#ecfdf5',
    },
    approvedText: { fontSize: 13, color: theme.colors.text },
    toolGrid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -5, marginBottom: 4 },
    toolSlot: { width: '50%', padding: 5 },
    toolCell: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        minHeight: 52,
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface,
    },
    toolLabel: { flex: 1, fontSize: 13, fontWeight: '600', color: theme.colors.text },
    sectionTitle: { fontSize: 16, fontWeight: '700', marginTop: 8, marginBottom: 10, color: theme.colors.text },
    empty: { fontSize: 14, color: theme.colors.textSecondary, marginBottom: 12 },
    pendingCard: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        padding: 12,
        marginBottom: 10,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#fcd34d',
        backgroundColor: '#fffbeb',
    },
    cardName: { fontSize: 15, fontWeight: '600', color: theme.colors.text },
    cardType: { fontSize: 12, color: '#b45309', marginTop: 2 },
    cardMeta: { fontSize: 12, color: theme.colors.textSecondary, marginTop: 2 },
    approveBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: theme.colors.primary,
        paddingHorizontal: 10,
        paddingVertical: 8,
        borderRadius: 8,
    },
    approveBtnText: { color: '#fff', fontSize: 13, fontWeight: '600' },
    officeRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        padding: 12,
        marginBottom: 8,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface,
    },
    officeRowDone: { opacity: 0.65 },
    doneText: { textDecorationLine: 'line-through', color: theme.colors.textSecondary },
});
