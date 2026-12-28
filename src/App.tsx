import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { I18nProvider, SUPPORTED_LANGUAGES, useI18n } from './i18n';
import {
  acknowledgeAlertApi,
  cancelAlertApi,
  changeAdminPasswordApi,
  createAlertApi,
  createHistoricalLandslideApi,
  evaluateAlertRulesApi,
  fetchActivityLog,
  fetchAdminUsersApi,
  fetchAuthMe,
  fetchChannelStatusApi,
  fetchDashboard,
  fetchInfrastructure,
  fetchLandslides,
  fetchMlMetrics,
  fetchMyCommunityReportsApi,
  fetchPredictionHistory,
  fetchRainfall,
  fetchUserNotificationsApi,
  fetchUserPreferencesApi,
  logoutApi,
  markAllNotificationsReadApi,
  markNotificationReadApi,
  reviewCommunityReportApi,
  savePredictionApi,
  submitCommunityReportApi,
  triggerSyncApi,
  updateAlertApi,
  type AdminUserRow,
  type AuthUserProfile,
  type ChannelStatusInfo,
  type DataSyncLogEntry,
  type MlMetricsResponse,
  type NrscDistrictRanking,
  type RainfallTrendPoint,
  type SeasonalTrendPoint,
  type StateCount,
  type UserNotificationItem,
} from './lib/api';
import { auth, getAppSessionToken, logOut } from './lib/firebase';
import { StorageService } from './lib/storage';
import { AdminLoginPage } from './pages/AdminLoginPage';
import { AlertsWarningsPage } from './pages/AlertsWarningsPage';
import { AuthPage } from './pages/AuthPage';
import { CommunityReportsPage } from './pages/CommunityReportsPage';
import { EmergencyResourcesPage } from './pages/EmergencyResourcesPage';
import { HistoricalDatabasePage } from './pages/HistoricalDatabasePage';
import { LiveMapPage } from './pages/LiveMapPage';
import { OverviewDashboard } from './pages/OverviewDashboard';
import { RainfallMonitoringPage } from './pages/RainfallMonitoringPage';
import { ReportsExportsPage } from './pages/ReportsExportsPage';
import { ResearchAnalyticsPage } from './pages/ResearchAnalyticsPage';
import { RiskPredictionPage } from './pages/RiskPredictionPage';
import { SatelliteMonitoringPage } from './pages/SatelliteMonitoringPage';
import { SettingsAdminPage } from './pages/SettingsAdminPage';
import { VulnerabilityPage } from './pages/VulnerabilityPage';
import type {
  ActivityLogEntry,
  AlertClassification,
  AlertRecord,
  CommunityReport,
  ExposedAsset,
  HistoricalLandslideEvent,
  LanguageCode,
  MonitoredLocation,
  PageId,
  PredictionHistoryEntry,
  RainfallStation,
  RiskLevel,
  UserRole,
} from './types/parvatraksha';

const PAGE_PATHS: Record<PageId, string> = {
  dashboard: '/',
  prediction: '/prediction',
  map: '/map',
  satellite: '/satellite',
  rainfall: '/rainfall',
  history: '/history',
  alerts: '/alerts',
  vulnerability: '/vulnerability',
  community: '/community',
  research: '/research',
  emergency: '/emergency',
  reports: '/reports',
  settings: '/settings',
  login: '/login',
  signup: '/signup',
  admin: '/admin',
  'admin-login': '/admin/login',
};

function pathToPage(pathname: string): PageId {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/admin/login') return 'admin-login';
  if (clean === '/admin') return 'admin';
  if (clean === '/login') return 'login';
  if (clean === '/signup' || clean === '/register') return 'signup';
  const found = (Object.entries(PAGE_PATHS) as [PageId, string][]).find(([, p]) => p === clean);
  return found ? found[0] : 'dashboard';
}

