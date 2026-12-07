import React, { useEffect, useState } from 'react';
import { createDrawerNavigator, DrawerContentScrollView, DrawerItem } from '@react-navigation/drawer';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { NavigationContainer, useNavigationContainerRef } from '@react-navigation/native';
import {
    View,
    Text,
    TextInput,
    StyleSheet,
    TouchableOpacity,
    Pressable,
    ScrollView,
    Platform,
    ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useCompany } from '../contexts/CompanyContext';
import { isNestSandboxCompany } from '../constants/camps';
import { LoginScreen } from '../screens/LoginScreen';
import { clearSessionHomeChoice, resolveSessionHome } from '../lib/sessionHome';
import { SignUpScreen } from '../screens/SignUpScreen';
import { DashboardScreen } from '../screens/DashboardScreen';
import { CamperScreen } from '../screens/CamperScreen';
import { CamperDetailScreen } from '../screens/CamperDetailScreen';
import { StaffScreen } from '../screens/StaffScreen';
import { StaffDetailScreen } from '../screens/StaffDetailScreen';
import { CalendarScreen } from '../screens/CalendarScreen';
import { HealthScreen } from '../screens/HealthScreen';
import { TransportScreen } from '../screens/TransportScreen';
import { SportsScreen } from '../screens/SportsScreen';
import { ReportsScreen } from '../screens/ReportsScreen';
import { RosterTemplatesScreen } from '../screens/RosterTemplatesScreen';
import { SpecialEventsScreen } from '../screens/SpecialEventsScreen';
import { SpecialMealsScreen } from '../screens/SpecialMealsScreen';
import { SportsCalendarScreen } from '../screens/SportsCalendarScreen';
import { RainyDayScheduleScreen } from '../screens/RainyDayScheduleScreen';
import { TutoringTherapyScreen } from '../screens/TutoringTherapyScreen';
import { IncidentReportsScreen } from '../screens/IncidentReportsScreen';
import { MenuScreen } from '../screens/MenuScreen';
import { AddMenuItemScreen } from '../screens/AddMenuItemScreen';
import { MessagesScreen } from '../screens/MessagesScreen';
import { AdminPanelScreen } from '../screens/AdminPanelScreen';
import { EvaluationQuestionsScreen } from '../screens/EvaluationQuestionsScreen';
import { QuestionTextScreen } from '../screens/QuestionTextScreen';
import { RolePermissionsScreen } from '../screens/RolePermissionsScreen';
import { DivisionPermissionsScreen } from '../screens/DivisionPermissionsScreen';
import { ActivitiesFieldTripsScreen } from '../screens/ActivitiesFieldTripsScreen';
import { AppointmentsScreen } from '../screens/AppointmentsScreen';
import { AwardsScreen } from '../screens/AwardsScreen';
import { DailyNewsScreen } from '../screens/DailyNewsScreen';
import { DailyWolfManagementScreen } from '../screens/DailyWolfManagementScreen';
import { DailyWolfPrintableScreen } from '../screens/DailyWolfPrintableScreen';
import { UserApprovalsScreen } from '../screens/UserApprovalsScreen';
import { AccessDeniedScreen } from '../screens/AccessDeniedScreen';
import { SpecialistSportAssignmentsScreen } from '../screens/SpecialistSportAssignmentsScreen';
import { NotificationPreferencesScreen } from '../screens/NotificationPreferencesScreen';
import { OwlPayGateScreen } from '../screens/OwlPayGateScreen';
import { DailyScheduleScreen } from '../screens/DailyScheduleScreen';
import { TigerTimesScreen } from '../screens/TigerTimesScreen';
import { ElectiveSignUpScreen } from '../screens/ElectiveSignUpScreen';
import { DayCampPlaceholderScreen } from '../screens/DayCampPlaceholderScreen';
import { SunshineReportScreen } from '../screens/SunshineReportScreen';
import { OfficeTransportChangesScreen } from '../screens/OfficeTransportChangesScreen';
import { SwimLessonsScreen } from '../screens/SwimLessonsScreen';

import { SwimProgramScreen } from '../screens/SwimProgramScreen';
import { HealthCenterDayCampScreen } from '../screens/HealthCenterDayCampScreen';
import { BusAttendanceScreen } from '../screens/BusAttendanceScreen';
import { BusCheckInsScreen } from '../screens/BusCheckInsScreen';
import { TransportChangeSheetsScreen } from '../screens/TransportChangeSheetsScreen';
import { PendingTransportChangesScreen } from '../screens/PendingTransportChangesScreen';

import { BunkingScreen } from '../screens/BunkingScreen';
import { HiringScreen } from '../screens/HiringScreen';
import { MediaScreen } from '../screens/MediaScreen';
import { ParentPortalScreen } from '../screens/ParentPortalScreen';
import { ParentAuthScreen } from '../screens/ParentAuthScreen';
import { ParentPortalDashboardScreen } from '../screens/ParentPortalDashboardScreen';
import { FrontOfficeDashboardScreen } from '../screens/FrontOfficeDashboardScreen';
import { TransportAdminScreen } from '../screens/TransportAdminScreen';
import { GroupAttendanceScreen } from '../screens/GroupAttendanceScreen';
import { GroupSchedulesScreen } from '../screens/GroupSchedulesScreen';
import { GroupBubbleSheetsScreen } from '../screens/GroupBubbleSheetsScreen';
import { ConflictReviewScreen } from '../screens/ConflictReviewScreen';
import { BusLocationScreen } from '../screens/BusLocationScreen';

