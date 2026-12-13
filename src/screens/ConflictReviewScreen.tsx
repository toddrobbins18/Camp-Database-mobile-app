import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  ActionSheetIOS,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { format } from 'date-fns';
import { theme } from '../theme/theme';
import { FrontOfficeBackButton } from '../components/FrontOfficeBackButton';
import { supabase } from '../lib/supabase';
import { useCompany } from '../contexts/CompanyContext';
import { useCampOperationalDate } from '../hooks/useCampOperationalDate';
import { useTransportBoardSnapshot } from '../hooks/useTransportBoardSnapshot';
import { captureMessageMedia } from '../lib/messageMediaCapture';
import {
  findPaperSheetLabelsInText,
  formatPaperScanChecklist,
  formatUsAttendanceDate,
  reviewPaperAttendance,
  weekdayBubbleIndex,
  type ChangeSheetAttendanceSource,
  type PaperAbsentCamper,
  type PaperAttendanceListKind,
} from '../lib/paperAttendance';
import { loadPaperScanInputFromUri } from '../lib/paperAttendanceImage';
import type { PaperScanPage } from '../lib/paperAttendanceScan';
import { processPaperAttendancePages } from '../lib/paperAttendanceScan';
import {
  clearPaperAttendanceForDate,
  loadChangeSheetAttendanceSource,
  loadPaperAttendance,
  saveChangeSheetAttendanceSource,
  savePaperAttendanceSheet,
} from '../lib/paperAttendanceStore';
import { campersOnRoute, loadBusAttendance, type BusAttendanceMap } from '../lib/transportBusAttendance';
import {
  buildCamperBusStatus,
  findAttendanceConflicts,
  loadGroupAttendance,
  loadGroupRoster,
  type AttendanceConflict,
  type GroupAttendanceMap,
  type GroupRosterCamper,
} from '../lib/transportGroupAttendance';
import { PARENT_TRANSPORT_CHANGE_SHEET_BUS } from '../lib/transportParentTransport';

type RosterMark = { id: string; name: string; absent: boolean };

function ymdFromDate(d: Date) {
  return format(d, 'yyyy-MM-dd');
}

function dateFromYmd(ymd: string) {
  return new Date(`${ymd}T12:00:00`);
}

type ScanPick = { uri: string; mimeType?: string | null; fileName?: string | null };

async function pickLibraryPages(): Promise<ScanPick[]> {
  try {
    const ImagePicker = await import('expo-image-picker');
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Photos', 'Photo library access is required.');
      return [];
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.85,
      allowsMultipleSelection: true,
      selectionLimit: 40,
    });
    if (result.canceled || !result.assets?.length) return [];
    return result.assets.map((asset) => ({
      uri: asset.uri,
      mimeType: asset.mimeType,
      fileName: asset.fileName,
    }));
  } catch {
    const picked = await captureMessageMedia('library');
    return picked?.uri ? [{ uri: picked.uri, mimeType: picked.mimeType, fileName: picked.fileName }] : [];
  }
}

async function pickFilePages(): Promise<ScanPick[]> {
  const DocumentPicker = await import('expo-document-picker');
  const result = await DocumentPicker.getDocumentAsync({
    type: ['image/jpeg', 'image/png', 'application/pdf'],
    multiple: true,
    copyToCacheDirectory: true,
  });
  if (result.canceled || !result.assets?.length) return [];
  return result.assets.map((asset) => ({
    uri: asset.uri,
    mimeType: asset.mimeType,
    fileName: asset.name,
  }));
}

async function pickScanPages(): Promise<ScanPick[]> {
  const runCamera = async () => {
    const picked = await captureMessageMedia('camera_photo');
    return picked?.uri ? [{ uri: picked.uri, mimeType: picked.mimeType, fileName: picked.fileName }] : [];
  };
  if (Platform.OS === 'ios') {
    return new Promise((resolve) => {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options: ['Cancel', 'Files / PDF', 'Take photo', 'Photo library (all pages)'],
          cancelButtonIndex: 0,
        },
        (index) => {
          if (index === 1) void pickFilePages().then(resolve);
          else if (index === 2) void runCamera().then(resolve);
          else if (index === 3) void pickLibraryPages().then(resolve);
          else resolve([]);
        },
      );
    });
  }
  return new Promise((resolve) => {
    Alert.alert('Scan sheets', 'One PDF for all buses or all groups, or photos of the pages', [
      { text: 'Cancel', style: 'cancel', onPress: () => resolve([]) },
      { text: 'Files / PDF', onPress: () => void pickFilePages().then(resolve) },
      { text: 'Camera', onPress: () => void runCamera().then(resolve) },
      { text: 'Library', onPress: () => void pickLibraryPages().then(resolve) },
    ]);
  });
}

