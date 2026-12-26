import React, { useCallback, useMemo, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  ActivityIndicator,
  Pressable,
  FlatList,
  Alert,
  Switch,
  Share,
  Linking,
} from 'react-native';
import {
  initialWindowMetrics,
  SafeAreaProvider,
  SafeAreaView,
} from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { format } from 'date-fns';
import { theme } from '../theme/theme';
import {
  ROUTE_COLORS,
  getRouteStopLabel,
  isCampStop,
  routeStopListLines,
  isBlankOpenRouteStop,
  countBlankOpenStopsOnRoute,
  buildPendingNamesByAddress,
  filterRoutesForMapDisplay,
} from '../lib/transportBoardUtils';
import {
  coreIndexFromDisplayStops,
  isCounselorPickupStop,
  isStaffPassengerStop,
  routeStopsForTiming,
} from '../lib/transportCounselorPickup';
import {
  buildTurnByTurnShareText,
  formatTurnDistance,
  formatTurnDuration,
  googleMapsDirUrl,
  type TurnByTurnStep,
} from '../lib/transportTurnByTurnPrint';
import { supabase } from '../lib/supabase';
import { fetchOsrmTurnByTurn } from '../lib/osrmDirections';
import { todayDateString } from '../lib/transportDailyOverrides';
import {
  configuredEnrollmentWeekRows,
  formatEnrollmentWeekLabel,
} from '../lib/enrollmentWeekCalendar';
import { normalizeTransportBoardSettings } from '../lib/transportBoardSettings';
import { DAY_CAMP_ENROLLMENT_WEEKS } from '../lib/enrolledWeeks';
import { TransportRouteMapNative } from '../components/TransportRouteMapNative';
import { BusLocationSharingSection } from '../components/BusLocationSharingSection';
import { useBusCounselorNavScope } from '../hooks/useBusCounselorNavScope';
import { filterRoutesForAssignedBus } from '../lib/transportBusCounselor';
import { DAY_CAMP_REPORTS, useDayCampTransport } from '../hooks/useDayCampTransport';
import { useLiveBusLocations } from '../hooks/useLiveBusLocations';
import { useCompany } from '../contexts/CompanyContext';
import {
  formatParentTransportSchedule,
  parentTransportBusLabel,
  PARENT_TRANSPORT_WEEKDAYS,
  type ParentTransportWeekday,
} from '../lib/transportParentTransport';

type Tab = 'map' | 'unplotted' | 'pt' | 'reports';

const DIRECTIONS_UNAVAILABLE = 'Turn-by-turn directions are unavailable. Use Open in Google Maps.';

async function loadTurnByTurnSteps(coordinates: [number, number][]): Promise<{
  steps: TurnByTurnStep[];
  totalDistanceMi: number;
  totalDurationSec: number;
  error: string | null;
}> {
  let warning = DIRECTIONS_UNAVAILABLE;
  try {
    const { data, error } = await supabase.functions.invoke('route-optimizer', {
      body: { action: 'directions', coordinates },
    });
    if (!error && !data?.error) {
      const steps = (Array.isArray(data?.steps) ? data.steps : []) as TurnByTurnStep[];
      if (steps.length > 0) {
        return {
          steps,
          totalDistanceMi: data?.totalDistanceMi || 0,
          totalDurationSec: data?.totalDurationSec || 0,
          error: null,
        };
      }
      if (typeof data?.warning === 'string' && data.warning.trim()) warning = data.warning;
    } else if (error?.message) {
      warning = error.message;
    } else if (data?.error) {
      warning = String(data.error);
    }
  } catch (e) {
    warning = e instanceof Error ? e.message : String(e);
  }
  const osrm = await fetchOsrmTurnByTurn(coordinates);
  if (osrm && osrm.steps.length > 0) {
    return {
      steps: osrm.steps,
      totalDistanceMi: osrm.totalDistanceMi,
      totalDurationSec: osrm.totalDurationSec,
      error: null,
    };
  }
  return { steps: [], totalDistanceMi: 0, totalDurationSec: 0, error: warning };
}

function ymdFromDate(d: Date) {
  return format(d, 'yyyy-MM-dd');
}

function dateFromYmd(ymd: string) {
  return new Date(`${ymd}T12:00:00`);
}

type RouteMapFullscreenProps = {
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
};

/** Modal is a separate window — SafeAreaProvider must live *inside* the Modal. */
function RouteMapFullscreen({ visible, onClose, children }: RouteMapFullscreenProps) {
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onClose}
      statusBarTranslucent={false}
    >
      <StatusBar style="dark" />
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <SafeAreaView style={routeMapFullscreenStyles.root} edges={['top', 'left', 'right', 'bottom']}>
          <View style={routeMapFullscreenStyles.header}>
            <Text style={routeMapFullscreenStyles.title}>Route map</Text>
            <TouchableOpacity
              style={routeMapFullscreenStyles.closeBtn}
              onPress={onClose}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              accessibilityLabel="Close map"
            >
              <Ionicons name="close" size={28} color={theme.colors.text} />
            </TouchableOpacity>
          </View>
          <View style={routeMapFullscreenStyles.body}>{children}</View>
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

const routeMapFullscreenStyles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.md,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
  },
  title: { fontSize: 17, fontWeight: '600', color: theme.colors.text },
  closeBtn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -8,
  },
  body: { flex: 1 },
});

