import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  Alert,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { format, isValid, parse } from 'date-fns';
import { theme } from '../theme/theme';
import { useCompany } from '../contexts/CompanyContext';
import { useCampBrandTheme } from '../hooks/useCampBrandTheme';
import { BrandTabs } from '../components/BrandTabs';
import {
  SWIM_BRACELET_DASHBOARD_COLORS,
  swimBraceletColorLabel,
  DATE_FMT,
  LEVEL_OPTIONS,
  PASS_OPTIONS,
  fetchWsiProctorOptionsForCompany,
  mergePassOptions,
  mergeProctorOptions,
  normalizePassStatus,
  SKILL_OPTIONS,
  type BraceletColor,
  type BraceletRecord,
  type LevelRecord,
  type LevelStatus,
  type SkillStatus,
  fetchSwimHistoryReportForCompany,
  fetchSwimRosterChildrenForCompany,
  loadSwimProgramDataForCompany,
  saveSwimBraceletForCompany,
  saveSwimLevelForCompany,
  levelFromSkills,
  mergeBracelets,
  mergeLevels,
  type SwimHistoryReportRow,
  importSwimProgramCsv,
  type SwimImportProgress,
  SWIM_LEVEL_REPORT_VIEWS,
  swimLevelColumnVisible,
  SWIM_RC_VIEW_SKILL_BANDS,
  RC_PROGRESS_SKILL_LENGTHS,
  type SwimLevelReportView,
  type RcProgressSkillField,
  EXIT_SKILL_COUNT,
} from '../lib/swimProgram';
import { sendSwimProgressEmail } from '../lib/swimProgressApi';
import { sendSwimBraceletEmail } from '../lib/swimBraceletApi';
import { buildSwimProgressPdf } from '../lib/swimProgressPdf';
import {
  getSwimProgressLevelDef,
  swimProgressEmailSupported,
  type SwimProgressReportLevel,
} from '../lib/swimProgressSkills';
import { SwimGroupFormationPanel } from '../components/swim/SwimGroupFormationPanel';
import { supabase } from '../lib/supabase';
import { pickAndReadCsvText } from '../lib/pickCsvDocument';
import { useRole } from '../hooks/useRole';
import {
  addSwimExtraField,
  fetchSwimExtraFields,
  fetchSwimExtraMarks,
  renameSwimExtraField,
  saveSwimExtraMark,
  type SwimExtraField,
} from '../lib/swimExtraFields';

const BRACELET_COLORS: Record<BraceletColor, { bg: string; text: string; border: string }> = {
  'Non Swimmer/Beginner': { bg: '#7e22ce', text: '#ffffff', border: '#6b21a8' },
  Red: { bg: '#dc2626', text: '#ffffff', border: '#b91c1c' },
  Orange: { bg: '#f97316', text: '#ffffff', border: '#ea580c' },
  Yellow: { bg: '#facc15', text: '#422006', border: '#eab308' },
  Green: { bg: '#16a34a', text: '#ffffff', border: '#15803d' },
  Blue: { bg: '#2563eb', text: '#ffffff', border: '#1d4ed8' },
};

function parseStoredDate(value: string): Date | undefined {
  if (!value) return undefined;
  const d = parse(value, DATE_FMT, new Date());
  if (isValid(d)) return d;
  const fallback = new Date(value);
  return isValid(fallback) ? fallback : undefined;
}

function chartLineLabel(view: SwimLevelReportView, nestKey: string, fallback: string): string {
  if (view !== 'red-cross-1') return fallback;
  const def = getSwimProgressLevelDef('red-cross-1');
  const skills = [
    ...(def?.groups.flatMap((group) => group.skills) ?? []),
    ...(def?.exitSkills ?? []),
  ];
  return skills.find((skill) => skill.nestKey === nestKey)?.label ?? fallback;
}

function skillMark(value: string): string {
  if (value === 'A') return '✓';
  return value || '—';
}