export function ConflictReviewScreen({ navigation }: { navigation: any }) {
  const { companyId, season } = useCompany();
  const { operationalDateString } = useCampOperationalDate();
  const { routeMeta, coreStops, parentTransportCampers, loading: boardLoading } = useTransportBoardSnapshot();

  const [sheetDate, setSheetDate] = useState(operationalDateString);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [listKind, setListKind] = useState<PaperAttendanceListKind>('bus');
  const [sheetLabel, setSheetLabel] = useState('');
  const [groupRoster, setGroupRoster] = useState<GroupRosterCamper[]>([]);
  const [marks, setMarks] = useState<RosterMark[]>([]);
  const [scanWarning, setScanWarning] = useState<string | null>(null);
  const [scanChecklist, setScanChecklist] = useState<{
    scannedLabels: string[];
    missingLabels: string[];
    unreadPages: Array<{ sourceName: string; reason: string }>;
  } | null>(null);
  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [busAbsents, setBusAbsents] = useState<PaperAbsentCamper[]>([]);
  const [groupAbsents, setGroupAbsents] = useState<PaperAbsentCamper[]>([]);
  const [groupAttendance, setGroupAttendance] = useState<GroupAttendanceMap>({});
  const [busAttendanceByRun, setBusAttendanceByRun] = useState<{ am: BusAttendanceMap; pm: BusAttendanceMap }>({
    am: {},
    pm: {},
  });
  const [attendanceSource, setAttendanceSource] = useState<ChangeSheetAttendanceSource>('paperless');
  const pendingScanAbsents = useRef<Set<string> | null>(null);

  useEffect(() => {
    setSheetDate(operationalDateString);
  }, [operationalDateString]);

  const weekdayIndex = weekdayBubbleIndex(sheetDate);
  const review = useMemo(
    () => reviewPaperAttendance(busAbsents, groupAbsents),
    [busAbsents, groupAbsents],
  );

  const paperlessConflicts = useMemo(() => {
    const rows: (AttendanceConflict & { run: 'AM' | 'PM' })[] = [];
    for (const run of ['am', 'pm'] as const) {
      const roster = routeMeta.flatMap((route) => campersOnRoute(route.id, coreStops[route.id] ?? []));
      const busStatus = buildCamperBusStatus(roster, busAttendanceByRun[run]);
      for (const conflict of findAttendanceConflicts(busStatus, groupRoster, groupAttendance)) {
        rows.push({ ...conflict, run: run === 'am' ? 'AM' : 'PM' });
      }
    }
    return rows;
  }, [busAttendanceByRun, coreStops, groupAttendance, groupRoster, routeMeta]);

  const busOptions = useMemo(() => {
    const buses = routeMeta.map((r) => r.bus);
    if (parentTransportCampers.length) buses.push(PARENT_TRANSPORT_CHANGE_SHEET_BUS);
    return [...new Set(buses)];
  }, [parentTransportCampers.length, routeMeta]);

  const groupOptions = useMemo(() => {
    return [...new Set(groupRoster.map((c) => c.groupName))].sort((a, b) => a.localeCompare(b));
  }, [groupRoster]);

  const sheetOptions = listKind === 'bus' ? busOptions : groupOptions;

  const loadLists = useCallback(async () => {
    if (!companyId || !season) return;
    const [paper, source, groupAtt, busAm, busPm] = await Promise.all([
      loadPaperAttendance(supabase, companyId, season, sheetDate),
      loadChangeSheetAttendanceSource(supabase, companyId, season),
      loadGroupAttendance(supabase, companyId, season, sheetDate),
      loadBusAttendance(supabase, companyId, season, sheetDate, 'am'),
      loadBusAttendance(supabase, companyId, season, sheetDate, 'pm'),
    ]);
    setBusAbsents(paper.bus);
    setGroupAbsents(paper.group);
    setAttendanceSource(source);
    setGroupAttendance(groupAtt.records);
    setBusAttendanceByRun({ am: busAm.records, pm: busPm.records });
  }, [companyId, season, sheetDate]);

  useEffect(() => {
    if (!companyId || !season) return;
    void loadGroupRoster(supabase, companyId, season).then(setGroupRoster);
  }, [companyId, season]);

  useEffect(() => {
    void loadLists();
  }, [loadLists]);

  useEffect(() => {
    if (!sheetOptions.length) {
      setSheetLabel('');
      return;
    }
    if (!sheetOptions.includes(sheetLabel)) setSheetLabel(sheetOptions[0]);
  }, [sheetLabel, sheetOptions]);

  const rosterForLabel = useCallback(
    (label: string): RosterMark[] => {
      if (!label) return [];
      if (listKind === 'group') {
        return groupRoster
          .filter((c) => c.groupName === label)
          .map((c) => ({ id: c.id, name: c.name, absent: false }));
      }
      if (label === PARENT_TRANSPORT_CHANGE_SHEET_BUS) {
        return parentTransportCampers.map((c, i) => ({
          id: `pt-${i}-${c.name}`,
          name: c.name,
          absent: false,
        }));
      }
      const route = routeMeta.find((r) => r.bus === label);
      if (!route) return [];
      return campersOnRoute(route.id, coreStops[route.id] ?? []).map((c) => ({
        id: c.key,
        name: c.name,
        absent: false,
      }));
    },
    [coreStops, groupRoster, listKind, parentTransportCampers, routeMeta],
  );

  const rosterForSheet = useCallback((): RosterMark[] => rosterForLabel(sheetLabel), [rosterForLabel, sheetLabel]);

  useEffect(() => {
    const base = rosterForSheet();
    const pending = pendingScanAbsents.current;
    pendingScanAbsents.current = null;
    setMarks(pending ? base.map((row) => ({ ...row, absent: pending.has(row.name) })) : base);
    if (!pending) setScanWarning(null);
  }, [rosterForSheet]);

  const handleScan = async (mode: 'pdf' | 'photos' = 'pdf') => {
    if (!sheetOptions.length) {
      Alert.alert(
        `No ${listKind} sheets`,
        listKind === 'bus' ? 'Open Transportation so buses are on the board.' : 'No groups in this season.',
      );
      return;
    }
    const picks = mode === 'pdf' ? await pickFilePages() : await pickScanPages();
    if (!picks.length) return;
    setScanning(true);
    try {
      const pages: PaperScanPage[] = [];
      const texts: string[] = [];
      for (const pick of picks) {
        const input = await loadPaperScanInputFromUri(pick.uri, pick.mimeType, pick.fileName);
        pages.push(...input.pages);
        if (input.documentText.trim()) texts.push(input.documentText);
      }
      const foundInPdf = findPaperSheetLabelsInText(texts.join('\n'), sheetOptions, listKind);
      if (!pages.length && !foundInPdf.length) {
        Alert.alert('Could not read that PDF', 'Use the Nest bus/group PDF, a copier scan, or photos of every page.');
        return;
      }
      const batch = processPaperAttendancePages(pages, {
        kind: listKind,
        weekdayIndex,
        expectedLabels: sheetOptions,
        rosterForLabel,
        fallbackLabel: pages.length === 1 ? sheetLabel : null,
        extraFoundLabels: foundInPdf,
      });
      if (!companyId || !season) {
        Alert.alert('Not signed in to a camp');
        return;
      }
      const { data: userRes } = await supabase.auth.getUser();
      for (const sheet of batch.sheets) {
        const ok = await savePaperAttendanceSheet(supabase, {
          companyId,
          season,
          attendanceDate: sheetDate,
          listKind,
          sheetLabel: sheet.label,
          absents: sheet.absents,
          userId: userRes.user?.id ?? null,
        });
        if (!ok) Alert.alert('Save failed', sheet.label);
      }
      setScanChecklist({
        scannedLabels: batch.scannedLabels,
        missingLabels: batch.missingLabels,
        unreadPages: batch.unreadPages,
      });
      setScanWarning(batch.sheets.find((sheet) => sheet.warning)?.warning ?? null);
      const withAbsents = batch.sheets.filter((sheet) => sheet.absents.length);
      const focus =
        batch.sheets.find((sheet) => sheet.label === sheetLabel)
        ?? withAbsents[0]
        ?? batch.sheets[0];
      if (focus) {
        const absents = new Set(focus.absents.map((row) => row.camperName));
        if (focus.label === sheetLabel) {
          setMarks(rosterForLabel(focus.label).map((row) => ({ ...row, absent: absents.has(row.name) })));
        } else {
          pendingScanAbsents.current = absents;
          setSheetLabel(focus.label);
        }
      }
      await loadLists();
      const absentLine = withAbsents
        .flatMap((sheet) => sheet.absents.map((row) => `${row.camperName} (${sheet.label})`))
        .join(', ');
      const checklist = formatPaperScanChecklist({
        kind: listKind,
        scannedLabels: batch.scannedLabels,
        missingLabels: batch.missingLabels,
        unreadPages: batch.unreadPages,
      });
      Alert.alert(
        batch.missingLabels.length ? 'Sheets missing' : 'Scan saved',
        absentLine ? `${checklist} Absent: ${absentLine}.` : checklist,
      );
    } catch (err) {
        Alert.alert('Could not read that file', err instanceof Error ? err.message : 'Use one bus-roster PDF or one group-list PDF.');
    } finally {
      setScanning(false);
    }
  };

  const saveSheet = async () => {
    if (!companyId || !season || !sheetLabel) return;
    setSaving(true);
    try {
      const { data: userRes } = await supabase.auth.getUser();
      const absents = marks
        .filter((row) => row.absent)
        .map((row) => ({ camperId: row.id, camperName: row.name, sheetLabel }));
      const ok = await savePaperAttendanceSheet(supabase, {
        companyId,
        season,
        attendanceDate: sheetDate,
        listKind,
        sheetLabel,
        absents,
        userId: userRes.user?.id ?? null,
      });
      if (!ok) {
        Alert.alert('Save failed');
        return;
      }
      await loadLists();
    } finally {
      setSaving(false);
    }
  };

  const clearDay = () => {
    if (!companyId || !season) return;
    Alert.alert(
      'Clear this day',
      `Clear all scanned bus and group absents for ${sheetDate}? You can scan the PDF again after.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              setClearing(true);
              try {
                const ok = await clearPaperAttendanceForDate(supabase, companyId, season, sheetDate);
                if (!ok) {
                  Alert.alert('Could not clear this day');
                  return;
                }
                setBusAbsents([]);
                setGroupAbsents([]);
                setScanChecklist(null);
                setScanWarning(null);
                setMarks((rows) => rows.map((row) => ({ ...row, absent: false })));
              } finally {
                setClearing(false);
              }
            })();
          },
        },
      ],
    );
  };

  const setSource = async (source: ChangeSheetAttendanceSource) => {
    setAttendanceSource(source);
    if (!companyId || !season) return;
    const ok = await saveChangeSheetAttendanceSource(supabase, companyId, season, source);
    if (!ok) {
      Alert.alert('Could not save toggle', 'Open Transportation once so the board exists, then try again.');
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <FrontOfficeBackButton navigation={navigation} />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.openDrawer()} style={styles.menuBtn}>
          <Ionicons name="menu-outline" size={26} color={theme.colors.text} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Conflict Review</Text>
          <Text style={styles.subtitle}>
            Upload one PDF for all buses, or one PDF for all groups. Nest lists missing sheets and marks filled bubbles absent.
          </Text>
        </View>
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={{ paddingBottom: 32 }}>
        <View style={styles.toolbar}>
          <TouchableOpacity style={styles.dateBtn} onPress={() => setShowDatePicker(true)}>
            <Text style={styles.dateBtnText}>{formatUsAttendanceDate(sheetDate)}</Text>
          </TouchableOpacity>
          <Text style={styles.weekBadge}>
            {weekdayIndex == null
              ? 'Weekend — no bubbles'
              : `Reads ${['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'][weekdayIndex]} only`}
          </Text>
          <TouchableOpacity
            style={styles.secondaryBtn}
            onPress={clearDay}
            disabled={clearing || (!busAbsents.length && !groupAbsents.length)}
          >
            <Text style={styles.secondaryBtnText}>{clearing ? 'Clearing…' : 'Clear this day'}</Text>
          </TouchableOpacity>
        </View>
        {showDatePicker ? (
          <DateTimePicker
            value={dateFromYmd(sheetDate)}
            mode="date"
            display="default"
            onChange={(_, d) => {
              setShowDatePicker(false);
              if (d) setSheetDate(ymdFromDate(d));
            }}
          />
        ) : null}

        <Text style={styles.section}>Change sheet absents</Text>
        <View style={styles.rowBtns}>
          {(['paperless', 'paper_scan'] as const).map((source) => (
            <TouchableOpacity
              key={source}
              style={[styles.chip, attendanceSource === source && styles.chipOn]}
              onPress={() => void setSource(source)}
            >
              <Text style={[styles.chipText, attendanceSource === source && styles.chipTextOn]}>
                {source === 'paperless' ? 'Paperless' : 'Paper scan'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.section}>
          Missing-sheet checklist · {sheetOptions.length} {listKind === 'bus' ? 'buses' : 'groups'}
        </Text>
        <View style={styles.rowBtns}>
          {(['bus', 'group'] as const).map((kind) => (
            <TouchableOpacity
              key={kind}
              style={[styles.chip, listKind === kind && styles.chipOn]}
              onPress={() => setListKind(kind)}
            >
              <Text style={[styles.chipText, listKind === kind && styles.chipTextOn]}>
                {kind === 'bus' ? 'Bus roster' : 'Group report'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
          {sheetOptions.map((name) => (
            <TouchableOpacity
              key={name}
              style={[styles.chip, sheetLabel === name && styles.chipOn]}
              onPress={() => setSheetLabel(name)}
            >
              <Text style={[styles.chipText, sheetLabel === name && styles.chipTextOn]}>{name}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
        <View style={styles.rowBtns}>
          <TouchableOpacity style={styles.primaryBtn} onPress={() => void handleScan('pdf')} disabled={scanning}>
            {scanning ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.primaryBtnText}>
                {listKind === 'bus' ? 'One PDF for all buses' : 'One PDF for all groups'}
              </Text>
            )}
          </TouchableOpacity>
          <TouchableOpacity style={styles.secondaryBtn} onPress={() => void handleScan('photos')} disabled={scanning}>
            <Text style={styles.secondaryBtnText}>Photos</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.secondaryBtn} onPress={() => void saveSheet()} disabled={saving || !sheetLabel}>
            <Text style={styles.secondaryBtnText}>{saving ? 'Saving…' : `Save ${listKind} list`}</Text>
          </TouchableOpacity>
        </View>
        {scanWarning ? <Text style={styles.warn}>{scanWarning}</Text> : null}
        <View style={styles.checklist}>
          <Text style={styles.checklistTitle}>
            {scanChecklist
              ? `Read ${scanChecklist.scannedLabels.length} of ${sheetOptions.length} ${listKind === 'bus' ? 'buses' : 'groups'}`
              : `Waiting for one PDF · ${sheetOptions.length} ${listKind === 'bus' ? 'buses' : 'groups'} to check`}
          </Text>
          {scanChecklist ? (
            <>
              {scanChecklist.scannedLabels.length ? (
                <Text style={styles.empty}>In this PDF: {scanChecklist.scannedLabels.join(', ')}</Text>
              ) : null}
              {scanChecklist.missingLabels.length ? (
                <>
                  <Text style={styles.warn}>Missing from this PDF</Text>
                  {scanChecklist.missingLabels.map((label) => (
                    <Text key={label} style={styles.listLine}>
                      {label}
                    </Text>
                  ))}
                </>
              ) : scanChecklist.scannedLabels.length ? (
                <Text style={styles.empty}>
                  Every {listKind === 'bus' ? 'bus' : 'group'} on this camp is in the file.
                </Text>
              ) : null}
              {scanChecklist.unreadPages.map((page) => (
                <Text key={page.sourceName} style={styles.warn}>
                  {page.sourceName}: {page.reason}
                </Text>
              ))}
            </>
          ) : sheetOptions.length ? (
            <>
              <Text style={styles.warn}>Not in a PDF yet</Text>
              {sheetOptions.map((label) => (
                <Text key={label} style={styles.listLine}>
                  {label}
                </Text>
              ))}
            </>
          ) : (
            <Text style={styles.empty}>
              {listKind === 'bus'
                ? 'No buses on this camp yet. Open Transportation to add them.'
                : 'No groups on this camp yet.'}
            </Text>
          )}
        </View>

        {boardLoading ? <ActivityIndicator style={{ marginVertical: 8 }} /> : null}
        {marks.map((row, index) => (
          <TouchableOpacity
            key={`${row.id}-${index}`}
            style={styles.markRow}
            onPress={() =>
              setMarks((prev) =>
                prev.map((item, i) => (i === index ? { ...item, absent: !item.absent } : item)),
              )
            }
          >
            <Ionicons
              name={row.absent ? 'checkbox' : 'square-outline'}
              size={20}
              color={row.absent ? theme.colors.danger : theme.colors.icon}
            />
            <Text style={[styles.markName, row.absent && styles.markAbsent]}>{row.name}</Text>
          </TouchableOpacity>
        ))}

        <Text style={styles.section}>Bus list ({busAbsents.length})</Text>
        {busAbsents.length === 0 ? <Text style={styles.empty}>None yet.</Text> : (
          <ScrollView style={styles.shortList} nestedScrollEnabled>
            {busAbsents.map((row) => (
              <Text key={`b-${row.camperName}`} style={styles.listLine}>
                {row.camperName} · {row.sheetLabel}
              </Text>
            ))}
          </ScrollView>
        )}
        <Text style={styles.section}>Group list ({groupAbsents.length})</Text>
        {groupAbsents.length === 0 ? <Text style={styles.empty}>None yet.</Text> : (
          <ScrollView style={styles.shortList} nestedScrollEnabled>
            {groupAbsents.map((row) => (
              <Text key={`g-${row.camperName}`} style={styles.listLine}>
                {row.camperName} · {row.sheetLabel}
              </Text>
            ))}
          </ScrollView>
        )}
        <Text style={styles.section}>Confirmed absent ({review.confirmed.length})</Text>
        {review.confirmed.length === 0 ? <Text style={styles.empty}>No matches yet.</Text> : (
          <ScrollView style={styles.shortList} nestedScrollEnabled>
            {review.confirmed.map((row) => (
              <Text key={`c-${row.camperName}`} style={styles.listLine}>
                {row.camperName}
              </Text>
            ))}
          </ScrollView>
        )}
        <Text style={styles.section}>Conflicts</Text>
        {review.busOnly.length === 0 && review.groupOnly.length === 0 && paperlessConflicts.length === 0 ? (
          <Text style={styles.empty}>No conflicts.</Text>
        ) : (
          <ScrollView style={styles.shortList} nestedScrollEnabled>
            {paperlessConflicts.map((row) => (
              <Text key={`pl-${row.run}-${row.camperName}`} style={styles.listLine}>
                {row.camperName} · {row.run} bus {row.busStatus}, group {row.groupStatus}
                {row.groupName ? ` · ${row.groupName}` : ''}
              </Text>
            ))}
            {review.busOnly.map((row) => (
              <Text key={`bo-${row.camperName}`} style={styles.listLine}>
                {row.camperName} · bus only
              </Text>
            ))}
            {review.groupOnly.map((row) => (
              <Text key={`go-${row.camperName}`} style={styles.listLine}>
                {row.camperName} · group only
              </Text>
            ))}
          </ScrollView>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingBottom: 8, gap: 8 },
  menuBtn: { padding: 4 },
  title: { fontSize: 18, fontWeight: '700', color: theme.colors.text },
  subtitle: { fontSize: 12, color: theme.colors.textSecondary, marginTop: 2 },
  scroll: { flex: 1, paddingHorizontal: 12 },
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8, flexWrap: 'wrap' },
  dateBtn: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  dateBtnText: { fontSize: 12, fontWeight: '600', color: theme.colors.text },
  weekBadge: { fontSize: 10, color: theme.colors.textSecondary },
  section: { fontSize: 13, fontWeight: '700', color: theme.colors.text, marginTop: 12, marginBottom: 6 },
  rowBtns: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  chip: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: theme.colors.surface,
    marginRight: 6,
  },
  chipOn: { backgroundColor: theme.colors.secondary, borderColor: theme.colors.secondary },
  chipText: { fontSize: 12, color: theme.colors.text },
  chipTextOn: { color: '#fff', fontWeight: '700' },
  primaryBtn: {
    backgroundColor: theme.colors.secondary,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    minWidth: 120,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  secondaryBtn: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  secondaryBtnText: { fontSize: 13, fontWeight: '600', color: theme.colors.text },
  warn: { fontSize: 12, color: '#b45309', marginBottom: 8 },
  checklist: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: 8,
    padding: 10,
    marginBottom: 8,
    backgroundColor: theme.colors.surface,
  },
  checklistTitle: { fontSize: 13, fontWeight: '700', color: theme.colors.text, marginBottom: 4 },
  markRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: theme.colors.border,
  },
  markName: { fontSize: 14, color: theme.colors.text },
  markAbsent: { fontWeight: '700' },
  empty: { fontSize: 13, color: theme.colors.textSecondary },
  shortList: { maxHeight: 220, marginBottom: 4 },
  listLine: { fontSize: 13, color: theme.colors.text, paddingVertical: 2 },
});