export function DayCampTransportScreen({ navigation }: { navigation: any }) {
  const t = useDayCampTransport();
  const { companyId } = useCompany();
  const { assignedBus, canViewAll, busAttendanceOnly } = useBusCounselorNavScope();
  const shareRoutes = useMemo(
    () =>
      filterRoutesForAssignedBus(t.routes, {
        assignedBus,
        canViewAll,
        busAttendanceOnly,
      }),
    [t.routes, assignedBus, canViewAll, busAttendanceOnly],
  );
  const [activeTab, setActiveTab] = useState<Tab>('map');
  const [screenFocused, setScreenFocused] = useState(true);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showRouteSheet, setShowRouteSheet] = useState(true);
  const [showBlankOpenStops, setShowBlankOpenStops] = useState(false);
  const [stopSearch, setStopSearch] = useState('');
  const [mapFocus, setMapFocus] = useState<{ lat: number; lng: number; key: string } | null>(null);
  const [guestStop, setGuestStop] = useState({
    open: false,
    routeId: null as number | null,
    name: '',
    address: '',
    saving: false,
  });
  const stopSearchHits = useMemo(() => {
    const q = stopSearch.trim().toLowerCase();
    if (q.length < 2) return [];
    const hits: { key: string; label: string; sub: string; lat: number; lng: number; routeId?: number }[] = [];
    for (const route of t.routes) {
      for (const stop of route.stops) {
        const names = (stop.camperNames ?? []).join(' ');
        const hay = `${names} ${stop.name} ${stop.address}`.toLowerCase();
        if (!hay.includes(q)) continue;
        if (!Number.isFinite(stop.lat) || !Number.isFinite(stop.lng)) continue;
        hits.push({
          key: `${route.id}-${stop.address}-${names || stop.name}`,
          label: names || stop.name,
          sub: `${route.bus} · ${stop.address}`,
          lat: stop.lat,
          lng: stop.lng,
          routeId: route.id,
        });
      }
    }
    for (const camper of t.unplottedForWeek) {
      const hay = `${camper.name} ${camper.address}`.toLowerCase();
      if (!hay.includes(q)) continue;
      if (!Number.isFinite(camper.lat) || !Number.isFinite(camper.lng)) continue;
      hits.push({
        key: `unplotted-${camper.id}`,
        label: camper.name,
        sub: `Unplotted · ${camper.address}`,
        lat: camper.lat,
        lng: camper.lng,
      });
    }
    return hits.slice(0, 8);
  }, [stopSearch, t.routes, t.unplottedForWeek]);
  const [mapExpanded, setMapExpanded] = useState(false);
  const [showOverflow, setShowOverflow] = useState(false);
  const [directions, setDirections] = useState<{
    open: boolean;
    bus: string;
    routeName: string;
    loading: boolean;
    error: string | null;
    totalDistanceMi: number;
    totalDurationSec: number;
    steps: TurnByTurnStep[];
    stopLabels: string[];
    stops: { name: string; address: string; lat: number; lng: number; pickupTime: string }[];
  }>({
    open: false,
    bus: '',
    routeName: '',
    loading: false,
    error: null,
    totalDistanceMi: 0,
    totalDurationSec: 0,
    steps: [],
    stopLabels: [],
    stops: [],
  });
  const [ptModalOpen, setPtModalOpen] = useState(false);
  const [busRunModalOpen, setBusRunModalOpen] = useState(false);
  const [busRunSearch, setBusRunSearch] = useState('');
  const [ptCamperSearch, setPtCamperSearch] = useState('');
  const [newPt, setNewPt] = useState<{
    childId: string;
    routeId: number | null;
    am: boolean;
    pm: boolean;
    weekdays: ParentTransportWeekday[];
    notes: string;
  }>({
    childId: '',
    routeId: null,
    am: true,
    pm: true,
    weekdays: [],
    notes: '',
  });
  const isToday = t.overrideDate === todayDateString();

  const mapDisplayedRoutes = useMemo(() => {
    const pending = buildPendingNamesByAddress(t.unplottedForWeek);
    return filterRoutesForMapDisplay(t.displayedRoutes, {
      campAddress: t.campLocation.address,
      showBlankOpenStops,
      pendingNamesByAddress: pending,
    });
  }, [t.displayedRoutes, t.unplottedForWeek, showBlankOpenStops, t.campLocation.address]);

  const ptRosterOptions = useMemo(() => {
    const q = ptCamperSearch.trim().toLowerCase();
    const onPt = new Set(t.parentTransportCampers.map((c) => c.name.trim().toLowerCase()));
    return t.groupRoster
      .filter((c) => !onPt.has(c.name.trim().toLowerCase()))
      .filter((c) => !q || c.name.toLowerCase().includes(q))
      .slice(0, 80);
  }, [ptCamperSearch, t.groupRoster, t.parentTransportCampers]);

  const hiddenBlankOpenStopCount = useMemo(
    () => t.routes.reduce((sum, r) => sum + countBlankOpenStopsOnRoute(r.stops, t.campLocation.address), 0),
    [t.routes, t.campLocation.address],
  );

  const filteredBusRunEntries = useMemo(() => {
    const q = busRunSearch.trim().toLowerCase();
    if (!q) return t.busRunScheduleEntries;
    return t.busRunScheduleEntries.filter(
      (row) =>
        row.name.toLowerCase().includes(q)
        || row.bus.toLowerCase().includes(q)
        || row.stopName.toLowerCase().includes(q),
    );
  }, [busRunSearch, t.busRunScheduleEntries]);

  const resetNewPtForm = () => {
    setNewPt({
      childId: '',
      routeId: null,
      am: true,
      pm: true,
      weekdays: [],
      notes: '',
    });
    setPtCamperSearch('');
  };

  const togglePtWeekday = (day: ParentTransportWeekday) => {
    setNewPt((prev) => ({
      ...prev,
      weekdays: prev.weekdays.includes(day)
        ? prev.weekdays.filter((d) => d !== day)
        : [...prev.weekdays, day],
    }));
  };

  const confirmRemovePt = (id: number, name: string) => {
    Alert.alert('Remove parent transport?', `${name} will be removed from the PT list.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => t.handleRemoveParentTransport(id) },
    ]);
  };

  const submitNewPt = () => {
    const ok = t.handleAddParentTransport({
      childId: newPt.childId,
      routeId: newPt.routeId,
      am: newPt.am,
      pm: newPt.pm,
      weekdays: newPt.weekdays,
      notes: newPt.notes,
    });
    if (ok) {
      setPtModalOpen(false);
      resetNewPtForm();
    }
  };

  const attendanceWeekRows = configuredEnrollmentWeekRows(t.enrollmentWeekCalendar);

  useFocusEffect(
    useCallback(() => {
      setScreenFocused(true);
      return () => setScreenFocused(false);
    }, []),
  );

  const { locations: liveBusLocations } = useLiveBusLocations(
    companyId,
    t.overrideDate,
    t.timeOfDay,
    activeTab === 'map',
  );

  const liveBuses = liveBusLocations.map((row) => ({
    id: row.id,
    busLabel: row.bus_label,
    latitude: row.latitude,
    longitude: row.longitude,
    userName: row.user_name,
    updatedAt: row.updated_at,
  }));

  const handleShowDirections = async (route: (typeof t.routes)[number]) => {
    const directionStops = routeStopsForTiming(route.stops, t.boardSettings.includeCounselorInRouteTime)
      .filter((s) => Number.isFinite(s.lat) && Number.isFinite(s.lng) && !(Math.abs(s.lat) < 0.0001 && Math.abs(s.lng) < 0.0001));
    if (directionStops.length < 2) {
      Alert.alert('Not enough stops', 'Add at least two stops to generate directions.');
      return;
    }
    const stopLabels = directionStops.map((s) => {
      if (s.address === t.campLocation.address) return 'Camp';
      if (isCounselorPickupStop(s)) return s.name || 'Bus counselor';
      if (isStaffPassengerStop(s)) return s.name || 'Staff passenger';
      return s.camperNames?.join(', ') || s.name;
    });
    const stops = directionStops.map((s) => ({
      name: s.name,
      address: s.address,
      lat: s.lat,
      lng: s.lng,
      pickupTime: s.pickupTime,
    }));
    setDirections({
      open: true,
      bus: route.bus,
      routeName: route.name,
      loading: true,
      error: null,
      totalDistanceMi: 0,
      totalDurationSec: 0,
      steps: [],
      stopLabels,
      stops,
    });
    try {
      const coordinates = directionStops.map((s) => [s.lng, s.lat] as [number, number]);
      const loaded = await loadTurnByTurnSteps(coordinates);
      if (loaded.steps.length === 0) {
        setDirections((prev) => ({
          ...prev,
          loading: false,
          error: loaded.error || 'Turn-by-turn directions are unavailable. Use Open in Google Maps.',
        }));
        return;
      }
      setDirections((prev) => ({
        ...prev,
        loading: false,
        totalDistanceMi: loaded.totalDistanceMi,
        totalDurationSec: loaded.totalDurationSec,
        steps: loaded.steps,
      }));
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setDirections((prev) => ({ ...prev, loading: false, error: msg }));
    }
  };

  const shareDirections = async () => {
    const message = buildTurnByTurnShareText({
      bus: directions.bus,
      routeName: directions.routeName,
      totalDistanceMi: directions.totalDistanceMi,
      totalDurationSec: directions.totalDurationSec,
      steps: directions.steps,
      stopLabels: directions.stopLabels,
      stops: directions.stops,
    });
    await Share.share({ title: `${directions.bus} directions`, message });
  };

  const tabs: { id: Tab; label: string; badge?: number }[] = [
    { id: 'map', label: 'Route Map' },
    { id: 'unplotted', label: 'Unplotted', badge: t.unplottedForWeek.length || undefined },
    { id: 'pt', label: 'Parent Transport', badge: t.parentTransportForWeek.length || undefined },
    { id: 'reports', label: 'Reports' },
  ];

  const toolbarItems = [
    {
      key: 'template',
      label: t.sandboxTransport ? 'Reset sandbox routes' : t.useNsMappoint ? 'Route Template' : 'Add buses',
      icon: 'layers-outline' as const,
      onPress: t.handleApplyRouteTemplate,
      loading: t.applyingTemplate,
    },
    {
      key: 'history',
      label: t.sandboxTransport ? 'Place demo campers' : 'Learned Routes',
      icon: 'time-outline' as const,
      onPress: t.handleApplyHistoricalAssignments,
      loading: t.applyingHistorical,
      disabled: t.unplottedCampers.length === 0,
    },
    ...(t.campminderEnabled
      ? [{ key: 'bulk', label: 'Bulk Upload', icon: 'cloud-upload-outline' as const, onPress: t.openBulkImport }]
      : []),
    { key: 'camper', label: 'Add Camper', icon: 'person-add-outline' as const, onPress: () => t.setAddCamperOpen(true) },
    { key: 'regeo', label: 'Reset pins', icon: 'location-outline' as const, onPress: t.handleRegeocodeAll, loading: t.regeocoding },
    { key: 'route', label: 'Add Route', icon: 'add-circle-outline' as const, onPress: () => { t.setPendingLassoCamperIds([]); t.setAddRouteOpen(true); } },
    {
      key: 'pt',
      label: 'Add PT',
      icon: 'car-outline' as const,
      onPress: () => {
        resetNewPtForm();
        setPtModalOpen(true);
      },
    },
    {
      key: 'busrun',
      label: 'AM/PM schedule',
      icon: 'bus-outline' as const,
      onPress: () => {
        setBusRunSearch('');
        setBusRunModalOpen(true);
      },
    },
    ...(t.draftModeAvailable && !t.routesDraftMode
      ? [
          {
            key: 'draft',
            label: 'Draft Mode',
            icon: 'flask-outline' as const,
            onPress: () => void t.enterRoutesDraftMode(),
          },
        ]
      : []),
    ...(t.draftModeAvailable && t.routesDraftMode
      ? [
          {
            key: 'confirm',
            label: 'Confirm routes',
            icon: 'checkmark-circle-outline' as const,
            onPress: () => void t.confirmRoutesBoard(),
          },
          {
            key: 'discard',
            label: 'Discard draft',
            icon: 'arrow-undo-outline' as const,
            onPress: () => void t.discardRoutesDraft(),
          },
        ]
      : []),
  ];

  const renderScopeDialog = () => (
    <Modal visible={t.scopeDialog.open} transparent animationType="fade">
      <Pressable style={styles.modalBackdrop} onPress={() => t.setScopeDialog((p) => ({ ...p, open: false }))}>
        <Pressable style={styles.modalCard} onPress={(e) => e.stopPropagation()}>
          <Text style={styles.modalTitle}>{t.scopeDialog.title}</Text>
          <Text style={styles.modalDesc}>{t.scopeDialog.description}</Text>
          <View style={styles.modalActions}>
            <TouchableOpacity style={styles.modalBtnOutline} onPress={() => t.setScopeDialog((p) => ({ ...p, open: false }))}>
              <Text style={styles.modalBtnOutlineText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.modalBtnOutline} onPress={() => t.scopeDialog.onChoose('today')}>
              <Text style={styles.modalBtnOutlineText}>Today only</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.modalBtnPrimary} onPress={() => t.scopeDialog.onChoose('permanent')}>
              <Text style={styles.modalBtnPrimaryText}>Permanent</Text>
            </TouchableOpacity>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );

  const renderStopActionModal = () => {
    if (!t.stopAction) return null;
    const { routeId, stopIndex, stop } = t.stopAction;
    if (isCampStop(stop, t.campLocation.address) || isCounselorPickupStop(stop)) return null;
    const pinned = t.isStopPinnedForOptimize(routeId, stop.address);
    const displayStops = t.routes.find((route) => route.id === routeId)?.stops ?? [];
    const fromCore = coreIndexFromDisplayStops(displayStops, stopIndex, t.campLocation.address);
    const canMoveUp =
      fromCore != null
      && coreIndexFromDisplayStops(displayStops, stopIndex - 1, t.campLocation.address) != null;
    const canMoveDown =
      fromCore != null
      && coreIndexFromDisplayStops(displayStops, stopIndex + 1, t.campLocation.address) != null;
    return (
      <Modal visible transparent animationType="slide">
        <Pressable style={styles.modalBackdrop} onPress={() => t.setStopAction(null)}>
          <Pressable style={styles.bottomSheet} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.modalTitle}>{stop.camperNames?.join(', ') || stop.name}</Text>
            <Text style={styles.modalDesc}>{stop.address}</Text>
            {stop.pickupTime ? (
              <Text style={styles.modalDesc}>Pickup {stop.pickupTime}</Text>
            ) : null}
            <TouchableOpacity
              style={styles.sheetBtn}
              onPress={() => {
                t.toggleStopPinForOptimize(routeId, stop.address);
                t.setStopAction(null);
              }}
            >
              <Ionicons name={pinned ? 'pin' : 'pin-outline'} size={18} color={theme.colors.secondary} />
              <Text style={styles.sheetBtnText}>
                {pinned ? 'Unpin for optimize' : 'Pin stop for optimize'}
              </Text>
            </TouchableOpacity>
            {canMoveUp && (
              <TouchableOpacity
                style={styles.sheetBtn}
                onPress={() => {
                  t.handleReorderStop(routeId, stopIndex, stopIndex - 1);
                  t.setStopAction(null);
                }}
              >
                <Ionicons name="arrow-up" size={18} color={theme.colors.secondary} />
                <Text style={styles.sheetBtnText}>Move earlier on route</Text>
              </TouchableOpacity>
            )}
            {canMoveDown && (
              <TouchableOpacity
                style={styles.sheetBtn}
                onPress={() => {
                  t.handleReorderStop(routeId, stopIndex, stopIndex + 1);
                  t.setStopAction(null);
                }}
              >
                <Ionicons name="arrow-down" size={18} color={theme.colors.secondary} />
                <Text style={styles.sheetBtnText}>Move later on route</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={styles.sheetBtn}
              onPress={() => {
                Alert.alert('Move to route', 'Select destination route', [
                  { text: 'Cancel', style: 'cancel' },
                  ...t.routeMeta.map((r) => ({
                    text: r.bus,
                    onPress: () => {
                      if (r.id !== routeId) {
                        t.handleMoveStop(routeId, stopIndex, r.id);
                      } else {
                        t.setStopAction(null);
                      }
                    },
                  })),
                ]);
              }}
            >
              <Ionicons name="swap-horizontal" size={18} color={theme.colors.secondary} />
              <Text style={styles.sheetBtnText}>Move to another route</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.sheetBtn, styles.sheetBtnDanger]}
              onPress={() => t.handleRemoveStop(routeId, stopIndex)}
            >
              <Ionicons name="trash-outline" size={18} color={theme.colors.danger} />
              <Text style={[styles.sheetBtnText, { color: theme.colors.danger }]}>Remove stop</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.sheetBtnCancel} onPress={() => t.setStopAction(null)}>
              <Text style={styles.sheetBtnCancelText}>Close</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>
    );
  };

  const renderMapTab = () => (
    <View style={styles.mapTab}>
      <View style={styles.mapControls}>
        <TouchableOpacity style={styles.dateBtn} onPress={() => setShowDatePicker(true)}>
          <Ionicons name="calendar-outline" size={16} color={theme.colors.secondary} />
          <Text style={styles.dateBtnText}>{t.overrideDate}</Text>
          {isToday && <View style={styles.todayBadge}><Text style={styles.todayBadgeText}>Today</Text></View>}
        </TouchableOpacity>
        {showDatePicker && (
          <DateTimePicker
            value={dateFromYmd(t.overrideDate)}
            mode="date"
            display="default"
            onChange={(_, d) => {
              setShowDatePicker(false);
              if (d) t.setOverrideDate(ymdFromDate(d));
            }}
          />
        )}
        <View style={styles.amPmToggle}>
          <TouchableOpacity
            style={[styles.amPmBtn, t.timeOfDay === 'am' && styles.amPmBtnActive]}
            onPress={() => t.setTimeOfDay('am')}
          >
            <Ionicons name="sunny-outline" size={14} color={t.timeOfDay === 'am' ? theme.colors.text : theme.colors.textSecondary} />
            <Text style={[styles.amPmText, t.timeOfDay === 'am' && styles.amPmTextActive]}>AM</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.amPmBtn, t.timeOfDay === 'pm' && styles.amPmBtnActive]}
            onPress={() => t.setTimeOfDay('pm')}
          >
            <Ionicons name="moon-outline" size={14} color={t.timeOfDay === 'pm' ? theme.colors.text : theme.colors.textSecondary} />
            <Text style={[styles.amPmText, t.timeOfDay === 'pm' && styles.amPmTextActive]}>PM</Text>
          </TouchableOpacity>
        </View>
        {t.transportExceptions.length > 0 && (
          <View style={styles.exceptionBadge}>
            <Text style={styles.exceptionBadgeText}>{t.transportExceptions.length} exceptions</Text>
          </View>
        )}
        <TouchableOpacity style={styles.optimizeBtn} onPress={() => t.handleOptimizeRoutes()} disabled={t.optimizing}>
          {t.optimizing ? <ActivityIndicator size="small" color="#fff" /> : <Ionicons name="sparkles" size={14} color="#fff" />}
          <Text style={styles.optimizeBtnText}>{t.optimizing ? 'Optimizing…' : 'Optimize'}</Text>
        </TouchableOpacity>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.weekPickerRow} contentContainerStyle={styles.weekPickerContent}>
        <TouchableOpacity
          style={[styles.weekChip, t.routeEnrollmentWeek === 'all' && styles.weekChipActive]}
          onPress={() => t.setRouteEnrollmentWeek('all')}
        >
          <Text style={[styles.weekChipText, t.routeEnrollmentWeek === 'all' && styles.weekChipTextActive]}>All</Text>
        </TouchableOpacity>
        {Array.from({ length: DAY_CAMP_ENROLLMENT_WEEKS }, (_, i) => i + 1).map((week) => (
          <TouchableOpacity
            key={week}
            style={[styles.weekChip, t.routeEnrollmentWeek === week && styles.weekChipActive]}
            onPress={() => t.setRouteEnrollmentWeek(week)}
          >
            <Text style={[styles.weekChipText, t.routeEnrollmentWeek === week && styles.weekChipTextActive]}>
              W{week}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
      {t.activeRouteEnrollmentWeek != null && (
        <Text style={styles.weekHint}>
          {formatEnrollmentWeekLabel(t.activeRouteEnrollmentWeek, t.enrollmentWeekCalendar)} · week riders only
        </Text>
      )}

      {t.transportExceptions.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.exceptionsScroll}>
          {t.transportExceptions.slice(0, 8).map((ex, i) => (
            <View key={`${ex.source}-${ex.camperName}-${i}`} style={styles.exceptionChip}>
              <Text style={styles.exceptionChipText} numberOfLines={1}>{ex.camperName}: {ex.label}</Text>
            </View>
          ))}
        </ScrollView>
      )}

      {!canViewAll ? (
        <BusLocationSharingSection
          companyId={companyId}
          season={t.season}
          runDate={t.overrideDate}
          timeOfDay={t.timeOfDay}
          routes={shareRoutes}
          assignedBus={assignedBus}
          screenFocused={screenFocused}
        />
      ) : null}

      <View style={styles.mapRow}>
        <View style={[styles.mapContainer, !showRouteSheet && styles.mapContainerFull]}>
          {t.boardLoading && (
            <View style={styles.mapLoading}>
              <ActivityIndicator color={theme.colors.secondary} />
              <Text style={styles.mapLoadingText}>Loading board…</Text>
            </View>
          )}
          <TransportRouteMapNative
            routes={mapDisplayedRoutes}
            allRoutes={t.allRoutes}
            unplottedCampers={t.unplottedForWeek}
            focusPoint={mapFocus}
            liveBuses={liveBuses}
            campAddress={t.campLocation.address}
            campLat={t.campLocation.lat}
            campLng={t.campLocation.lng}
            onAssignCamper={t.handleAssignCamperToRoute}
            onAssignCampers={t.handleAssignCampersToRoute}
            onRequestNewRouteForCampers={t.handleRequestNewRouteForCampers}
            onStopPress={(routeId, stopIndex, stop) => t.setStopAction({ routeId, stopIndex, stop })}
            onUnplottedPress={(camperId) => {
              Alert.alert('Assign camper', 'Choose a route', [
                { text: 'Cancel', style: 'cancel' },
                ...t.routeMeta.map((r) => ({
                  text: r.bus,
                  onPress: () => t.handleAssignCamperToRoute(camperId, r.id),
                })),
              ]);
            }}
          />
          <TouchableOpacity style={styles.mapExpandBtn} onPress={() => setMapExpanded(true)}>
            <Ionicons name="expand-outline" size={18} color={theme.colors.text} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.routeSheetToggle} onPress={() => setShowRouteSheet((v) => !v)}>
            <Ionicons name={showRouteSheet ? 'chevron-down' : 'chevron-up'} size={18} color={theme.colors.text} />
            <Text style={styles.routeSheetToggleText}>{showRouteSheet ? 'Hide routes' : 'Show routes'}</Text>
          </TouchableOpacity>
        </View>
      </View>

      {showRouteSheet && (
        <View style={styles.routeSheet}>
          <TextInput
            style={styles.input}
            placeholder="Find camper or address"
            value={stopSearch}
            onChangeText={setStopSearch}
          />
          {stopSearchHits.length > 0 ? (
            <ScrollView style={styles.stopSearchHits} nestedScrollEnabled keyboardShouldPersistTaps="handled">
              {stopSearchHits.map((hit) => (
                <TouchableOpacity
                  key={hit.key}
                  style={styles.stopSearchHit}
                  onPress={() => {
                    if (hit.routeId != null) t.selectRouteOnMap(hit.routeId);
                    setMapFocus({ lat: hit.lat, lng: hit.lng, key: `${hit.key}-${Date.now()}` });
                  }}
                >
                  <Text style={styles.stopSearchHitTitle} numberOfLines={1}>{hit.label}</Text>
                  <Text style={styles.stopSearchHitSub} numberOfLines={1}>{hit.sub}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          ) : null}
          <View style={styles.routeSheetHeader}>
            <Text style={styles.routeSheetTitle}>
              {t.timeOfDay === 'am' ? 'AM Routes (→ Camp)' : 'PM Routes (Camp →)'}
            </Text>
            <View style={styles.routeSheetActions}>
              <TouchableOpacity onPress={t.hideAllRoutes}><Text style={styles.linkText}>Hide all</Text></TouchableOpacity>
              <TouchableOpacity onPress={t.showAllRoutes}><Text style={styles.linkText}>Show all</Text></TouchableOpacity>
            </View>
          </View>
          <View style={styles.blankOpenToggleRow}>
            <Text style={styles.blankOpenToggleLabel}>Empty open stops</Text>
            <Switch
              value={showBlankOpenStops}
              onValueChange={setShowBlankOpenStops}
              trackColor={{ false: theme.colors.border, true: theme.colors.secondary }}
            />
            {!showBlankOpenStops && hiddenBlankOpenStopCount > 0 ? (
              <Text style={styles.blankOpenHiddenHint}>
                {hiddenBlankOpenStopCount} hidden
              </Text>
            ) : null}
          </View>
          <FlatList
            data={t.routes}
            keyExtractor={(r) => String(r.id)}
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.routeList}
            renderItem={({ item: r }) => {
              const isVisible = t.visibleRoutes.includes(r.id);
              const core = t.coreStops[r.id] || [];
              const blankOpenOnRoute = countBlankOpenStopsOnRoute(r.stops, t.campLocation.address);
              return (
                <TouchableOpacity
                  style={[styles.routeCard, isVisible && styles.routeCardActive, { borderLeftColor: r.color }]}
                  onPress={() => t.selectRouteOnMap(r.id)}
                >
                  <View style={styles.routeCardHeader}>
                    <View style={[styles.routeDot, { backgroundColor: r.color }]} />
                    <Text style={styles.routeBus} numberOfLines={1}>{r.bus}</Text>
                    <TouchableOpacity onPress={() => void handleShowDirections(r)}>
                      <Ionicons name="map-outline" size={16} color={theme.colors.icon} />
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => t.setEditRoute({
                      id: r.id,
                      name: r.name,
                      bus: r.bus,
                      departure: r.departure,
                      status: r.status,
                      color: r.color,
                      capacity: r.capacity,
                      counselorName: r.counselorPickup?.name ?? '',
                      counselorAddress: r.counselorPickup?.address ?? '',
                      counselorStaffId: r.counselorPickup?.staffId ?? null,
                    })}>
                      <Ionicons name="create-outline" size={16} color={theme.colors.icon} />
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => t.moveBus(r.id, -1)} disabled={t.routeMeta[0]?.id === r.id}>
                      <Ionicons name="chevron-back" size={16} color={theme.colors.icon} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => t.moveBus(r.id, 1)}
                      disabled={t.routeMeta[t.routeMeta.length - 1]?.id === r.id}
                    >
                      <Ionicons name="chevron-forward" size={16} color={theme.colors.icon} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() =>
                        setGuestStop({ open: true, routeId: r.id, name: '', address: '', saving: false })
                      }
                    >
                      <Ionicons name="add" size={16} color={theme.colors.icon} />
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => t.handleOptimizeRoutes(r.id)} disabled={t.optimizing}>
                      <Ionicons name="sparkles-outline" size={16} color={theme.colors.icon} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => void t.handleOptimizeRouteFromFirstStop(r.id)}
                      disabled={t.optimizing}
                    >
                      <Ionicons name="navigate-outline" size={16} color={theme.colors.icon} />
                    </TouchableOpacity>
                  </View>
                  <Text style={styles.routeName} numberOfLines={1}>{r.name}</Text>
                  <Text style={styles.routeMeta}>
                    {core.length} stops · {r.campers}/{r.capacity}
                    {t.pinnedKeysForRoute(r.id).length > 0
                      ? ` · ${t.pinnedKeysForRoute(r.id).length} pinned`
                      : ''}
                  </Text>
                  {isVisible && r.stops.length > 0 && (
                    <ScrollView style={styles.stopList} nestedScrollEnabled>
                      {r.stops.map((stop, i) => {
                        const isCamp = isCampStop(stop, t.campLocation.address);
                        const isCounselor = isCounselorPickupStop(stop);
                        const isStaff = isStaffPassengerStop(stop);
                        const stopLines = routeStopListLines(stop, { isCamp });
                        if (!showBlankOpenStops && !isCamp && !isCounselor && isBlankOpenRouteStop(stopLines)) {
                          return null;
                        }
                        return (
                          <TouchableOpacity
                            key={i}
                            style={styles.stopRow}
                            onPress={() => !isCamp && !isCounselor && t.setStopAction({ routeId: r.id, stopIndex: i, stop })}
                          >
                            <View
                              style={[
                                styles.stopNumber,
                                { backgroundColor: isCamp ? '#16a34a' : isCounselor ? '#0f766e' : isStaff ? '#7c3aed' : r.color },
                              ]}
                            >
                              <Text style={styles.stopNumberText}>{getRouteStopLabel(r.stops, i)}</Text>
                            </View>
                            {!isCamp && !isCounselor && t.isStopPinnedForOptimize(r.id, stop.address) ? (
                              <Ionicons name="pin" size={12} color={theme.colors.secondary} style={styles.stopPinIcon} />
                            ) : null}
                            <View style={styles.stopTextCol}>
                              <Text
                                style={[
                                  styles.stopName,
                                  stopLines.isOpenStop && stopLines.camperNames.length === 0 && styles.stopNameMuted,
                                ]}
                                numberOfLines={2}
                              >
                                {stopLines.title}
                              </Text>
                              {stopLines.subtitle ? (
                                <Text
                                  style={[
                                    styles.stopSubtitle,
                                    stopLines.isOpenStop && styles.stopSubtitleOpen,
                                  ]}
                                  numberOfLines={2}
                                >
                                  {stopLines.subtitle}
                                </Text>
                              ) : null}
                            </View>
                            {stop.pickupTime ? <Text style={styles.stopTime}>{stop.pickupTime}</Text> : null}
                          </TouchableOpacity>
                        );
                      })}
                      {!showBlankOpenStops && blankOpenOnRoute > 0 ? (
                        <TouchableOpacity onPress={() => setShowBlankOpenStops(true)}>
                          <Text style={styles.showBlankOpenLink}>
                            Show {blankOpenOnRoute} empty open {blankOpenOnRoute === 1 ? 'stop' : 'stops'}
                          </Text>
                        </TouchableOpacity>
                      ) : null}
                    </ScrollView>
                  )}
                </TouchableOpacity>
              );
            }}
          />
        </View>
      )}
    </View>
  );

  const renderUnplottedTab = () => (
    <ScrollView style={styles.tabContent} contentContainerStyle={styles.unplottedContent}>
      <View style={styles.unplottedToolbar}>
        <TouchableOpacity style={styles.toolChip} onPress={t.pickUnplottedCsv}>
          <Ionicons name="cloud-upload-outline" size={16} color={theme.colors.secondary} />
          <Text style={styles.toolChipText}>Import CSV</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.toolChipPrimary} onPress={() => t.setAddCamperOpen(true)}>
          <Ionicons name="person-add-outline" size={16} color="#fff" />
          <Text style={styles.toolChipPrimaryText}>Add Camper</Text>
        </TouchableOpacity>
      </View>
      {t.activeRouteEnrollmentWeek != null && (
        <Text style={styles.weekHint}>
          Unplotted campers for {formatEnrollmentWeekLabel(t.activeRouteEnrollmentWeek, t.enrollmentWeekCalendar)}
        </Text>
      )}
      {t.unplottedForWeek.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyText}>
            {t.unplottedCampers.length === 0
              ? 'All campers have been assigned to routes!'
              : 'No unplotted campers for this enrollment week.'}
          </Text>
        </View>
      ) : (
        t.unplottedForWeek.map((c) => (
          <View key={c.id} style={styles.camperCard}>
            <View style={styles.camperCardHeader}>
              <View style={styles.camperIcon}>
                <Ionicons name="person" size={16} color="#8b5cf6" />
              </View>
              <View style={styles.camperInfo}>
                <View style={styles.camperTitleRow}>
                  <Text style={styles.camperName}>{c.name}</Text>
                  <TouchableOpacity onPress={() => t.handleRemoveUnplotted(c.id)}>
                    <Ionicons name="close" size={18} color={theme.colors.icon} />
                  </TouchableOpacity>
                </View>
                <Text style={styles.camperAddress} numberOfLines={2}>{c.address || 'No address'}</Text>
                <Text style={styles.camperMeta}>Age {c.age} · {c.session}</Text>
                <TouchableOpacity
                  style={styles.assignBtn}
                  onPress={() => {
                    Alert.alert('Assign to route', c.name, [
                      { text: 'Cancel', style: 'cancel' },
                      ...t.routeMeta.map((r) => ({
                        text: r.bus,
                        onPress: () => t.handleAssignCamperToRoute(c.id, r.id),
                      })),
                    ]);
                  }}
                >
                  <Text style={styles.assignBtnText}>Assign to route…</Text>
                  <Ionicons name="chevron-down" size={14} color={theme.colors.secondary} />
                </TouchableOpacity>
              </View>
            </View>
          </View>
        ))
      )}
    </ScrollView>
  );

  const renderPtTab = () => (
    <ScrollView style={styles.tabContent} contentContainerStyle={styles.unplottedContent}>
      <TouchableOpacity
        style={styles.ptAddBtn}
        onPress={() => {
          resetNewPtForm();
          setPtModalOpen(true);
        }}
      >
        <Ionicons name="add-circle-outline" size={18} color={theme.colors.secondary} />
        <Text style={styles.ptAddBtnText}>Add parent transport camper</Text>
      </TouchableOpacity>
      <Text style={styles.weekHint}>
        Parent drop-off / pick-up. Optional bus ties PT into that bus attendance; PT only appears on Car Report.
      </Text>
      {t.activeRouteEnrollmentWeek != null && (
        <Text style={styles.weekHint}>
          Filtered for{' '}
          {formatEnrollmentWeekLabel(t.activeRouteEnrollmentWeek, t.enrollmentWeekCalendar)}
        </Text>
      )}
      {t.parentTransportForWeek.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyText}>
            {t.parentTransportCampers.length > 0
              ? `No PT campers match this week filter (${t.parentTransportCampers.length} on the board — set Route Map week to All or another week).`
              : 'No parent transport campers on the board.'}
          </Text>
        </View>
      ) : (
        <>
          {t.parentTransportNoBusForWeek.length > 0 && (
            <Text style={styles.ptSectionTitle}>PT only (no bus)</Text>
          )}
          {t.parentTransportNoBusForWeek.map((c) => (
            <View key={`pt-nobus-${c.id}`} style={styles.ptCard}>
              <View style={styles.ptCardHeader}>
                <Text style={[styles.camperName, styles.ptCardTitle]}>{c.name}</Text>
                <TouchableOpacity onPress={() => confirmRemovePt(c.id, c.name)} hitSlop={8}>
                  <Ionicons name="trash-outline" size={18} color={theme.colors.danger} />
                </TouchableOpacity>
              </View>
              <Text style={styles.ptMeta}>{parentTransportBusLabel(c, t.routeMeta)}</Text>
              <Text style={styles.ptSchedule}>{formatParentTransportSchedule(c)}</Text>
              {c.notes ? <Text style={styles.ptNotes}>{c.notes}</Text> : null}
            </View>
          ))}
          {t.routeMeta.map((route) => {
            const assigned = t.parentTransportForWeek.filter((c) => c.routeId === route.id);
            if (!assigned.length) return null;
            return (
              <View key={`pt-route-${route.id}`}>
                <Text style={styles.ptSectionTitle}>{route.bus}</Text>
                {assigned.map((c) => (
                  <View key={`pt-${c.id}`} style={styles.ptCard}>
                    <View style={styles.ptCardHeader}>
                      <Text style={[styles.camperName, styles.ptCardTitle]}>{c.name}</Text>
                      <TouchableOpacity onPress={() => confirmRemovePt(c.id, c.name)} hitSlop={8}>
                        <Ionicons name="trash-outline" size={18} color={theme.colors.danger} />
                      </TouchableOpacity>
                    </View>
                    <Text style={styles.ptSchedule}>{formatParentTransportSchedule(c)}</Text>
                    {c.notes ? <Text style={styles.ptNotes}>{c.notes}</Text> : null}
                  </View>
                ))}
              </View>
            );
          })}
        </>
      )}
    </ScrollView>
  );

  const renderReportsTab = () => (
    <ScrollView style={styles.tabContent} contentContainerStyle={styles.reportsContent}>
      <View style={styles.reportDateRow}>
        <TouchableOpacity style={styles.dateBtn} onPress={() => setShowDatePicker(true)}>
          <Ionicons name="calendar-outline" size={16} color={theme.colors.secondary} />
          <Text style={styles.dateBtnText}>{t.overrideDate}</Text>
        </TouchableOpacity>
        <Text style={styles.reportHint}>Season {t.season} · {t.timeOfDay.toUpperCase()} run</Text>
      </View>
      {attendanceWeekRows.length > 0 ? (
        <View style={styles.attendanceWeekBlock}>
          <Text style={styles.attendanceWeekLabel}>Attendance week (bubble sheets)</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {attendanceWeekRows.map((row) => {
              const selected =
                (t.attendanceWeekOverride ?? t.enrollmentWeekForReport) === row.weekNumber;
              return (
                <TouchableOpacity
                  key={row.weekNumber}
                  style={[styles.weekChip, selected && styles.weekChipActive]}
                  onPress={() => t.setAttendanceWeekOverride(row.weekNumber)}
                >
                  <Text style={[styles.weekChipText, selected && styles.weekChipTextActive]}>
                    {formatEnrollmentWeekLabel(row.weekNumber, t.enrollmentWeekCalendar)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
          {t.enrollmentWeekForReport != null && (
            <Text style={styles.reportHint}>
              Reports use {formatEnrollmentWeekLabel(t.enrollmentWeekForReport, t.enrollmentWeekCalendar)}
            </Text>
          )}
        </View>
      ) : (
        <Text style={styles.reportWeekWarning}>
          Enrollment weeks not configured — set dates on Group Bubble Sheets first.
        </Text>
      )}
      <TouchableOpacity
        style={styles.digitalAttendanceCard}
        onPress={() => navigation.navigate('DayCampModule', { moduleId: 'bus-attendance' })}
      >
        <View style={styles.digitalAttendanceText}>
          <Text style={styles.digitalAttendanceTitle}>Digital bus attendance (required)</Text>
          <Text style={styles.digitalAttendanceDesc}>
            Mark Present / Absent on each bus — saves to the system. Bubble sheet print below is optional backup.
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={theme.colors.secondary} />
      </TouchableOpacity>
      {DAY_CAMP_REPORTS.map((r) => (
        <TouchableOpacity key={r.name} style={styles.reportCard} onPress={() => t.handleGenerateReport(r.name)}>
          <Text style={styles.reportTitle}>{r.name}</Text>
          <Text style={styles.reportDesc}>{r.desc}</Text>
          <Ionicons name="share-outline" size={18} color={theme.colors.secondary} style={styles.reportShareIcon} />
        </TouchableOpacity>
      ))}
    </ScrollView>
  );

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.openDrawer()} style={styles.menuBtn}>
          <Ionicons name="menu" size={24} color={theme.colors.text} />
        </TouchableOpacity>
        <View style={styles.headerText}>
          <Text style={styles.title}>Transport</Text>
          <Text style={styles.subtitle}>Bus routes, maps, coordination, and travel reports</Text>
        </View>
        <View style={styles.headerStats}>
          {t.referenceStatus && (
            <View style={styles.referenceBadge}>
              <Ionicons name="server-outline" size={14} color={theme.colors.secondary} />
              <Text style={styles.referenceBadgeText} numberOfLines={2}>
                {t.referenceStatus.loaded
                  ? `${t.referenceStatus.referenceSeason} · ${t.referenceStatus.priorCount} priors`
                  : 'No reference dataset'}
              </Text>
            </View>
          )}
          <View style={styles.totalBadge}>
            <Ionicons name="people" size={16} color={theme.colors.secondary} />
            <View>
              <Text style={styles.totalLabel}>Total Campers</Text>
              <Text style={styles.totalValue}>
                {t.totalCampers.total}
                <Text style={styles.totalSub}> ({t.totalCampers.assigned} routed · {t.totalCampers.unplotted} unplotted)</Text>
              </Text>
            </View>
          </View>
        </View>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.toolbar} contentContainerStyle={styles.toolbarContent}>
        {toolbarItems.map((item) => (
          <TouchableOpacity
            key={item.key}
            style={[styles.toolbarBtn, item.disabled && styles.toolbarBtnDisabled]}
            onPress={item.onPress}
            disabled={item.loading || item.disabled}
          >
            {item.loading ? (
              <ActivityIndicator size="small" color={theme.colors.secondary} />
            ) : (
              <Ionicons name={item.icon} size={16} color={theme.colors.secondary} />
            )}
            <Text style={styles.toolbarBtnText}>{item.label}</Text>
          </TouchableOpacity>
        ))}
        <TouchableOpacity style={styles.toolbarBtn} onPress={() => setShowOverflow(true)}>
          <Ionicons name="ellipsis-horizontal" size={16} color={theme.colors.secondary} />
          <Text style={styles.toolbarBtnText}>More</Text>
        </TouchableOpacity>
      </ScrollView>

      {t.draftModeAvailable && t.routesDraftMode ? (
        <View style={styles.draftBanner}>
          <Ionicons name="flask" size={16} color="#5b21b6" />
          <Text style={styles.draftBannerText}>
            Draft mode — changes are not final until you confirm or discard.
          </Text>
        </View>
      ) : null}
      {t.draftModeAvailable && t.routesConfirmed && !t.routesDraftMode ? (
        <View style={styles.confirmedBanner}>
          <Ionicons name="checkmark-circle" size={16} color="#047857" />
          <Text style={styles.confirmedBannerText}>Routes confirmed for season {t.season}</Text>
        </View>
      ) : null}

      <View style={styles.tabs}>
        {tabs.map((tab) => (
          <TouchableOpacity
            key={tab.id}
            style={[styles.tab, activeTab === tab.id && styles.tabActive]}
            onPress={() => setActiveTab(tab.id)}
          >
            <Text style={[styles.tabText, activeTab === tab.id && styles.tabTextActive]}>{tab.label}</Text>
            {tab.badge != null && tab.badge > 0 && (
              <View style={styles.tabBadge}><Text style={styles.tabBadgeText}>{tab.badge}</Text></View>
            )}
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.tabPanel}>
        {activeTab === 'map' && renderMapTab()}
        {activeTab === 'unplotted' && renderUnplottedTab()}
        {activeTab === 'pt' && renderPtTab()}
        {activeTab === 'reports' && renderReportsTab()}
      </View>

      <Modal visible={guestStop.open} transparent animationType="slide">
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setGuestStop((prev) => ({ ...prev, open: false, saving: false }))}
        >
          <Pressable style={styles.modalCard} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.modalTitle}>Add staff passenger</Text>
            <Text style={styles.modalDesc}>
              Staff riding this bus. They show on the route and the bus route summary as a passenger, not as a camper.
            </Text>
            <TextInput
              style={styles.input}
              placeholder="Staff name"
              value={guestStop.name}
              onChangeText={(name) => setGuestStop((prev) => ({ ...prev, name }))}
            />
            <TextInput
              style={styles.input}
              placeholder="Address"
              value={guestStop.address}
              onChangeText={(address) => setGuestStop((prev) => ({ ...prev, address }))}
            />
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.modalBtnOutline}
                onPress={() => setGuestStop((prev) => ({ ...prev, open: false, saving: false }))}
              >
                <Text style={styles.modalBtnOutlineText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.modalBtnPrimary}
                disabled={guestStop.saving}
                onPress={() => {
                  if (guestStop.routeId == null) return;
                  setGuestStop((prev) => ({ ...prev, saving: true }));
                  void t.addGuestStop(guestStop.routeId, guestStop.name, guestStop.address).then((ok) => {
                    if (ok) {
                      setGuestStop({ open: false, routeId: null, name: '', address: '', saving: false });
                    } else {
                      setGuestStop((prev) => ({ ...prev, saving: false }));
                    }
                  });
                }}
              >
                <Text style={styles.modalBtnPrimaryText}>{guestStop.saving ? 'Adding…' : 'Add stop'}</Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Add Route Modal */}
      <Modal visible={t.addRouteOpen} transparent animationType="slide">
        <Pressable style={styles.modalBackdrop} onPress={() => t.setAddRouteOpen(false)}>
          <Pressable style={styles.modalCard} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.modalTitle}>
              {t.pendingLassoCamperIds.length > 0 ? 'New bus for circled campers' : 'Add Route'}
            </Text>
            {t.pendingLassoCamperIds.length > 0 ? (
              <Text style={styles.weekHint}>
                This bus will get {t.pendingLassoCamperIds.length} circled camper{t.pendingLassoCamperIds.length === 1 ? '' : 's'} after you create it.
              </Text>
            ) : null}
            <TextInput style={styles.input} placeholder="Route name" value={t.newRoute.name} onChangeText={(v) => t.setNewRoute((p) => ({ ...p, name: v }))} />
            <TextInput style={styles.input} placeholder="Bus name" value={t.newRoute.bus} onChangeText={(v) => t.setNewRoute((p) => ({ ...p, bus: v }))} />
            <TextInput style={styles.input} placeholder="Departure (optional)" value={t.newRoute.departure} onChangeText={(v) => t.setNewRoute((p) => ({ ...p, departure: v }))} />
            <TextInput style={styles.input} placeholder="Capacity" keyboardType="number-pad" value={String(t.newRoute.capacity)} onChangeText={(v) => t.setNewRoute((p) => ({ ...p, capacity: parseInt(v, 10) || 50 }))} />
            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.modalBtnOutline} onPress={() => { t.setPendingLassoCamperIds([]); t.setAddRouteOpen(false); }}><Text style={styles.modalBtnOutlineText}>Cancel</Text></TouchableOpacity>
              <TouchableOpacity style={styles.modalBtnPrimary} onPress={t.handleAddRoute}><Text style={styles.modalBtnPrimaryText}>Add Route</Text></TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Add Camper Modal */}
      <Modal visible={t.addCamperOpen} transparent animationType="slide">
        <Pressable style={styles.modalBackdrop} onPress={() => t.setAddCamperOpen(false)}>
          <Pressable style={styles.modalCard} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.modalTitle}>Add Camper</Text>
            <TextInput style={styles.input} placeholder="Name" value={t.newUnplotted.name} onChangeText={(v) => t.setNewUnplotted((p) => ({ ...p, name: v }))} />
            <TextInput style={styles.input} placeholder="Home address" value={t.newUnplotted.address} onChangeText={(v) => t.setNewUnplotted((p) => ({ ...p, address: v }))} />
            <View style={styles.inputRow}>
              <TextInput style={[styles.input, styles.inputHalf]} placeholder="Age" keyboardType="number-pad" value={String(t.newUnplotted.age)} onChangeText={(v) => t.setNewUnplotted((p) => ({ ...p, age: Number(v) || 10 }))} />
              <TextInput style={[styles.input, styles.inputHalf]} placeholder="Session" value={t.newUnplotted.session} onChangeText={(v) => t.setNewUnplotted((p) => ({ ...p, session: v }))} />
            </View>
            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.modalBtnOutline} onPress={() => t.setAddCamperOpen(false)}><Text style={styles.modalBtnOutlineText}>Cancel</Text></TouchableOpacity>
              <TouchableOpacity style={styles.modalBtnPrimary} onPress={() => void t.handleAddUnplottedCamper()}><Text style={styles.modalBtnPrimaryText}>Add Camper</Text></TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Edit Route Modal */}
      <Modal visible={!!t.editRoute} transparent animationType="slide">
        <Pressable style={styles.modalBackdrop} onPress={() => t.setEditRoute(null)}>
          <Pressable style={[styles.modalCard, styles.modalCardTall]} onPress={(e) => e.stopPropagation()}>
            {t.editRoute && (
              <>
                <Text style={styles.modalTitle}>Edit Route</Text>
                <TextInput style={styles.input} placeholder="Route name" value={t.editRoute.name} onChangeText={(v) => t.setEditRoute({ ...t.editRoute!, name: v })} />
                <TextInput style={styles.input} placeholder="Bus name" value={t.editRoute.bus} onChangeText={(v) => t.setEditRoute({ ...t.editRoute!, bus: v })} />
                <TextInput style={styles.input} placeholder="Departure" value={t.editRoute.departure} onChangeText={(v) => t.setEditRoute({ ...t.editRoute!, departure: v })} />
                <TextInput style={styles.input} placeholder="Capacity" keyboardType="number-pad" value={String(t.editRoute.capacity)} onChangeText={(v) => t.setEditRoute({ ...t.editRoute!, capacity: parseInt(v, 10) || 0 })} />
                <Text style={styles.modalDesc}>Bus counselor pickup — first AM, last PM. Not a camper.</Text>
                <TextInput style={styles.input} placeholder="Counselor name" value={t.editRoute.counselorName} onChangeText={(v) => t.setEditRoute({ ...t.editRoute!, counselorName: v })} />
                <TextInput style={styles.input} placeholder="Counselor home address" value={t.editRoute.counselorAddress} onChangeText={(v) => t.setEditRoute({ ...t.editRoute!, counselorAddress: v })} />
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.colorRow}>
                  {ROUTE_COLORS.map((color) => (
                    <TouchableOpacity
                      key={color}
                      style={[styles.colorSwatch, { backgroundColor: color }, t.editRoute!.color === color && styles.colorSwatchActive]}
                      onPress={() => t.setEditRoute({ ...t.editRoute!, color })}
                    />
                  ))}
                </ScrollView>
                <View style={styles.modalActions}>
                  <TouchableOpacity style={styles.modalBtnDanger} onPress={t.handleDeleteEditRoute}><Text style={styles.modalBtnDangerText}>Delete</Text></TouchableOpacity>
                  <TouchableOpacity style={styles.modalBtnOutline} onPress={() => t.setEditRoute(null)}><Text style={styles.modalBtnOutlineText}>Cancel</Text></TouchableOpacity>
                  <TouchableOpacity style={styles.modalBtnPrimary} onPress={() => void t.handleSaveEditRoute()}><Text style={styles.modalBtnPrimaryText}>Save</Text></TouchableOpacity>
                </View>
              </>
            )}
          </Pressable>
        </Pressable>
      </Modal>

      {/* Bulk Import Modal */}
      <Modal visible={t.bulkImport.open} transparent animationType="slide">
        <Pressable style={styles.modalBackdrop} onPress={() => !t.bulkImport.running && t.setBulkImport((p) => ({ ...p, open: false }))}>
          <Pressable style={[styles.modalCard, styles.modalCardTall]} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.modalTitle}>Bulk Upload Addresses</Text>
            <View style={styles.segmentRow}>
              {(['campers', 'stops', 'staff'] as const).map((target) => (
                <TouchableOpacity
                  key={target}
                  style={[styles.segmentBtn, t.bulkImport.target === target && styles.segmentBtnActive]}
                  onPress={() => t.setBulkImport((p) => ({ ...p, target }))}
                >
                  <Text style={[styles.segmentText, t.bulkImport.target === target && styles.segmentTextActive]}>{target}</Text>
                </TouchableOpacity>
              ))}
            </View>
            {t.bulkImport.target === 'stops' && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.routePickRow}>
                {t.routeMeta.map((r) => (
                  <TouchableOpacity
                    key={r.id}
                    style={[styles.routePickChip, t.bulkImport.routeId === r.id && styles.routePickChipActive]}
                    onPress={() => t.setBulkImport((p) => ({ ...p, routeId: r.id }))}
                  >
                    <Text style={styles.routePickText}>{r.bus}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            )}
            <View style={styles.segmentRow}>
              {(['append', 'replace'] as const).map((mode) => (
                <TouchableOpacity
                  key={mode}
                  style={[styles.segmentBtn, t.bulkImport.mode === mode && styles.segmentBtnActive]}
                  onPress={() => t.setBulkImport((p) => ({ ...p, mode }))}
                >
                  <Text style={[styles.segmentText, t.bulkImport.mode === mode && styles.segmentTextActive]}>{mode}</Text>
                </TouchableOpacity>
              ))}
            </View>
            {t.bulkImport.running && (
              <Text style={styles.progressText}>
                Geocoding {t.bulkImport.progress.done}/{t.bulkImport.progress.total}…
              </Text>
            )}
            {!t.bulkImport.running && t.bulkImport.log.ok + t.bulkImport.log.failed > 0 && (
              <Text style={styles.progressText}>
                {t.bulkImport.log.ok} added · {t.bulkImport.log.skipped} skipped · {t.bulkImport.log.failed} failed
              </Text>
            )}
            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.modalBtnOutline} onPress={() => t.setBulkImport((p) => ({ ...p, open: false }))} disabled={t.bulkImport.running}>
                <Text style={styles.modalBtnOutlineText}>Close</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalBtnPrimary} onPress={() => void t.pickBulkCsv()} disabled={t.bulkImport.running}>
                <Text style={styles.modalBtnPrimaryText}>{t.bulkImport.running ? 'Importing…' : 'Pick CSV'}</Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Optimize Preview Modal */}
      <Modal visible={t.optimizePreview.open} transparent animationType="slide">
        <Pressable style={styles.modalBackdrop} onPress={() => t.setOptimizePreview((p) => ({ ...p, open: false }))}>
          <Pressable style={[styles.modalCard, styles.modalCardTall]} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.modalTitle}>Route Optimization Preview</Text>
            <View style={styles.optimizeStats}>
              <View style={styles.optimizeStat}><Text style={styles.optimizeStatLabel}>Before</Text><Text style={styles.optimizeStatValue}>{t.optimizePreview.beforeMiles.toFixed(1)} mi</Text></View>
              <View style={styles.optimizeStat}><Text style={styles.optimizeStatLabel}>After</Text><Text style={[styles.optimizeStatValue, { color: theme.colors.secondary }]}>{t.optimizePreview.afterMiles.toFixed(1)} mi</Text></View>
              <View style={styles.optimizeStat}><Text style={styles.optimizeStatLabel}>Saved</Text><Text style={[styles.optimizeStatValue, { color: theme.colors.success }]}>{Math.max(0, t.optimizePreview.beforeMiles - t.optimizePreview.afterMiles).toFixed(1)} mi</Text></View>
            </View>
            <ScrollView style={styles.optimizeList}>
              {t.optimizePreview.perRoute.filter((p) => p.changed).map((p) => {
                const selected = t.optimizePreview.selectedRouteIds.includes(p.id);
                return (
                  <TouchableOpacity
                    key={p.id}
                    style={[styles.optimizeRow, selected && styles.optimizeRowSelected]}
                    onPress={() =>
                      t.setOptimizePreview((prev) => ({
                        ...prev,
                        selectedRouteIds: selected
                          ? prev.selectedRouteIds.filter((id) => id !== p.id)
                          : [...prev.selectedRouteIds, p.id],
                      }))
                    }
                  >
                    <Ionicons name={selected ? 'checkbox' : 'square-outline'} size={18} color={theme.colors.secondary} />
                    <View style={styles.optimizeRowText}>
                      <Text style={styles.optimizeRowTitle}>{p.bus}</Text>
                      <Text style={styles.optimizeRowSub}>{p.beforeMi.toFixed(1)} → {p.afterMi.toFixed(1)} mi{p.addedCampers.length ? ` · +${p.addedCampers.length} campers` : ''}</Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.modalBtnOutline} onPress={() => t.setOptimizePreview((p) => ({ ...p, open: false }))}><Text style={styles.modalBtnOutlineText}>Cancel</Text></TouchableOpacity>
              <TouchableOpacity style={styles.modalBtnPrimary} onPress={t.applyOptimization}><Text style={styles.modalBtnPrimaryText}>Apply Selected</Text></TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Add Parent Transport */}
      <Modal visible={ptModalOpen} transparent animationType="slide">
        <Pressable style={styles.modalBackdrop} onPress={() => setPtModalOpen(false)}>
          <Pressable style={[styles.modalCard, styles.modalCardTall]} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.modalTitle}>Add parent transport</Text>
            <Text style={styles.modalDesc}>
              AM/PM and weekdays. Bus optional — PT only for Car Report without a bus.
            </Text>
            <TextInput
              style={styles.input}
              placeholder="Search roster…"
              value={ptCamperSearch}
              onChangeText={setPtCamperSearch}
            />
            <Text style={styles.fieldLabel}>Camper</Text>
            <ScrollView style={styles.ptRosterList} nestedScrollEnabled>
              {ptRosterOptions.length === 0 ? (
                <Text style={styles.emptyText}>No matching campers (or already on PT).</Text>
              ) : (
                ptRosterOptions.map((c) => (
                  <TouchableOpacity
                    key={c.id}
                    style={[styles.ptRosterRow, newPt.childId === c.id && styles.ptRosterRowActive]}
                    onPress={() => setNewPt((p) => ({ ...p, childId: c.id }))}
                  >
                    <Text style={styles.ptRosterName}>{c.name}</Text>
                    {newPt.childId === c.id ? (
                      <Ionicons name="checkmark-circle" size={18} color={theme.colors.secondary} />
                    ) : null}
                  </TouchableOpacity>
                ))
              )}
            </ScrollView>
            <Text style={styles.fieldLabel}>Bus (optional)</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.routePickRow}>
              <TouchableOpacity
                style={[styles.routePickChip, newPt.routeId === null && styles.routePickChipActive]}
                onPress={() => setNewPt((p) => ({ ...p, routeId: null }))}
              >
                <Text style={styles.routePickText}>{t.PARENT_TRANSPORT_NO_BUS_LABEL}</Text>
              </TouchableOpacity>
              {t.routeMeta.map((r) => (
                <TouchableOpacity
                  key={r.id}
                  style={[styles.routePickChip, newPt.routeId === r.id && styles.routePickChipActive]}
                  onPress={() => setNewPt((p) => ({ ...p, routeId: r.id }))}
                >
                  <Text style={styles.routePickText}>{r.bus}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <View style={styles.ptToggleRow}>
              <TouchableOpacity
                style={[styles.segmentBtn, newPt.am && styles.segmentBtnActive]}
                onPress={() => setNewPt((p) => ({ ...p, am: !p.am }))}
              >
                <Text style={[styles.segmentText, newPt.am && styles.segmentTextActive]}>AM drop-off</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.segmentBtn, newPt.pm && styles.segmentBtnActive]}
                onPress={() => setNewPt((p) => ({ ...p, pm: !p.pm }))}
              >
                <Text style={[styles.segmentText, newPt.pm && styles.segmentTextActive]}>PM pick-up</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.fieldLabel}>Weekdays (none = every day)</Text>
            <View style={styles.ptWeekdayRow}>
              {PARENT_TRANSPORT_WEEKDAYS.map((day) => (
                <TouchableOpacity
                  key={day}
                  style={[styles.weekdayChip, newPt.weekdays.includes(day) && styles.weekdayChipActive]}
                  onPress={() => togglePtWeekday(day)}
                >
                  <Text
                    style={[
                      styles.weekdayChipText,
                      newPt.weekdays.includes(day) && styles.weekdayChipTextActive,
                    ]}
                  >
                    {day}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput
              style={styles.input}
              placeholder="Notes (optional)"
              value={newPt.notes}
              onChangeText={(notes) => setNewPt((p) => ({ ...p, notes }))}
            />
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.modalBtnOutline}
                onPress={() => {
                  setPtModalOpen(false);
                  resetNewPtForm();
                }}
              >
                <Text style={styles.modalBtnOutlineText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalBtnPrimary} onPress={submitNewPt}>
                <Text style={styles.modalBtnPrimaryText}>Add to PT</Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* AM/PM bus schedule */}
      <Modal visible={busRunModalOpen} transparent animationType="slide">
        <Pressable style={styles.modalBackdrop} onPress={() => setBusRunModalOpen(false)}>
          <Pressable style={[styles.modalCard, styles.modalCardTall]} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.modalTitle}>AM / PM bus schedule</Text>
            <Text style={styles.modalDesc}>
              Mini-day and PM-only riders — affects bubble sheet X marks and attendance exports.
            </Text>
            <TextInput
              style={styles.input}
              placeholder="Search name, bus, stop…"
              value={busRunSearch}
              onChangeText={setBusRunSearch}
            />
            <ScrollView style={styles.busRunList}>
              {filteredBusRunEntries.length === 0 ? (
                <Text style={styles.emptyText}>No routed campers yet.</Text>
              ) : (
                filteredBusRunEntries.map((row) => {
                  const mode = t.getCamperBusRunMode(t.camperBusRunSchedules, row.name);
                  return (
                    <View key={`${row.name}-${row.bus}`} style={styles.busRunRow}>
                      <View style={styles.busRunRowText}>
                        <Text style={styles.busRunName}>{row.name}</Text>
                        <Text style={styles.busRunSub}>
                          {row.bus} · {row.stopName}
                        </Text>
                      </View>
                      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                        {t.CAMPER_BUS_RUN_MODE_OPTIONS.map((opt) => (
                          <TouchableOpacity
                            key={opt}
                            style={[styles.busRunChip, mode === opt && styles.busRunChipActive]}
                            onPress={() => t.setCamperBusRunMode(row.name, opt)}
                          >
                            <Text style={[styles.busRunChipText, mode === opt && styles.busRunChipTextActive]}>
                              {opt === 'both' ? 'Full' : opt === 'am_only' ? 'AM' : 'PM'}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </ScrollView>
                      <Text style={styles.busRunModeLabel}>{t.CAMPER_BUS_RUN_MODE_LABELS[mode]}</Text>
                    </View>
                  );
                })
              )}
            </ScrollView>
            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.modalBtnPrimary} onPress={() => setBusRunModalOpen(false)}>
                <Text style={styles.modalBtnPrimaryText}>Done</Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Overflow menu */}
      <Modal visible={showOverflow} transparent animationType="fade">
        <Pressable style={styles.modalBackdrop} onPress={() => setShowOverflow(false)}>
          <Pressable style={styles.overflowMenu} onPress={(e) => e.stopPropagation()}>
            <View style={styles.overflowSettings}>
              <Text style={styles.overflowSettingsTitle}>Stop pickup time</Text>
              <View style={styles.overflowSwitchRow}>
                <Text style={styles.overflowText}>Include dwell at stops</Text>
                <Switch
                  value={t.boardSettings.stopPickupEnabled}
                  onValueChange={(stopPickupEnabled) =>
                    t.setBoardSettings((prev) =>
                      normalizeTransportBoardSettings({ ...prev, stopPickupEnabled }),
                    )
                  }
                />
              </View>
              <View style={styles.pickupMinutesRow}>
                {[0, 1, 2, 3, 5].map((m) => (
                  <TouchableOpacity
                    key={m}
                    style={[
                      styles.pickupMinuteChip,
                      t.boardSettings.stopPickupMinutes === m && styles.pickupMinuteChipActive,
                      !t.boardSettings.stopPickupEnabled && styles.pickupMinuteChipDisabled,
                    ]}
                    disabled={!t.boardSettings.stopPickupEnabled}
                    onPress={() =>
                      t.setBoardSettings((prev) =>
                        normalizeTransportBoardSettings({ ...prev, stopPickupMinutes: m }),
                      )
                    }
                  >
                    <Text style={styles.pickupMinuteText}>{m}m</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <View style={styles.overflowSwitchRow}>
                <Text style={styles.overflowText}>Include bus counselor in route time</Text>
                <Switch
                  value={t.boardSettings.includeCounselorInRouteTime}
                  onValueChange={(includeCounselorInRouteTime) =>
                    t.setBoardSettings((prev) =>
                      normalizeTransportBoardSettings({ ...prev, includeCounselorInRouteTime }),
                    )
                  }
                />
              </View>
            </View>
            <TouchableOpacity
              style={styles.overflowItem}
              onPress={() => {
                setShowOverflow(false);
                t.handleClearAllCampers();
              }}
            >
              <Ionicons name="trash-outline" size={18} color={theme.colors.danger} />
              <Text style={[styles.overflowText, { color: theme.colors.danger }]}>Clear All Campers</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>

      <RouteMapFullscreen visible={mapExpanded} onClose={() => setMapExpanded(false)}>
        <TransportRouteMapNative
          routes={mapDisplayedRoutes}
          allRoutes={t.allRoutes}
          unplottedCampers={t.unplottedForWeek}
          focusPoint={mapFocus}
          liveBuses={liveBuses}
          campAddress={t.campLocation.address}
          campLat={t.campLocation.lat}
          campLng={t.campLocation.lng}
          onAssignCamper={t.handleAssignCamperToRoute}
          onAssignCampers={t.handleAssignCampersToRoute}
          onRequestNewRouteForCampers={t.handleRequestNewRouteForCampers}
          onStopPress={(routeId, stopIndex, stop) => {
            setMapExpanded(false);
            t.setStopAction({ routeId, stopIndex, stop });
          }}
          onUnplottedPress={(camperId) => {
            setMapExpanded(false);
            Alert.alert('Assign camper', 'Choose a route', [
              { text: 'Cancel', style: 'cancel' },
              ...t.routeMeta.map((route) => ({
                text: route.bus,
                onPress: () => t.handleAssignCamperToRoute(camperId, route.id),
              })),
            ]);
          }}
        />
      </RouteMapFullscreen>

      <Modal visible={directions.open} transparent animationType="slide">
        <Pressable style={styles.modalBackdrop} onPress={() => setDirections((prev) => ({ ...prev, open: false }))}>
          <Pressable style={[styles.modalCard, styles.directionsCard]} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.modalTitle}>Turn-by-turn · {directions.bus}</Text>
            <Text style={styles.weekHint}>
              {directions.routeName} · first stop to last stop
              {!directions.loading && directions.steps.length > 0
                ? ` · ${directions.totalDistanceMi.toFixed(1)} mi · ~${Math.round(directions.totalDurationSec / 60)} min`
                : ''}
            </Text>
            <ScrollView style={styles.directionsList}>
              {directions.stops.map((stop, i) => (
                <View key={`${stop.address}-${i}`} style={styles.directionStopRow}>
                  <Text style={styles.directionStopName}>{directions.stopLabels[i] || stop.name}</Text>
                  <Text style={styles.directionStopAddr}>{stop.address}</Text>
                </View>
              ))}
              {directions.loading ? <Text style={styles.weekHint}>Calculating turn-by-turn directions…</Text> : null}
              {directions.error ? (
                <Text style={styles.reportWeekWarning}>
                  Could not load street-by-street turns: {directions.error}. You can still share the stop list.
                </Text>
              ) : null}
              {!directions.loading && !directions.error && directions.steps.map((step, idx) => (
                <Text key={idx} style={styles.directionStep}>
                  {step.instruction}
                  {formatTurnDistance(step.distanceMi) || formatTurnDuration(step.durationSec)
                    ? ` — ${[formatTurnDistance(step.distanceMi), formatTurnDuration(step.durationSec)].filter(Boolean).join(', ')}`
                    : ''}
                </Text>
              ))}
            </ScrollView>
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.modalBtnOutline}
                onPress={() => {
                  if (directions.stops.length >= 2) {
                    void Linking.openURL(googleMapsDirUrl(directions.stops));
                  }
                }}
              >
                <Text style={styles.modalBtnOutlineText}>Maps</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalBtnPrimary} onPress={() => void shareDirections()}>
                <Text style={styles.modalBtnPrimaryText}>Print / Share</Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {renderScopeDialog()}
      {renderStopActionModal()}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  header: { flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: theme.spacing.md, paddingTop: theme.spacing.sm, gap: theme.spacing.sm },
  menuBtn: { padding: theme.spacing.xs, marginTop: 2 },
  headerText: { flex: 1 },
  title: { ...theme.typography.h2, fontSize: 22 },
  subtitle: { ...theme.typography.bodySmall, marginTop: 2 },
  headerStats: { alignItems: 'flex-end', gap: 6, maxWidth: 150 },
  referenceBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: theme.colors.surface, borderRadius: theme.borderRadius.md, paddingHorizontal: 8, paddingVertical: 4, borderWidth: 1, borderColor: theme.colors.border },
  referenceBadgeText: { fontSize: 9, color: theme.colors.textSecondary, flexShrink: 1 },
  totalBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: theme.colors.surface, borderRadius: theme.borderRadius.md, padding: 8, borderWidth: 1, borderColor: theme.colors.border },
  toolbarBtnDisabled: { opacity: 0.45 },
  totalLabel: { fontSize: 9, color: theme.colors.textSecondary, textTransform: 'uppercase' },
  totalValue: { fontSize: 13, fontWeight: '700', color: theme.colors.text },
  totalSub: { fontSize: 9, fontWeight: '400', color: theme.colors.textSecondary },
  toolbar: { maxHeight: 44, marginTop: theme.spacing.sm },
  toolbarContent: { paddingHorizontal: theme.spacing.md, gap: 8, alignItems: 'center' },
  toolbarBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: theme.colors.surface, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 6, borderWidth: 1, borderColor: theme.colors.border },
  toolbarBtnText: { fontSize: 11, color: theme.colors.text, fontWeight: '500' },
  tabs: { flexDirection: 'row', marginTop: theme.spacing.sm, paddingHorizontal: theme.spacing.md, gap: 4 },
  tab: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 10, borderRadius: theme.borderRadius.md, backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.border, gap: 4 },
  tabActive: { backgroundColor: theme.colors.secondary + '15', borderColor: theme.colors.secondary },
  tabText: { fontSize: 12, color: theme.colors.textSecondary, fontWeight: '500' },
  tabTextActive: { color: theme.colors.secondary, fontWeight: '600' },
  tabBadge: { backgroundColor: theme.colors.secondary, borderRadius: 8, minWidth: 16, height: 16, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  tabBadgeText: { color: '#fff', fontSize: 9, fontWeight: '700' },
  tabPanel: { flex: 1, marginTop: theme.spacing.sm },
  mapTab: { flex: 1 },
  mapControls: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, paddingHorizontal: theme.spacing.md, marginBottom: 8 },
  weekPickerRow: { marginBottom: 6, maxHeight: 36 },
  weekPickerContent: { paddingHorizontal: theme.spacing.md, gap: 6, alignItems: 'center' },
  weekChip: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.borderRadius.md,
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: theme.colors.surface,
  },
  weekChipActive: { backgroundColor: theme.colors.secondary, borderColor: theme.colors.secondary },
  weekChipText: { fontSize: 11, fontWeight: '600', color: theme.colors.textSecondary },
  weekChipTextActive: { color: '#fff' },
  weekHint: { fontSize: 11, color: theme.colors.textSecondary, paddingHorizontal: theme.spacing.md, marginBottom: 6 },
  dateBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: theme.colors.surface, borderRadius: theme.borderRadius.md, paddingHorizontal: 10, paddingVertical: 6, borderWidth: 1, borderColor: theme.colors.border },
  dateBtnText: { fontSize: 12, color: theme.colors.text, fontWeight: '500' },
  todayBadge: { backgroundColor: theme.colors.secondary + '20', borderRadius: 4, paddingHorizontal: 4, paddingVertical: 1 },
  todayBadgeText: { fontSize: 9, color: theme.colors.secondary, fontWeight: '600' },
  amPmToggle: { flexDirection: 'row', backgroundColor: theme.colors.surface, borderRadius: theme.borderRadius.md, borderWidth: 1, borderColor: theme.colors.border, padding: 2 },
  amPmBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 6 },
  amPmBtnActive: { backgroundColor: theme.colors.background },
  amPmText: { fontSize: 11, color: theme.colors.textSecondary },
  amPmTextActive: { color: theme.colors.text, fontWeight: '600' },
  exceptionBadge: { backgroundColor: '#fef3c7', borderRadius: 12, paddingHorizontal: 8, paddingVertical: 4 },
  exceptionBadgeText: { fontSize: 10, color: '#92400e', fontWeight: '600' },
  optimizeBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: theme.colors.secondary, borderRadius: theme.borderRadius.md, paddingHorizontal: 10, paddingVertical: 6, marginLeft: 'auto' },
  optimizeBtnText: { color: '#fff', fontSize: 11, fontWeight: '600' },
  exceptionsScroll: { maxHeight: 32, marginBottom: 4, paddingHorizontal: theme.spacing.md },
  exceptionChip: { backgroundColor: '#fef3c7', borderRadius: 12, paddingHorizontal: 8, paddingVertical: 4, marginRight: 6, maxWidth: 180 },
  exceptionChipText: { fontSize: 10, color: '#92400e' },
  mapRow: { flex: 1, paddingHorizontal: theme.spacing.md },
  mapContainer: {
    flex: 1,
    minHeight: 220,
    borderRadius: theme.borderRadius.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
    position: 'relative',
  },
  mapContainerFull: { flex: 1 },
  mapExpandBtn: {
    position: 'absolute',
    top: 8,
    right: 8,
    zIndex: 2,
    backgroundColor: theme.colors.surface,
    borderRadius: 8,
    padding: 6,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  stopPinIcon: { marginRight: 4, alignSelf: 'center' },
  mapLoading: { ...StyleSheet.absoluteFillObject, zIndex: 10, backgroundColor: 'rgba(255,255,255,0.7)', alignItems: 'center', justifyContent: 'center', gap: 8 },
  mapLoadingText: { fontSize: 12, color: theme.colors.textSecondary },
  routeSheetToggle: { position: 'absolute', top: 8, right: 8, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(255,255,255,0.92)', borderRadius: 16, paddingHorizontal: 10, paddingVertical: 4, borderWidth: 1, borderColor: theme.colors.border },
  routeSheetToggleText: { fontSize: 11, color: theme.colors.text },
  stopSearchHits: { maxHeight: 140, marginBottom: 8 },
  stopSearchHit: { paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: theme.colors.border },
  stopSearchHitTitle: { fontSize: 13, fontWeight: '600', color: theme.colors.text },
  stopSearchHitSub: { fontSize: 11, color: theme.colors.textSecondary },
  routeSheet: { maxHeight: 460, borderTopWidth: 1, borderTopColor: theme.colors.border, backgroundColor: theme.colors.surface, paddingVertical: 8 },
  routeSheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: theme.spacing.md, marginBottom: 6 },
  routeSheetTitle: { fontSize: 11, fontWeight: '600', color: theme.colors.textSecondary, textTransform: 'uppercase' },
  routeSheetActions: { flexDirection: 'row', gap: 12 },
  blankOpenToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: theme.spacing.md,
    marginBottom: 8,
  },
  blankOpenToggleLabel: { fontSize: 11, color: theme.colors.textSecondary, flex: 1 },
  blankOpenHiddenHint: { fontSize: 10, color: theme.colors.textSecondary },
  showBlankOpenLink: { fontSize: 10, color: theme.colors.secondary, fontWeight: '600', paddingVertical: 4 },
  linkText: { fontSize: 11, color: theme.colors.secondary, fontWeight: '500' },
  routeList: { paddingHorizontal: theme.spacing.md, gap: 8 },
  routeCard: { width: 200, backgroundColor: theme.colors.background, borderRadius: theme.borderRadius.md, padding: 10, borderWidth: 1, borderColor: theme.colors.border, borderLeftWidth: 4, marginRight: 8 },
  routeCardActive: { borderColor: theme.colors.secondary, backgroundColor: theme.colors.secondary + '08' },
  routeCardHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  routeDot: { width: 10, height: 10, borderRadius: 5 },
  routeBus: { flex: 1, fontSize: 13, fontWeight: '600', color: theme.colors.text },
  routeName: { fontSize: 10, color: theme.colors.textSecondary, marginTop: 2 },
  routeMeta: { fontSize: 10, color: theme.colors.textSecondary, marginTop: 2 },
  stopList: { maxHeight: 220, marginTop: 6 },
  stopRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, paddingVertical: 3 },
  stopTextCol: { flex: 1, minWidth: 0 },
  stopNumber: {
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  stopNumberText: { fontSize: 9, fontWeight: '700', color: '#fff' },
  stopName: { fontSize: 10, fontWeight: '600', color: theme.colors.text },
  stopNameMuted: { fontWeight: '400', color: theme.colors.textSecondary },
  stopSubtitle: { fontSize: 9, color: theme.colors.textSecondary, marginTop: 1 },
  stopSubtitleOpen: { color: '#b45309', fontStyle: 'italic' },
  stopTime: { fontSize: 9, color: theme.colors.textSecondary, marginLeft: 4, marginTop: 2 },
  tabContent: { flex: 1 },
  unplottedContent: { padding: theme.spacing.md, gap: 10 },
  draftBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: theme.spacing.md,
    marginBottom: 6,
    padding: 10,
    borderRadius: 8,
    backgroundColor: '#ede9fe',
    borderWidth: 1,
    borderColor: '#c4b5fd',
  },
  draftBannerText: { flex: 1, fontSize: 12, color: '#5b21b6', fontWeight: '600' },
  confirmedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: theme.spacing.md,
    marginBottom: 6,
    padding: 8,
    borderRadius: 8,
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
  },
  confirmedBannerText: { fontSize: 12, color: '#047857', fontWeight: '500' },
  ptSectionTitle: { fontSize: 13, fontWeight: '700', color: theme.colors.text, marginTop: 8 },
  ptCard: {
    backgroundColor: '#fff',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 12,
    marginTop: 8,
  },
  ptMeta: { fontSize: 12, color: theme.colors.textSecondary, marginTop: 2 },
  ptSchedule: { fontSize: 11, color: theme.colors.secondary, marginTop: 4 },
  ptNotes: { fontSize: 11, color: theme.colors.textSecondary, fontStyle: 'italic', marginTop: 4 },
  ptAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    alignSelf: 'flex-start',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: theme.borderRadius.md,
    borderWidth: 1,
    borderColor: theme.colors.secondary + '50',
    backgroundColor: theme.colors.secondary + '10',
    marginBottom: 8,
  },
  ptAddBtnText: { fontSize: 13, fontWeight: '600', color: theme.colors.secondary },
  ptCardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
  ptCardTitle: { flex: 1 },
  fieldLabel: { fontSize: 12, fontWeight: '600', color: theme.colors.text, marginTop: 4 },
  ptRosterList: { maxHeight: 140, borderWidth: 1, borderColor: theme.colors.border, borderRadius: theme.borderRadius.md },
  ptRosterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  ptRosterRowActive: { backgroundColor: theme.colors.secondary + '12' },
  ptRosterName: { fontSize: 14, color: theme.colors.text },
  ptToggleRow: { flexDirection: 'row', gap: 8 },
  ptWeekdayRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  weekdayChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  weekdayChipActive: { borderColor: theme.colors.secondary, backgroundColor: theme.colors.secondary + '15' },
  weekdayChipText: { fontSize: 11, color: theme.colors.textSecondary, textTransform: 'capitalize' },
  weekdayChipTextActive: { color: theme.colors.secondary, fontWeight: '600' },
  busRunList: { maxHeight: 360, marginVertical: 4 },
  busRunRow: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
    gap: 6,
  },
  busRunRowText: { gap: 2 },
  busRunName: { fontSize: 14, fontWeight: '600', color: theme.colors.text },
  busRunSub: { fontSize: 11, color: theme.colors.textSecondary },
  busRunChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginRight: 6,
  },
  busRunChipActive: { borderColor: theme.colors.secondary, backgroundColor: theme.colors.secondary + '15' },
  busRunChipText: { fontSize: 11, color: theme.colors.textSecondary },
  busRunChipTextActive: { color: theme.colors.secondary, fontWeight: '600' },
  busRunModeLabel: { fontSize: 10, color: theme.colors.textSecondary },
  attendanceWeekBlock: { gap: 6, marginBottom: 8 },
  attendanceWeekLabel: { fontSize: 12, fontWeight: '600', color: theme.colors.text },
  reportWeekWarning: { fontSize: 11, color: theme.colors.danger, marginBottom: 8 },
  overflowSettings: { padding: 12, borderBottomWidth: 1, borderBottomColor: theme.colors.border, gap: 8 },
  overflowSettingsTitle: { fontSize: 12, fontWeight: '700', color: theme.colors.text },
  overflowSwitchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pickupMinutesRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  pickupMinuteChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  pickupMinuteChipActive: { borderColor: theme.colors.secondary, backgroundColor: theme.colors.secondary + '12' },
  pickupMinuteChipDisabled: { opacity: 0.4 },
  pickupMinuteText: { fontSize: 12, color: theme.colors.text },
  unplottedToolbar: { flexDirection: 'row', gap: 8, marginBottom: 4 },
  toolChip: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: theme.colors.surface, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1, borderColor: theme.colors.border },
  toolChipText: { fontSize: 12, color: theme.colors.text },
  toolChipPrimary: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: theme.colors.secondary, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 8 },
  toolChipPrimaryText: { fontSize: 12, color: '#fff', fontWeight: '600' },
  emptyCard: { backgroundColor: theme.colors.surface, borderRadius: theme.borderRadius.lg, padding: 32, alignItems: 'center', borderWidth: 1, borderColor: theme.colors.border },
  emptyText: { color: theme.colors.textSecondary, fontSize: 14 },
  camperCard: { backgroundColor: theme.colors.surface, borderRadius: theme.borderRadius.lg, padding: 12, borderWidth: 1, borderColor: theme.colors.border, borderStyle: 'dashed' },
  camperCardHeader: { flexDirection: 'row', gap: 10 },
  camperIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#8b5cf620', alignItems: 'center', justifyContent: 'center' },
  camperInfo: { flex: 1 },
  camperTitleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  camperName: { fontSize: 14, fontWeight: '600', color: theme.colors.text },
  camperAddress: { fontSize: 12, color: theme.colors.textSecondary, marginTop: 2 },
  camperMeta: { fontSize: 10, color: theme.colors.textSecondary, marginTop: 4 },
  assignBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8, backgroundColor: theme.colors.background, borderRadius: theme.borderRadius.md, paddingHorizontal: 10, paddingVertical: 8, borderWidth: 1, borderColor: theme.colors.border },
  assignBtnText: { fontSize: 12, color: theme.colors.secondary },
  reportsContent: { padding: theme.spacing.md, gap: 10 },
  reportDateRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 4 },
  reportHint: { fontSize: 10, color: theme.colors.textSecondary, flex: 1 },
  digitalAttendanceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: theme.colors.secondary + '12',
    borderRadius: theme.borderRadius.lg,
    padding: 14,
    borderWidth: 1,
    borderColor: theme.colors.secondary + '40',
    marginBottom: 12,
  },
  digitalAttendanceText: { flex: 1 },
  digitalAttendanceTitle: { fontSize: 14, fontWeight: '600', color: theme.colors.text },
  digitalAttendanceDesc: { fontSize: 12, color: theme.colors.textSecondary, marginTop: 4, lineHeight: 17 },
  reportCard: { backgroundColor: theme.colors.surface, borderRadius: theme.borderRadius.lg, padding: 14, borderWidth: 1, borderColor: theme.colors.border },
  reportTitle: { fontSize: 14, fontWeight: '600', color: theme.colors.secondary },
  reportDesc: { fontSize: 12, color: theme.colors.textSecondary, marginTop: 4, paddingRight: 24 },
  reportShareIcon: { position: 'absolute', top: 14, right: 14 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', padding: theme.spacing.md },
  modalCard: { backgroundColor: theme.colors.surface, borderRadius: theme.borderRadius.lg, padding: theme.spacing.md, gap: 10 },
  directionsCard: { maxHeight: '85%' },
  directionsList: { maxHeight: 360 },
  directionStopRow: { paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: theme.colors.border },
  directionStopName: { fontSize: 13, fontWeight: '600', color: theme.colors.text },
  directionStopAddr: { fontSize: 11, color: theme.colors.textSecondary, marginTop: 2 },
  directionStep: { fontSize: 12, color: theme.colors.text, lineHeight: 18, marginTop: 4 },
  modalCardTall: { maxHeight: '85%' },
  modalTitle: { ...theme.typography.h3, fontSize: 18 },
  modalDesc: { fontSize: 13, color: theme.colors.textSecondary, lineHeight: 18 },
  input: { borderWidth: 1, borderColor: theme.colors.border, borderRadius: theme.borderRadius.md, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: theme.colors.text, backgroundColor: theme.colors.background },
  inputRow: { flexDirection: 'row', gap: 8 },
  inputHalf: { flex: 1 },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 8, flexWrap: 'wrap' },
  modalBtnOutline: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: theme.borderRadius.md, borderWidth: 1, borderColor: theme.colors.border },
  modalBtnOutlineText: { fontSize: 13, color: theme.colors.text, fontWeight: '500' },
  modalBtnPrimary: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: theme.borderRadius.md, backgroundColor: theme.colors.secondary },
  modalBtnPrimaryText: { fontSize: 13, color: '#fff', fontWeight: '600' },
  modalBtnDanger: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: theme.borderRadius.md, backgroundColor: theme.colors.danger + '15' },
  modalBtnDangerText: { fontSize: 13, color: theme.colors.danger, fontWeight: '600' },
  bottomSheet: { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: theme.colors.surface, borderTopLeftRadius: 16, borderTopRightRadius: 16, padding: theme.spacing.md, gap: 8 },
  sheetBtn: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: theme.colors.border },
  sheetBtnDanger: { borderBottomWidth: 0 },
  sheetBtnText: { fontSize: 15, color: theme.colors.text },
  sheetBtnCancel: { alignItems: 'center', paddingVertical: 12 },
  sheetBtnCancelText: { fontSize: 15, color: theme.colors.textSecondary },
  segmentRow: { flexDirection: 'row', gap: 6 },
  segmentBtn: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: theme.borderRadius.md, borderWidth: 1, borderColor: theme.colors.border },
  segmentBtnActive: { backgroundColor: theme.colors.secondary + '15', borderColor: theme.colors.secondary },
  segmentText: { fontSize: 12, color: theme.colors.textSecondary, textTransform: 'capitalize' },
  segmentTextActive: { color: theme.colors.secondary, fontWeight: '600' },
  routePickRow: { maxHeight: 36, marginVertical: 4 },
  routePickChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 16, borderWidth: 1, borderColor: theme.colors.border, marginRight: 6 },
  routePickChipActive: { borderColor: theme.colors.secondary, backgroundColor: theme.colors.secondary + '15' },
  routePickText: { fontSize: 11, color: theme.colors.text },
  progressText: { fontSize: 12, color: theme.colors.textSecondary },
  colorRow: { maxHeight: 44 },
  colorSwatch: { width: 32, height: 32, borderRadius: 16, marginRight: 8, borderWidth: 2, borderColor: 'transparent' },
  colorSwatchActive: { borderColor: theme.colors.text },
  optimizeStats: { flexDirection: 'row', gap: 8 },
  optimizeStat: { flex: 1, backgroundColor: theme.colors.background, borderRadius: theme.borderRadius.md, padding: 10, alignItems: 'center' },
  optimizeStatLabel: { fontSize: 9, color: theme.colors.textSecondary, textTransform: 'uppercase' },
  optimizeStatValue: { fontSize: 18, fontWeight: '700', color: theme.colors.text, marginTop: 2 },
  optimizeList: { maxHeight: 200, marginVertical: 8 },
  optimizeRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: theme.colors.border },
  optimizeRowSelected: { backgroundColor: theme.colors.secondary + '08' },
  optimizeRowText: { flex: 1 },
  optimizeRowTitle: { fontSize: 13, fontWeight: '600', color: theme.colors.text },
  optimizeRowSub: { fontSize: 11, color: theme.colors.textSecondary },
  overflowMenu: { position: 'absolute', top: 120, right: theme.spacing.md, backgroundColor: theme.colors.surface, borderRadius: theme.borderRadius.lg, padding: 8, minWidth: 180, borderWidth: 1, borderColor: theme.colors.border, shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 8, elevation: 4 },
  overflowItem: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12 },
  overflowText: { fontSize: 14, flex: 1, paddingRight: 8 },
});
