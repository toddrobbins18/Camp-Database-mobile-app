import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Alert,
  ActivityIndicator,
  Modal,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { theme } from '../theme/theme';
import { supabase } from '../lib/supabase';
import { useCompany } from '../contexts/CompanyContext';
import { useCampBrandTheme } from '../hooks/useCampBrandTheme';
import { useCampOperationalDate } from '../hooks/useCampOperationalDate';
import DateTimePicker from '@react-native-community/datetimepicker';
import { format } from 'date-fns';
import {
  ALL_CAMP_WEEKDAYS,
  buildSwimLessonRows,
  CAMP_WEEKDAY_OPTIONS,
  DEFAULT_SWIM_LESSON_TIME,
  generateRecurringSwimLessonDates,
  resolveSwimLessonWeekCalendar,
  SWIM_LESSON_TIME_OPTIONS,
  swimLessonWeekOptions,
  type CampWeekday,
} from '../lib/swimLessonSchedule';
import {
  fetchSwimLessonInstructorOptions,
} from '../lib/swimLessonInstructors';
import {
  loadEnrollmentWeekCalendar,
  type EnrollmentWeekCalendar,
} from '../lib/enrollmentWeekCalendar';
import { campDateTimeToIso } from '../lib/campTime';
import {
  approveSwimLessonRequest,
  isSwimLessonBookedStatus,
  isSwimLessonCompleted,
  rejectSwimLessonRequest,
  updateBookedSwimLesson,
  swimLessonStatusLabel,
  swimParentApprovalLabel,
  swimTransportApprovalLabel,
} from '../lib/swimLessonApproval';
import { approveDismissalSwim } from '../lib/dismissalDashboard';
import { runSwimLessonReminders } from '../lib/swimLessonReminderApi';
import { SwimLessonCalendarPanel } from '../components/SwimLessonCalendarPanel';

type ScheduleMode = 'once' | 'recurring';

type Camper = { id: string; name: string; guardian_email: string | null };
type Lesson = {
  id: string;
  camper_id: string;
  scheduled_at: string;
  duration_minutes: number;
  instructor: string | null;
  location: string | null;
  cost_cents: number;
  status: string;
  parent_confirmed: boolean;
  parent_confirmed_at: string | null;
  reminder_sent_at: string | null;
  rejection_reason: string | null;
  notes: string | null;
  transport_status: string | null;
};