function AppShell() {
  const { t, language } = useI18n();
  const [activePage, setActivePageState] = useState<PageId>(() =>
    typeof window !== 'undefined' ? pathToPage(window.location.pathname) : 'dashboard'
  );
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const navigate = useCallback((page: PageId) => {
    setActivePageState(page);
    if (typeof window !== 'undefined') {
      const targetPath = PAGE_PATHS[page] ?? '/';
      if (window.location.pathname !== targetPath) {
        window.history.pushState({ page }, '', targetPath);
      }
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setActivePageState(pathToPage(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const [selectedState, setSelectedState] = useState<string>('ALL');
  const [selectedDistrict, setSelectedDistrict] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [preselectedLoc, setPreselectedLoc] = useState<MonitoredLocation | null>(null);

  // Server-verified auth state ('visitor' when signed out)
  const [authUser, setAuthUser] = useState<AuthUserProfile | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const role: UserRole = !authUser ? 'visitor' : authUser.role === 'admin' ? 'admin' : 'user';

  // Real PostgreSQL / PostGIS state
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState<string | null>(null);
  const [locations, setLocations] = useState<MonitoredLocation[]>([]);
  const [exposedAssets, setExposedAssets] = useState<ExposedAsset[]>([]);
  const [rainfallStations, setRainfallStations] = useState<RainfallStation[]>([]);
  const [historicalEvents, setHistoricalEvents] = useState<HistoricalLandslideEvent[]>([]);
  const [totalHistoricalLandslides, setTotalHistoricalLandslides] = useState(0);
  const [stateCounts, setStateCounts] = useState<StateCount[]>([]);
  const [alerts, setAlerts] = useState<AlertRecord[]>([]);
  const [demoAlerts, setDemoAlerts] = useState<AlertRecord[]>([]);
  const [notifications, setNotifications] = useState<UserNotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [channelStatus, setChannelStatus] = useState<ChannelStatusInfo | null>(null);
  const [browserConsentGranted, setBrowserConsentGranted] = useState(false);
  const seenNotifIdsRef = useRef<Set<number>>(new Set());
  const notifHydratedRef = useRef(false);
  const [communityReports, setCommunityReports] = useState<CommunityReport[]>([]);
  const [myReports, setMyReports] = useState<CommunityReport[]>([]);
  const [dataSources, setDataSources] = useState<DataSyncLogEntry[]>([]);
  const [nrscDistricts, setNrscDistricts] = useState<NrscDistrictRanking[]>([]);
  const [rainfallTrendSeries, setRainfallTrendSeries] = useState<RainfallTrendPoint[]>([]);
  const [seasonalSeries, setSeasonalSeries] = useState<SeasonalTrendPoint[]>([]);
  const [mlMetrics, setMlMetrics] = useState<MlMetricsResponse | null>(null);
  const [predictionHistory, setPredictionHistory] = useState<PredictionHistoryEntry[]>([]);
  const [activityLog, setActivityLog] = useState<ActivityLogEntry[]>([]);
  const [adminUsers, setAdminUsers] = useState<AdminUserRow[]>([]);

  const applyNotificationsState = useCallback(
    (
      items: UserNotificationItem[],
      nextUnread: number,
      allowBrowserNotify: boolean,
      hasBrowserConsent: boolean
    ) => {
      setNotifications(items);
      setUnreadCount(nextUnread);

      if (!notifHydratedRef.current) {
        items.forEach((item) => seenNotifIdsRef.current.add(item.id));
        notifHydratedRef.current = true;
        return;
      }

      if (
        allowBrowserNotify &&
        hasBrowserConsent &&
        typeof Notification !== 'undefined' &&
        Notification.permission === 'granted'
      ) {
        for (const item of items) {
          if (!item.isRead && !item.readAt && !seenNotifIdsRef.current.has(item.id) && item.lifecycleStatus !== 'cancelled') {
            try {
              new Notification(`ParvatRaksha · ${item.riskLevel.toUpperCase()}`, {
                body: `${item.title} (${item.district}, ${item.state})`,
                tag: `parvatraksha-${item.alertId}`,
              });
            } catch {
              // ignore browser notification dispatch errors
            }
          }
          seenNotifIdsRef.current.add(item.id);
        }
      } else {
        items.forEach((item) => seenNotifIdsRef.current.add(item.id));
      }
    },
    []
  );

  const loadAllData = useCallback(async () => {
    setLoading(true);
    setApiError(null);
    try {
      const [dash, slides, rain, ml, predHist, infra] = await Promise.all([
        fetchDashboard(),
        fetchLandslides({ limit: 350 }),
        fetchRainfall(30),
        fetchMlMetrics(),
        fetchPredictionHistory(),
        fetchInfrastructure().catch(() => ({ assets: [], exposureNote: '', source: '' })),
      ]);
      const mappedAssets: ExposedAsset[] = (infra.assets ?? []).map((a) => {
        const category: ExposedAsset['category'] =
          a.category === 'Hospital'
            ? 'Hospital'
            : a.category === 'School'
              ? 'School'
              : a.category === 'Bridge'
                ? 'Bridge'
                : a.category === 'National Highway'
                  ? 'National Highway'
                  : a.category === 'State Highway'
                    ? 'State Highway'
                    : a.category.toLowerCase().includes('town') || a.category.toLowerCase().includes('village')
                      ? 'Village / Settlement'
                      : 'Public Infrastructure';
        const estimatedExposure: ExposedAsset['estimatedExposure'] =
          a.exposureClass === 'Very High'
            ? 'Very High'
            : a.exposureClass === 'High'
              ? 'High'
              : a.exposureClass === 'Moderate'
                ? 'Moderate'
                : 'Low';
        return {
          id: a.id,
          name: a.name,
          category,
          state: a.state,
          district: a.district,
          lat: a.lat,
          lng: a.lng,
          nearestRiskZoneId: a.nearestLandslideId ?? '',
          distanceKm: a.nearestLandslideKm !== null ? Number(a.nearestLandslideKm.toFixed(2)) : 0,
          estimatedExposure,
          populationNote: `${a.nearbyLandslides10km} GSI slide(s) within 10 km · Source: ${a.dataSource}`,
          notes: a.notes ?? 'Proximity indicates potential exposure only — NOT confirmed damage.',
          verificationStatus: 'OpenStreetMap (ODbL 1.0)',
          dataSource: a.dataSource,
          sourceUrl: a.sourceUrl,
          accessedAt: a.accessedAt,
          nearbyLandslides10km: a.nearbyLandslides10km,
        };
      });
      setExposedAssets(mappedAssets);
      setLocations(dash.locations);
      setRainfallStations(dash.rainfallStations);
      setTotalHistoricalLandslides(dash.totalHistoricalLandslides);
      setStateCounts(dash.stateCounts);
      setAlerts(dash.alerts);
      setDemoAlerts(dash.demoAlerts ?? []);
      setCommunityReports(dash.communityReports);
      setDataSources(dash.dataSources);
      setNrscDistricts(dash.nrscDistricts);
      setRainfallTrendSeries(rain.trendSeries.length ? rain.trendSeries : dash.rainfallTrendSeries);
      setSeasonalSeries(rain.seasonalSeries);
      setHistoricalEvents(slides.events);
      setMlMetrics(ml);
      setPredictionHistory(predHist);
      fetchChannelStatusApi().then(setChannelStatus).catch(() => {});
    } catch (err) {
      setApiError(
        err instanceof Error
          ? err.message
          : 'Unable to reach ParvatRaksha backend API. Please verify database connectivity.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAllData();
  }, [loadAllData]);

  const loadUserScopedData = useCallback(
    async (userProfile: AuthUserProfile | null, allowBrowserNotify = false) => {
      if (!userProfile) {
        setMyReports([]);
        setNotifications([]);
        setUnreadCount(0);
        setBrowserConsentGranted(false);
        seenNotifIdsRef.current.clear();
        notifHydratedRef.current = false;
        setActivityLog([]);
        setAdminUsers([]);
        return;
      }
      try {
        const [mine, inbox, prefs] = await Promise.all([
          fetchMyCommunityReportsApi().catch(() => [] as CommunityReport[]),
          fetchUserNotificationsApi().catch(() => null),
          fetchUserPreferencesApi().catch(() => null),
        ]);
        setMyReports(mine);
        const hasBrowserConsent = Boolean(
          prefs?.preferences?.browserAlerts && prefs?.consents?.browserGrantedAt
        );
        setBrowserConsentGranted(hasBrowserConsent);
        if (prefs?.channels) setChannelStatus(prefs.channels);
        if (inbox) {
          applyNotificationsState(
            inbox.notifications,
            inbox.unreadCount,
            allowBrowserNotify,
            hasBrowserConsent
          );
          if (inbox.channels) setChannelStatus(inbox.channels);
        }
      } catch {
        setMyReports([]);
      }
      if (userProfile.role === 'admin') {
        try {
          const [logs, usersList] = await Promise.all([fetchActivityLog(), fetchAdminUsersApi()]);
          setActivityLog(logs);
          setAdminUsers(usersList);
        } catch {
          setActivityLog([]);
          setAdminUsers([]);
        }
      } else {
        setActivityLog([]);
        setAdminUsers([]);
      }
    },
    [applyNotificationsState]
  );

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      // Do not overwrite an active in-memory local/admin session token
      if (getAppSessionToken()) return;
      if (!fbUser) {
        setAuthUser(null);
        setMyReports([]);
        setNotifications([]);
        setUnreadCount(0);
        setBrowserConsentGranted(false);
        seenNotifIdsRef.current.clear();
        notifHydratedRef.current = false;
        setActivityLog([]);
        setAdminUsers([]);
        return;
      }
      try {
        const me = await fetchAuthMe();
        // Firebase Google Sign-In always resolves to regular user role
        const profile: AuthUserProfile = { ...me, role: me.role === 'admin' ? 'admin' : 'user' };
        setAuthUser(profile);
        await loadUserScopedData(profile, false);
        await loadAllData();
      } catch {
        setAuthUser(null);
      }
    });
    return () => unsub();
  }, [loadAllData, loadUserScopedData]);

  useEffect(() => {
    const current = StorageService.loadPrefs();
    StorageService.savePrefs({ ...current, language });
  }, [language]);

  const handleOpenLogin = () => {
    setAuthNotice(null);
    navigate('login');
  };
  const handleOpenSignup = () => {
    setAuthNotice(null);
    navigate('signup');
  };
  const handleContinueAsGuest = () => {
    setAuthNotice('Browsing as Guest — risk maps, satellite imagery, published warnings, and public datasets are open.');
    navigate('dashboard');
  };

  const handleLocalAuthenticated = async (user: AuthUserProfile, destination: PageId) => {
    setAuthUser(user);
    setAuthNotice(
      user.role === 'admin'
        ? `Signed in as Administrator (${user.email}).`
        : `Welcome, ${user.name || user.email}. You can now submit reports and manage notification preferences.`
    );
    await loadUserScopedData(user);
    await loadAllData();
    navigate(destination);
  };

  const handleGoogleAuthenticated = async () => {
    const me = await fetchAuthMe();
    setAuthUser(me);
    setAuthNotice(`Welcome, ${me.name || me.email}. Signed in with Google (regular user access).`);
    await loadUserScopedData(me);
    await loadAllData();
    navigate('dashboard');
  };

  const handleSignOut = async () => {
    await logoutApi();
    await logOut();
    setAuthUser(null);
    setAuthNotice('Signed out safely. You are now browsing as a Guest.');
    setMyReports([]);
    setNotifications([]);
    setUnreadCount(0);
    setBrowserConsentGranted(false);
    seenNotifIdsRef.current.clear();
    notifHydratedRef.current = false;
    setActivityLog([]);
    setAdminUsers([]);
    await loadAllData();
    if (activePage === 'admin' || activePage === 'admin-login') {
      navigate('dashboard');
    }
  };

  const refreshAdminLog = async () => {
    if (role === 'admin') {
      try {
        const [logs, usersList] = await Promise.all([fetchActivityLog(), fetchAdminUsersApi()]);
        setActivityLog(logs);
        setAdminUsers(usersList);
      } catch {
        // non-fatal
      }
    }
  };

  const availableDistricts = useMemo(() => {
    const base =
      selectedState === 'ALL'
        ? locations
        : locations.filter((l) => l.state === selectedState);
    return Array.from(new Set(base.map((l) => l.district))).sort();
  }, [locations, selectedState]);

  const filteredLocations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return locations.filter((loc) => {
      if (selectedState !== 'ALL' && loc.state !== selectedState) return false;
      if (selectedDistrict !== 'ALL' && loc.district !== selectedDistrict) return false;
      if (
        q &&
        !`${loc.name} ${loc.district} ${loc.state} ${loc.keyCorridor} ${loc.geology}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [locations, selectedState, selectedDistrict, searchQuery]);

  const filteredStations = useMemo(() => {
    return rainfallStations.filter((s) => {
      if (selectedState !== 'ALL' && s.state !== selectedState) return false;
      if (selectedDistrict !== 'ALL' && s.district !== selectedDistrict) return false;
      return true;
    });
  }, [rainfallStations, selectedState, selectedDistrict]);

  const unacknowledgedCount = useMemo(
    () =>
      authUser
        ? unreadCount
        : alerts.filter((a) => !a.isDemo && a.lifecycleStatus !== 'cancelled' && !a.acknowledged).length,
    [authUser, unreadCount, alerts]
  );
  const unverifiedReportsCount = useMemo(
    () => communityReports.filter((r) => r.status === 'Unverified').length,
    [communityReports]
  );

  const lastWeatherSource = useMemo(
    () => dataSources.find((d) => d.sourceId === 'open_meteo_realtime') ?? null,
    [dataSources]
  );
  const lastWeatherObserved = lastWeatherSource?.lastObservationDate ?? null;
  const lastWeatherSyncAt = lastWeatherSource?.lastSuccessAt ?? null;

  const refreshNotifications = async (allowBrowserNotify = true) => {
    if (!authUser) return;
    try {
      const inbox = await fetchUserNotificationsApi();
      applyNotificationsState(
        inbox.notifications,
        inbox.unreadCount,
        allowBrowserNotify,
        browserConsentGranted
      );
      if (inbox.channels) setChannelStatus(inbox.channels);
    } catch {
      // non-fatal
    }
  };

  const handleMarkNotificationRead = async (id: number) => {
    if (!authUser) return;
    await markNotificationReadApi(id);
    const nowIso = new Date().toISOString();
    setNotifications((prev) =>
      prev.map((n) => (n.id === id && !n.isRead ? { ...n, isRead: true, readAt: n.readAt ?? nowIso } : n))
    );
    setUnreadCount((prev) => Math.max(0, prev - 1));
  };

  const handleMarkAllRead = async () => {
    if (!authUser) return;
    await markAllNotificationsReadApi();
    const nowIso = new Date().toISOString();
    setNotifications((prev) =>
      prev.map((n) => (n.isRead ? n : { ...n, isRead: true, readAt: n.readAt ?? nowIso }))
    );
    setUnreadCount(0);
  };

  const handleAcknowledgeAlert = async (id: string) => {
    if (!authUser) {
      navigate('login');
      return;
    }
    try {
      const res = await acknowledgeAlertApi(id);
      setAlerts((prev) =>
        prev.map((a) =>
          a.id === id
            ? {
                ...a,
                acknowledged: true,
                acknowledgedBy: authUser.email,
                acknowledgedAt: res.acknowledgedAt,
              }
            : a
        )
      );
      await refreshNotifications(false);
      await refreshAdminLog();
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Unable to acknowledge advisory.');
    }
  };

  const handleCreateAlert = async (payload: {
    title: string;
    state: string;
    district: string;
    location: string;
    riskLevel: RiskLevel;
    description: string;
    recommendations: string[];
    classification?: AlertClassification;
    officialAgency?: string;
    dataSource?: string;
    observedAt?: string;
    reason?: string;
    isDemo?: boolean;
    notificationChannels: { email: boolean; sms: boolean; browser: boolean };
  }) => {
    await createAlertApi(payload);
    const dash = await fetchDashboard();
    setAlerts(dash.alerts);
    setDemoAlerts(dash.demoAlerts ?? []);
    await refreshNotifications(!payload.isDemo);
    await refreshAdminLog();
  };

  const handleUpdateAlert = async (
    id: string,
    payload: { title?: string; riskLevel?: RiskLevel; description?: string; reason?: string }
  ) => {
    await updateAlertApi(id, payload);
    const dash = await fetchDashboard();
    setAlerts(dash.alerts);
    setDemoAlerts(dash.demoAlerts ?? []);
    await refreshNotifications(false);
    await refreshAdminLog();
  };

  const handleCancelAlert = async (id: string, reason: string) => {
    await cancelAlertApi(id, reason);
    const dash = await fetchDashboard();
    setAlerts(dash.alerts);
    setDemoAlerts(dash.demoAlerts ?? []);
    await refreshNotifications(false);
    await refreshAdminLog();
  };

  const handleEvaluateRules = async () => {
    const res = await evaluateAlertRulesApi();
    const dash = await fetchDashboard();
    setAlerts(dash.alerts);
    setDemoAlerts(dash.demoAlerts ?? []);
    await refreshNotifications(res.alertsCreated > 0);
    await refreshAdminLog();
    return res;
  };

  const handleAddReport = async (payload: {
    title: string;
    category: CommunityReport['category'];
    description: string;
    state: string;
    district: string;
    location: string;
    lat: number;
    lng: number;
    imageDataUrl?: string;
    contactInfo?: string;
  }) => {
    await submitCommunityReportApi(payload);
    const [dash, mine] = await Promise.all([
      fetchDashboard(),
      fetchMyCommunityReportsApi().catch(() => []),
    ]);
    setCommunityReports(dash.communityReports);
    setMyReports(mine);
    await refreshAdminLog();
  };

  const handleReviewReport = async (id: string, status: 'Verified' | 'Rejected', note: string) => {
    await reviewCommunityReportApi(id, status, note);
    const dash = await fetchDashboard();
    setCommunityReports(dash.communityReports);
    setAlerts(dash.alerts);
    setDemoAlerts(dash.demoAlerts ?? []);
    await refreshNotifications(status === 'Verified');
    await refreshAdminLog();
  };

  const handleSavePrediction = async (entry: PredictionHistoryEntry) => {
    try {
      const saved = await savePredictionApi({
        locationName: entry.locationName,
        state: entry.state,
        district: entry.district,
        susceptibilityScore: entry.susceptibilityScore,
        shortTermScore: entry.shortTermScore,
        riskLevel: entry.riskLevel,
        rainfall24hMm: entry.rainfall24hMm,
        rainfall72hMm: entry.rainfall72hMm,
        slopeDeg: entry.slopeDeg,
        completenessPct: entry.completenessPct,
      });
      setPredictionHistory((prev) => [{ ...entry, id: saved.id, createdAt: saved.createdAt }, ...prev.slice(0, 29)]);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Unable to save prediction run.');
    }
  };

  const handleAddHistoricalEvent = async (ev: {
    location: string;
    state: string;
    district: string;
    lat: number;
    lng: number;
    year: number;
    landslideType: HistoricalLandslideEvent['landslideType'];
    notes?: string;
  }) => {
    await createHistoricalLandslideApi(ev);
    const slides = await fetchLandslides({ limit: 350 });
    setHistoricalEvents(slides.events);
    setTotalHistoricalLandslides(slides.total);
    setStateCounts(slides.stateCounts);
    await refreshAdminLog();
  };

  const handleTriggerSync = async (sourceKey: string) => {
    await triggerSyncApi(sourceKey);
    await loadAllData();
    await refreshAdminLog();
  };

  const openPredictionFor = (loc: MonitoredLocation) => {
    setPreselectedLoc(loc);
    navigate('prediction');
  };

  const isFullScreenAuth =
    activePage === 'login' ||
    activePage === 'signup' ||
    activePage === 'admin-login' ||
    (activePage === 'admin' && role !== 'admin');

  if (isFullScreenAuth) {
    if (activePage === 'login' || activePage === 'signup') {
      return (
        <AuthPage
          mode={activePage}
          onSwitchMode={(m) => navigate(m)}
          onAuthenticated={(user) => handleLocalAuthenticated(user, 'dashboard')}
          onGoogleAuthenticated={handleGoogleAuthenticated}
          onContinueAsGuest={handleContinueAsGuest}
          onNavigate={navigate}
        />
      );
    }

    return (
      <AdminLoginPage
        role={role}
        authUser={authUser}
        onAdminAuthenticated={(user) => handleLocalAuthenticated(user, 'admin')}
        onContinueAsGuest={handleContinueAsGuest}
        onNavigate={navigate}
      />
    );
  }

  return (
    <div className="min-h-screen flex bg-[#F5F2E9] text-[#1D2B24]">
      <Sidebar
        activePage={activePage}
        onNavigate={navigate}
        unacknowledgedCount={unacknowledgedCount}
        unverifiedReportsCount={unverifiedReportsCount}
        role={role}
        isOpenMobile={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <TopBar
          selectedState={selectedState}
          onStateChange={setSelectedState}
          selectedDistrict={selectedDistrict}
          onDistrictChange={setSelectedDistrict}
          availableDistricts={availableDistricts}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          role={role}
          onRoleToggle={handleOpenLogin}
          authUser={authUser}
          onSignIn={handleOpenLogin}
          onSignUp={handleOpenSignup}
          onSignOut={() => void handleSignOut()}
          alerts={alerts}
          notifications={notifications}
          unreadCount={unreadCount}
          onMarkNotificationRead={handleMarkNotificationRead}
          onMarkAllRead={handleMarkAllRead}
          onNavigate={navigate}
          onOpenMobileNav={() => setMobileNavOpen(true)}
        />

        <div className="bg-[#ECE8DD] border-b border-[#D9DED8] px-4 sm:px-6 py-1.5 text-[11.5px] text-[#4B5B52] flex flex-wrap items-center justify-between gap-2">
          <span>
            <strong className="text-[#183D32]">Live weather</strong> ·{' '}
            <strong className="text-[#183D32]">Historical landslide records</strong> ({totalHistoricalLandslides.toLocaleString()}) ·{' '}
            <span>Demo warnings kept separate</span>
          </span>
          <span className="font-mono text-[11px] text-[#235B3C]">
            {lastWeatherObserved
              ? `Weather updated: ${lastWeatherObserved}${lastWeatherSyncAt ? ` · Synced: ${new Date(lastWeatherSyncAt).toLocaleString()}` : ''}`
              : 'Live weather: Data unavailable'}
          </span>
        </div>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1440px] w-full mx-auto">
          {authNotice && (
            <div
              role="status"
              className="auth-fade-in mb-5 px-4 py-3 bg-[#EAF4EE] border border-[#3D9565]/30 rounded-lg text-xs text-[#1F5437] flex items-center justify-between gap-3"
            >
              <span>{authNotice}</span>
              <button
                type="button"
                onClick={() => setAuthNotice(null)}
                className="px-2 py-0.5 text-[11px] font-medium text-[#1F5437] hover:bg-[#3D9565]/10 rounded shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {apiError && (
            <div className="mb-5 p-3.5 bg-[#F9E7E7] border border-[#C94040]/35 rounded-lg text-xs text-[#8E2424] flex items-center justify-between gap-3">
              <span>{apiError}</span>
              <button
                type="button"
                onClick={() => void loadAllData()}
                className="px-2.5 py-1 bg-white border border-[#C94040]/30 rounded font-medium hover:bg-[#FAF8F2]"
              >
                Retry
              </button>
            </div>
          )}

          {loading && locations.length === 0 ? (
            <div className="py-16 text-center text-sm text-[#4B5B52]">
              Loading latest weather, past landslide records, and safety maps…
            </div>
          ) : (
            <>
              {activePage === 'dashboard' && (
                <OverviewDashboard
                  locations={filteredLocations}
                  historicalEvents={historicalEvents}
                  totalHistoricalLandslides={totalHistoricalLandslides}
                  rainfallStations={filteredStations}
                  rainfallTrendSeries={rainfallTrendSeries}
                  dataSources={dataSources}
                  exposedAssets={exposedAssets}
                  alerts={alerts}
                  communityReports={communityReports}
                  selectedState={selectedState}
                  onNavigate={navigate}
                  onAcknowledgeAlert={(id) => void handleAcknowledgeAlert(id)}
                  onSelectLocationForPrediction={openPredictionFor}
                />
              )}

              {activePage === 'prediction' && (
                <RiskPredictionPage
                  locations={locations}
                  preselectedLocation={preselectedLoc}
                  predictionHistory={predictionHistory}
                  onSavePrediction={(entry) => void handleSavePrediction(entry)}
                />
              )}

              {activePage === 'map' && (
                <LiveMapPage
                  locations={filteredLocations}
                  allLocations={locations}
                  historicalEvents={historicalEvents}
                  rainfallStations={filteredStations}
                  exposedAssets={exposedAssets}
                  communityReports={communityReports}
                  selectedState={selectedState}
                  selectedDistrict={selectedDistrict}
                  searchQuery={searchQuery}
                  onStateChange={(st) => {
                    setSelectedState(st);
                    setSelectedDistrict('ALL');
                  }}
                  onDistrictChange={setSelectedDistrict}
                  onSearchChange={setSearchQuery}
                  onInspectPrediction={openPredictionFor}
                  onOpenSatellite={() => navigate('satellite')}
                  onOpenResearch={() => navigate('research')}
                />
              )}

              {activePage === 'satellite' && (
                <SatelliteMonitoringPage
                  locations={locations}
                  historicalEvents={historicalEvents}
                  selectedState={selectedState}
                  role={role}
                  isAuthenticated={Boolean(authUser)}
                />
              )}

              {activePage === 'rainfall' && (
                <RainfallMonitoringPage
                  locations={filteredLocations.length > 0 ? filteredLocations : locations}
                  stations={filteredStations.length > 0 ? filteredStations : rainfallStations}
                  trendSeries={rainfallTrendSeries}
                  seasonalSeries={seasonalSeries}
                  lastObservedDate={lastWeatherObserved}
                />
              )}

              {activePage === 'history' && (
                <HistoricalDatabasePage
                  events={historicalEvents}
                  globalState={selectedState}
                  totalCount={totalHistoricalLandslides}
                  stateCounts={stateCounts}
                  role={role}
                  onImported={() => void loadAllData()}
                />
              )}

              {activePage === 'alerts' && (
                <AlertsWarningsPage
                  alerts={alerts}
                  demoAlerts={demoAlerts}
                  notifications={notifications}
                  unreadCount={unreadCount}
                  channelStatus={channelStatus}
                  role={role}
                  isAuthenticated={Boolean(authUser)}
                  onAcknowledge={handleAcknowledgeAlert}
                  onMarkNotificationRead={handleMarkNotificationRead}
                  onMarkAllRead={handleMarkAllRead}
                  onEvaluateRules={handleEvaluateRules}
                  onCreateAlert={handleCreateAlert}
                  onUpdateAlert={handleUpdateAlert}
                  onCancelAlert={handleCancelAlert}
                />
              )}

              {activePage === 'vulnerability' && (
                <VulnerabilityPage
                  locations={filteredLocations.length > 0 ? filteredLocations : locations}
                  exposedAssets={exposedAssets}
                  historicalEvents={historicalEvents}
                  rainfallStations={filteredStations}
                  communityReports={communityReports}
                  nrscDistricts={nrscDistricts}
                  selectedState={selectedState}
                />
              )}

              {activePage === 'community' && (
                <CommunityReportsPage
                  reports={communityReports}
                  myReports={myReports}
                  role={role}
                  isAuthenticated={Boolean(authUser)}
                  onNavigate={navigate}
                  onAddReport={handleAddReport}
                  onReviewReport={handleReviewReport}
                />
              )}

              {activePage === 'research' && (
                <ResearchAnalyticsPage
                  locations={locations}
                  stateCounts={stateCounts}
                  totalHistoricalLandslides={totalHistoricalLandslides}
                  seasonalSeries={seasonalSeries}
                  mlMetrics={mlMetrics}
                />
              )}

              {activePage === 'emergency' && (
                <EmergencyResourcesPage selectedState={selectedState} />
              )}

              {activePage === 'reports' && (
                <ReportsExportsPage
                  locations={filteredLocations.length > 0 ? filteredLocations : locations}
                  rainfallStations={filteredStations.length > 0 ? filteredStations : rainfallStations}
                  historicalEvents={historicalEvents}
                  exposedAssets={exposedAssets}
                  communityReports={communityReports}
                />
              )}

              {(activePage === 'settings' || (activePage === 'admin' && role === 'admin')) && (
                <SettingsAdminPage
                  role={role}
                  authUser={authUser}
                  onSignIn={handleOpenLogin}
                  onSignOut={() => void handleSignOut()}
                  onNavigate={navigate}
                  activityLog={activityLog}
                  adminUsers={adminUsers}
                  communityReports={communityReports}
                  dataSources={dataSources}
                  onTriggerSync={handleTriggerSync}
                  onChangeAdminPassword={async (payload) => {
                    await changeAdminPasswordApi(payload);
                  }}
                  onAddHistoricalEvent={handleAddHistoricalEvent}
                />
              )}
            </>
          )}
        </main>

        <footer className="border-t border-[#D9DED8] bg-[#FAF8F2] px-4 sm:px-6 lg:px-8 py-4 text-[11.5px] text-[#6C7B72] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <strong className="text-[#183D32] font-semibold">{t('brand.name')}</strong> · {t('brand.tagline')} {t('brand.footerSlogan')}
          </div>
          <div>Technical details &amp; data sources are available in Research &amp; Tech</div>
        </footer>
      </div>
    </div>
  );
}

export default function App() {
  const [language, setLanguageState] = useState<LanguageCode>(() => {
    const saved = StorageService.loadPrefs().language;
    return SUPPORTED_LANGUAGES.some((l) => l.code === saved) ? saved : 'en';
  });

  const setLanguage = (code: LanguageCode) => {
    setLanguageState(code);
    const current = StorageService.loadPrefs();
    StorageService.savePrefs({ ...current, language: code });
  };

  return (
    <I18nProvider language={language} setLanguage={setLanguage}>
      <AppShell />
    </I18nProvider>
  );
}