function DayCampModuleRouter({ route, navigation }: any) {
    const moduleId = route.params?.moduleId;
    if (moduleId === 'sunshine-report') {
        return <SunshineReportScreen navigation={navigation} />;
    }
    if (moduleId === 'bunking') {
        return <BunkingScreen navigation={navigation} />;
    }
    if (moduleId === 'hiring') {
        return <HiringScreen navigation={navigation} />;
    }
    if (moduleId === 'media') {
        return <MediaScreen navigation={navigation} />;
    }
    if (moduleId === 'parent-portal-auth') {
        return <ParentAuthScreen navigation={navigation} />;
    }
    if (moduleId === 'parent-portal') {
        return <ParentPortalScreen navigation={navigation} route={route} />;
    }
    if (moduleId === 'parent-portal-dashboard') {
        return <ParentPortalDashboardScreen navigation={navigation} />;
    }
    if (moduleId === 'front-office') {
        return <FrontOfficeDashboardScreen navigation={navigation} />;
    }
    if (moduleId === 'bus-location') {
        return <BusLocationScreen navigation={navigation} />;
    }
    if (moduleId === 'transport-admin') {
        return <TransportAdminScreen navigation={navigation} />;
    }
    if (moduleId === 'office-changes') {
        return <OfficeTransportChangesScreen navigation={navigation} />;
    }
    if (moduleId === 'swim-lessons') {
        return <SwimLessonsScreen navigation={navigation} />;
    }
    if (moduleId === 'swim' || moduleId === 'swim-bracelets') {
        return <SwimProgramScreen navigation={navigation} initialTab="bracelets" />;
    }
    if (moduleId === 'swim-progress') {
        return <SwimProgramScreen navigation={navigation} initialTab="levels" />;
    }
    if (moduleId === 'nurse') {
        return <HealthCenterDayCampScreen navigation={navigation} />;
    }
    if (moduleId === 'bus-attendance') {
        return <BusAttendanceScreen navigation={navigation} />;
    }
    if (moduleId === 'bus-check-ins') {
        return <BusCheckInsScreen navigation={navigation} />;
    }
    if (moduleId === 'group-attendance') {
        return <GroupAttendanceScreen navigation={navigation} />;
    }
    if (moduleId === 'schedules') {
        return <GroupSchedulesScreen navigation={navigation} />;
    }
    if (moduleId === 'group-bubble-sheets') {
        return <GroupBubbleSheetsScreen navigation={navigation} />;
    }
    if (moduleId === 'change-sheets') {
        return <TransportChangeSheetsScreen navigation={navigation} />;
    }
    if (moduleId === 'conflict-review') {
        return <ConflictReviewScreen navigation={navigation} />;
    }
    if (moduleId === 'pending-transport-changes') {
        return <PendingTransportChangesScreen navigation={navigation} />;
    }
    return <DayCampPlaceholderScreen navigation={navigation} />;
}
import {
    getDayCampMainMenuItems,
    getDayCampMenuPocItemsSorted,
    getParentPortalNestedMenuItems,
    MobileDrawerMenuItem,
} from '../constants/dayCampMenu';

import { ODManagementScreen } from '../screens/ODManagementScreen';
import { StaffTimeClockScreen } from '../screens/StaffTimeClockScreen';
import { useRole } from '../hooks/useRole';
import { useMenuAccess } from '../hooks/useMenuAccess';
import { useBusCounselorNavScope } from '../hooks/useBusCounselorNavScope';
import { withMenuPermission } from '../components/MenuPermissionGate';
import { useMessagesRealtimeSync } from '../api/messages';
import { useInboxUnreadCount } from '../hooks/useInboxUnreadCount';
import { useParentAnnouncementNotifications } from '../lib/parentAnnouncementNotifications';
import { registerExpoPushToken } from '../lib/expoPushRegistration';
import { useInboxNotificationDeepLink } from '../lib/inboxNotificationNavigation';
import {
    registerInboxNotificationPresentation,
    ensureInboxNotificationChannel,
    requestInboxNotificationPermission,
} from '../lib/inboxLocalNotification';
import { supabase } from '../lib/supabase';
import { theme } from '../theme/theme';
import { getMenuDrawerThemeFromCompany } from '../theme/menuDrawerTheme';
import { isScreenAllowedForCompany } from '../lib/campScreenAccess';
import { getActiveRoute } from '../lib/navigationRouteUtils';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DivisionLeaderLiveActivityHost } from '../components/DivisionLeaderLiveActivityHost';

const Drawer = createDrawerNavigator();
const Stack = createNativeStackNavigator();

function toDrawerMenuItem(
    item: MobileDrawerMenuItem,
    navigation: any,
): {
    key: string;
    label: string;
    icon: keyof typeof Ionicons.glyphMap;
    onPress: () => void;
} {
    return {
        key: item.key,
        label: item.label,
        icon: item.icon,
        onPress: () => {
            if (item.params) {
                navigation.navigate(item.screen, item.params);
            } else {
                navigation.navigate(item.screen);
            }
        },
    };
}

function filterDayCampMenu(
    items: MobileDrawerMenuItem[],
    hasMenuAccess: (menuItem: string) => boolean,
    allowMenuItem?: (menuId: string) => boolean,
): MobileDrawerMenuItem[] {
    return items.filter(
        (item) => hasMenuAccess(item.menuId) && (allowMenuItem ? allowMenuItem(item.menuId) : true),
    );
}

type DrawerRow = {
    key: string;
    label: string;
    icon: keyof typeof Ionicons.glyphMap;
    onPress: () => void;
    menuItem?: MobileDrawerMenuItem;
    indent?: boolean;
};

function drawerItemIsActive(
    active: ReturnType<typeof getActiveRoute>,
    item: MobileDrawerMenuItem,
): boolean {
    if (active.name !== item.screen) return false;
    const moduleId = item.params?.moduleId;
    if (moduleId) {
        return (active.params as { moduleId?: string } | undefined)?.moduleId === moduleId;
    }
    if (item.screen === 'Camper' && item.params?.screen) {
        return active.name === 'Camper';
    }
    return true;
}

