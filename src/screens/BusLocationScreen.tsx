import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { format } from 'date-fns';
import { theme } from '../theme/theme';
import { supabase } from '../lib/supabase';
import { useCompany } from '../contexts/CompanyContext';
import { useCampOperationalDate } from '../hooks/useCampOperationalDate';
import { useFilteredBusRoutes } from '../hooks/useFilteredBusRoutes';
import { BusLocationSharingSection } from '../components/BusLocationSharingSection';
import { fetchLiveBusLocations, type BusLiveLocation } from '../lib/busLocationSharing';

export function BusLocationScreen({ navigation }: { navigation: { openDrawer: () => void } }) {
  const { companyId } = useCompany();
  const { operationalDateString } = useCampOperationalDate();
  const [timeOfDay, setTimeOfDay] = useState<'am' | 'pm'>(() => (new Date().getHours() < 12 ? 'am' : 'pm'));
  const [live, setLive] = useState<BusLiveLocation[]>([]);
  const [liveLoading, setLiveLoading] = useState(false);
  const buses = useFilteredBusRoutes(operationalDateString, timeOfDay);

  useEffect(() => {
    if (!companyId) return;
    let cancelled = false;
    setLiveLoading(true);
    void fetchLiveBusLocations(supabase, companyId, operationalDateString, timeOfDay)
      .then((rows) => {
        if (!cancelled) setLive(rows);
      })
      .catch(() => {
        if (!cancelled) setLive([]);
      })
      .finally(() => {
        if (!cancelled) setLiveLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [companyId, operationalDateString, timeOfDay]);

  const visibleLive = buses.canViewAll
    ? live
    : live.filter((row) =>
        buses.routes.some((route) => route.bus.trim().toLowerCase() === row.bus_label.trim().toLowerCase()),
      );

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.openDrawer()} accessibilityLabel="Open menu">
          <Ionicons name="menu" size={28} color={theme.colors.primary} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Bus location</Text>
          <Text style={styles.subtitle}>
            {buses.busScopeLabel
              ? `Your bus: ${buses.busScopeLabel}`
              : 'Counselors share their own bus. Admins see every bus that is sharing.'}
          </Text>
        </View>
      </View>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.toggleRow}>
          {(['am', 'pm'] as const).map((tod) => (
            <TouchableOpacity
              key={tod}
              style={[styles.toggle, timeOfDay === tod && styles.toggleOn]}
              onPress={() => setTimeOfDay(tod)}
            >
              <Text style={[styles.toggleText, timeOfDay === tod && styles.toggleTextOn]}>{tod.toUpperCase()}</Text>
            </TouchableOpacity>
          ))}
          <Text style={styles.dateText}>{format(new Date(`${operationalDateString}T12:00:00`), 'MMM d')}</Text>
        </View>

        <BusLocationSharingSection
          companyId={companyId}
          season={buses.season}
          runDate={operationalDateString}
          timeOfDay={timeOfDay}
          routes={buses.routes}
          assignedBus={buses.assignedBus}
          screenFocused
        />

        <Text style={styles.section}>Live positions</Text>
        {liveLoading || buses.boardLoading ? <ActivityIndicator color={theme.colors.primary} /> : null}
        {!liveLoading && visibleLive.length === 0 ? (
          <Text style={styles.empty}>No bus is sharing a location right now.</Text>
        ) : null}
        {visibleLive.map((row) => (
          <View key={row.id} style={styles.card}>
            <Text style={styles.cardTitle}>{row.bus_label}</Text>
            <Text style={styles.cardBody}>
              {row.latitude.toFixed(5)}, {row.longitude.toFixed(5)}
            </Text>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.colors.background },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, padding: 16 },
  title: { fontSize: 22, fontWeight: '700', color: theme.colors.text },
  subtitle: { fontSize: 13, color: theme.colors.textSecondary, marginTop: 2 },
  scroll: { paddingBottom: 32 },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, marginBottom: 8 },
  toggle: { borderWidth: 1, borderColor: theme.colors.border, borderRadius: 8, paddingHorizontal: 14, paddingVertical: 8 },
  toggleOn: { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary },
  toggleText: { color: theme.colors.text, fontWeight: '600' },
  toggleTextOn: { color: '#fff' },
  dateText: { marginLeft: 8, color: theme.colors.textSecondary },
  section: { marginTop: 16, marginHorizontal: 16, fontSize: 16, fontWeight: '700', color: theme.colors.text },
  empty: { marginHorizontal: 16, marginTop: 8, color: theme.colors.textSecondary },
  card: {
    marginHorizontal: 16,
    marginTop: 8,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: '#fff',
  },
  cardTitle: { fontSize: 16, fontWeight: '700', color: theme.colors.text },
  cardBody: { marginTop: 4, color: theme.colors.textSecondary },
});