export function SwimLessonsScreen({ navigation }: any) {
  const { companyId, season } = useCompany();
  const { brand } = useCampBrandTheme();
  const chipActiveStyle = useMemo(
    () => ({ backgroundColor: brand, borderColor: brand }),
    [brand],
  );
  const { operationalDate } = useCampOperationalDate();
  const [campers, setCampers] = useState<Camper[]>([]);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [loading, setLoading] = useState(true);
  
  const [date, setDate] = useState<Date>(() => operationalDate);

  useEffect(() => {
    setDate(operationalDate);
  }, [operationalDate]);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [camperId, setCamperId] = useState('');
  const [camperSearch, setCamperSearch] = useState('');
  const [lessonTime, setLessonTime] = useState(DEFAULT_SWIM_LESSON_TIME);
  const [duration, setDuration] = useState('30');
  const [instructor, setInstructor] = useState('');
  const [instructorOptions, setInstructorOptions] = useState<string[]>([]);
  const [costCents, setCostCents] = useState(5000);
  const [booking, setBooking] = useState<{ mode: 'approve' | 'edit'; lesson: Lesson } | null>(null);
  const [bookingInstructor, setBookingInstructor] = useState('');
  const [bookingCost, setBookingCost] = useState(5000);
  const [bookingDuration, setBookingDuration] = useState('30');
  const [bookingNotes, setBookingNotes] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [phoneModalOpen, setPhoneModalOpen] = useState(false);
  const [phoneNotes, setPhoneNotes] = useState('');
  const [scheduleMode, setScheduleMode] = useState<ScheduleMode>('once');
  const [weekCalendar, setWeekCalendar] = useState<EnrollmentWeekCalendar>([]);
  const [selectedWeeks, setSelectedWeeks] = useState<number[]>([]);
  const [selectedDays, setSelectedDays] = useState<CampWeekday[]>([]);
  const [reminderRunning, setReminderRunning] = useState(false);
  const [pageView, setPageView] = useState<'list' | 'calendar'>('list');
  const [listTab, setListTab] = useState<'pending' | 'booked' | 'completed'>('booked');

  const sendThreeDayReminders = async () => {
    if (!companyId || reminderRunning) return;
    setReminderRunning(true);
    try {
      const result = await runSwimLessonReminders({ companyId, daysAhead: 3 });
      if (!result.success) {
        Alert.alert('Error', result.error);
        return;
      }
      const sent = result.results.filter((r) => r.status === 'sent').length;
      const preview = result.results.filter((r) => r.status === 'preview').length;
      const skipped = result.results.filter((r) => r.status === 'skipped').length;
      Alert.alert(
        '3-day confirm emails',
        `Lessons on ${result.targetDay}:\n${sent} sent\n${preview} preview (M365 off)\n${skipped} skipped`,
      );
      if (sent > 0) await load();
    } finally {
      setReminderRunning(false);
    }
  };

  const resolvedCalendar = useMemo(
    () => resolveSwimLessonWeekCalendar(weekCalendar, season),
    [weekCalendar, season],
  );

  const recurringDates = useMemo(
    () =>
      scheduleMode === 'recurring'
        ? generateRecurringSwimLessonDates(resolvedCalendar, selectedWeeks, selectedDays)
        : [],
    [scheduleMode, resolvedCalendar, selectedWeeks, selectedDays],
  );

  const weekOptions = useMemo(
    () => swimLessonWeekOptions(resolvedCalendar),
    [resolvedCalendar],
  );

  const resetForm = () => {
    setCamperId('');
    setScheduleMode('once');
    setSelectedWeeks([]);
    setSelectedDays([]);
    setLessonTime(DEFAULT_SWIM_LESSON_TIME);
    setDuration('30');
    setInstructor('');
    setCostCents(5000);
    setNotes('');
    setDate(operationalDate);
    setShowDatePicker(false);
  };

  const closeScheduleModal = () => {
    setScheduleModalOpen(false);
    resetForm();
  };

  const load = async () => {
    if (!companyId) return;
    
    const [{ data: cs }, { data: ls }] = await Promise.all([
      supabase.from("children").select("id, name, guardian_email").eq("company_id", companyId).eq("season", season),
      supabase.from("swim_lessons").select("*").eq("company_id", companyId).order("scheduled_at", { ascending: true }),
    ]);
    
    setCampers((cs ?? []) as Camper[]);
    setLessons((ls ?? []) as Lesson[]);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, [companyId, season]);

  useEffect(() => {
    if (!scheduleModalOpen || !companyId) return;
    void loadEnrollmentWeekCalendar(supabase, companyId, season).then(setWeekCalendar);
    void fetchSwimLessonInstructorOptions(supabase, companyId, season).then(setInstructorOptions);
  }, [scheduleModalOpen, companyId, season]);

  const toggleWeek = (weekNumber: number) => {
    setSelectedWeeks((prev) =>
      prev.includes(weekNumber)
        ? prev.filter((w) => w !== weekNumber)
        : [...prev, weekNumber].sort((a, b) => a - b),
    );
  };

  const toggleDay = (day: CampWeekday) => {
    setSelectedDays((prev) =>
      prev.includes(day)
        ? prev.filter((d) => d !== day)
        : [...prev, day].sort(),
    );
  };

  const filteredCampers = useMemo(() => {
    const q = camperSearch.trim().toLowerCase();
    const list = q ? campers.filter((c) => c.name.toLowerCase().includes(q)) : campers;
    return list.slice(0, 40);
  }, [campers, camperSearch]);

  const camperName = (id: string) => {
    const c = campers.find(x => x.id === id);
    return c ? c.name : "—";
  };
  
  const familyEmail = (id: string) => campers.find(f => f.id === id)?.guardian_email ?? "—";

  const submit = async () => {
    if (!companyId) return;
    if (!camperId) {
      Alert.alert('Error', 'Please select a camper');
      return;
    }

    const durationMinutes = parseInt(duration) || 30;
    const instructorVal = instructor || null;
    const notesVal = notes || null;
    const timeStr = lessonTime;

    setSaving(true);

    if (scheduleMode === 'recurring') {
      if (selectedWeeks.length === 0 || selectedDays.length === 0) {
        setSaving(false);
        Alert.alert('Error', 'Pick at least one week and one day');
        return;
      }
      if (recurringDates.length === 0) {
        setSaving(false);
        Alert.alert('Error', 'No lesson dates match your selection');
        return;
      }

      const seriesId = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}`;
      const rows = buildSwimLessonRows({
        companyId,
        camperId,
        dates: recurringDates,
        time: timeStr,
        durationMinutes,
        instructor: instructorVal,
        location: null,
        costCents,
        notes: notesVal,
        recurrenceSeriesId: seriesId,
      });

      const { error } = await supabase.from('swim_lessons').insert(rows);
      setSaving(false);
      if (error) {
        Alert.alert('Error', error.message);
        return;
      }
      Alert.alert('Success', `${rows.length} swim lessons scheduled`);
    } else {
      const scheduled_at = campDateTimeToIso(format(date, 'yyyy-MM-dd'), timeStr);
      const { error } = await supabase.from('swim_lessons').insert({
        company_id: companyId,
        camper_id: camperId,
        scheduled_at,
        duration_minutes: durationMinutes,
        instructor: instructorVal,
        cost_cents: costCents,
        notes: notesVal,
        status: 'booked',
      });
      setSaving(false);
      if (error) {
        Alert.alert('Error', error.message);
        return;
      }
      Alert.alert('Success', 'Swim lesson booked');
    }

    setScheduleModalOpen(false);
    resetForm();
    load();
  };

  const pendingLessons = useMemo(() => lessons.filter((l) => l.status === 'pending'), [lessons]);
  const bookedLessons = useMemo(
    () =>
      lessons.filter(
        (l) => isSwimLessonBookedStatus(l.status) && !isSwimLessonCompleted(l.status, l.scheduled_at, l.duration_minutes),
      ),
    [lessons],
  );
  const completedLessons = useMemo(
    () => lessons.filter((l) => isSwimLessonCompleted(l.status, l.scheduled_at, l.duration_minutes)),
    [lessons],
  );

  const calendarLessons = useMemo(
    () =>
      lessons.map((l) => ({
        id: l.id,
        camperName: camperName(l.camper_id),
        instructor: l.instructor,
        status: l.status,
        scheduled_at: l.scheduled_at,
      })),
    [lessons, campers],
  );

  const approveTransport = async (id: string) => {
    const { error } = await approveDismissalSwim(supabase, id);
    if (error) Alert.alert('Error', error.message);
    else load();
  };

  const openBooking = (mode: 'approve' | 'edit', lesson: Lesson) => {
    setBooking({ mode, lesson });
    setBookingInstructor(lesson.instructor ?? '');
    setBookingCost(lesson.cost_cents === 6000 ? 6000 : 5000);
    setBookingDuration(String(lesson.duration_minutes || 30));
    setBookingNotes(lesson.notes ?? '');
  };

  const saveBooking = async () => {
    if (!booking) return;
    setSaving(true);
    const details = {
      instructor: bookingInstructor.trim() || null,
      costCents: bookingCost,
      durationMinutes: parseInt(bookingDuration, 10) || 30,
      notes: bookingNotes.trim() || null,
    };
    const { data: userRes } = await supabase.auth.getUser();
    const { error } =
      booking.mode === 'approve'
        ? await approveSwimLessonRequest(supabase, booking.lesson.id, userRes.user?.id, details)
        : await updateBookedSwimLesson(supabase, booking.lesson.id, details);
    setSaving(false);
    if (error) {
      Alert.alert('Error', error.message);
      return;
    }
    setBooking(null);
    load();
  };

  const rejectRequest = (id: string) => {
    Alert.alert('Reject request?', 'The family will see this as declined.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Reject',
        style: 'destructive',
        onPress: async () => {
          const { data: userRes } = await supabase.auth.getUser();
          const { error } = await rejectSwimLessonRequest(supabase, id, null, userRes.user?.id);
          if (error) Alert.alert('Error', error.message);
          else load();
        },
      },
    ]);
  };

  const submitPhoneRequest = async () => {
    if (!companyId || !camperId) {
      Alert.alert('Error', 'Pick a camper');
      return;
    }
    setSaving(true);
    const scheduled_at = campDateTimeToIso(format(date, 'yyyy-MM-dd'), lessonTime);
    const { error } = await supabase.from('swim_lessons').insert({
      company_id: companyId,
      camper_id: camperId,
      scheduled_at,
      duration_minutes: 30,
      cost_cents: 0,
      status: 'pending',
      notes: phoneNotes.trim() ? `Phone request: ${phoneNotes.trim()}` : 'Phone request',
    });
    setSaving(false);
    if (error) {
      Alert.alert('Error', error.message);
      return;
    }
    setPhoneModalOpen(false);
    setPhoneNotes('');
    load();
  };

  const remove = (id: string) => {
    Alert.alert('Confirm Delete', 'Are you sure you want to remove this lesson?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
          const { error } = await supabase.from('swim_lessons').delete().eq('id', id);
          if (error) return Alert.alert('Error', error.message);
          setLessons(prev => prev.filter(r => r.id !== id));
        }
      }
    ]);
  };

  if (loading && lessons.length === 0) {
    return (
      <SafeAreaView style={styles.loadingContainer}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.openDrawer()} style={styles.menuButton}>
            <Ionicons name="menu-outline" size={26} color={theme.colors.text} />
          </TouchableOpacity>
          <View style={[styles.headerIcon, { backgroundColor: brand }]}>
            <Ionicons name="water" size={24} color="#fff" />
          </View>
          <View style={styles.headerTextContainer}>
            <Text style={styles.headerTitle}>Swim Lessons</Text>
            <Text style={styles.headerSubtitle}>Schedule private lessons</Text>
          </View>
        </View>
        <ActivityIndicator size="large" color={brand} style={{ marginTop: 24 }} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.openDrawer()} style={styles.menuButton}>
          <Ionicons name="menu-outline" size={26} color={theme.colors.text} />
        </TouchableOpacity>
        <View style={[styles.headerIcon, { backgroundColor: brand }]}>
          <Ionicons name="water" size={24} color="#fff" />
        </View>
        <View style={styles.headerTextContainer}>
          <Text style={styles.headerTitle}>Swim Lessons</Text>
          <Text style={styles.headerSubtitle}>Schedule private swim lessons for eligible camp families</Text>
        </View>
        <TouchableOpacity
          style={[styles.scheduleHeaderBtn, styles.scheduleHeaderBtnOutline]}
          onPress={() => setPhoneModalOpen(true)}
        >
          <Ionicons name="call-outline" size={16} color={brand} />
        </TouchableOpacity>
        <TouchableOpacity style={[styles.scheduleHeaderBtn, { backgroundColor: brand }]} onPress={() => setScheduleModalOpen(true)}>
          <Ionicons name="add" size={16} color="#fff" />
          <Text style={styles.scheduleHeaderBtnText}>Schedule</Text>
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.content}>
        <View style={styles.viewToggleRow}>
          <TouchableOpacity
            style={[
              styles.viewToggleBtn,
              pageView === 'list' && { backgroundColor: brand, borderColor: brand },
            ]}
            onPress={() => setPageView('list')}
            accessibilityRole="button"
            accessibilityState={{ selected: pageView === 'list' }}
          >
            <Ionicons
              name={pageView === 'list' ? 'list' : 'list-outline'}
              size={20}
              color={pageView === 'list' ? '#fff' : brand}
            />
            <Text style={[styles.viewToggleText, pageView === 'list' && styles.viewToggleTextActive]}>
              List
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.viewToggleBtn,
              pageView === 'calendar' && { backgroundColor: brand, borderColor: brand },
            ]}
            onPress={() => setPageView('calendar')}
            accessibilityRole="button"
            accessibilityState={{ selected: pageView === 'calendar' }}
          >
            <Ionicons
              name={pageView === 'calendar' ? 'calendar' : 'calendar-outline'}
              size={20}
              color={pageView === 'calendar' ? '#fff' : brand}
            />
            <Text style={[styles.viewToggleText, pageView === 'calendar' && styles.viewToggleTextActive]}>
              Calendar
            </Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={[styles.reminderBtn, { borderColor: brand, opacity: reminderRunning ? 0.6 : 1 }]}
          onPress={() => void sendThreeDayReminders()}
          disabled={reminderRunning}
        >
          <Ionicons name="mail-outline" size={18} color={brand} />
          <Text style={[styles.reminderBtnText, { color: brand }]}>
            {reminderRunning ? 'Running…' : '3-day confirm emails'}
          </Text>
        </TouchableOpacity>

        {pageView === 'calendar' && companyId ? (
          <SwimLessonCalendarPanel
            companyId={companyId}
            season={season}
            brand={brand}
            lessons={calendarLessons}
          />
        ) : null}

        {pageView === 'list' ? (
          <View style={styles.viewToggleRow}>
            {([
              ['pending', 'Pending', pendingLessons.length],
              ['booked', 'Booked', bookedLessons.length],
              ['completed', 'Completed', completedLessons.length],
            ] as const).map(([key, label, count]) => (
              <TouchableOpacity
                key={key}
                style={[
                  styles.viewToggleBtn,
                  listTab === key && { backgroundColor: brand, borderColor: brand },
                ]}
                onPress={() => setListTab(key)}
              >
                <Text style={[styles.viewToggleText, listTab === key && styles.viewToggleTextActive]}>
                  {label} ({count})
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        ) : null}

        {pageView === 'list' && listTab === 'pending' ? (
          <View style={[styles.card, styles.pendingCard]}>
            <View style={styles.cardHeader}>
              <Ionicons name="time-outline" size={18} color="#92400E" />
              <Text style={styles.cardTitle}>Pending requests ({pendingLessons.length})</Text>
            </View>
            {pendingLessons.length === 0 ? (
              <Text style={styles.emptyText}>No pending requests.</Text>
            ) : (
              pendingLessons.map((l) => (
              <View key={l.id} style={styles.listItem}>
                <View style={styles.listContent}>
                  <Text style={styles.listName}>{camperName(l.camper_id)}</Text>
                  <Text style={styles.listDate}>{format(new Date(l.scheduled_at), 'MMM d, h:mm a')}</Text>
                  {l.notes ? <Text style={styles.listGroup}>{l.notes}</Text> : null}
                  <View style={styles.pendingActions}>
                    <TouchableOpacity style={[styles.approveBtn, { backgroundColor: brand }]} onPress={() => openBooking('approve', l)}>
                      <Text style={styles.approveBtnText}>Approve</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.rejectBtn} onPress={() => rejectRequest(l.id)}>
                      <Text style={styles.rejectBtnText}>Reject</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
              ))
            )}
          </View>
        ) : null}

        {pageView === 'list' && listTab === 'booked' ? (
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Ionicons name="list" size={18} color={theme.colors.text} />
            <Text style={styles.cardTitle}>Booked lessons</Text>
          </View>
          <Text style={styles.cardDescription}>
            Upcoming approved lessons. After the lesson time, they move to Completed.
          </Text>
          <View style={styles.listContainer}>
            {bookedLessons.length === 0 ? (
              <Text style={styles.emptyText}>No upcoming booked lessons.</Text>
            ) : (
              bookedLessons.map(l => (
                <View key={l.id} style={styles.listItem}>
                  <View style={styles.listContent}>
                    <View style={styles.listHeaderRow}>
                      <Text style={styles.listName}>{camperName(l.camper_id)}</Text>
                      <Text style={styles.listDate}>{format(new Date(l.scheduled_at), 'MMM d, h:mm a')}</Text>
                    </View>
                    <Text style={styles.listGroup}>{familyEmail(l.camper_id)}</Text>
                    
                    <View style={styles.detailsGrid}>
                        <View style={styles.detailItem}>
                            <Ionicons name="time-outline" size={12} color={theme.colors.textSecondary} />
                            <Text style={styles.detailText}>{l.duration_minutes} min</Text>
                        </View>
                        <View style={styles.detailItem}>
                            <Ionicons name="person-outline" size={12} color={theme.colors.textSecondary} />
                            <Text style={styles.detailText}>{l.instructor || 'TBD'}</Text>
                        </View>
                        <View style={styles.detailItem}>
                            <Ionicons name="cash-outline" size={12} color={theme.colors.textSecondary} />
                            <Text style={styles.detailText}>${(l.cost_cents / 100).toFixed(2)}</Text>
                        </View>
                    </View>

                    <View style={styles.listFooterRow}>
                      <View style={styles.badgePending}>
                        <Text style={styles.badgePendingText}>Status: {swimLessonStatusLabel(l.status)}</Text>
                      </View>
                      <View style={l.parent_confirmed ? styles.badgeSent : styles.badgePending}>
                        <Text style={l.parent_confirmed ? styles.badgeSentText : styles.badgePendingText}>
                          Parent: {swimParentApprovalLabel(l.parent_confirmed)}
                        </Text>
                      </View>
                      <View style={styles.badgePending}>
                        <Text style={styles.badgePendingText}>
                          Transport: {swimTransportApprovalLabel(l.parent_confirmed, l.transport_status)}
                        </Text>
                      </View>
                      {swimTransportApprovalLabel(l.parent_confirmed, l.transport_status) === 'Pending' ? (
                        <TouchableOpacity
                          style={[styles.approveBtn, { backgroundColor: brand, marginTop: 8 }]}
                          onPress={() => void approveTransport(l.id)}
                        >
                          <Text style={styles.approveBtnText}>Approve transport</Text>
                        </TouchableOpacity>
                      ) : null}
                    </View>
                  </View>
                  <View>
                    <TouchableOpacity onPress={() => openBooking('edit', l)} style={styles.deleteButton}>
                      <Ionicons name="create-outline" size={20} color={theme.colors.textSecondary} />
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => remove(l.id)} style={styles.deleteButton}>
                      <Ionicons name="trash-outline" size={20} color={theme.colors.error} />
                    </TouchableOpacity>
                  </View>
                </View>
              ))
            )}
          </View>
        </View>
        ) : null}

        {pageView === 'list' && listTab === 'completed' ? (
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <Ionicons name="checkmark-circle-outline" size={18} color={theme.colors.text} />
              <Text style={styles.cardTitle}>Completed lessons</Text>
            </View>
            <Text style={styles.cardDescription}>Booked lessons whose time has already passed.</Text>
            <View style={styles.listContainer}>
              {completedLessons.length === 0 ? (
                <Text style={styles.emptyText}>No completed lessons yet.</Text>
              ) : (
                [...completedLessons]
                  .sort((a, b) => new Date(b.scheduled_at).getTime() - new Date(a.scheduled_at).getTime())
                  .map((l) => (
                    <View key={l.id} style={styles.listItem}>
                      <View style={styles.listContent}>
                        <View style={styles.listHeaderRow}>
                          <Text style={styles.listName}>{camperName(l.camper_id)}</Text>
                          <Text style={styles.listDate}>{format(new Date(l.scheduled_at), 'MMM d, h:mm a')}</Text>
                        </View>
                        <Text style={styles.listGroup}>{familyEmail(l.camper_id)}</Text>
                        <View style={styles.detailsGrid}>
                          <View style={styles.detailItem}>
                            <Ionicons name="time-outline" size={12} color={theme.colors.textSecondary} />
                            <Text style={styles.detailText}>{l.duration_minutes} min</Text>
                          </View>
                          <View style={styles.detailItem}>
                            <Ionicons name="person-outline" size={12} color={theme.colors.textSecondary} />
                            <Text style={styles.detailText}>{l.instructor || 'TBD'}</Text>
                          </View>
                          <View style={styles.detailItem}>
                            <Ionicons name="cash-outline" size={12} color={theme.colors.textSecondary} />
                            <Text style={styles.detailText}>${(l.cost_cents / 100).toFixed(2)}</Text>
                          </View>
                        </View>
                        <View style={styles.badgeSent}>
                          <Text style={styles.badgeSentText}>Completed</Text>
                        </View>
                      </View>
                      <TouchableOpacity onPress={() => remove(l.id)} style={styles.deleteButton}>
                        <Ionicons name="trash-outline" size={20} color={theme.colors.error} />
                      </TouchableOpacity>
                    </View>
                  ))
              )}
            </View>
          </View>
        ) : null}
      </ScrollView>

      <Modal
        visible={scheduleModalOpen}
        animationType="slide"
        transparent
        onRequestClose={closeScheduleModal}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Schedule a swim lesson</Text>
              <TouchableOpacity onPress={closeScheduleModal} disabled={saving}>
                <Ionicons name="close" size={24} color={theme.colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody} keyboardShouldPersistTaps="handled">
              <Text style={styles.label}>Camper</Text>
              <TextInput
                style={styles.input}
                value={camperSearch}
                onChangeText={setCamperSearch}
                placeholder="Search camper name"
                placeholderTextColor={theme.colors.textSecondary}
                autoCorrect={false}
              />
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.camperChips}>
                {filteredCampers.map((c) => (
                  <TouchableOpacity
                    key={c.id}
                    style={[styles.chip, camperId === c.id && chipActiveStyle]}
                    onPress={() => setCamperId(c.id)}
                  >
                    <Text style={[styles.chipText, camperId === c.id && styles.chipTextActive]}>{c.name}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              <Text style={styles.label}>Schedule type</Text>
              <View style={styles.modeRow}>
                <TouchableOpacity
                  style={[styles.modeChip, scheduleMode === 'once' && chipActiveStyle]}
                  onPress={() => setScheduleMode('once')}
                >
                  <Text style={[styles.chipText, scheduleMode === 'once' && styles.chipTextActive]}>
                    One-time
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modeChip, scheduleMode === 'recurring' && chipActiveStyle]}
                  onPress={() => setScheduleMode('recurring')}
                >
                  <Text style={[styles.chipText, scheduleMode === 'recurring' && styles.chipTextActive]}>
                    Repeat weekly
                  </Text>
                </TouchableOpacity>
              </View>

              {scheduleMode === 'once' ? (
                <View style={styles.row}>
                  <View style={styles.flex1}>
                    <Text style={styles.label}>Date</Text>
                    <TouchableOpacity style={styles.datePickerButton} onPress={() => setShowDatePicker(true)}>
                      <Ionicons name="calendar-outline" size={18} color={theme.colors.textSecondary} />
                      <Text style={styles.datePickerText}>{format(date, 'MMM d, yyyy')}</Text>
                    </TouchableOpacity>
                    {showDatePicker && (
                      <DateTimePicker
                        value={date}
                        mode="date"
                        display="default"
                        onChange={(_event, selectedDate) => {
                          setShowDatePicker(false);
                          if (selectedDate) {
                            const newDate = new Date(date);
                            newDate.setFullYear(
                              selectedDate.getFullYear(),
                              selectedDate.getMonth(),
                              selectedDate.getDate(),
                            );
                            setDate(newDate);
                          }
                        }}
                      />
                    )}
                  </View>
                </View>
              ) : null}

              <Text style={styles.label}>Time</Text>
              <View style={styles.modeRow}>
                {SWIM_LESSON_TIME_OPTIONS.map((slot) => (
                  <TouchableOpacity
                    key={slot.value}
                    style={[styles.modeChip, lessonTime === slot.value && chipActiveStyle]}
                    onPress={() => setLessonTime(slot.value)}
                  >
                    <Text style={[styles.chipText, lessonTime === slot.value && styles.chipTextActive]}>
                      {slot.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {scheduleMode === 'recurring' ? (
                <>
                  <View style={styles.quickRow}>
                    <Text style={styles.label}>Weeks</Text>
                    <View style={styles.quickActions}>
                      <TouchableOpacity
                        onPress={() => setSelectedWeeks(weekOptions.map((w) => w.weekNumber))}
                      >
                        <Text style={[styles.quickActionText, { color: brand }]}>All weeks</Text>
                      </TouchableOpacity>
                      <TouchableOpacity onPress={() => setSelectedWeeks([])}>
                        <Text style={[styles.quickActionText, { color: brand }]}>Clear</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                  <View style={styles.weekGrid}>
                    {weekOptions.map((week) => (
                      <TouchableOpacity
                        key={week.weekNumber}
                        style={[
                          styles.weekChip,
                          selectedWeeks.includes(week.weekNumber) && styles.chipActive,
                        ]}
                        onPress={() => toggleWeek(week.weekNumber)}
                      >
                        <Text
                          style={[
                            styles.weekChipTitle,
                            selectedWeeks.includes(week.weekNumber) && styles.chipTextActive,
                          ]}
                        >
                          {week.label}
                        </Text>
                        <Text
                          style={[
                            styles.weekChipRange,
                            selectedWeeks.includes(week.weekNumber) && styles.weekChipRangeActive,
                          ]}
                        >
                          {week.range}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  <View style={styles.quickRow}>
                    <Text style={styles.label}>Days</Text>
                    <View style={styles.quickActions}>
                      <TouchableOpacity onPress={() => setSelectedDays([...ALL_CAMP_WEEKDAYS])}>
                        <Text style={[styles.quickActionText, { color: brand }]}>Mon–Fri</Text>
                      </TouchableOpacity>
                      <TouchableOpacity onPress={() => setSelectedDays([])}>
                        <Text style={[styles.quickActionText, { color: brand }]}>Clear</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                  <View style={styles.modeRow}>
                    {CAMP_WEEKDAY_OPTIONS.map((day) => (
                      <TouchableOpacity
                        key={day.value}
                        style={[styles.dayChip, selectedDays.includes(day.value) && chipActiveStyle]}
                        onPress={() => toggleDay(day.value)}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            selectedDays.includes(day.value) && styles.chipTextActive,
                          ]}
                        >
                          {day.short}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  <Text style={styles.previewText}>
                    {recurringDates.length > 0
                      ? `${recurringDates.length} lesson${recurringDates.length === 1 ? '' : 's'} will be scheduled`
                      : 'Pick at least one week and one day'}
                  </Text>
                </>
              ) : null}

              <View style={styles.row}>
                <View style={styles.flex1}>
                  <Text style={styles.label}>Minutes</Text>
                  <TextInput
                    style={styles.input}
                    value={duration}
                    onChangeText={setDuration}
                    keyboardType="numeric"
                  />
                </View>
                <View style={{ width: 12 }} />
                <View style={styles.flex1}>
                  <Text style={styles.label}>Cost (USD)</Text>
                  <View style={styles.pendingActions}>
                    {[5000, 6000].map((cents) => (
                      <TouchableOpacity
                        key={cents}
                        style={[styles.chip, costCents === cents && chipActiveStyle]}
                        onPress={() => setCostCents(cents)}
                      >
                        <Text style={[styles.chipText, costCents === cents && styles.chipTextActive]}>
                          ${cents / 100}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              </View>

              <Text style={styles.label}>Instructor (lifeguard)</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.camperChips}>
                {instructorOptions.length === 0 ? (
                  <Text style={styles.detailText}>No lifeguards on roster for this season</Text>
                ) : (
                  instructorOptions.map((name) => (
                    <TouchableOpacity
                      key={name}
                      style={[styles.chip, instructor === name && chipActiveStyle]}
                      onPress={() => setInstructor(name)}
                    >
                      <Text style={[styles.chipText, instructor === name && styles.chipTextActive]}>{name}</Text>
                    </TouchableOpacity>
                  ))
                )}
              </ScrollView>

              <Text style={styles.label}>Notes</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                value={notes}
                onChangeText={setNotes}
                multiline
                numberOfLines={2}
              />
            </ScrollView>

            <View style={styles.modalFooter}>
              <TouchableOpacity style={styles.cancelBtn} onPress={closeScheduleModal} disabled={saving}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.submitButton,
                  styles.modalSubmitButton,
                  { backgroundColor: brand },
                  saving && styles.submitButtonDisabled,
                ]}
                onPress={submit}
                disabled={saving}
              >
                <Ionicons name="calendar" size={18} color="#fff" />
                <Text style={styles.submitButtonText}>
                  {saving
                    ? 'Saving...'
                    : scheduleMode === 'recurring' && recurringDates.length > 1
                      ? `Schedule ${recurringDates.length} lessons`
                      : 'Schedule'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal visible={phoneModalOpen} animationType="slide" transparent onRequestClose={() => setPhoneModalOpen(false)}>
        <KeyboardAvoidingView style={styles.modalOverlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Log phone request</Text>
              <TouchableOpacity onPress={() => setPhoneModalOpen(false)}>
                <Ionicons name="close" size={24} color={theme.colors.textSecondary} />
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.modalBody}>
              <Text style={styles.label}>Camper</Text>
              <TextInput
                style={styles.input}
                value={camperSearch}
                onChangeText={setCamperSearch}
                placeholder="Search camper name"
                placeholderTextColor={theme.colors.textSecondary}
                autoCorrect={false}
              />
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.camperChips}>
                {filteredCampers.map((c) => (
                  <TouchableOpacity
                    key={c.id}
                    style={[styles.chip, camperId === c.id && chipActiveStyle]}
                    onPress={() => setCamperId(c.id)}
                  >
                    <Text style={[styles.chipText, camperId === c.id && styles.chipTextActive]}>{c.name}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
              <Text style={styles.label}>Notes</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                value={phoneNotes}
                onChangeText={setPhoneNotes}
                placeholder="Who called, preferred time…"
                multiline
              />
            </ScrollView>
            <View style={styles.modalFooter}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setPhoneModalOpen(false)}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.submitButton, { backgroundColor: brand }]}
                onPress={() => void submitPhoneRequest()}
                disabled={saving}
              >
                <Text style={styles.submitButtonText}>{saving ? 'Saving…' : 'Log request'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal visible={!!booking} animationType="slide" transparent onRequestClose={() => setBooking(null)}>
        <KeyboardAvoidingView style={styles.modalOverlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {booking?.mode === 'approve' ? 'Approve swim lesson' : 'Edit booked lesson'}
              </Text>
              <TouchableOpacity onPress={() => setBooking(null)}>
                <Ionicons name="close" size={24} color={theme.colors.textSecondary} />
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.modalBody}>
              <Text style={styles.label}>Instructor (lifeguard)</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.camperChips}>
                {instructorOptions.length === 0 ? (
                  <Text style={styles.detailText}>No lifeguards on roster for this season</Text>
                ) : (
                  instructorOptions.map((name) => (
                    <TouchableOpacity
                      key={name}
                      style={[styles.chip, bookingInstructor === name && chipActiveStyle]}
                      onPress={() => setBookingInstructor(name)}
                    >
                      <Text style={[styles.chipText, bookingInstructor === name && styles.chipTextActive]}>{name}</Text>
                    </TouchableOpacity>
                  ))
                )}
              </ScrollView>
              <Text style={styles.label}>Cost (USD)</Text>
              <View style={styles.pendingActions}>
                {[5000, 6000].map((cents) => (
                  <TouchableOpacity
                    key={cents}
                    style={[styles.chip, bookingCost === cents && chipActiveStyle]}
                    onPress={() => setBookingCost(cents)}
                  >
                    <Text style={[styles.chipText, bookingCost === cents && styles.chipTextActive]}>
                      ${cents / 100}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              <Text style={styles.label}>Minutes</Text>
              <TextInput
                style={styles.input}
                value={bookingDuration}
                onChangeText={setBookingDuration}
                keyboardType="numeric"
              />
              <Text style={styles.label}>Notes</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                value={bookingNotes}
                onChangeText={setBookingNotes}
                multiline
              />
            </ScrollView>
            <View style={styles.modalFooter}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setBooking(null)} disabled={saving}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.submitButton, { backgroundColor: brand }, saving && styles.submitButtonDisabled]}
                onPress={() => void saveBooking()}
                disabled={saving}
              >
                <Text style={styles.submitButtonText}>
                  {saving ? 'Saving…' : booking?.mode === 'approve' ? 'Approve' : 'Save'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  menuButton: {
    marginRight: 8,
    padding: 4,
  },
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
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  headerTextContainer: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: theme.colors.text,
  },
  headerSubtitle: {
    fontSize: 13,
    color: theme.colors.textSecondary,
    marginTop: 2,
  },
  scheduleHeaderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    marginLeft: 8,
  },
  scheduleHeaderBtnOutline: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  scheduleHeaderBtnText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
  pendingCard: {
    borderColor: '#FCD34D',
    backgroundColor: '#FFFBEB',
  },
  pendingActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  approveBtn: {
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  approveBtnText: { color: '#fff', fontWeight: '600', fontSize: 12 },
  rejectBtn: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#fff',
  },
  rejectBtnText: { color: theme.colors.text, fontWeight: '600', fontSize: 12 },
  cardDescription: {
    fontSize: 13,
    color: theme.colors.textSecondary,
    paddingHorizontal: 14,
    paddingBottom: 10,
  },
  content: {
    flex: 1,
    padding: 16,
  },
  viewToggleRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
    padding: 4,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.background,
  },
  viewToggleBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: theme.colors.border,
    backgroundColor: '#fff',
  },
  viewToggleText: {
    fontSize: 14,
    fontWeight: '600',
    color: theme.colors.text,
  },
  viewToggleTextActive: {
    color: '#fff',
  },
  reminderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginBottom: 16,
    backgroundColor: '#fff',
  },
  reminderBtnText: {
    fontSize: 14,
    fontWeight: '600',
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginBottom: 16,
    overflow: 'hidden',
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
    backgroundColor: '#fafafa',
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: theme.colors.text,
    marginLeft: 8,
  },
  cardContent: {
    padding: 14,
  },
  label: {
    fontSize: 13,
    fontWeight: '500',
    color: theme.colors.textSecondary,
    marginBottom: 6,
    marginTop: 10,
  },
  input: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: theme.colors.text,
  },
  textArea: {
    minHeight: 60,
    textAlignVertical: 'top',
  },
  datePickerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  datePickerText: {
    marginLeft: 8,
    fontSize: 15,
    color: theme.colors.text,
  },
  submitButton: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: 6,
    gap: 6,
  },
  modalSubmitButton: {
    flex: 1,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    maxHeight: '92%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: theme.colors.text,
    flex: 1,
    paddingRight: 8,
  },
  modalBody: {
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  modalFooter: {
    flexDirection: 'row',
    gap: 10,
    padding: 16,
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
  },
  cancelBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  cancelBtnText: {
    fontSize: 15,
    fontWeight: '600',
    color: theme.colors.text,
  },
  submitButtonDisabled: {
    opacity: 0.7,
  },
  submitButtonText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 16,
    marginLeft: 8,
  },
  listContainer: {
    padding: 0,
  },
  emptyText: {
    padding: 20,
    textAlign: 'center',
    color: theme.colors.textSecondary,
  },
  listItem: {
    flexDirection: 'row',
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
    alignItems: 'flex-start',
  },
  listContent: {
    flex: 1,
  },
  listHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  listName: {
    fontWeight: '600',
    fontSize: 15,
    color: theme.colors.text,
  },
  listDate: {
    fontSize: 13,
    color: theme.colors.primary,
    fontWeight: '500'
  },
  listGroup: {
    fontSize: 13,
    color: theme.colors.textSecondary,
    marginBottom: 8,
  },
  detailsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10,
    backgroundColor: '#f8fafc',
    padding: 8,
    borderRadius: 6,
  },
  detailItem: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '45%',
  },
  detailText: {
    fontSize: 12,
    color: theme.colors.text,
    marginLeft: 4,
  },
  listFooterRow: {
    flexDirection: 'row',
  },
  badgeSent: {
    backgroundColor: '#dcfce7',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#bbf7d0',
  },
  badgeSentText: {
    color: '#166534',
    fontSize: 11,
    fontWeight: '600',
  },
  badgePending: {
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  badgePendingText: {
    color: '#64748b',
    fontSize: 11,
    fontWeight: '600',
  },
  deleteButton: {
    padding: 4,
    marginLeft: 8,
  },
  row: {
    flexDirection: 'row',
  },
  flex1: {
    flex: 1,
  },
  camperChips: {
    flexDirection: 'row',
    marginBottom: 10,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#f1f5f9',
    marginRight: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  chipText: {
    fontSize: 13,
    color: '#475569',
  },
  chipTextActive: {
    color: '#fff',
    fontWeight: '500',
  },
  modeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 4,
  },
  modeChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  weekGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 4,
  },
  weekChip: {
    width: '48%',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  weekChipTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
  },
  weekChipRange: {
    fontSize: 10,
    color: '#64748b',
    marginTop: 2,
  },
  weekChipRangeActive: {
    color: 'rgba(255,255,255,0.85)',
  },
  dayChip: {
    minWidth: 44,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    alignItems: 'center',
  },
  previewText: {
    fontSize: 12,
    color: theme.colors.textSecondary,
    marginTop: 8,
    marginBottom: 4,
  },
  quickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  quickActions: {
    flexDirection: 'row',
    gap: 12,
  },
  quickActionText: {
    fontSize: 12,
    color: theme.colors.primary,
    fontWeight: '500',
  },
  addInstructorBtn: {
    marginLeft: 8,
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: '#fff',
    alignSelf: 'center',
  },
});