// Custom Drawer Content with Role-Based Visibility
const CustomDrawerContent = (props: any) => {
    const insets = useSafeAreaInsets();
    const [searchText, setSearchText] = useState('');
    const [parentPortalOpen, setParentPortalOpen] = useState(true);
    const { data: roleData } = useRole();
    const { availableCompanies, switchCompany, companyId, companySlug, companyThemeColor, isSuperAdmin: isSuperAdminCompany, loadError, retryLoad, season, setSeason, availableSeasons, isTimberLakeCamp, isTimberLakeWest, isDayCamp } = useCompany();
    const { hasMenuAccess, isLoading: menuAccessLoading } = useMenuAccess();
    const { allowMenuItem } = useBusCounselorNavScope();
    const [showCampPicker, setShowCampPicker] = useState(false);
    const [showYearPicker, setShowYearPicker] = useState(false);

    // Role flags — globalRoles match web AuthContext (admin at one camp applies when switching camps).
    const isSuperAdmin = isSuperAdminCompany || (roleData?.isSuperAdmin ?? false);

    const [drawerAuthUserId, setDrawerAuthUserId] = useState<string | null>(null);
    useEffect(() => {
        supabase.auth.getUser().then(({ data }) => setDrawerAuthUserId(data.user?.id ?? null));
        const {
            data: { subscription },
        } = supabase.auth.onAuthStateChange((_event, session) => {
            setDrawerAuthUserId(session?.user?.id ?? null);
        });
        return () => subscription.unsubscribe();
    }, []);

    const { data: inboxUnreadCount = 0 } = useInboxUnreadCount(drawerAuthUserId);

    // Administration section — match web AppSidebar (role_permissions per company).
    const showAdministration =
        hasMenuAccess('admin') ||
        hasMenuAccess('evaluation-questions') ||
        hasMenuAccess('role-permissions') ||
        hasMenuAccess('division-permissions') ||
        hasMenuAccess('specialist-sport-assignments') ||
        hasMenuAccess('user-approvals');

    const menuTheme = getMenuDrawerThemeFromCompany({
        companySlug,
        companyThemeColor,
    });

    const drawerItemProps = {
        labelStyle: styles.drawerLabel,
        inactiveTintColor: menuTheme.menuItemInactive,
        activeTintColor: menuTheme.menuActiveTint,
        activeBackgroundColor: menuTheme.menuActiveBackground,
    };

    const currentCompanyName = availableCompanies.find(c => c.id === companyId)?.name || 'Select Camp';

    const campSwitcherStyle = [
        styles.campSwitcher,
        menuTheme.campSwitcherBorderWidth > 0 && {
            borderWidth: menuTheme.campSwitcherBorderWidth,
            borderColor: menuTheme.campSwitcherBorderColor,
        },
    ];

    const mainMenuItems: DrawerRow[] = [];
    const dayCampMenuItems: DrawerRow[] = [];

    const parentPortalNestedItems: DrawerRow[] = [];

    const activeRoute = props.state ? getActiveRoute(props.state) : { name: 'Dashboard' as const };

    if (isDayCamp) {
        const company = { slug: companySlug, camp_type: 'day_camp' as const };
        const carryover = filterDayCampMenu(getDayCampMainMenuItems(company), hasMenuAccess, allowMenuItem);
        const poc = filterDayCampMenu(getDayCampMenuPocItemsSorted(company), hasMenuAccess, allowMenuItem);
        mainMenuItems.push(...carryover.map((item) => ({ ...toDrawerMenuItem(item, props.navigation), menuItem: item })));
        dayCampMenuItems.push(...poc.map((item) => ({ ...toDrawerMenuItem(item, props.navigation), menuItem: item })));

        const showParentFacing = hasMenuAccess('parent-portal');
        if (showParentFacing) {
            const nested = filterDayCampMenu(getParentPortalNestedMenuItems(), hasMenuAccess, allowMenuItem);
            parentPortalNestedItems.push(
                ...nested.map((item) => ({
                    ...toDrawerMenuItem(item, props.navigation),
                    menuItem: item,
                    indent: true,
                })),
            );
        }
    } else {
    mainMenuItems.push(
        { key: 'dashboard', label: 'Dashboard', icon: 'home-outline', onPress: () => props.navigation.navigate('Dashboard') },
    );

    if (hasMenuAccess('roster')) {
        mainMenuItems.push(
            { key: 'camper', label: 'Camper', icon: 'people-outline', onPress: () => props.navigation.navigate('Camper', { screen: 'CamperList' }) },
        );
    }

    mainMenuItems.push(
        { key: 'master-calendar', label: 'Master Calendar', icon: 'calendar-outline', onPress: () => props.navigation.navigate('Calendar') },
        { key: 'menu', label: 'Menu', icon: 'restaurant-outline', onPress: () => props.navigation.navigate('Menu') },
        { key: 'messages', label: 'Messages', icon: 'mail-outline', onPress: () => props.navigation.navigate('Messages') },
        { key: 'notification-preferences', label: 'Notification Preferences', icon: 'notifications-outline', onPress: () => props.navigation.navigate('NotificationPreferences') },
    );

    if (hasMenuAccess('activities')) {
        mainMenuItems.push(
            { key: 'activities-field-trips', label: 'Activities & Field Trips', icon: 'leaf-outline', onPress: () => props.navigation.navigate('ActivitiesFieldTrips') }
        );
    }
    if (hasMenuAccess('appointments')) {
        mainMenuItems.push(
            { key: 'appointments', label: 'Appointments', icon: 'calendar-outline', onPress: () => props.navigation.navigate('Appointments') }
        );
    }
    if (hasMenuAccess('nurse')) {
        mainMenuItems.push(
            { key: 'nurse', label: 'Nurse', icon: 'medical-outline', onPress: () => props.navigation.navigate('Health') }
        );
    }
    if (hasMenuAccess('od-management')) {
        mainMenuItems.push(
            { key: 'od-management', label: 'OD Management', icon: 'clipboard-outline', onPress: () => props.navigation.navigate('ODManagement') }
        );
    }
    if (hasMenuAccess('special-events')) {
        mainMenuItems.push(
            { key: 'special-events', label: 'Special Events & Evening Activities', icon: 'calendar-outline', onPress: () => props.navigation.navigate('SpecialEvents') }
        );
    }
    if (hasMenuAccess('sports-academy')) {
        mainMenuItems.push(
            { key: 'sports-academy', label: 'Sports Academy', icon: 'trophy-outline', onPress: () => props.navigation.navigate('Sports') }
        );
    }
    if (hasMenuAccess('sports-calendar')) {
        mainMenuItems.push(
            { key: 'sports-calendar', label: companySlug === 'timber-lake-west' ? 'Athletics' : 'Sports Calendar', icon: 'trophy-outline', onPress: () => props.navigation.navigate('SportsCalendar') }
        );
    }
    if (hasMenuAccess('staff')) {
        mainMenuItems.push(
            { key: 'staff', label: 'Staff', icon: 'person-outline', onPress: () => props.navigation.navigate('Staff') }
        );
    }
    if (hasMenuAccess('transportation')) {
        mainMenuItems.push(
            { key: 'transportation', label: 'Transportation', icon: 'car-outline', onPress: () => props.navigation.navigate('Transport') }
        );
    }

    if (companySlug === 'tyler-hill-camp' && hasMenuAccess('owl-pay')) {
        mainMenuItems.push(
            { key: 'owl-pay', label: 'Owl Pay', icon: 'wallet-outline', onPress: () => props.navigation.navigate('OwlPay') }
        );
    }
    if (hasMenuAccess('special-meals')) {
        mainMenuItems.push(
            { key: 'special-meals', label: 'Special Meals', icon: 'restaurant-outline', onPress: () => props.navigation.navigate('SpecialMeals') }
        );
    }
    if (isTimberLakeCamp) {
        if (hasMenuAccess('daily-schedule')) {
            mainMenuItems.push(
                { key: 'daily-schedule', label: 'Daily Schedule', icon: 'calendar-outline', onPress: () => props.navigation.navigate('DailySchedule') }
            );
        }
        if (hasMenuAccess('elective-signup')) {
            mainMenuItems.push(
                { key: 'elective-sign-up', label: 'Elective Sign-Up', icon: 'link-outline', onPress: () => props.navigation.navigate('ElectiveSignUp') }
            );
        }
        // Keep Tiger Times paired with daily-wolf-management visibility used by web.
        if (hasMenuAccess('daily-wolf-management')) {
            mainMenuItems.push(
                { key: 'tiger-times', label: 'Tiger Times', icon: 'newspaper-outline', onPress: () => props.navigation.navigate('TigerTimes') }
            );
        }
    }

    // Role-permission items (match web AppSidebar — NOT admin-only)
    if (hasMenuAccess('awards')) {
        mainMenuItems.push({ key: 'awards', label: 'Awards', icon: 'ribbon-outline', onPress: () => props.navigation.navigate('Awards') });
    }
    if (hasMenuAccess('incidents')) {
        mainMenuItems.push({ key: 'incident-reports', label: 'Incident Reports', icon: 'warning-outline', onPress: () => props.navigation.navigate('IncidentReports') });
    }
    if (hasMenuAccess('rainy-day')) {
        mainMenuItems.push({ key: 'rainy-day-schedule', label: 'Rainy Day Schedule', icon: 'rainy-outline', onPress: () => props.navigation.navigate('RainyDaySchedule') });
    }
    if (hasMenuAccess('reports')) {
        mainMenuItems.push({ key: 'reports', label: 'Reports', icon: 'bar-chart-outline', onPress: () => props.navigation.navigate('Reports') });
    }
    if (hasMenuAccess('tutoring-therapy')) {
        mainMenuItems.push({ key: 'tutoring-therapy', label: 'Tutoring & Therapy', icon: 'book-outline', onPress: () => props.navigation.navigate('TutoringTherapy') });
    }
    if (hasMenuAccess('roster-templates')) {
        mainMenuItems.push({
            key: 'roster-templates',
            label: 'Roster Templates',
            icon: 'list-outline',
            onPress: () => props.navigation.navigate('RosterTemplates'),
        });
    }
    if (hasMenuAccess('notes')) {
        mainMenuItems.push({
            key: 'daily-news-notes',
            label: companySlug === 'tyler-hill-camp' ? 'Daily News' : 'Daily Notes',
            icon: 'document-text-outline',
            onPress: () => props.navigation.navigate('DailyNews'),
        });
    }
    if (companySlug === 'timber-lake-west') {
        if (hasMenuAccess('daily-wolf-management')) {
            mainMenuItems.push(
                { key: 'daily-wolf-management', label: 'Daily Wolf Management', icon: 'newspaper-outline', onPress: () => props.navigation.navigate('DailyWolfManagement') }
            );
        }
        if (hasMenuAccess('daily-wolf-printable')) {
            mainMenuItems.push(
                { key: 'daily-wolf-printable', label: 'Daily Wolf Printable', icon: 'document-text-outline', onPress: () => props.navigation.navigate('DailyWolfPrintable') }
            );
        }
    }
    }

    const searchQuery = searchText.trim().toLowerCase();
    const campSwitcherCompanies = availableCompanies.filter((c) => !isNestSandboxCompany(c.slug));

    const renderDrawerRows = (items: DrawerRow[], options?: { sort?: boolean }) => {
        let list = options?.sort === false ? items : [...items].sort((a, b) => a.label.localeCompare(b.label));
        if (searchQuery) {
            list = list.filter((item) => item.label.toLowerCase().includes(searchQuery));
        }
        return list.map((item) => {
            const label =
                item.key === 'messages' && inboxUnreadCount > 0
                    ? `Messages (${inboxUnreadCount > 99 ? '99+' : inboxUnreadCount})`
                    : item.label;
            const isActive = item.menuItem ? drawerItemIsActive(activeRoute, item.menuItem) : false;
            const tint = isActive ? menuTheme.menuActiveTint : menuTheme.menuItemInactive;
            return (
                <TouchableOpacity
                    key={item.key}
                    onPress={item.onPress}
                    activeOpacity={0.75}
                    style={[
                        styles.drawerRow,
                        item.indent && styles.drawerRowIndent,
                        isActive && { backgroundColor: menuTheme.menuActiveBackground },
                    ]}
                >
                    <Ionicons name={item.icon} size={18} color={tint} style={styles.drawerRowIcon} />
                    <Text style={[styles.drawerRowLabel, { color: tint }]} numberOfLines={2}>
                        {label}
                    </Text>
                </TouchableOpacity>
            );
        });
    };

    const parentPortalChildActive = parentPortalNestedItems.some(
        (row) => row.menuItem && drawerItemIsActive(activeRoute, row.menuItem),
    );

    return (
        <View style={{ flex: 1, backgroundColor: menuTheme.drawerBackground }}>
            {loadError ? (
                <View style={styles.loadErrorBanner}>
                    <Text style={styles.loadErrorText} numberOfLines={2}>{loadError}</Text>
                    <TouchableOpacity style={styles.retryButton} onPress={retryLoad}>
                        <Text style={styles.retryButtonText}>Retry</Text>
                    </TouchableOpacity>
                </View>
            ) : null}
            <DrawerContentScrollView
                {...props}
                contentContainerStyle={[
                    styles.drawerContent,
                    { paddingTop: theme.spacing.lg + insets.top },
                ]}
            >
                {/* Header / Logo */}
                <View style={styles.header}>
                    <Text style={[styles.logoText, { color: menuTheme.menuItemInactive }]}>The Nest</Text>
                </View>

                {/* Search Input Field */}
                <View style={styles.inputFieldContainer}>
                    <Ionicons name="search-outline" size={20} color={theme.colors.textSecondary} style={styles.inputIcon} />
                    <TextInput
                        style={styles.inputField}
                        placeholder=""
                        placeholderTextColor={theme.colors.textSecondary}
                        value={searchText}
                        onChangeText={setSearchText}
                    />
                </View>

                {/* Year / Season Selector */}
                <View style={styles.campSwitcherWrap}>
                    <TouchableOpacity
                        style={campSwitcherStyle}
                        onPress={() => { setShowYearPicker((prev) => !prev); setShowCampPicker(false); }}
                        activeOpacity={0.85}
                    >
                        <Ionicons name="calendar-outline" size={20} color={theme.colors.textSecondary} style={styles.inputIcon} />
                        <Text style={styles.campSwitcherText}>{season}</Text>
                        <Ionicons name={showYearPicker ? 'chevron-up' : 'chevron-down'} size={16} color={theme.colors.textSecondary} />
                    </TouchableOpacity>

                    {showYearPicker && (
                        <View style={styles.campDropdown}>
                            {availableSeasons.map((yr) => {
                                const isActive = yr === season;
                                return (
                                    <TouchableOpacity
                                        key={yr}
                                        style={[
                                            styles.campDropdownItem,
                                            isActive && styles.campDropdownItemActive,
                                            isActive && { backgroundColor: menuTheme.dropdownSelectionBg },
                                        ]}
                                        onPress={() => {
                                            setSeason(yr);
                                            setShowYearPicker(false);
                                        }}
                                        activeOpacity={0.8}
                                    >
                                        {isActive && (
                                            <Ionicons name="checkmark" size={16} color="#fff" style={{ marginRight: 6 }} />
                                        )}
                                        <Text
                                            style={[
                                                styles.campDropdownItemText,
                                                isActive && styles.campDropdownItemTextActive,
                                            ]}
                                        >
                                            {yr}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    )}
                </View>

                {/* Camp Switcher (multi-camp users) */}
                {!isNestSandboxCompany(companySlug) && campSwitcherCompanies.length > 1 && (
                    <View style={styles.campSwitcherWrap}>
                        <TouchableOpacity
                            style={campSwitcherStyle}
                            onPress={() => { setShowCampPicker((prev) => !prev); setShowYearPicker(false); }}
                            activeOpacity={0.85}
                        >
                            <Ionicons name="business-outline" size={20} color={theme.colors.textSecondary} style={styles.inputIcon} />
                            <Text style={styles.campSwitcherText} numberOfLines={1}>{currentCompanyName}</Text>
                            <Ionicons name={showCampPicker ? 'chevron-up' : 'chevron-down'} size={16} color={theme.colors.textSecondary} />
                        </TouchableOpacity>

                        {showCampPicker && (
                            <View style={styles.campDropdown}>
                                {campSwitcherCompanies.map((company) => {
                                    const isActive = company.id === companyId;
                                    return (
                                        <TouchableOpacity
                                            key={company.id}
                                            style={[
                                                styles.campDropdownItem,
                                                isActive && styles.campDropdownItemActive,
                                                isActive && { backgroundColor: menuTheme.dropdownSelectionBg },
                                            ]}
                                            onPress={() => {
                                                switchCompany(company.id);
                                                setShowCampPicker(false);
                                            }}
                                            activeOpacity={0.8}
                                        >
                                            {isActive && (
                                                <Ionicons name="checkmark" size={16} color="#fff" style={{ marginRight: 6 }} />
                                            )}
                                            <Text
                                                style={[
                                                    styles.campDropdownItemText,
                                                    isActive && styles.campDropdownItemTextActive,
                                                ]}
                                                numberOfLines={1}
                                            >
                                                {company.name}
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>
                        )}
                    </View>
                )}

                {menuAccessLoading && isDayCamp ? (
                    <ActivityIndicator
                        size="small"
                        color={menuTheme.menuItemInactive}
                        style={{ marginVertical: 12, alignSelf: 'center' }}
                    />
                ) : null}

                {(mainMenuItems.length > 0 || !isDayCamp) && (
                    <>
                        <Text style={[styles.sectionHeader, { color: menuTheme.sectionHeader }]}>Main Menu</Text>
                        {renderDrawerRows(mainMenuItems)}
                    </>
                )}

                {isDayCamp && dayCampMenuItems.length > 0 && (
                    <>
                        <Text style={[styles.sectionHeader, { color: menuTheme.sectionHeader }]}>Day Camp</Text>
                        {renderDrawerRows(dayCampMenuItems)}
                    </>
                )}

                {isDayCamp && parentPortalNestedItems.length > 0 && (
                    <>
                        <Text style={[styles.sectionHeader, { color: menuTheme.sectionHeader }]}>Parent Facing</Text>
                        <TouchableOpacity
                            onPress={() => setParentPortalOpen((v) => !v)}
                            activeOpacity={0.75}
                            style={[
                                styles.drawerRow,
                                parentPortalChildActive && { backgroundColor: menuTheme.menuActiveBackground },
                            ]}
                        >
                            <Ionicons
                                name="people-outline"
                                size={18}
                                color={menuTheme.menuItemInactive}
                                style={styles.drawerRowIcon}
                            />
                            <Text style={[styles.drawerRowLabel, { color: menuTheme.menuItemInactive, flex: 1 }]}>
                                Parent Portal
                            </Text>
                            <Ionicons
                                name={parentPortalOpen ? 'chevron-up' : 'chevron-down'}
                                size={16}
                                color={menuTheme.sectionHeader}
                            />
                        </TouchableOpacity>
                        {parentPortalOpen ? renderDrawerRows(parentPortalNestedItems, { sort: false }) : null}
                    </>
                )}

                {showAdministration && (
                    <>
                        <Text style={[styles.sectionHeader, { color: menuTheme.sectionHeader }]}>Administration</Text>
                        {renderDrawerRows(
                            (
                                [
                                    ['admin-panel', 'Admin Panel', 'shield-outline', 'AdminPanel', 'admin'],
                                    [
                                        'evaluation-questions',
                                        'Evaluation Questions',
                                        'clipboard-outline',
                                        'EvaluationQuestions',
                                        'evaluation-questions',
                                    ],
                                    [
                                        'role-permissions',
                                        'Role Permissions',
                                        'settings-outline',
                                        'RolePermissions',
                                        'role-permissions',
                                    ],
                                    [
                                        'division-permissions',
                                        'Division Permissions',
                                        'settings-outline',
                                        'DivisionPermissions',
                                        'division-permissions',
                                    ],
                                    [
                                        'specialist-sport-assignments',
                                        'Specialist Sport Assignments',
                                        'trophy-outline',
                                        'SpecialistSportAssignments',
                                        'specialist-sport-assignments',
                                    ],
                                    [
                                        'user-approvals',
                                        'User Approvals',
                                        'checkmark-circle-outline',
                                        'UserApprovals',
                                        'user-approvals',
                                    ],
                                ] as const
                            )
                                .map(([key, label, icon, screen, menuId]) => ({
                                    key,
                                    label,
                                    icon,
                                    onPress: () => props.navigation.navigate(screen),
                                    menuItem: {
                                        key,
                                        menuId,
                                        label,
                                        icon,
                                        screen,
                                    } as MobileDrawerMenuItem,
                                }))
                                .filter((row) => hasMenuAccess(row.menuItem!.menuId)),
                            { sort: false },
                        )}
                    </>
                )}

            </DrawerContentScrollView>

            {/* Footer */}
            <View style={styles.footer}>
                <DrawerItem
                    label="Log out"
                    icon={({ color }) => <Ionicons name="exit-outline" size={22} color={color} />}
                    onPress={async () => {
                        await clearSessionHomeChoice();
                        await supabase.auth.signOut();
                        props.navigation.getParent()?.reset({ index: 0, routes: [{ name: 'Login' }] });
                    }}
                    labelStyle={styles.drawerLabel}
                    inactiveTintColor={menuTheme.menuItemInactive}
                />
            </View>
        </View>
    );
};

const GuardedCamperScreen = withMenuPermission('roster', CamperScreen);
const GuardedCamperDetailScreen = withMenuPermission('roster', CamperDetailScreen);
const GuardedStaffScreen = withMenuPermission('staff', StaffScreen);
const GuardedStaffDetailScreen = withMenuPermission('staff', StaffDetailScreen);
const GuardedMessagesScreen = withMenuPermission('messages', MessagesScreen);
const GuardedCalendarScreen = withMenuPermission('calendar', CalendarScreen);
const GuardedMenuScreen = withMenuPermission('menu', MenuScreen);
const GuardedAddMenuItemScreen = withMenuPermission('menu', AddMenuItemScreen);
const GuardedDailyNewsScreen = withMenuPermission('notes', DailyNewsScreen);
const GuardedActivitiesFieldTripsScreen = withMenuPermission('activities', ActivitiesFieldTripsScreen);
const GuardedSpecialEventsScreen = withMenuPermission('special-events', SpecialEventsScreen);
const GuardedRainyDayScheduleScreen = withMenuPermission('rainy-day', RainyDayScheduleScreen);
const GuardedAppointmentsScreen = withMenuPermission('appointments', AppointmentsScreen);
const GuardedTutoringTherapyScreen = withMenuPermission('tutoring-therapy', TutoringTherapyScreen);
const GuardedIncidentReportsScreen = withMenuPermission('incidents', IncidentReportsScreen);
const GuardedReportsScreen = withMenuPermission('reports', ReportsScreen);
const GuardedAdminPanelScreen = withMenuPermission('admin', AdminPanelScreen);
const GuardedEvaluationQuestionsScreen = withMenuPermission('evaluation-questions', EvaluationQuestionsScreen);
const GuardedRolePermissionsScreen = withMenuPermission('role-permissions', RolePermissionsScreen);
const GuardedDivisionPermissionsScreen = withMenuPermission('division-permissions', DivisionPermissionsScreen);
const GuardedUserApprovalsScreen = withMenuPermission('user-approvals', UserApprovalsScreen);
const GuardedSpecialistSportAssignmentsScreen = withMenuPermission('specialist-sport-assignments', SpecialistSportAssignmentsScreen);

// Camper Stack Navigator
const CamperStackNavigator = () => {
    return (
        <Stack.Navigator
            screenOptions={{
                headerShown: false,
            }}
        >
            <Stack.Screen name="CamperList" component={GuardedCamperScreen} />
            <Stack.Screen name="CamperDetail" component={GuardedCamperDetailScreen} />
        </Stack.Navigator>
    );
};

const StaffStackNavigator = () => {
    return (
        <Stack.Navigator
            screenOptions={{
                headerShown: false,
            }}
        >
            <Stack.Screen name="StaffList" component={GuardedStaffScreen} />
            <Stack.Screen name="StaffDetail" component={GuardedStaffDetailScreen} />
        </Stack.Navigator>
    );
};

// Menu Stack Navigator
const MenuStackNavigator = () => {
    return (
        <Stack.Navigator
            screenOptions={{
                headerShown: false,
            }}
        >
            <Stack.Screen name="MenuList" component={GuardedMenuScreen} />
            <Stack.Screen name="AddMenuItem" component={GuardedAddMenuItemScreen} />
        </Stack.Navigator>
    );
};

function CampSwitchNavigationGuard({
    navigationRef,
}: {
    navigationRef: ReturnType<typeof useNavigationContainerRef>;
}) {
    const { companyId, companySlug, isDayCamp } = useCompany();

    useEffect(() => {
        if (!companyId || !navigationRef.isReady()) return;

        const state = navigationRef.getRootState();
        if (!state) return;

        const activeRoute = getActiveRoute(state);
        const company = { slug: companySlug, camp_type: isDayCamp ? 'day_camp' : 'overnight' };

        if (activeRoute.name === 'ParentHome' || activeRoute.name === 'Login' || activeRoute.name === 'SignUp') {
            return;
        }
        if (!isScreenAllowedForCompany(activeRoute, company)) {
            navigationRef.navigate('MainApp', { screen: 'Dashboard' });
        }
    }, [companyId, companySlug, isDayCamp, navigationRef]);

    return null;
}

// Main App Navigator (Drawer)
const MainAppNavigator = () => {
    const [realtimeUserId, setRealtimeUserId] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        supabase.auth.getUser().then(({ data }) => {
            if (!cancelled) setRealtimeUserId(data.user?.id ?? null);
        });
        const {
            data: { subscription },
        } = supabase.auth.onAuthStateChange((_evt, session) => {
            setRealtimeUserId(session?.user?.id ?? null);
        });
        return () => {
            cancelled = true;
            subscription.unsubscribe();
        };
    }, []);

    useEffect(() => {
        if (!realtimeUserId) return;
        registerInboxNotificationPresentation();
        void (async () => {
            await ensureInboxNotificationChannel();
            await requestInboxNotificationPermission();
            await registerExpoPushToken(supabase);
        })();
    }, [realtimeUserId]);

    useMessagesRealtimeSync(realtimeUserId);
    useParentAnnouncementNotifications(realtimeUserId);

    const drawer = (
        <Drawer.Navigator
            drawerContent={(props) => <CustomDrawerContent {...props} />}
            screenOptions={{
                headerShown: false, // We use custom headers in screens
                drawerType: 'front',
                drawerStyle: { width: '80%' },
            }}
            initialRouteName="Dashboard"
        >
            <Drawer.Screen name="Dashboard" component={DashboardScreen} />
            <Drawer.Screen name="Camper" component={CamperStackNavigator} />
            <Drawer.Screen name="Staff" component={StaffStackNavigator} />
            <Drawer.Screen name="Calendar" component={GuardedCalendarScreen} />
            <Drawer.Screen name="Health" component={HealthScreen} />
            <Drawer.Screen name="Transport" component={TransportScreen} />
            <Drawer.Screen name="Sports" component={SportsScreen} />
            <Drawer.Screen name="SportsCalendar" component={SportsCalendarScreen} />
            <Drawer.Screen name="RainyDaySchedule" component={GuardedRainyDayScheduleScreen} />
            <Drawer.Screen name="TutoringTherapy" component={GuardedTutoringTherapyScreen} />
            <Drawer.Screen name="Reports" component={GuardedReportsScreen} />
            <Drawer.Screen name="RosterTemplates" component={RosterTemplatesScreen} />
            <Drawer.Screen name="SpecialEvents" component={GuardedSpecialEventsScreen} />
            <Drawer.Screen name="SpecialMeals" component={SpecialMealsScreen} />
            <Drawer.Screen name="IncidentReports" component={GuardedIncidentReportsScreen} />
            <Drawer.Screen name="Menu" component={MenuStackNavigator} />
            <Drawer.Screen name="Messages" component={GuardedMessagesScreen} />
            <Drawer.Screen name="AdminPanel" component={GuardedAdminPanelScreen} />
            <Drawer.Screen name="EvaluationQuestions" component={GuardedEvaluationQuestionsScreen} />
            <Drawer.Screen name="QuestionText" component={QuestionTextScreen} />
            <Drawer.Screen name="RolePermissions" component={GuardedRolePermissionsScreen} />
            <Drawer.Screen name="DivisionPermissions" component={GuardedDivisionPermissionsScreen} />
            <Drawer.Screen name="ActivitiesFieldTrips" component={GuardedActivitiesFieldTripsScreen} />
            <Drawer.Screen name="Appointments" component={GuardedAppointmentsScreen} />
            <Drawer.Screen name="Awards" component={AwardsScreen} />
            <Drawer.Screen name="DailyNews" component={GuardedDailyNewsScreen} />
            <Drawer.Screen name="DailyWolfManagement" component={DailyWolfManagementScreen} />
            <Drawer.Screen name="DailyWolfPrintable" component={DailyWolfPrintableScreen} />
            <Drawer.Screen name="UserApprovals" component={GuardedUserApprovalsScreen} />
            <Drawer.Screen name="NotificationPreferences" component={NotificationPreferencesScreen} />
            <Drawer.Screen name="AccessDenied" component={AccessDeniedScreen} />
            <Drawer.Screen name="SpecialistSportAssignments" component={GuardedSpecialistSportAssignmentsScreen} />
            <Drawer.Screen name="ODManagement" component={ODManagementScreen} />
            <Drawer.Screen name="StaffTimeClock" component={StaffTimeClockScreen} />
            <Drawer.Screen name="OwlPay" component={OwlPayGateScreen} />
            <Drawer.Screen name="DailySchedule" component={DailyScheduleScreen} />
            <Drawer.Screen name="TigerTimes" component={TigerTimesScreen} />
            <Drawer.Screen name="ElectiveSignUp" component={ElectiveSignUpScreen} />
            <Drawer.Screen name="DayCampModule" component={DayCampModuleRouter} />
        </Drawer.Navigator>
    );

    return (
        <View style={{ flex: 1 }}>
            <DivisionLeaderLiveActivityHost />
            {drawer}
        </View>
    );
};

// Root Navigator (Stack)
function InboxNotificationDeepLink({ navigationRef }: { navigationRef: ReturnType<typeof useNavigationContainerRef> }) {
    useInboxNotificationDeepLink(navigationRef);
    return null;
}

export const AppNavigator = () => {
    const navigationRef = useNavigationContainerRef();
    const [initialRouteName, setInitialRouteName] = useState<'Login' | 'MainApp' | 'ParentHome' | null>(null);

    useEffect(() => {
        let mounted = true;
        (async () => {
            const home = await resolveSessionHome();
            if (!mounted) return;
            if (home === 'staff') setInitialRouteName('MainApp');
            else if (home === 'parent') setInitialRouteName('ParentHome');
            else setInitialRouteName('Login');
        })();
        return () => {
            mounted = false;
        };
    }, []);

    if (!initialRouteName) {
        return null;
    }

    return (
        <NavigationContainer ref={navigationRef}>
            <InboxNotificationDeepLink navigationRef={navigationRef} />
            <CampSwitchNavigationGuard navigationRef={navigationRef} />
            <Stack.Navigator
                screenOptions={{
                    headerShown: false,
                }}
                initialRouteName={initialRouteName}
            >
                <Stack.Screen name="Login" component={LoginScreen} />
                <Stack.Screen name="SignUp" component={SignUpScreen} />
                <Stack.Screen name="ParentHome" component={ParentPortalScreen} initialParams={{ standalone: true }} />
                <Stack.Screen name="MainApp" component={MainAppNavigator} />
            </Stack.Navigator>
        </NavigationContainer>
    );
};

const styles = StyleSheet.create({
    loadErrorBanner: {
        backgroundColor: theme.colors.danger || '#dc2626',
        padding: theme.spacing.sm,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    loadErrorText: {
        color: '#fff',
        fontSize: 13,
        flex: 1,
    },
    retryButton: {
        backgroundColor: 'rgba(255,255,255,0.3)',
        paddingHorizontal: theme.spacing.md,
        paddingVertical: theme.spacing.xs,
        borderRadius: theme.borderRadius.sm,
    },
    retryButtonText: {
        color: '#fff',
        fontWeight: '600',
    },
    drawerContent: {
        paddingHorizontal: theme.spacing.md,
    },
    header: {
        marginBottom: theme.spacing.lg,
        paddingLeft: theme.spacing.sm,
    },
    logoText: {
        color: theme.colors.surface,
        fontSize: 24,
        fontWeight: 'bold',
    },
    inputFieldContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: theme.colors.surface,
        borderRadius: theme.borderRadius.md,
        marginBottom: theme.spacing.md,
        paddingHorizontal: theme.spacing.sm,
        height: 44,
    },
    inputIcon: {
        marginRight: theme.spacing.xs,
    },
    inputField: {
        flex: 1,
        fontSize: 14,
        color: theme.colors.text,
        paddingVertical: 0,
    },
    sectionHeader: {
        fontSize: 12,
        fontWeight: '600',
        marginTop: theme.spacing.md,
        marginBottom: theme.spacing.xs,
        paddingLeft: theme.spacing.sm,
        letterSpacing: 0.2,
    },
    drawerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 10,
        paddingHorizontal: theme.spacing.sm,
        borderRadius: theme.borderRadius.md,
        marginBottom: 2,
    },
    drawerRowIndent: {
        paddingLeft: theme.spacing.lg + 8,
    },
    drawerRowIcon: {
        width: 22,
        marginRight: theme.spacing.sm,
    },
    drawerRowLabel: {
        fontSize: 14,
        fontWeight: '500',
        flex: 1,
    },
    drawerLabel: {
        fontSize: 14,
    },
    footer: {
        borderTopWidth: 1,
        borderTopColor: 'rgba(255,255,255,0.1)',
        paddingBottom: theme.spacing.lg,
    },
    campSwitcherWrap: {
        marginBottom: theme.spacing.md,
        zIndex: 10,
    },
    campSwitcher: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: theme.colors.surface,
        borderRadius: theme.borderRadius.md,
        paddingHorizontal: theme.spacing.sm,
        height: 44,
    },
    campSwitcherText: {
        flex: 1,
        fontSize: 14,
        color: theme.colors.text,
        fontWeight: '600',
    },
    campDropdown: {
        marginTop: 4,
        backgroundColor: theme.colors.surface,
        borderRadius: theme.borderRadius.md,
        paddingVertical: 4,
        ...Platform.select({
            ios: {
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 4 },
                shadowOpacity: 0.15,
                shadowRadius: 8,
            },
            android: {
                elevation: 6,
            },
        }),
    },
    campDropdownItem: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 11,
        paddingHorizontal: theme.spacing.md,
        borderRadius: theme.borderRadius.sm,
        marginHorizontal: 4,
    },
    campDropdownItemActive: {
        borderRadius: theme.borderRadius.md,
    },
    campDropdownItemText: {
        fontSize: 14,
        color: theme.colors.text,
    },
    campDropdownItemTextActive: {
        fontWeight: '700',
        color: '#fff',
    },
});
