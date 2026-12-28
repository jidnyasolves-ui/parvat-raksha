import { useEffect, useState, type FormEvent } from 'react';
import {
  BellRing,
  Check,
  CheckCheck,
  Database,
  Edit3,
  Plus,
  RefreshCw,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { RiskIndicator } from '../components/RiskIndicator';
import { NORTHEAST_STATES } from '../data/northeastData';
import { useI18n } from '../i18n';
import {
  fetchAlertDeliveriesApi,
  fetchAlertRulesHealthApi,
  type AlertDeliveryRecord,
  type AlertRulesHealthResponse,
  type ChannelStatusInfo,
  type UserNotificationItem,
} from '../lib/api';
import type { AlertClassification, AlertRecord, RiskLevel, UserRole } from '../types/parvatraksha';

interface AlertsWarningsPageProps {
  alerts: AlertRecord[];
  demoAlerts?: AlertRecord[];
  notifications?: UserNotificationItem[];
  unreadCount?: number;
  channelStatus?: ChannelStatusInfo | null;
  role: UserRole;
  isAuthenticated?: boolean;
  onAcknowledge: (id: string) => Promise<void>;
  onMarkNotificationRead?: (id: number) => Promise<void>;
  onMarkAllRead?: () => Promise<void>;
  onEvaluateRules?: () => Promise<{
    freshStations: number;
    unavailableStations: number;
    totalStations: number;
    rulesTriggered: number;
    alertsCreated: number;
    duplicatesSkipped: number;
  }>;
  onCreateAlert: (alert: {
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
  }) => Promise<void>;
  onUpdateAlert?: (
    id: string,
    payload: { title?: string; riskLevel?: RiskLevel; description?: string; reason?: string }
  ) => Promise<void>;
  onCancelAlert?: (id: string, reason: string) => Promise<void>;
}

function classificationText(cls?: AlertClassification): string {
  if (cls === 'official_agency') return 'Official Agency Warning';
  if (cls === 'admin_advisory') return 'Admin Advisory';
  if (cls === 'demo_scenario') return 'Demo Scenario · Not Live';
  return 'ParvatRaksha Model Assessment';
}

function classificationStyle(cls?: AlertClassification): string {
  if (cls === 'official_agency') return 'text-[#8E2424] font-semibold';
  if (cls === 'demo_scenario') return 'text-[#87664D] font-semibold';
  if (cls === 'admin_advisory') return 'text-[#183D32] font-semibold';
  return 'text-[#2C594B] font-semibold';
}

function lifecycleLabel(status?: string): string {
  if (status === 'cancelled') return 'Cancelled';
  if (status === 'updated') return 'Updated';
  return 'Active';
}

function deliveryStatusText(status: string): string {
  if (status === 'delivered') return 'Delivered';
  if (status === 'skipped_no_consent') return 'Skipped (no user consent)';
  if (status === 'skipped_provider_unconfigured') return 'Skipped (provider not configured)';
  return 'Failed';
}

type ActiveTab = 'live' | 'inbox' | 'rules' | 'demo';

export function AlertsWarningsPage({
  alerts,
  demoAlerts = [],
  notifications = [],
  unreadCount = 0,
  channelStatus = null,
  role,
  isAuthenticated = false,
  onAcknowledge,
  onMarkNotificationRead,
  onMarkAllRead,
  onEvaluateRules,
  onCreateAlert,
  onUpdateAlert,
  onCancelAlert,
}: AlertsWarningsPageProps) {
  const { dict, tRisk, tLookup, plain } = useI18n();
  const displayClassification = (cls?: AlertClassification): string => {
    if (cls === 'official_agency') return plain.alerts.officialLabel;
    if (cls === 'admin_advisory') return plain.alerts.adminLabel;
    if (cls === 'demo_scenario') return plain.alerts.demoLabel;
    return plain.alerts.modelLabel;
  };
  const [tab, setTab] = useState<ActiveTab>('live');
  const [riskFilter, setRiskFilter] = useState<RiskLevel | 'ALL'>('ALL');
  const [browserPermission, setBrowserPermission] = useState<string>(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );
  const [showComposer, setShowComposer] = useState(false);

  // Composer state
  const [title, setTitle] = useState('');
  const [state, setState] = useState('Sikkim');
  const [district, setDistrict] = useState('Mangan');
  const [location, setLocation] = useState('');
  const [riskLevel, setRiskLevel] = useState<RiskLevel>('high');
  const [classification, setClassification] = useState<AlertClassification>('admin_advisory');
  const [officialAgency, setOfficialAgency] = useState('');
  const [dataSource, setDataSource] = useState('');
  const [reason, setReason] = useState('');
  const [description, setDescription] = useState('');
  const [channelEmail, setChannelEmail] = useState(true);
  const [channelSms, setChannelSms] = useState(false);
  const [channelBrowser, setChannelBrowser] = useState(true);

  // Rules & health state
  const [rulesHealth, setRulesHealth] = useState<AlertRulesHealthResponse | null>(null);
  const [healthLoading, setHealthLoading] = useState(true);
  const [evaluating, setEvaluating] = useState(false);
  const [evalMessage, setEvalMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Admin inline lifecycle actions
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editRisk, setEditRisk] = useState<RiskLevel>('high');
  const [deliveryViewId, setDeliveryViewId] = useState<string | null>(null);
  const [deliveryLogs, setDeliveryLogs] = useState<AlertDeliveryRecord[]>([]);

  const loadRulesHealth = async () => {
    setHealthLoading(true);
    try {
      const res = await fetchAlertRulesHealthApi();
      setRulesHealth(res);
    } catch {
      // non-fatal
    } finally {
      setHealthLoading(false);
    }
  };

  useEffect(() => {
    void loadRulesHealth();
  }, []);

  const activeChannels = channelStatus ?? rulesHealth?.channelStatus ?? null;
  const displayList = (tab === 'demo' ? demoAlerts : alerts).filter(
    (a) => riskFilter === 'ALL' || a.riskLevel === riskFilter
  );

  const handleRequestBrowserNotif = async () => {
    if (typeof Notification === 'undefined') {
      setBrowserPermission('unsupported');
      return;
    }
    try {
      const perm = await Notification.requestPermission();
      setBrowserPermission(perm);
      if (perm === 'granted' && 'serviceWorker' in navigator) {
        await navigator.serviceWorker.register('/sw.js').catch(() => {});
      }
    } catch {
      setBrowserPermission('denied');
    }
  };

  const handleEvaluateNow = async () => {
    if (!onEvaluateRules) return;
    setActionError(null);
    setEvalMessage(null);
    setEvaluating(true);
    try {
      const res = await onEvaluateRules();
      setEvalMessage(
        `Evaluated ${res.freshStations}/${res.totalStations} fresh stations (${res.unavailableStations} unavailable). ` +
          `Rules triggered: ${res.rulesTriggered}. New alerts created: ${res.alertsCreated}. Duplicates skipped: ${res.duplicatesSkipped}.`
      );
      await loadRulesHealth();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Rule evaluation failed.');
    } finally {
      setEvaluating(false);
    }
  };

  const handleSubmitAlert = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !location.trim() || !description.trim()) return;
    setActionError(null);
    const isDemo = classification === 'demo_scenario';
    try {
      await onCreateAlert({
        title: title.trim(),
        state,
        district: district.trim() || state,
        location: location.trim(),
        riskLevel,
        description: description.trim(),
        recommendations: dict.prediction.precautions.high.slice(0, 2),
        classification,
        officialAgency: classification === 'official_agency' ? officialAgency.trim() || 'NDMA / SDMA / IMD' : undefined,
        dataSource: dataSource.trim() || undefined,
        reason: reason.trim() || undefined,
        isDemo,
        notificationChannels: isDemo
          ? { email: false, sms: false, browser: false }
          : { email: channelEmail, sms: channelSms, browser: channelBrowser },
      });
      setTitle('');
      setLocation('');
      setDescription('');
      setReason('');
      setOfficialAgency('');
      setDataSource('');
      setShowComposer(false);
      setTab(isDemo ? 'demo' : 'live');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to publish advisory.');
    }
  };

  const handleOpenDeliveries = async (alertId: string) => {
    if (deliveryViewId === alertId) {
      setDeliveryViewId(null);
      return;
    }
    try {
      const rows = await fetchAlertDeliveriesApi(alertId);
      setDeliveryLogs(rows);
      setDeliveryViewId(alertId);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to load delivery logs.');
    }
  };

  const handleSaveEdit = async (id: string) => {
    if (!onUpdateAlert) return;
    setActionError(null);
    try {
      await onUpdateAlert(id, { title: editTitle.trim(), description: editDesc.trim(), riskLevel: editRisk });
      setEditingId(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update alert.');
    }
  };

  const handleConfirmCancel = async (id: string) => {
    if (!onCancelAlert || cancelReason.trim().length < 3) {
      setActionError('Please enter a short reason before cancelling an alert.');
      return;
    }
    setActionError(null);
    try {
      await onCancelAlert(id, cancelReason.trim());
      setCancellingId(null);
      setCancelReason('');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to cancel alert.');
    }
  };

  const permissionLabel =
    dict.alerts.permissionStates[browserPermission as keyof typeof dict.alerts.permissionStates] ??
    browserPermission;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#183D32] tracking-tight">
            {plain.nav.alerts}
          </h1>
          <p className="text-sm text-[#4B5B52] mt-1 max-w-3xl">
            Every warning clearly explains where the risk is, what is happening, why the area is at risk, what you should do, and when it was last updated. Official agency warnings and computer-based risk estimates are kept separate from Demo Examples.
          </p>
        </div>
        {role === 'admin' && (
          <div className="flex flex-wrap items-center gap-2">
            {onEvaluateRules && (
              <button
                type="button"
                disabled={evaluating}
                onClick={() => void handleEvaluateNow()}
                className="px-3.5 py-2 text-xs font-medium bg-white border border-[#D9DED8] hover:bg-[#ECE8DD] text-[#183D32] rounded-md inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${evaluating ? 'animate-spin' : ''}`} />
                {evaluating ? 'Evaluating…' : 'Evaluate Rules Now'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowComposer((s) => !s)}
              className="px-4 py-2 text-xs font-medium bg-[#183D32] hover:bg-[#214F41] text-white rounded-md inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" /> Publish Advisory
            </button>
          </div>
        )}
      </div>

      {/* Mandatory Source Distinction Banner */}
      <div className="bg-[#FAF8F2] border border-[#D9DED8] rounded-lg p-4 flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 text-[#87664D] shrink-0 mt-0.5" aria-hidden="true" />
        <div className="text-xs text-[#4B5B52] leading-relaxed">
          <strong className="text-[#183D32] font-semibold">Official Warnings vs. Model Assessments:</strong>{' '}
          Alerts labelled <strong>ParvatRaksha Model Assessment</strong> are automated outputs from documented rainfall/terrain rules and are not government evacuation orders. Always confirm official warnings with NDMA, SDMA, IMD, or call <strong>112</strong>.
        </div>
      </div>

      {/* Live Monitoring Data Availability Strip */}
      {rulesHealth && (
        <div className="bg-white border border-[#D9DED8] rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-[#183D32]">
            <Database className="w-4 h-4 text-[#477A5C] shrink-0" />
            <span>
              <strong className="font-mono tabular-nums">{rulesHealth.freshStations}</strong> of{' '}
              <strong className="font-mono tabular-nums">{rulesHealth.stationHealth.length}</strong> NE monitoring stations have fresh weather observations (≤ 48h).
            </span>
          </div>
          <div className={rulesHealth.unavailableStations > 0 ? 'text-[#8E2424] font-medium' : 'text-[#235B3C] font-medium'}>
            {rulesHealth.unavailableStations > 0
              ? `${rulesHealth.unavailableStations} station(s): Monitoring data unavailable`
              : `${alerts.filter((a) => a.lifecycleStatus !== 'cancelled').length} active live alert(s) triggered`}
          </div>
        </div>
      )}

      {evalMessage && (
        <div role="status" className="p-3 bg-[#EAF4EE] border border-[#3D9565]/30 rounded-lg text-xs text-[#1F5437]">
          {evalMessage}
        </div>
      )}

      {actionError && (
        <div role="alert" className="p-3 bg-[#F9E7E7] border border-[#C94040]/35 rounded-lg text-xs text-[#8E2424]">
          {actionError}
        </div>
      )}

      {/* Admin Composer */}
      {role === 'admin' && showComposer && (
        <form onSubmit={handleSubmitAlert} className="bg-white border border-[#D9DED8] rounded-lg p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[#183D32]">Publish Advisory (Admin Only)</h2>
            <span className="text-[11px] text-[#6C7B72]">
              Demo Scenarios are quarantined and never delivered to real users.
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="md:col-span-2">
              <label className="block font-medium text-[#4B5B52] mb-1">Alert Classification</label>
              <select
                value={classification}
                onChange={(e) => setClassification(e.target.value as AlertClassification)}
                className="w-full h-9 px-2.5 bg-[#FAF8F2] border border-[#D9DED8] rounded-md"
              >
                <option value="admin_advisory">ParvatRaksha Admin Advisory (Live)</option>
                <option value="official_agency">Official Agency Warning (NDMA / SDMA / IMD — Live)</option>
                <option value="demo_scenario">Isolated Demo Scenario (Not Live — Never Sent to Users)</option>
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block font-medium text-[#4B5B52] mb-1">{dict.alerts.fieldTitle}</label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Heavy Rain Advisory — Mangan NH-10 Corridor"
                className="w-full h-9 px-3 bg-[#FAF8F2] border border-[#D9DED8] rounded-md"
              />
            </div>
            <div>
              <label className="block font-medium text-[#4B5B52] mb-1">{dict.common.state}</label>
              <select
                value={state}
                onChange={(e) => setState(e.target.value)}
                className="w-full h-9 px-2.5 bg-[#FAF8F2] border border-[#D9DED8] rounded-md"
              >
                {NORTHEAST_STATES.map((s) => (
                  <option key={s.code} value={s.name}>{tLookup('states', s.name)}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-[#4B5B52] mb-1">{dict.common.district}</label>
              <input
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="w-full h-9 px-3 bg-[#FAF8F2] border border-[#D9DED8] rounded-md"
              />
            </div>
            <div>
              <label className="block font-medium text-[#4B5B52] mb-1">{dict.alerts.fieldCorridor}</label>
              <input
                required
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Affected road, slope, or town"
                className="w-full h-9 px-3 bg-[#FAF8F2] border border-[#D9DED8] rounded-md"
              />
            </div>
            <div>
              <label className="block font-medium text-[#4B5B52] mb-1">{dict.alerts.fieldRiskLevel}</label>
              <select
                value={riskLevel}
                onChange={(e) => setRiskLevel(e.target.value as RiskLevel)}
                className="w-full h-9 px-2.5 bg-[#FAF8F2] border border-[#D9DED8] rounded-md"
              >
                <option value="low">{tRisk('low')}</option>
                <option value="moderate">{tRisk('moderate')}</option>
                <option value="high">{tRisk('high')}</option>
                <option value="very-high">{tRisk('very-high')}</option>
              </select>
            </div>
            {classification === 'official_agency' && (
              <div>
                <label className="block font-medium text-[#4B5B52] mb-1">Issuing Agency Name</label>
                <input
                  value={officialAgency}
                  onChange={(e) => setOfficialAgency(e.target.value)}
                  placeholder="e.g. Sikkim SDMA / IMD Gangtok"
                  className="w-full h-9 px-3 bg-[#FAF8F2] border border-[#D9DED8] rounded-md"
                />
              </div>
            )}
            <div>
              <label className="block font-medium text-[#4B5B52] mb-1">Data Source / Reference</label>
              <input
                value={dataSource}
                onChange={(e) => setDataSource(e.target.value)}
                placeholder="e.g. IMD Bulletin / Open-Meteo"
                className="w-full h-9 px-3 bg-[#FAF8F2] border border-[#D9DED8] rounded-md"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block font-medium text-[#4B5B52] mb-1">Reason for Alert</label>
              <input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Brief factual trigger or official bulletin reference"
                className="w-full h-9 px-3 bg-[#FAF8F2] border border-[#D9DED8] rounded-md"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block font-medium text-[#4B5B52] mb-1">{dict.alerts.fieldDesc}</label>
              <textarea
                required
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full p-3 bg-[#FAF8F2] border border-[#D9DED8] rounded-md"
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#D9DED8]/70">
            <div className="flex flex-wrap items-center gap-4 text-xs text-[#4B5B52]">
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  disabled={classification === 'demo_scenario'}
                  checked={classification !== 'demo_scenario' && channelEmail}
                  onChange={(e) => setChannelEmail(e.target.checked)}
                  className="accent-[#477A5C]"
                />{' '}
                Email (consented users)
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  disabled={classification === 'demo_scenario'}
                  checked={classification !== 'demo_scenario' && channelSms}
                  onChange={(e) => setChannelSms(e.target.checked)}
                  className="accent-[#477A5C]"
                />{' '}
                SMS (if configured)
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  disabled={classification === 'demo_scenario'}
                  checked={classification !== 'demo_scenario' && channelBrowser}
                  onChange={(e) => setChannelBrowser(e.target.checked)}
                  className="accent-[#477A5C]"
                />{' '}
                Browser Alerts (consented)
              </label>
            </div>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium bg-[#183D32] text-white rounded-md hover:bg-[#214F41]"
            >
              {classification === 'demo_scenario' ? 'Save Isolated Demo Alert' : 'Publish Live Advisory'}
            </button>
          </div>
        </form>
      )}

      {/* Primary Segmented Mode Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-[#E8ECE7] rounded-md w-fit">
        {(
          [
            ['live', `${plain.alerts.tabLive} (${alerts.length})`],
            ...(isAuthenticated ? [['inbox', `${plain.alerts.tabInbox} (${unreadCount})`] as [ActiveTab, string]] : []),
            ['rules', plain.alerts.tabRules],
            ['demo', `${plain.alerts.tabDemo} (${demoAlerts.length})`],
          ] as [ActiveTab, string][]
        ).map(([val, label]) => (
          <button
            key={val}
            type="button"
            onClick={() => setTab(val)}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
              tab === val ? 'bg-white text-[#183D32] shadow-sm' : 'text-[#4B5B52] hover:text-[#183D32]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Main Content + Right Delivery Readiness Rail */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8 space-y-4">
          {tab === 'demo' && (
            <div className="p-3.5 bg-[#FBF3E2] border border-[#87664D]/35 rounded-lg text-xs text-[#5E4229]">
              <strong>Isolated Demo Mode:</strong> These static prototype scenarios are kept strictly separate from live monitoring alerts and are never sent to real users by in-app inbox, email, push, or SMS.
            </div>
          )}

          {(tab === 'live' || tab === 'demo') && (
            <>
              <div className="flex flex-wrap items-center gap-1 p-1 bg-[#ECE8DD] rounded-md w-fit">
                {(
                  [
                    ['ALL', dict.risk.allCategories],
                    ['very-high', tRisk('very-high', true)],
                    ['high', tRisk('high', true)],
                    ['moderate', tRisk('moderate', true)],
                    ['low', tRisk('low', true)],
                  ] as [RiskLevel | 'ALL', string][]
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setRiskFilter(val)}
                    className={`px-2.5 py-1 text-[11.5px] font-medium rounded transition-colors whitespace-nowrap ${
                      riskFilter === val ? 'bg-white text-[#183D32] shadow-sm' : 'text-[#4B5B52] hover:text-[#183D32]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="space-y-4">
                {displayList.length === 0 ? (
                  <div className="bg-white border border-[#D9DED8] rounded-lg p-8 text-center space-y-2">
                    <div className="text-sm font-semibold text-[#183D32]">
                      {tab === 'live' ? 'No live alerts triggered' : 'No demo scenarios saved'}
                    </div>
                    <p className="text-xs text-[#6C7B72] max-w-md mx-auto leading-relaxed">
                      {tab === 'live'
                        ? rulesHealth && rulesHealth.unavailableStations > 0
                          ? `Monitoring data unavailable for ${rulesHealth.unavailableStations} station(s). No warnings are fabricated when feeds are outdated or disconnected.`
                          : 'All monitored stations with fresh observations across the eight Northeastern states are currently below documented rainfall and risk alert thresholds.'
                        : 'Administrators can add isolated prototype scenarios here for SIH demonstrations without notifying real users.'}
                    </p>
                  </div>
                ) : (
                  displayList.map((alert) => (
                    <article
                      key={alert.id}
                      className={`bg-white border rounded-lg p-5 space-y-3 ${
                        alert.lifecycleStatus === 'cancelled'
                          ? 'border-[#D9DED8] opacity-75'
                          : 'border-[#D9DED8]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <RiskIndicator level={alert.riskLevel} showIcon />
                          <span className={classificationStyle(alert.classification)}>
                            {displayClassification(alert.classification)}
                            {alert.officialAgency ? ` · ${alert.officialAgency}` : ''}
                          </span>
                          <span className="text-[#6C7B72]">· {lifecycleLabel(alert.lifecycleStatus)}</span>
                        </div>
                        <span className="font-mono text-[11px] text-[#6C7B72]">{alert.id}</span>
                      </div>

                      {editingId === alert.id ? (
                        <div className="space-y-2.5 text-xs pt-1">
                          <input
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            className="w-full h-9 px-3 bg-[#FAF8F2] border border-[#D9DED8] rounded-md"
                          />
                          <select
                            value={editRisk}
                            onChange={(e) => setEditRisk(e.target.value as RiskLevel)}
                            className="h-9 px-2.5 bg-[#FAF8F2] border border-[#D9DED8] rounded-md"
                          >
                            <option value="low">{tRisk('low')}</option>
                            <option value="moderate">{tRisk('moderate')}</option>
                            <option value="high">{tRisk('high')}</option>
                            <option value="very-high">{tRisk('very-high')}</option>
                          </select>
                          <textarea
                            rows={2}
                            value={editDesc}
                            onChange={(e) => setEditDesc(e.target.value)}
                            className="w-full p-2.5 bg-[#FAF8F2] border border-[#D9DED8] rounded-md"
                          />
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => void handleSaveEdit(alert.id)}
                              className="px-3 py-1.5 bg-[#183D32] text-white rounded-md font-medium"
                            >
                              Save Update
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="px-3 py-1.5 bg-white border border-[#D9DED8] rounded-md text-[#4B5B52]"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div>
                            <h3 className="text-base font-semibold text-[#183D32]">{alert.title}</h3>
                          </div>

                          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[13px] pt-1">
                            <div className="bg-[#FAF8F2] border border-[#D9DED8]/80 rounded-lg p-3">
                              <dt className="text-[11px] font-semibold text-[#477A5C] uppercase tracking-wide">
                                {plain.alerts.whereLabel}
                              </dt>
                              <dd className="text-[#183D32] font-medium mt-0.5">
                                {alert.location} · {alert.district}, {tLookup('states', alert.state)}
                              </dd>
                            </div>

                            <div className="bg-[#FAF8F2] border border-[#D9DED8]/80 rounded-lg p-3">
                              <dt className="text-[11px] font-semibold text-[#477A5C] uppercase tracking-wide">
                                {plain.alerts.updatedLabel}
                              </dt>
                              <dd className="text-[#1D2B24] mt-0.5">
                                <span className="font-medium">{alert.observedAt || alert.issuedAt}</span>
                                <span className="block text-[11px] text-[#6C7B72]">
                                  Source: {alert.dataSource || alert.sourceType}
                                  {alert.ruleId ? ` · Rule ${alert.ruleId}` : ''}
                                </span>
                              </dd>
                            </div>

                            <div className="bg-[#FAF8F2] border border-[#D9DED8]/80 rounded-lg p-3 sm:col-span-2">
                              <dt className="text-[11px] font-semibold text-[#477A5C] uppercase tracking-wide">
                                {plain.alerts.whatLabel}
                              </dt>
                              <dd className="text-[#1D2B24] mt-0.5 leading-relaxed">
                                {alert.description}
                              </dd>
                            </div>

                            {alert.reason && (
                              <div className="bg-[#FAF8F2] border border-[#D9DED8]/80 rounded-lg p-3 sm:col-span-2">
                                <dt className="text-[11px] font-semibold text-[#477A5C] uppercase tracking-wide">
                                  {plain.alerts.whyLabel}
                                </dt>
                                <dd className="text-[#1D2B24] mt-0.5 leading-relaxed">
                                  {alert.reason}
                                </dd>
                              </div>
                            )}

                            {alert.recommendations.length > 0 && (
                              <div className="bg-[#EAF4EE] border border-[#3D9565]/25 rounded-lg p-3 sm:col-span-2">
                                <dt className="text-[11px] font-semibold text-[#235B3C] uppercase tracking-wide">
                                  {plain.alerts.doLabel}
                                </dt>
                                <dd className="mt-1">
                                  <ul className="text-[13px] text-[#1D2B24] space-y-1 list-disc pl-5 leading-relaxed">
                                    {alert.recommendations.map((rec, idx) => (
                                      <li key={idx}>{rec}</li>
                                    ))}
                                  </ul>
                                </dd>
                              </div>
                            )}
                          </dl>
                        </>
                      )}

                      {alert.lifecycleStatus === 'cancelled' && alert.cancelledReason && (
                        <div className="text-xs text-[#8E2424] bg-[#F9E7E7]/60 border border-[#C94040]/25 rounded-md px-3 py-2">
                          <strong>Cancelled ({alert.cancelledAt}):</strong> {alert.cancelledReason}
                        </div>
                      )}

                      {cancellingId === alert.id && (
                        <div className="flex flex-wrap items-center gap-2 pt-2 text-xs">
                          <input
                            value={cancelReason}
                            onChange={(e) => setCancelReason(e.target.value)}
                            placeholder="Reason for cancelling this alert…"
                            className="flex-1 min-w-[200px] h-8 px-2.5 bg-[#FAF8F2] border border-[#D9DED8] rounded"
                          />
                          <button
                            type="button"
                            onClick={() => void handleConfirmCancel(alert.id)}
                            className="px-3 py-1.5 bg-[#C94040] text-white rounded font-medium"
                          >
                            Confirm Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => setCancellingId(null)}
                            className="px-2.5 py-1.5 bg-white border border-[#D9DED8] rounded text-[#4B5B52]"
                          >
                            Back
                          </button>
                        </div>
                      )}

                      <div className="pt-3 border-t border-[#D9DED8]/70 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-3 text-[#6C7B72]">
                          {role === 'admin' && !alert.isDemo && (
                            <button
                              type="button"
                              onClick={() => void handleOpenDeliveries(alert.id)}
                              className="text-[#477A5C] font-medium hover:underline"
                            >
                              {deliveryViewId === alert.id ? 'Hide Delivery Log' : 'View Delivery Log'}
                            </button>
                          )}
                          {role === 'admin' && onUpdateAlert && alert.lifecycleStatus !== 'cancelled' && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(alert.id);
                                setEditTitle(alert.title);
                                setEditDesc(alert.description);
                                setEditRisk(alert.riskLevel);
                              }}
                              className="inline-flex items-center gap-1 text-[#183D32] hover:underline"
                            >
                              <Edit3 className="w-3 h-3" /> Update
                            </button>
                          )}
                          {role === 'admin' && onCancelAlert && alert.lifecycleStatus !== 'cancelled' && (
                            <button
                              type="button"
                              onClick={() => setCancellingId(alert.id)}
                              className="inline-flex items-center gap-1 text-[#C94040] hover:underline"
                            >
                              <XCircle className="w-3 h-3" /> Cancel Alert
                            </button>
                          )}
                        </div>

                        {alert.acknowledged ? (
                          <span className="inline-flex items-center gap-1 text-[#235B3C] font-medium">
                            <Check className="w-3.5 h-3.5" /> {dict.common.acknowledged}
                          </span>
                        ) : isAuthenticated && !alert.isDemo && alert.lifecycleStatus !== 'cancelled' ? (
                          <button
                            type="button"
                            onClick={() => void onAcknowledge(alert.id)}
                            className="px-3 py-1.5 text-xs font-medium bg-[#477A5C] hover:bg-[#3A664C] text-white rounded-md transition-colors"
                          >
                            {dict.alerts.acknowledgeBtn}
                          </button>
                        ) : (
                          <span className="text-[11px] text-[#6C7B72]">
                            {alert.isDemo ? 'Demo record only' : 'Published advisory'}
                          </span>
                        )}
                      </div>

                      {deliveryViewId === alert.id && (
                        <div className="pt-2 border-t border-[#D9DED8]/70 space-y-1.5 text-[11px]">
                          <div className="font-semibold text-[#183D32]">Per-Channel Delivery Records</div>
                          {deliveryLogs.length === 0 ? (
                            <div className="text-[#6C7B72]">No delivery records logged yet (no matching opted-in users).</div>
                          ) : (
                            deliveryLogs.map((d) => (
                              <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-1 border-b border-[#D9DED8]/40">
                                <span>
                                  <strong className="uppercase font-mono text-[#183D32]">{d.channel}</strong> · {d.recipientHint || '—'} · {d.provider}
                                </span>
                                <span className={d.status === 'delivered' ? 'text-[#235B3C] font-medium' : 'text-[#87664D]'}>
                                  {deliveryStatusText(d.status)}
                                </span>
                              </div>
                            ))
                          )}
                        </div>
                      )}
                    </article>
                  ))
                )}
              </div>
            </>
          )}

          {/* Persistent User Inbox */}
          {tab === 'inbox' && isAuthenticated && (
            <div className="bg-white border border-[#D9DED8] rounded-lg overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#D9DED8] flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-[#183D32]">
                  My Persistent Notifications ({unreadCount} unread)
                </span>
                {unreadCount > 0 && onMarkAllRead && (
                  <button
                    type="button"
                    onClick={() => void onMarkAllRead()}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#477A5C] hover:text-[#183D32]"
                  >
                    <CheckCheck className="w-3.5 h-3.5" /> Mark all read
                  </button>
                )}
              </div>
              {notifications.length === 0 ? (
                <div className="p-8 text-center text-xs text-[#6C7B72]">
                  Your personal inbox is empty. You will receive live notifications here whenever a verified alert rule matches your preferred state and risk threshold. Demo alerts are never delivered to your inbox.
                </div>
              ) : (
                <div className="divide-y divide-[#D9DED8]/70">
                  {notifications.map((n) => (
                    <div
                      key={n.id}
                      className={`p-4 flex flex-wrap items-start justify-between gap-3 ${
                        n.isRead ? 'bg-white' : 'bg-[#FAF8F2]'
                      }`}
                    >
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <RiskIndicator level={n.riskLevel} compact />
                          <span className="font-semibold text-[#183D32]">{n.title}</span>
                          {!n.isRead && (
                            <span className="text-[10.5px] font-semibold text-[#235B3C]">Unread</span>
                          )}
                        </div>
                        <div className="text-[11.5px] text-[#4B5B52]">
                          {n.location}, {n.state} · Observed: {n.observedAt || n.issuedAt} · Source: {n.dataSource || n.classification}
                        </div>
                        {n.reason && <div className="text-[11.5px] text-[#6C7B72]">{n.reason}</div>}
                      </div>
                      {!n.isRead && onMarkNotificationRead && (
                        <button
                          type="button"
                          onClick={() => void onMarkNotificationRead(n.id)}
                          className="px-2.5 py-1 text-[11px] font-medium bg-white border border-[#D9DED8] rounded hover:bg-[#ECE8DD] text-[#183D32] shrink-0"
                        >
                          Mark read
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Documented Alert Rules & Station Data Health */}
          {tab === 'rules' && (
            <div className="space-y-5">
              {healthLoading ? (
                <div className="bg-white border border-[#D9DED8] rounded-lg p-6 text-center text-xs text-[#6C7B72]">
                  Inspecting alert rules and monitoring data freshness…
                </div>
              ) : rulesHealth ? (
                <>
                  <div className="bg-white border border-[#D9DED8] rounded-lg overflow-hidden">
                    <div className="px-5 py-3.5 border-b border-[#D9DED8] text-sm font-semibold text-[#183D32]">
                      Documented Alert Rules ({rulesHealth.rules.length})
                    </div>
                    <div className="divide-y divide-[#D9DED8]/70 text-xs">
                      {rulesHealth.rules.map((r) => (
                        <div key={r.id} className="px-5 py-3 space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-[#183D32]">
                              <span className="font-mono text-[#477A5C] mr-2">{r.id}</span>
                              {r.name}
                            </span>
                            <RiskIndicator level={r.riskLevel} compact />
                          </div>
                          <div className="text-[#1D2B24]"><strong>Trigger:</strong> {r.condition}</div>
                          <div className="text-[#6C7B72]">Source: {r.dataSource} · {r.rationale}</div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="bg-white border border-[#D9DED8] rounded-lg overflow-hidden">
                    <div className="px-5 py-3.5 border-b border-[#D9DED8] text-sm font-semibold text-[#183D32]">
                      Station Observation Freshness (All 8 NE States)
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-[11.5px]">
                        <thead>
                          <tr className="bg-[#FAF8F2] border-b border-[#D9DED8] text-[#4B5B52]">
                            <th className="py-2 px-4 font-medium">Station</th>
                            <th className="py-2 px-3 font-medium">State</th>
                            <th className="py-2 px-3 font-medium text-right">1d / 3d / 7d (mm)</th>
                            <th className="py-2 px-3 font-medium">Observed</th>
                            <th className="py-2 px-4 font-medium">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#D9DED8]/60">
                          {rulesHealth.stationHealth.map((st) => (
                            <tr key={st.locationId}>
                              <td className="py-2.5 px-4 font-medium text-[#183D32]">{st.name}</td>
                              <td className="py-2.5 px-3 text-[#4B5B52]">{st.state}</td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#1D2B24]">
                                {st.rainfall1dMm !== null
                                  ? `${st.rainfall1dMm.toFixed(1)} / ${st.rainfall3dMm?.toFixed(1)} / ${st.rainfall7dMm?.toFixed(1)}`
                                  : '—'}
                              </td>
                              <td className="py-2.5 px-3 font-mono text-[#4B5B52]">
                                {st.observedAt || '—'}
                              </td>
                              <td className={`py-2.5 px-4 font-medium ${st.status === 'fresh' ? 'text-[#235B3C]' : 'text-[#8E2424]'}`}>
                                {st.status === 'fresh' ? 'Fresh' : 'Monitoring data unavailable'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              ) : null}
            </div>
          )}
        </div>

        {/* Right Rail: Honest Delivery Channel Status */}
        <div className="lg:col-span-4 bg-white border border-[#D9DED8] rounded-lg p-5 space-y-4">
          <div className="flex items-center gap-2 text-[#183D32]">
            <BellRing className="w-4 h-4 text-[#477A5C]" />
            <h2 className="text-sm font-semibold">Delivery Channels &amp; Consent</h2>
          </div>

          <div className="space-y-3.5 text-xs">
            <div className="pb-3 border-b border-[#D9DED8]/70">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[#1D2B24]">In-App Persistent Inbox</span>
                <span className="text-[#235B3C] font-semibold">Live</span>
              </div>
              <div className="text-[#6C7B72] mt-0.5">
                Saved to your account with unread counts and duplicate prevention.
              </div>
            </div>

            <div className="pb-3 border-b border-[#D9DED8]/70">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[#1D2B24]">Browser Notifications</span>
                <span className={browserPermission === 'granted' ? 'text-[#235B3C] font-semibold' : 'text-[#87664D] font-medium'}>
                  {activeChannels?.browserPush.configured ? 'VAPID Ready' : 'Foreground Only'}
                </span>
              </div>
              <div className="text-[#6C7B72] mt-0.5">
                Permission: <strong className="text-[#183D32]">{permissionLabel}</strong>. Closed-tab Web Push requires <code className="font-mono">VAPID_*</code> secrets.
              </div>
              <button
                type="button"
                onClick={() => void handleRequestBrowserNotif()}
                className="mt-2 px-3 py-1.5 bg-[#FAF8F2] border border-[#D9DED8] rounded text-[#183D32] font-medium hover:bg-[#ECE8DD]"
              >
                {browserPermission === 'granted' ? 'Re-check Permission' : 'Grant Browser Consent'}
              </button>
            </div>

            <div className="pb-3 border-b border-[#D9DED8]/70">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[#1D2B24]">Email Alerts</span>
                <span className={activeChannels?.email.configured ? 'text-[#235B3C] font-semibold' : 'text-[#87664D] font-medium'}>
                  {activeChannels?.email.configured ? 'Configured' : 'Needs Credentials'}
                </span>
              </div>
              <div className="text-[#6C7B72] mt-0.5">
                Provider: {activeChannels?.email.provider ?? 'Checking…'}. Sent only after explicit user opt-in in Settings.
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[#1D2B24]">SMS Alerts</span>
                <span className={activeChannels?.sms.configured ? 'text-[#235B3C] font-semibold' : 'text-[#87664D] font-medium'}>
                  {activeChannels?.sms.configured ? 'Configured' : 'Not Configured'}
                </span>
              </div>
              <div className="text-[#6C7B72] mt-0.5">
                Provider: {activeChannels?.sms.provider ?? 'Checking…'}. Disabled unless Twilio secrets and explicit phone opt-in are present.
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