function OptionPicker({
  label,
  value,
  options,
  onChange,
  formatValue,
}: {
  label: string;
  value: string;
  options: readonly string[];
  onChange: (v: string) => void;
  formatValue?: (value: string) => string;
}) {
  const { brand, brandSoft } = useCampBrandTheme();
  const mergedOptions = useMemo(
    () => mergeProctorOptions([...options], value ? [value] : []),
    [options, value],
  );
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.fieldBlock}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TouchableOpacity style={styles.pickerBtn} onPress={() => setOpen(true)}>
        <Text style={[styles.pickerBtnText, !value && styles.pickerPlaceholder]}>
          {formatValue ? formatValue(value) : value || '—'}
        </Text>
        <Ionicons name="chevron-down" size={16} color={theme.colors.textSecondary} />
      </TouchableOpacity>
      <Modal visible={open} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={() => setOpen(false)} />
          <View style={styles.pickerSheet}>
            <Text style={styles.pickerSheetTitle}>{label}</Text>
            <ScrollView style={{ maxHeight: 320 }}>
              <TouchableOpacity style={styles.pickerOption} onPress={() => { onChange(''); setOpen(false); }}>
                <Text style={styles.pickerOptionText}>—</Text>
              </TouchableOpacity>
              {mergedOptions.map((opt) => (
                <TouchableOpacity
                  key={opt}
                  style={[styles.pickerOption, value === opt && { backgroundColor: brandSoft }]}
                  onPress={() => { onChange(opt); setOpen(false); }}
                >
                  <Text
                    style={[styles.pickerOptionText, value === opt && { color: brand, fontWeight: '600' }]}
                  >
                    {formatValue ? formatValue(opt) : opt}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function DateField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const [show, setShow] = useState(false);
  const selected = parseStoredDate(value) ?? new Date();

  return (
    <View style={styles.fieldBlock}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TouchableOpacity
        style={styles.pickerBtn}
        onPress={() => {
          if (!value) onChange(format(new Date(), DATE_FMT));
          setShow(true);
        }}
      >
        <Ionicons name="calendar-outline" size={14} color={theme.colors.textSecondary} />
        <Text style={[styles.pickerBtnText, !value && styles.pickerPlaceholder, { marginLeft: 6 }]}>
          {value || 'Pick date'}
        </Text>
      </TouchableOpacity>
      {show && (
        <DateTimePicker
          value={selected}
          mode="date"
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          onChange={(_, d) => {
            setShow(Platform.OS === 'ios');
            if (d) onChange(format(d, DATE_FMT));
          }}
        />
      )}
    </View>
  );
}

function historySkillLine(skills: SkillStatus[], level: LevelStatus): string {
  if (skills.some((status) => status !== '—')) return skills.join(' ');
  return level !== '—' ? level : '—';
}

type SwimProgramScreenProps = {
  navigation: any;
  initialTab?: 'bracelets' | 'levels' | 'formation' | 'history';
};

export function SwimProgramScreen({ navigation, initialTab = 'bracelets' }: SwimProgramScreenProps) {
  const { companyId, season } = useCompany();
  const { data: roleInfo } = useRole();
  const canEditFields = !!roleInfo?.isAdmin;
  const { brand, brandSoft } = useCampBrandTheme();
  const [activeTab, setActiveTab] = useState<'bracelets' | 'levels' | 'formation' | 'history'>(initialTab);
  const [wsiProctorOptions, setWsiProctorOptions] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyReport, setHistoryReport] = useState<SwimHistoryReportRow[]>([]);
  const priorHistoryRows = useMemo(
    () =>
      historyReport.flatMap((row) =>
        row.seasons
          .filter((entry) => entry.season !== season)
          .map((entry) => ({ personId: row.personId, name: row.name, entry })),
      ),
    [historyReport, season],
  );
  const [braceletData, setBraceletData] = useState<BraceletRecord[]>([]);
  const [levelData, setLevelData] = useState<LevelRecord[]>([]);
  const [selectedBracelet, setSelectedBracelet] = useState<BraceletRecord | null>(null);
  const [selectedLevel, setSelectedLevel] = useState<LevelRecord | null>(null);
  const [inactiveHidden, setInactiveHidden] = useState(0);
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState<SwimImportProgress | null>(null);
  const [levelReportView, setLevelReportView] = useState<SwimLevelReportView>('red-cross-1');
  const [progressEmailSendingId, setProgressEmailSendingId] = useState<string | null>(null);
  const [extraFields, setExtraFields] = useState<SwimExtraField[]>([]);
  const [extraMarks, setExtraMarks] = useState<Record<string, Record<string, SkillStatus>>>({});
  const [newFieldLabel, setNewFieldLabel] = useState('');
  const [renamingFieldId, setRenamingFieldId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  const loadRoster = useCallback(
    async (options?: { showLoading?: boolean }) => {
      const showLoading = options?.showLoading ?? false;
      if (!companyId || !season) {
        setBraceletData([]);
        setLevelData([]);
        setInactiveHidden(0);
        setLoading(false);
        return;
      }
      if (showLoading) setLoading(true);
      try {
        const { bracelets, levels } = await loadSwimProgramDataForCompany(companyId, season);
        const { children, inactiveHidden: hiddenInactive } =
          await fetchSwimRosterChildrenForCompany(companyId, season);
        setInactiveHidden(hiddenInactive);
        setBraceletData(mergeBracelets(bracelets, children));
        setLevelData(mergeLevels(levels, children));
        setWsiProctorOptions(await fetchWsiProctorOptionsForCompany(companyId));
      } catch (err) {
        console.error('[SwimProgram] roster load error:', err);
        if (showLoading) {
          Alert.alert('Error', 'Could not load swim roster.');
        }
      } finally {
        if (showLoading) setLoading(false);
      }
    },
    [companyId, season],
  );

  const loadHistory = useCallback(async () => {
    if (!companyId) {
      setHistoryReport([]);
      return;
    }
    setHistoryLoading(true);
    try {
      setHistoryReport(await fetchSwimHistoryReportForCompany(companyId));
    } catch (err) {
      console.error('[SwimProgram] history load error:', err);
    } finally {
      setHistoryLoading(false);
    }
  }, [companyId]);

  const realtimeDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    void loadRoster({ showLoading: true });
  }, [loadRoster]);

  useEffect(() => {
    if (!companyId || !season) return;

    const channel = supabase
      .channel(`swim-program-records-${companyId}-${season}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'swim_program_records',
          filter: `company_id=eq.${companyId}`,
        },
        (payload) => {
          const row = (payload.new ?? payload.old) as { season?: string } | null;
          if (row?.season && row.season !== season) return;
          if (realtimeDebounceRef.current) clearTimeout(realtimeDebounceRef.current);
          realtimeDebounceRef.current = setTimeout(() => {
            void loadRoster({ showLoading: false });
          }, 350);
        },
      )
      .subscribe();

    return () => {
      if (realtimeDebounceRef.current) clearTimeout(realtimeDebounceRef.current);
      void supabase.removeChannel(channel);
    };
  }, [companyId, season, loadRoster]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const loadExtraFields = useCallback(async () => {
    if (!companyId || !season) {
      setExtraFields([]);
      setExtraMarks({});
      return;
    }
    try {
      const [fields, marks] = await Promise.all([
        fetchSwimExtraFields(supabase, companyId),
        fetchSwimExtraMarks(supabase, companyId, season),
      ]);
      setExtraFields(fields);
      setExtraMarks(marks);
    } catch (err) {
      console.warn('[SwimProgram] extra fields', err);
    }
  }, [companyId, season]);

  useEffect(() => {
    void loadExtraFields();
  }, [loadExtraFields]);

  const handleAddExtraField = async () => {
    if (!companyId || !canEditFields) return;
    try {
      const created = await addSwimExtraField(supabase, companyId, newFieldLabel);
      setExtraFields((prev) => [...prev, created]);
      setNewFieldLabel('');
    } catch (err) {
      Alert.alert('Could not add field', err instanceof Error ? err.message : 'Unknown error');
    }
  };

  const handleRenameExtraField = async (fieldId: string) => {
    if (!canEditFields) return;
    const next = renameDraft.trim();
    const current = extraFields.find((field) => field.id === fieldId);
    if (!current || !next || next === current.label) {
      setRenamingFieldId(null);
      return;
    }
    try {
      await renameSwimExtraField(supabase, fieldId, next);
      setExtraFields((prev) => prev.map((field) => (field.id === fieldId ? { ...field, label: next } : field)));
      setRenamingFieldId(null);
    } catch (err) {
      Alert.alert('Could not rename field', err instanceof Error ? err.message : 'Unknown error');
    }
  };

  const handleExtraMark = (childId: string, fieldId: string, status: SkillStatus) => {
    if (!companyId) return;
    setExtraMarks((prev) => ({
      ...prev,
      [childId]: { ...(prev[childId] ?? {}), [fieldId]: status },
    }));
    void saveSwimExtraMark(supabase, companyId, season, childId, fieldId, status).catch((err) => {
      console.warn('[SwimProgram] extra mark', err);
      Alert.alert('Could not save', err instanceof Error ? err.message : 'Unknown error');
    });
  };

  const filteredBracelets = useMemo(
    () =>
      braceletData.filter(
        (b) =>
          b.name.toLowerCase().includes(search.toLowerCase()) ||
          b.group.toLowerCase().includes(search.toLowerCase()),
      ),
    [search, braceletData],
  );

  const filteredLevels = useMemo(
    () =>
      levelData.filter(
        (l) =>
          l.name.toLowerCase().includes(search.toLowerCase()) ||
          l.group.toLowerCase().includes(search.toLowerCase()),
      ),
    [search, levelData],
  );

  const braceletCounts = SWIM_BRACELET_DASHBOARD_COLORS.reduce<Record<string, number>>((acc, c) => {
    acc[c] = braceletData.filter((b) => b.currentBracelet === c).length;
    return acc;
  }, {});

  const totalCompleteLevels = levelData.reduce(
    (acc, r) =>
      acc +
      [r.goldfishLevel, r.minnowLevel, r.tadpoleLevel, r.redCross, r.redCross2, r.redCross3, r.redCross4, r.frog].filter(
        (s) => s === 'Complete',
      ).length,
    0,
  );

  const updateBracelet = (id: string, patch: Partial<BraceletRecord>) => {
    setBraceletData((prev) => {
      const next = prev.map((b) => (b.id === id ? { ...b, ...patch } : b));
      const record = next.find((b) => b.id === id);
      if (record && companyId && season) {
        void saveSwimBraceletForCompany(companyId, season, record).catch(console.error);
      }
      return next;
    });
    setSelectedBracelet((prev) => (prev?.id === id ? { ...prev, ...patch } : prev));
  };

  const updateLevel = (id: string, patch: Partial<LevelRecord> | ((r: LevelRecord) => Partial<LevelRecord>)) => {
    setLevelData((prev) => {
      const next = prev.map((r) => {
        if (r.id !== id) return r;
        const p = typeof patch === 'function' ? patch(r) : patch;
        return { ...r, ...p, lastModified: 'Just now' };
      });
      const record = next.find((r) => r.id === id);
      if (record && companyId && season) {
        void saveSwimLevelForCompany(companyId, season, record).catch(console.error);
      }
      return next;
    });
    setSelectedLevel((prev) => {
      if (prev?.id !== id) return prev;
      const p = typeof patch === 'function' ? patch(prev) : patch;
      return { ...prev, ...p, lastModified: 'Just now' };
    });
  };

  const updateSkill = (id: string, group: 'goldfish' | 'minnow' | 'tadpole', idx: number, value: SkillStatus) => {
    updateLevel(id, (r) => {
      const next = [...r[group]];
      next[idx] = value;
      const levelKey = `${group}Level` as 'goldfishLevel' | 'minnowLevel' | 'tadpoleLevel';
      return { [group]: next, [levelKey]: levelFromSkills(next) } as Partial<LevelRecord>;
    });
  };

  const updateRcSkill = (id: string, field: RcProgressSkillField, idx: number, value: SkillStatus) => {
    updateLevel(id, (r) => {
      const next = [...r[field]];
      next[idx] = value;
      return { [field]: next } as Partial<LevelRecord>;
    });
  };

  const updateExitSkill = (id: string, idx: number, value: SkillStatus) => {
    updateLevel(id, (r) => {
      const base = r.exitSkills?.length === EXIT_SKILL_COUNT ? [...r.exitSkills] : Array.from({ length: EXIT_SKILL_COUNT }, () => '—' as SkillStatus);
      base[idx] = value;
      return { exitSkills: base };
    });
  };

  const sendEmail = async (record: BraceletRecord) => {
    if (!companyId) return;
    if (!record.divisionLeader?.trim()) {
      Alert.alert('Division leader required', 'Assign a division leader on this row first.');
      return;
    }
    try {
      const result = await sendSwimBraceletEmail({
        companyId,
        childId: record.id,
        season,
      });
      if (!result.success) {
        Alert.alert('Email not sent', result.error);
        return;
      }
      if (result.sent) {
        updateBracelet(record.id, { emailSent: true });
        Alert.alert('Email sent', `${result.subject}\n→ ${result.recipient}`);
      } else {
        Alert.alert('Email preview', `Would send to ${result.recipient}. Configure M365 to send live.`);
      }
    } catch (err) {
      Alert.alert('Email failed', err instanceof Error ? err.message : 'Unknown error');
    }
  };

  const handleSendProgressEmail = async (record: LevelRecord) => {
    if (!companyId || progressEmailSendingId) return;
    if (levelReportView === 'all' || !swimProgressEmailSupported(levelReportView as SwimProgressReportLevel)) {
      Alert.alert(
        'Progress email',
        'Select Red Cross 1, 2, 3, or 4 in the level report view to send a progress email.',
      );
      return;
    }
    setProgressEmailSendingId(record.id);
    try {
      const pdf = await buildSwimProgressPdf({
        levelId: levelReportView as SwimProgressReportLevel,
        levels: record,
        childName: record.name,
      });
      const result = await sendSwimProgressEmail({
        companyId,
        childId: record.id,
        season,
        levelId: levelReportView as SwimProgressReportLevel,
        pdfBase64: pdf.ready ? pdf.base64 : undefined,
        pdfFilename: pdf.ready ? pdf.filename : undefined,
      });
      if (!result.success) {
        Alert.alert('Email not sent', result.error);
        return;
      }
      Alert.alert(
        result.sent ? 'Progress email sent' : 'Progress email preview',
        result.sent
          ? result.pdfAttached
            ? `Sent to ${result.recipient} with skills chart attached.`
            : `Sent to ${result.recipient}.`
          : `Would send to ${result.recipient}. ${result.message ?? 'Configure M365 to send live.'}`,
      );
    } catch (err) {
      Alert.alert('Email not sent', err instanceof Error ? err.message : 'Unknown error');
    } finally {
      setProgressEmailSendingId(null);
    }
  };

  const handleCsvImport = async () => {
    if (!companyId || importing) return;
    const picked = await pickAndReadCsvText();
    if (!picked.ok) {
      if (picked.error !== 'canceled') {
        Alert.alert('Import failed', picked.message ?? 'Could not read file.');
      }
      return;
    }
    setImporting(true);
    setImportProgress({ phase: 'parsing', current: 0, total: 1, message: 'Starting import…' });
    try {
      const result = await importSwimProgramCsv(
        supabase,
        companyId,
        picked.text,
        season,
        setImportProgress,
        { fileName: picked.fileName },
      );
      await loadRoster({ showLoading: true });
      await loadHistory();
      const unmatchedNote =
        result.unmatched.length > 0
          ? `\n\nUnmatched (${result.unmatched.length}): ${result.unmatched.slice(0, 5).join(', ')}${result.unmatched.length > 5 ? '…' : ''}`
          : '';
      const parentNote =
        result.guardianEmails > 0
          ? `\nParent emails added: ${result.guardianEmails}`
          : '';
      Alert.alert(
        'Import complete',
        `${picked.fileName}\nBracelets: ${result.bracelets} · Levels: ${result.levels} · Rows: ${result.csvRows}${parentNote}${unmatchedNote}`,
      );
      if (result.bracelets > 0) setActiveTab('bracelets');
      else if (result.levels > 0) setActiveTab('levels');
    } catch (err) {
      console.error('[SwimProgram] CSV import error:', err);
      Alert.alert('Import failed', err instanceof Error ? err.message : 'Unknown error');
    } finally {
      setImporting(false);
      setImportProgress(null);
    }
  };

  const renderBraceletPill = (color: BraceletColor | '') => {
    if (!color) return <Text style={styles.emptyText}>—</Text>;
    const c = BRACELET_COLORS[color];
    return (
      <View style={[styles.braceletPillSm, { backgroundColor: c.bg, borderColor: c.border }]}>
        <Text style={[styles.braceletPillTextSm, { color: c.text }]}>● {swimBraceletColorLabel(color)}</Text>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.openDrawer()} style={styles.menuButton}>
          <Ionicons name="menu-outline" size={26} color={theme.colors.text} />
        </TouchableOpacity>
        <View style={[styles.headerIcon, { backgroundColor: brandSoft }]}>
          <Ionicons name="water" size={24} color={brand} />
        </View>
        <View style={styles.headerTextContainer}>
          <Text style={styles.headerTitle}>Swim Program</Text>
          <Text style={styles.headerSubtitle}>
            {loading
              ? 'Loading…'
              : `${braceletData.length} active camper${braceletData.length === 1 ? '' : 's'}`}
            {!loading && inactiveHidden > 0 ? ` · ${inactiveHidden} inactive hidden` : ''}
            {!loading ? ` · season ${season}` : ''}
          </Text>
        </View>
        <TouchableOpacity
          style={styles.importBtn}
          onPress={() => void handleCsvImport()}
          disabled={importing || !companyId}
        >
          {importing ? (
            <ActivityIndicator size="small" color={brand} />
          ) : (
            <Ionicons name="cloud-upload-outline" size={22} color={brand} />
          )}
        </TouchableOpacity>
      </View>

      {importProgress ? (
        <Text style={styles.importProgressText} numberOfLines={2}>
          {importProgress.message ?? 'Importing…'}
        </Text>
      ) : null}

      <View style={styles.searchContainer}>
        <Ionicons name="search" size={20} color={theme.colors.textSecondary} style={styles.searchIcon} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search camper or group..."
          value={search}
          onChangeText={setSearch}
        />
      </View>

      <View style={styles.statsContainer}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {SWIM_BRACELET_DASHBOARD_COLORS.map((color) => (
            <View key={color} style={styles.statCard}>
              <View
                style={[
                  styles.braceletPill,
                  { backgroundColor: BRACELET_COLORS[color].bg, borderColor: BRACELET_COLORS[color].border },
                ]}
              >
                <Text style={[styles.braceletPillText, { color: BRACELET_COLORS[color].text }]}>● {color}</Text>
              </View>
              <Text style={styles.statNumber}>{braceletCounts[color]}</Text>
              <Text style={styles.statLabel}>campers</Text>
            </View>
          ))}
          <View style={styles.statCard}>
            <View style={[styles.braceletPill, { backgroundColor: '#f1f5f9', borderColor: '#cbd5e1' }]}>
              <Ionicons name="trophy" size={12} color="#10b981" />
            </View>
            <Text style={styles.statNumber}>{totalCompleteLevels}</Text>
            <Text style={styles.statLabel}>levels complete</Text>
          </View>
        </ScrollView>
      </View>

      <View style={styles.tabsBar}>
        <BrandTabs
          variant="underline"
          tabs={[
            { key: 'bracelets', label: 'Bracelets' },
            { key: 'levels', label: 'Levels' },
            { key: 'formation', label: 'Group Formation' },
            { key: 'history', label: 'Prior Seasons' },
          ]}
          activeTab={activeTab}
          onChange={(key) => setActiveTab(key as typeof activeTab)}
        />
      </View>

      {loading && activeTab !== 'history' && activeTab !== 'formation' ? (
        <ActivityIndicator size="large" color={brand} style={{ marginTop: 32 }} />
      ) : (
        <ScrollView style={styles.contentScroll} contentContainerStyle={styles.contentScrollInner}>
          {activeTab === 'formation' ? (
            companyId ? (
              <SwimGroupFormationPanel companyId={companyId} season={season} />
            ) : (
              <Text style={styles.emptyState}>Select a camp to build swim groups.</Text>
            )
          ) : activeTab === 'history' ? (
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <Text style={styles.cardTitle}>Prior seasons — campers with saved swim data</Text>
                <Text style={styles.cardHint}>
                  Earlier seasons only. {season} is on Bracelets and Levels.
                </Text>
              </View>
              {historyLoading ? (
                <ActivityIndicator size="small" color={brand} style={{ margin: 24 }} />
              ) : priorHistoryRows.length === 0 ? (
                <Text style={styles.emptyState}>
                  No prior swim data yet. Enter data on Bracelets / Level Report or import CSV from the header.
                </Text>
              ) : (
                priorHistoryRows.map((row) => (
                    <View key={`${row.personId}-${row.entry.season}`} style={styles.listItem}>
                      <Text style={styles.camperName}>{row.name}</Text>
                      <Text style={styles.camperGroup}>
                        Season {row.entry.season} · {row.entry.bracelet?.currentBracelet ? swimBraceletColorLabel(row.entry.bracelet.currentBracelet) : '—'} bracelet
                      </Text>
                      {row.entry.levels ? (
                        <View style={styles.listSubInfoLevels}>
                          <View style={styles.levelBlock}>
                            <Text style={styles.infoLabel}>Goldfish</Text>
                            <Text style={styles.infoValue}>{historySkillLine(row.entry.levels.goldfish, row.entry.levels.goldfishLevel)}</Text>
                          </View>
                          <View style={styles.levelBlock}>
                            <Text style={styles.infoLabel}>Minnow</Text>
                            <Text style={styles.infoValue}>{historySkillLine(row.entry.levels.minnow, row.entry.levels.minnowLevel)}</Text>
                          </View>
                          <View style={styles.levelBlock}>
                            <Text style={styles.infoLabel}>Tadpole</Text>
                            <Text style={styles.infoValue}>{historySkillLine(row.entry.levels.tadpole, row.entry.levels.tadpoleLevel)}</Text>
                          </View>
                          <View style={styles.levelBlock}>
                            <Text style={styles.infoLabel}>RC1 / RC2 / RC3 / RC4 / Frog</Text>
                            <Text style={styles.infoValue}>
                              {[row.entry.levels.redCross, row.entry.levels.redCross2, row.entry.levels.redCross3, row.entry.levels.redCross4, row.entry.levels.frog].join(' · ')}
                            </Text>
                          </View>
                        </View>
                      ) : null}
                    </View>
                  ))
              )}
            </View>
          ) : activeTab === 'bracelets' ? (
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <Text style={styles.cardTitle}>Current bracelet status & test history</Text>
              </View>
              {filteredBracelets.length === 0 ? (
                <Text style={styles.emptyState}>No campers on roster for this season.</Text>
              ) : (
                filteredBracelets.map((b) => (
                  <TouchableOpacity key={b.id} style={styles.listItem} onPress={() => setSelectedBracelet(b)}>
                    <View style={styles.listMainInfo}>
                      <Text style={styles.camperName}>{b.name}</Text>
                      <Text style={styles.camperGroup}>
                        {b.group} • {b.divisionLeader.split(' ')[0]}
                      </Text>
                    </View>
                    <View style={styles.listSubInfo}>
                      <View style={styles.infoBlock}>
                        <Text style={styles.infoLabel}>Current Bracelet</Text>
                        {renderBraceletPill(b.currentBracelet)}
                      </View>
                      <View style={styles.infoBlock}>
                        <Text style={styles.infoLabel}>Test 1</Text>
                        <Text style={styles.infoValue}>{b.proctor1 || '—'}</Text>
                        <Text style={styles.infoDate}>{b.date1 || '—'}</Text>
                      </View>
                      <View style={styles.actionBlock}>
                        {b.emailSent ? (
                          <Ionicons name="checkmark-circle" size={24} color="#10b981" />
                        ) : (
                          <View style={styles.sendButton}>
                            <Ionicons name="mail" size={14} color={brand} />
                            <Text style={[styles.sendButtonText, { color: brand }]}>Send</Text>
                          </View>
                        )}
                      </View>
                    </View>
                  </TouchableOpacity>
                ))
              )}
            </View>
          ) : (
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <Text style={styles.cardTitle}>Skill checklist by level</Text>
                <Text style={styles.cardHint}>
                  These are the Red Cross progress sheets. Pick a level, mark each skill, then send the progress email. Tap a row for the full breakdown.
                </Text>
                {canEditFields ? (
                  <View style={styles.extraFieldBox}>
                    <Text style={styles.cardHint}>
                      Camp fields sit next to the Red Cross sheet. They are not included in the progress email.
                    </Text>
                    <View style={styles.extraFieldAddRow}>
                      <TextInput
                        style={styles.extraFieldInput}
                        placeholder="New field name"
                        value={newFieldLabel}
                        onChangeText={setNewFieldLabel}
                      />
                      <TouchableOpacity style={[styles.extraFieldAddBtn, { backgroundColor: brand }]} onPress={() => void handleAddExtraField()}>
                        <Text style={styles.extraFieldAddText}>Add field</Text>
                      </TouchableOpacity>
                    </View>
                    {extraFields.map((field) => (
                      <View key={field.id} style={styles.extraFieldRow}>
                        {renamingFieldId === field.id ? (
                          <TextInput
                            style={[styles.extraFieldInput, { flex: 1 }]}
                            value={renameDraft}
                            onChangeText={setRenameDraft}
                            onSubmitEditing={() => void handleRenameExtraField(field.id)}
                            autoFocus
                          />
                        ) : (
                          <Text style={styles.extraFieldLabel}>{field.label}</Text>
                        )}
                        <TouchableOpacity
                          onPress={() => {
                            if (renamingFieldId === field.id) {
                              void handleRenameExtraField(field.id);
                              return;
                            }
                            setRenamingFieldId(field.id);
                            setRenameDraft(field.label);
                          }}
                          accessibilityLabel={renamingFieldId === field.id ? 'Save field name' : 'Rename field'}
                        >
                          <Ionicons
                            name={renamingFieldId === field.id ? 'checkmark' : 'pencil'}
                            size={18}
                            color={brand}
                          />
                        </TouchableOpacity>
                      </View>
                    ))}
                  </View>
                ) : null}
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.levelViewRow}>
                {SWIM_LEVEL_REPORT_VIEWS.map((opt) => (
                  <TouchableOpacity
                    key={opt.value}
                    style={[
                      styles.levelViewChip,
                      levelReportView === opt.value && { backgroundColor: brand, borderColor: brand },
                    ]}
                    onPress={() => setLevelReportView(opt.value)}
                  >
                    <Text
                      style={[
                        styles.levelViewChipText,
                        levelReportView === opt.value && { color: '#fff' },
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
              {filteredLevels.length === 0 ? (
                <Text style={styles.emptyState}>No campers on roster for this season.</Text>
              ) : (
                filteredLevels.map((l) => (
                  <TouchableOpacity key={l.id} style={styles.listItem} onPress={() => setSelectedLevel(l)}>
                    <View style={styles.listMainInfo}>
                      <Text style={styles.camperName}>{l.name}</Text>
                      <Text style={styles.camperGroup}>{l.group}</Text>
                    </View>
                    <View style={styles.listSubInfoLevels}>
                      {swimLevelColumnVisible(levelReportView, 'goldfishLevel') ? (
                        <View style={styles.levelBlock}>
                          <Text style={styles.infoLabel}>Goldfish</Text>
                          <Text
                            style={
                              l.goldfishLevel === 'Complete' ? styles.levelComplete : styles.levelIncomplete
                            }
                          >
                            {l.goldfishLevel}
                          </Text>
                        </View>
                      ) : null}
                      {swimLevelColumnVisible(levelReportView, 'minnowLevel') ? (
                        <View style={styles.levelBlock}>
                          <Text style={styles.infoLabel}>Minnow</Text>
                          <Text
                            style={l.minnowLevel === 'Complete' ? styles.levelComplete : styles.levelIncomplete}
                          >
                            {l.minnowLevel}
                          </Text>
                        </View>
                      ) : null}
                      {swimLevelColumnVisible(levelReportView, 'tadpoleLevel') ? (
                        <View style={styles.levelBlock}>
                          <Text style={styles.infoLabel}>Tadpole</Text>
                          <Text
                            style={
                              l.tadpoleLevel === 'Complete' ? styles.levelComplete : styles.levelIncomplete
                            }
                          >
                            {l.tadpoleLevel}
                          </Text>
                        </View>
                      ) : null}
                      {swimLevelColumnVisible(levelReportView, 'redCross') ? (
                        <View style={styles.levelBlock}>
                          <Text style={styles.infoLabel}>RC L1</Text>
                          <Text style={styles.infoValue}>{l.redCross}</Text>
                        </View>
                      ) : null}
                      {swimLevelColumnVisible(levelReportView, 'redCross2') ? (
                        <View style={styles.levelBlock}>
                          <Text style={styles.infoLabel}>RC L2</Text>
                          <Text style={styles.infoValue}>{l.redCross2}</Text>
                        </View>
                      ) : null}
                      {swimLevelColumnVisible(levelReportView, 'redCross3') ? (
                        <View style={styles.levelBlock}>
                          <Text style={styles.infoLabel}>RC L3</Text>
                          <Text style={styles.infoValue}>{l.redCross3}</Text>
                        </View>
                      ) : null}
                      {swimLevelColumnVisible(levelReportView, 'redCross4') ? (
                        <View style={styles.levelBlock}>
                          <Text style={styles.infoLabel}>RC L4</Text>
                          <Text style={styles.infoValue}>{l.redCross4}</Text>
                        </View>
                      ) : null}
                      {swimLevelColumnVisible(levelReportView, 'frog') ? (
                        <View style={styles.levelBlock}>
                          <Text style={styles.infoLabel}>Frog</Text>
                          <Text style={styles.infoValue}>{l.frog}</Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={styles.lastModified}>Last modified {l.lastModified}</Text>
                  </TouchableOpacity>
                ))
              )}
            </View>
          )}
        </ScrollView>
      )}

      {/* Bracelet detail modal */}
      <Modal visible={!!selectedBracelet} animationType="slide" presentationStyle="pageSheet">
        <SafeAreaView style={styles.detailModal}>
          <View style={styles.detailHeader}>
            <Text style={styles.detailTitle}>{selectedBracelet?.name}</Text>
            <TouchableOpacity onPress={() => setSelectedBracelet(null)}>
              <Ionicons name="close" size={28} color={theme.colors.text} />
            </TouchableOpacity>
          </View>
          {selectedBracelet && (
            <ScrollView style={styles.detailBody}>
              <View style={styles.detailMetaRow}>
                <View style={styles.detailMetaItem}>
                  <Text style={styles.fieldLabel}>Group</Text>
                  <Text style={styles.detailMetaValue}>{selectedBracelet.group}</Text>
                </View>
                <View style={styles.detailMetaItem}>
                  <Text style={styles.fieldLabel}>Division Leader</Text>
                  <Text style={styles.detailMetaValue}>{selectedBracelet.divisionLeader}</Text>
                </View>
              </View>

              <Text style={styles.sectionHeading}>Current Bracelet</Text>
              <View style={styles.colorRow}>
                <TouchableOpacity
                  style={[
                    styles.colorChip,
                    !selectedBracelet.currentBracelet && { borderWidth: 2, borderColor: brand },
                  ]}
                  onPress={() => updateBracelet(selectedBracelet.id, { currentBracelet: '' })}
                >
                  <Text style={styles.colorChipText}>—</Text>
                </TouchableOpacity>
                {SWIM_BRACELET_DASHBOARD_COLORS.map((c) => (
                  <TouchableOpacity
                    key={c}
                    style={[
                      styles.colorChip,
                      { backgroundColor: BRACELET_COLORS[c].bg, borderColor: BRACELET_COLORS[c].border },
                      selectedBracelet.currentBracelet === c && { borderWidth: 2, borderColor: brand },
                    ]}
                    onPress={() => updateBracelet(selectedBracelet.id, { currentBracelet: c })}
                  >
                    <Text style={[styles.colorChipText, { color: BRACELET_COLORS[c].text }]}>{swimBraceletColorLabel(c)}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              {[1, 2, 3].map((n) => {
                const pk = `proctor${n}` as 'proctor1' | 'proctor2' | 'proctor3';
                const dk = `date${n}` as 'date1' | 'date2' | 'date3';
                const nk = `note${n}` as 'note1' | 'note2' | 'note3';
                return (
                  <View key={n} style={styles.testSection}>
                    <Text style={styles.sectionHeading}>Test {n}</Text>
                    <OptionPicker
                      label="Proctor (WSI)"
                      value={selectedBracelet[pk]}
                      options={wsiProctorOptions}
                      onChange={(v) => updateBracelet(selectedBracelet.id, { [pk]: v })}
                    />
                    <DateField
                      label="Date"
                      value={selectedBracelet[dk]}
                      onChange={(v) => updateBracelet(selectedBracelet.id, { [dk]: v })}
                    />
                    <OptionPicker
                      label="Result"
                      value={selectedBracelet[nk]}
                      options={mergePassOptions(
                        selectedBracelet[nk] ? [normalizePassStatus(selectedBracelet[nk]) || selectedBracelet[nk]] : [],
                      )}
                      onChange={(v) => updateBracelet(selectedBracelet.id, { [nk]: v })}
                    />
                  </View>
                );
              })}

              <View style={styles.emailRow}>
                {selectedBracelet.emailSent ? (
                  <TouchableOpacity
                    style={styles.emailBtnOutline}
                    onPress={() => updateBracelet(selectedBracelet.id, { emailSent: false })}
                  >
                    <Ionicons name="checkmark-circle" size={18} color="#10b981" />
                    <Text style={styles.emailBtnText}>Mark as not sent</Text>
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity
                    style={[styles.emailBtn, { backgroundColor: brand }]}
                    onPress={() => sendEmail(selectedBracelet)}
                  >
                    <Ionicons name="mail" size={16} color="#fff" />
                    <Text style={styles.emailBtnTextPrimary}>Send email</Text>
                  </TouchableOpacity>
                )}
              </View>
            </ScrollView>
          )}
        </SafeAreaView>
      </Modal>

      {/* Level detail modal */}
      <Modal visible={!!selectedLevel} animationType="slide" presentationStyle="pageSheet">
        <SafeAreaView style={styles.detailModal}>
          <View style={styles.detailHeader}>
            <View>
              <Text style={styles.detailTitle}>{selectedLevel?.name}</Text>
              <Text style={styles.detailSubtitle}>{selectedLevel?.group}</Text>
            </View>
            <TouchableOpacity onPress={() => setSelectedLevel(null)}>
              <Ionicons name="close" size={28} color={theme.colors.text} />
            </TouchableOpacity>
          </View>
          {selectedLevel && (
            <ScrollView style={styles.detailBody}>
              {levelReportView !== 'all' &&
              swimProgressEmailSupported(levelReportView as SwimProgressReportLevel) ? (
                <TouchableOpacity
                  style={[styles.emailBtn, { backgroundColor: brand, marginBottom: 16 }]}
                  onPress={() => void handleSendProgressEmail(selectedLevel)}
                  disabled={progressEmailSendingId === selectedLevel.id}
                >
                  {progressEmailSendingId === selectedLevel.id ? (
                    <ActivityIndicator size="small" color="#fff" />
                  ) : (
                    <Ionicons name="mail" size={16} color="#fff" />
                  )}
                  <Text style={styles.emailBtnTextPrimary}>Send progress email</Text>
                </TouchableOpacity>
              ) : null}

              {(
                [
                  { label: 'Goldfish', code: '1A', key: 'goldfish' as const, levelKey: 'goldfishLevel' as const },
                  { label: 'Minnow', code: '1B', key: 'minnow' as const, levelKey: 'minnowLevel' as const },
                  { label: 'Tadpole', code: '1C', key: 'tadpole' as const, levelKey: 'tadpoleLevel' as const },
                ] as const
              )
                .filter((group) =>
                  Array.from({ length: selectedLevel[group.key].length }, (_, i) => `${group.key}-${i}`).some((column) =>
                    swimLevelColumnVisible(levelReportView, column),
                  ),
                )
                .map((group) => (
                <View key={group.key} style={styles.levelSection}>
                  <View style={styles.levelSectionHeader}>
                    <Text style={styles.sectionHeading}>{group.label}</Text>
                    <OptionPicker
                      label="Level"
                      value={selectedLevel[group.levelKey]}
                      options={LEVEL_OPTIONS}
                      onChange={(v) =>
                        updateLevel(selectedLevel.id, { [group.levelKey]: v as LevelStatus })
                      }
                    />
                  </View>
                  {selectedLevel[group.key].map((skill, i) =>
                    swimLevelColumnVisible(levelReportView, `${group.key}-${i}`) ? (
                      <OptionPicker
                        key={`${group.key}-${i}`}
                        label={chartLineLabel(
                          levelReportView,
                          `${group.key}:${i}`,
                          `${group.code}${i + 1}`,
                        )}
                        value={skill}
                        options={SKILL_OPTIONS}
                        formatValue={skillMark}
                        onChange={(v) => updateSkill(selectedLevel.id, group.key, i, v as SkillStatus)}
                      />
                    ) : null,
                  )}
                </View>
              ))}

              {swimLevelColumnVisible(levelReportView, 'exit-0') ||
              swimLevelColumnVisible(levelReportView, 'exit-1') ? (
                <View style={styles.levelSection}>
                  <Text style={styles.sectionHeading}>Exit skills (Red Cross 1)</Text>
                  {Array.from({ length: EXIT_SKILL_COUNT }, (_, i) => i).map((i) =>
                    swimLevelColumnVisible(levelReportView, `exit-${i}`) ? (
                      <OptionPicker
                        key={`exit-${i}`}
                        label={chartLineLabel(levelReportView, `exit:${i}`, `Exit ${i + 1}`)}
                        value={selectedLevel.exitSkills?.[i] ?? '—'}
                        options={SKILL_OPTIONS}
                        formatValue={skillMark}
                        onChange={(v) => updateExitSkill(selectedLevel.id, i, v as SkillStatus)}
                      />
                    ) : null,
                  )}
                </View>
              ) : null}

              {(SWIM_RC_VIEW_SKILL_BANDS[levelReportView] ?? []).map((band) => (
                <View key={band.field} style={styles.levelSection}>
                  <Text style={styles.sectionHeading}>{band.title}</Text>
                  {Array.from({ length: RC_PROGRESS_SKILL_LENGTHS[band.field] }, (_, i) =>
                    swimLevelColumnVisible(levelReportView, `${band.field}-${i}`) ? (
                      <OptionPicker
                        key={`${band.field}-${i}`}
                        label={band.header(i)}
                        value={selectedLevel[band.field]?.[i] ?? '—'}
                        options={SKILL_OPTIONS}
                        onChange={(v) => updateRcSkill(selectedLevel.id, band.field, i, v as SkillStatus)}
                      />
                    ) : null,
                  )}
                </View>
              ))}

              {extraFields.length > 0 ? (
                <View style={styles.levelSection}>
                  <Text style={styles.sectionHeading}>Camp fields</Text>
                  {extraFields.map((field) => (
                    <OptionPicker
                      key={field.id}
                      label={field.label}
                      value={extraMarks[selectedLevel.id]?.[field.id] ?? '—'}
                      options={SKILL_OPTIONS}
                      onChange={(v) => handleExtraMark(selectedLevel.id, field.id, (v || '—') as SkillStatus)}
                    />
                  ))}
                </View>
              ) : null}

              {(
                [
                  ['Red Cross L1', 'redCross'],
                  ['Red Cross L2', 'redCross2'],
                  ['Red Cross L3', 'redCross3'],
                  ['Red Cross L4', 'redCross4'],
                  ['Frog Level', 'frog'],
                ] as const
              )
                .filter(([, key]) => swimLevelColumnVisible(levelReportView, key))
                .map(([label, key]) => (
                <OptionPicker
                  key={key}
                  label={label}
                  value={selectedLevel[key]}
                  options={LEVEL_OPTIONS}
                  onChange={(v) => updateLevel(selectedLevel.id, { [key]: v as LevelStatus })}
                />
              ))}

              <Text style={styles.lastModifiedFooter}>Last modified {selectedLevel.lastModified}</Text>
            </ScrollView>
          )}
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5' },
  menuButton: { marginRight: 8, padding: 4 },
  header: {
    flexDirection: 'row',
    padding: 16,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
    alignItems: 'center',
  },
  headerIcon: {
    width: 40,
    height: 40,
    borderRadius: 8,
    backgroundColor: '#e0f2fe',
    borderWidth: 1,
    borderColor: '#7dd3fc',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  headerTextContainer: { flex: 1, minWidth: 0 },
  importBtn: { padding: 8 },
  importProgressText: {
    fontSize: 11,
    color: theme.colors.textSecondary,
    paddingHorizontal: 16,
    paddingBottom: 4,
  },
  levelViewRow: { marginBottom: 12, paddingHorizontal: 4 },
  levelViewChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginRight: 8,
    backgroundColor: '#fff',
  },
  levelViewChipText: { fontSize: 11, fontWeight: '600', color: theme.colors.textSecondary },
  headerTitle: { fontSize: 20, fontWeight: 'bold', color: theme.colors.text },
  headerSubtitle: { fontSize: 13, color: theme.colors.textSecondary, marginTop: 2 },
  seasonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 8,
    gap: 12,
  },
  seasonLabel: { fontSize: 14, fontWeight: '500', color: theme.colors.text },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    margin: 16,
    marginBottom: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: theme.colors.border,
    height: 40,
  },
  searchIcon: { marginRight: 8 },
  searchInput: { flex: 1, fontSize: 15 },
  statsContainer: { paddingLeft: 16, marginBottom: 16, height: 100 },
  statCard: {
    backgroundColor: '#fff',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 12,
    marginRight: 12,
    width: 110,
    alignItems: 'flex-start',
  },
  braceletPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  braceletPillText: { fontSize: 11, fontWeight: '600' },
  statNumber: { fontSize: 20, fontWeight: 'bold', color: theme.colors.text },
  statLabel: { fontSize: 11, color: theme.colors.textSecondary },
  tabsScroll: {
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
    flexGrow: 0,
  },
  tabs: {
    flexDirection: 'row',
    paddingHorizontal: 16,
  },
  tab: {
    paddingVertical: 12,
    marginRight: 24,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabActive: { borderBottomColor: theme.colors.primary },
  tabText: { fontSize: 14, fontWeight: '500', color: theme.colors.textSecondary },
  tabTextActive: { color: theme.colors.primary },
  tabsBar: { flexGrow: 0, flexShrink: 0, backgroundColor: '#fff' },
  contentScroll: { flex: 1, backgroundColor: '#f5f5f5' },
  contentScrollInner: { padding: 16, paddingBottom: 32, flexGrow: 0 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginBottom: 24,
    overflow: 'hidden',
  },
  cardHeader: {
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
    backgroundColor: '#fafafa',
  },
  cardTitle: { fontSize: 15, fontWeight: '600', color: theme.colors.text },
  cardHint: { fontSize: 12, color: theme.colors.textSecondary, marginTop: 4 },
  extraFieldBox: { marginTop: 10, gap: 8 },
  extraFieldAddRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  extraFieldInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 14,
    backgroundColor: '#fff',
  },
  extraFieldAddBtn: { borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10 },
  extraFieldAddText: { color: '#fff', fontWeight: '600', fontSize: 13 },
  extraFieldRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  extraFieldLabel: { flex: 1, fontSize: 14, color: theme.colors.text },
  emptyState: { padding: 24, textAlign: 'center', color: theme.colors.textSecondary },
  listItem: {
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  listMainInfo: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  camperName: { fontSize: 16, fontWeight: '600', color: theme.colors.text, flex: 1 },
  camperGroup: { fontSize: 14, color: theme.colors.textSecondary },
  listSubInfo: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  listSubInfoLevels: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 4 },
  infoBlock: { flex: 1 },
  actionBlock: { justifyContent: 'center', alignItems: 'center', width: 60 },
  sendButton: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.colors.border,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  sendButtonText: { fontSize: 12, color: theme.colors.primary, marginLeft: 4 },
  levelBlock: { width: '33%', marginBottom: 8 },
  infoLabel: { fontSize: 11, color: theme.colors.textSecondary, marginBottom: 4 },
  infoValue: { fontSize: 13, fontWeight: '500', color: theme.colors.text },
  infoDate: { fontSize: 11, color: theme.colors.textSecondary, marginTop: 2 },
  braceletPillSm: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  braceletPillTextSm: { fontSize: 11, fontWeight: '600' },
  emptyText: { fontSize: 13, color: theme.colors.textSecondary },
  levelComplete: { fontSize: 12, fontWeight: '600', color: '#10b981' },
  levelIncomplete: { fontSize: 12, fontWeight: '500', color: '#f59e0b' },
  lastModified: { fontSize: 11, color: theme.colors.textSecondary, marginTop: 8 },
  detailModal: { flex: 1, backgroundColor: '#fff' },
  detailHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  detailTitle: { fontSize: 20, fontWeight: '700', color: theme.colors.text },
  detailSubtitle: { fontSize: 14, color: theme.colors.textSecondary, marginTop: 2 },
  detailBody: { flex: 1, padding: 16 },
  detailMetaRow: { flexDirection: 'row', gap: 16, marginBottom: 16 },
  detailMetaItem: { flex: 1 },
  detailMetaValue: { fontSize: 15, fontWeight: '500', color: theme.colors.text },
  sectionHeading: { fontSize: 14, fontWeight: '600', color: theme.colors.text, marginBottom: 8, marginTop: 8 },
  colorRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  colorChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  colorChipActive: { borderWidth: 2, borderColor: theme.colors.primary },
  colorChipText: { fontSize: 13, fontWeight: '600' },
  testSection: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
  },
  fieldBlock: { marginBottom: 12 },
  fieldLabel: { fontSize: 12, color: theme.colors.textSecondary, marginBottom: 4 },
  pickerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#fafafa',
  },
  pickerBtnText: { fontSize: 14, color: theme.colors.text },
  pickerPlaceholder: { color: theme.colors.textSecondary },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  pickerSheet: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    padding: 16,
    maxHeight: '60%',
  },
  pickerSheetTitle: { fontSize: 16, fontWeight: '600', marginBottom: 12, color: theme.colors.text },
  pickerOption: {
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  pickerOptionActive: { backgroundColor: '#eff6ff' },
  pickerOptionText: { fontSize: 16, color: theme.colors.text },
  pickerOptionTextActive: { color: theme.colors.primary, fontWeight: '600' },
  emailRow: { marginTop: 20, marginBottom: 32 },
  emailBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: theme.colors.primary,
    paddingVertical: 12,
    borderRadius: 8,
  },
  emailBtnOutline: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: theme.colors.border,
    paddingVertical: 12,
    borderRadius: 8,
  },
  emailBtnText: { fontSize: 15, color: theme.colors.text },
  emailBtnTextPrimary: { fontSize: 15, color: '#fff', fontWeight: '600' },
  levelSection: {
    marginBottom: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  levelSectionHeader: { marginBottom: 4 },
  lastModifiedFooter: {
    fontSize: 12,
    color: theme.colors.textSecondary,
    marginTop: 8,
    marginBottom: 32,
  },
});
