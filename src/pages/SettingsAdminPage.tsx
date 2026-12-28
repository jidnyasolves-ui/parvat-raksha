import { useEffect, useState, type FormEvent } from 'react';
import { Bell, Database, KeyRound, LogIn, RefreshCw, Shield, UserCheck, Users } from 'lucide-react';
import { NORTHEAST_STATES } from '../data/northeastData';
import { SUPPORTED_LANGUAGES, useI18n } from '../i18n';
import {
  fetchUserPreferencesApi,
  updateUserPreferencesApi,
  type AdminUserRow,
  type AuthUserProfile,
  type DataSyncLogEntry,
  type NotificationPreferences,
} from '../lib/api';
import type {
  ActivityLogEntry,
  CommunityReport,
  HistoricalLandslideEvent,
  LanguageCode,
  PageId,
  UserRole,
} from '../types/parvatraksha';

interface SettingsAdminPageProps {
  role: UserRole;
  authUser: AuthUserProfile | null;
  onSignIn: () => void;
  onSignOut: () => void;
  onNavigate?: (page: PageId) => void;
  activityLog: ActivityLogEntry[];
  adminUsers?: AdminUserRow[];
  communityReports: CommunityReport[];
  dataSources: DataSyncLogEntry[];
  onTriggerSync: (sourceId: string) => Promise<void>;
  onChangeAdminPassword?: (payload: {
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
  }) => Promise<void>;
  onAddHistoricalEvent: (ev: {
    location: string;
    state: string;
    district: string;
    lat: number;
    lng: number;
    year: number;
    landslideType: HistoricalLandslideEvent['landslideType'];
    notes?: string;
  }) => Promise<void>;
}

const LANDSLIDE_TYPES: HistoricalLandslideEvent['landslideType'][] = [
  'Slide',
  'Debris Flow',
  'Rockfall',
  'Slump',
  'Complex',
];

const SYNCABLE_SOURCES: Record<string, string> = {
  open_meteo_realtime: 'rainfall',
  nasa_power: 'nasa-power',
  copernicus_srtm_dem: 'terrain',
  gsi_inventory: 'gsi',
  nrsc_atlas: 'nrsc',
  datameet_census_districts: 'districts',
  gsi_geology_profiles: 'geology',
  osm_infrastructure: 'infrastructure',
  copernicus_sentinel2: 'satellite',
  ml_pipeline: 'ml',
};

function statusStyle(status: string): string {
  if (status === 'success') return 'text-[#235B3C] font-semibold';
  if (status === 'partial') return 'text-[#7A5E08] font-semibold';
  if (status === 'error') return 'text-[#C94040] font-semibold';
  return 'text-[#87664D] font-medium';
}

function statusLabel(status: string): string {
  if (status === 'success') return 'Connected · Live';
  if (status === 'partial') return 'Partial';
  if (status === 'error') return 'Error';
  if (status === 'credentials_required') return 'Credentials Required';
  if (status === 'portal_only') return 'Portal / Download Only';
  return status;
}

export function SettingsAdminPage({
  role,
  authUser,
  onSignIn,
  onSignOut,
  onNavigate,
  activityLog,
  adminUsers = [],
  communityReports,
  dataSources,
  onTriggerSync,
  onChangeAdminPassword,
  onAddHistoricalEvent,
}: SettingsAdminPageProps) {
  const { language, setLanguage, dict, tLookup } = useI18n();
  const [evLocation, setEvLocation] = useState('');
  const [evState, setEvState] = useState('Sikkim');
  const [evDistrict, setEvDistrict] = useState('Mangan');
  const [evLat, setEvLat] = useState('27.42');
  const [evLng, setEvLng] = useState('88.54');
  const [evYear, setEvYear] = useState('2025');
  const [evType, setEvType] = useState<HistoricalLandslideEvent['landslideType']>('Slide');
  const [evNotes, setEvNotes] = useState('');
  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [addedMsg, setAddedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [syncingKey, setSyncingKey] = useState<string | null>(null);

  // Per-user persisted notification preferences & explicit consent timestamps
  const [prefs, setPrefs] = useState<NotificationPreferences>({
    emailAlerts: false,
    smsAlerts: false,
    browserAlerts: false,
    preferredState: 'ALL',
    minRiskLevel: 'high',
  });
  const [phoneE164, setPhoneE164] = useState('');
  const [consents, setConsents] = useState<{
    emailGrantedAt: string | null;
    browserGrantedAt: string | null;
    smsGrantedAt: string | null;
  }>({ emailGrantedAt: null, browserGrantedAt: null, smsGrantedAt: null });
  const [deliveryStatus, setDeliveryStatus] = useState<{
    emailProviderConfigured: boolean;
    smsProviderConfigured: boolean;
    webPushConfigured?: boolean;
  }>({ emailProviderConfigured: false, smsProviderConfigured: false, webPushConfigured: false });
  const [prefsLoading, setPrefsLoading] = useState(false);
  const [prefsSaving, setPrefsSaving] = useState(false);
  const [prefsSavedMsg, setPrefsSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!authUser) {
      setPrefsSavedMsg(null);
      return;
    }
    let active = true;
    setPrefsLoading(true);
    fetchUserPreferencesApi()
      .then((res) => {
        if (!active) return;
        setPrefs(res.preferences);
        setPhoneE164(res.phoneE164 ?? '');
        setConsents(res.consents);
        setDeliveryStatus(res.deliveryStatus);
      })
      .catch(() => {
        // non-fatal
      })
      .finally(() => {
        if (active) setPrefsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [authUser]);

  const handleSavePrefs = async (e: FormEvent) => {
    e.preventDefault();
    setPrefsSavedMsg(null);
    setErrorMsg(null);
    setPrefsSaving(true);
    try {
      const res = await updateUserPreferencesApi({ ...prefs, phoneE164: phoneE164.trim() });
      setPrefs(res.preferences);
      setPhoneE164(res.phoneE164);
      setConsents(res.consents);
      setPrefsSavedMsg('Notification preferences and consent settings saved.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save notification preferences.');
    } finally {
      setPrefsSaving(false);
    }
  };

  const handleAddEvent = async (e: FormEvent) => {
    e.preventDefault();
    if (!evLocation.trim()) return;
    setErrorMsg(null);
    setAddedMsg(null);
    try {
      await onAddHistoricalEvent({
        location: evLocation.trim(),
        state: evState,
        district: evDistrict.trim() || evState,
        lat: Number(evLat) || 27.42,
        lng: Number(evLng) || 88.54,
        year: Number(evYear) || 2025,
        landslideType: evType,
        notes: evNotes.trim() || undefined,
      });
      setEvLocation('');
      setEvNotes('');
      setAddedMsg('Record saved to PostgreSQL / PostGIS.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save event.');
    }
  };

  const handleSync = async (key: string) => {
    setErrorMsg(null);
    setAddedMsg(null);
    setSyncingKey(key);
    try {
      await onTriggerSync(key);
      setAddedMsg(`Successfully refreshed source: ${key}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Data sync failed.');
    } finally {
      setSyncingKey(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#183D32] tracking-tight">
            {dict.settings.title}
          </h1>
          <p className="text-sm text-[#4B5B52] mt-1 max-w-3xl">
            Manage authenticated access, language preferences, and inspect transparent retrieval status for every real-world dataset connected to ParvatRaksha.
          </p>
        </div>
        {role === 'admin' && (
          <button
            type="button"
            disabled={syncingKey !== null}
            onClick={() => handleSync('ml')}
            className="px-3.5 py-2 text-xs font-medium bg-[#183D32] hover:bg-[#214F41] text-white rounded-md inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncingKey === 'ml' ? 'animate-spin' : ''}`} />
            Retrain ML Models
          </button>
        )}
      </div>

      {addedMsg && (
        <div className="p-3 bg-[#E6F2EB] border border-[#3D9565]/30 rounded-md text-xs text-[#235B3C]">
          {addedMsg}
        </div>
      )}
      {errorMsg && (
        <div className="p-3 bg-[#F9E7E7] border border-[#C94040]/30 rounded-md text-xs text-[#8E2424]">
          {errorMsg}
        </div>
      )}

      {/* Auth & Preferences */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-[#D9DED8] rounded-lg p-5 space-y-4">
          <div className="flex items-center gap-2 text-[#183D32]">
            <Shield className="w-4 h-4 text-[#477A5C]" />
            <h2 className="text-base font-semibold">Account & Access Control</h2>
          </div>
          <p className="text-xs text-[#4B5B52] leading-relaxed">
            Visitors can browse maps, datasets, and published warnings without signing in. Regular user accounts can submit community reports and track review status. Only the single password-authenticated administrator can verify reports, manage datasets, and publish alerts.
          </p>
          {authUser ? (
            <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-[#FAF8F2] border border-[#D9DED8] rounded-md text-xs">
              <div>
                <div className="font-semibold text-[#183D32] inline-flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5 text-[#3D9565]" />
                  {authUser.name || authUser.email}
                </div>
                <div className="text-[#6C7B72] mt-0.5">
                  {authUser.email} · Server role: <strong className="text-[#183D32] uppercase">{authUser.role}</strong>
                </div>
              </div>
              <button
                type="button"
                onClick={onSignOut}
                className="px-3 py-1.5 bg-white border border-[#D9DED8] rounded-md text-[#4B5B52] hover:bg-[#ECE8DD]"
              >
                Sign Out
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={onSignIn}
                className="px-4 py-2 text-xs font-medium bg-[#477A5C] hover:bg-[#3A664C] text-white rounded-md inline-flex items-center gap-2"
              >
                <LogIn className="w-3.5 h-3.5" /> User Login / Sign Up
              </button>
              <button
                type="button"
                onClick={() => onNavigate?.('admin-login')}
                className="px-4 py-2 text-xs font-medium bg-[#183D32] hover:bg-[#214F41] text-white rounded-md inline-flex items-center gap-2"
              >
                <Shield className="w-3.5 h-3.5" /> Administrator Login
              </button>
            </div>
          )}
          {role === 'admin' && (
            <div className="text-[11px] text-[#6C7B72]">
              {dict.settings.pendingReportsLabel}{' '}
              <strong className="font-mono text-[#183D32]">
                {communityReports.filter((r) => r.status === 'Unverified').length}
              </strong>
            </div>
          )}
        </div>

        <div className="bg-white border border-[#D9DED8] rounded-lg p-5 space-y-3">
          <h2 className="text-base font-semibold text-[#183D32]">
            {dict.settings.langTitle} ({SUPPORTED_LANGUAGES.length})
          </h2>
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value as LanguageCode)}
            aria-label={dict.topbar.selectLanguage}
            className="w-full h-9 px-3 text-xs bg-[#FAF8F2] border border-[#D9DED8] rounded-md"
          >
            {SUPPORTED_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.nativeName} ({l.name}) — {dict.settings.reviewStatusLabels[l.reviewKey]}
              </option>
            ))}
          </select>
          <p className="text-[11.5px] text-[#4B5B52] leading-relaxed">
            {dict.settings.langDesc}
          </p>
        </div>
      </div>

      {/* Per-User Notification Preferences */}
      <div className="bg-white border border-[#D9DED8] rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[#183D32]">
            <Bell className="w-4 h-4 text-[#477A5C]" />
            <h2 className="text-base font-semibold">Notification Preferences</h2>
          </div>
          {!authUser && (
            <button
              type="button"
              onClick={onSignIn}
              className="px-3 py-1.5 text-xs font-medium bg-[#477A5C] hover:bg-[#3A664C] text-white rounded-md"
            >
              Sign In to Manage Preferences
            </button>
          )}
        </div>

        {!authUser ? (
          <p className="text-xs text-[#4B5B52] leading-relaxed">
            Sign in with a registered account to customize your preferred Northeast India monitoring state, advisory risk threshold, and alert channels.
          </p>
        ) : prefsLoading ? (
          <div className="text-xs text-[#6C7B72] py-2">Loading saved notification preferences…</div>
        ) : (
          <form onSubmit={handleSavePrefs} className="space-y-4 text-xs">
            {prefsSavedMsg && (
              <div className="p-2.5 bg-[#EAF4EE] border border-[#3D9565]/30 rounded-md text-[#1F5437]">
                {prefsSavedMsg}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="pref-state" className="block font-medium text-[#4B5B52] mb-1">
                  Preferred Monitoring State
                </label>
                <select
                  id="pref-state"
                  value={prefs.preferredState}
                  onChange={(e) => setPrefs((p) => ({ ...p, preferredState: e.target.value }))}
                  className="w-full h-9 px-3 bg-[#FAF8F2] border border-[#D9DED8] rounded-md text-[#1D2B24]"
                >
                  <option value="ALL">All 8 Northeast India States</option>
                  {NORTHEAST_STATES.map((st) => (
                    <option key={st.code} value={st.name}>
                      {tLookup('states', st.name)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="pref-risk" className="block font-medium text-[#4B5B52] mb-1">
                  Minimum Advisory Risk Level
                </label>
                <select
                  id="pref-risk"
                  value={prefs.minRiskLevel}
                  onChange={(e) =>
                    setPrefs((p) => ({
                      ...p,
                      minRiskLevel: e.target.value as NotificationPreferences['minRiskLevel'],
                    }))
                  }
                  className="w-full h-9 px-3 bg-[#FAF8F2] border border-[#D9DED8] rounded-md text-[#1D2B24]"
                >
                  <option value="low">Low &amp; above (all advisories)</option>
                  <option value="moderate">Moderate &amp; above</option>
                  <option value="high">High &amp; Very High only</option>
                  <option value="very-high">Very High warnings only</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              <label className="flex items-start gap-2.5 p-3 bg-[#FAF8F2] border border-[#D9DED8] rounded-md cursor-pointer">
                <input
                  type="checkbox"
                  checked={prefs.browserAlerts}
                  onChange={(e) => setPrefs((p) => ({ ...p, browserAlerts: e.target.checked }))}
                  className="mt-0.5 accent-[#183D32]"
                />
                <span>
                  <span className="block font-medium text-[#183D32]">I consent to Browser Alerts</span>
                  <span className="text-[11px] text-[#6C7B72]">
                    {deliveryStatus.webPushConfigured
                      ? 'VAPID keys present'
                      : 'Foreground alerts only (no VAPID)'}
                    {consents.browserGrantedAt ? ` · Consented` : ''}
                  </span>
                </span>
              </label>

              <label className="flex items-start gap-2.5 p-3 bg-[#FAF8F2] border border-[#D9DED8] rounded-md cursor-pointer">
                <input
                  type="checkbox"
                  checked={prefs.emailAlerts}
                  onChange={(e) => setPrefs((p) => ({ ...p, emailAlerts: e.target.checked }))}
                  className="mt-0.5 accent-[#183D32]"
                />
                <span>
                  <span className="block font-medium text-[#183D32]">I consent to Email Alerts</span>
                  <span className="text-[11px] text-[#6C7B72]">
                    {deliveryStatus.emailProviderConfigured
                      ? 'Email API connected'
                      : 'Needs Resend/SendGrid setup'}
                    {consents.emailGrantedAt ? ` · Consented` : ''}
                  </span>
                </span>
              </label>

              <label className="flex items-start gap-2.5 p-3 bg-[#FAF8F2] border border-[#D9DED8] rounded-md cursor-pointer">
                <input
                  type="checkbox"
                  checked={prefs.smsAlerts}
                  onChange={(e) => setPrefs((p) => ({ ...p, smsAlerts: e.target.checked }))}
                  className="mt-0.5 accent-[#183D32]"
                />
                <span>
                  <span className="block font-medium text-[#183D32]">I consent to SMS Alerts</span>
                  <span className="text-[11px] text-[#6C7B72]">
                    {deliveryStatus.smsProviderConfigured
                      ? 'Twilio connected'
                      : 'Needs Twilio credentials'}
                    {consents.smsGrantedAt ? ` · Consented` : ''}
                  </span>
                </span>
              </label>
            </div>

            {prefs.smsAlerts && (
              <div className="max-w-xs">
                <label htmlFor="pref-phone" className="block font-medium text-[#4B5B52] mb-1">
                  Mobile Number for SMS (E.164 format)
                </label>
                <input
                  id="pref-phone"
                  type="tel"
                  value={phoneE164}
                  onChange={(e) => setPhoneE164(e.target.value)}
                  placeholder="+919876543210"
                  className="w-full h-9 px-3 bg-[#FAF8F2] border border-[#D9DED8] rounded-md font-mono text-[#1D2B24]"
                />
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <p className="text-[11px] text-[#6C7B72] max-w-xl">
                Consent timestamps are recorded server-side. Demo scenarios are never sent via in-app, email, push, or SMS. External channels remain inactive until backend provider secrets are configured.
              </p>
              <button
                type="submit"
                disabled={prefsSaving}
                className="px-4 py-2 text-xs font-semibold bg-[#183D32] hover:bg-[#214F41] disabled:opacity-50 text-white rounded-md whitespace-nowrap"
              >
                {prefsSaving ? 'Saving…' : 'Save Preferences'}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Live Data Sources & Sync Audit Registry */}
      <div className="bg-white border border-[#D9DED8] rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-[#D9DED8] flex items-center gap-2">
          <Database className="w-4 h-4 text-[#477A5C]" />
          <div>
            <h2 className="text-base font-semibold text-[#183D32]">
              Real-World Data Sources & Live Retrieval Status
            </h2>
            <p className="text-xs text-[#6C7B72]">
              Shows exact source provenance, last successful update, last available observation date, errors, and missing-data warnings.
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[12px]">
            <thead>
              <tr className="bg-[#FAF8F2] border-b border-[#D9DED8] text-[#4B5B52]">
                <th className="py-2.5 px-5 font-medium">Dataset & Provider</th>
                <th className="py-2.5 px-3 font-medium">Type & Resolution</th>
                <th className="py-2.5 px-3 font-medium text-right">Records</th>
                <th className="py-2.5 px-3 font-medium">Last Observation</th>
                <th className="py-2.5 px-3 font-medium">Status</th>
                <th className="py-2.5 px-5 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D9DED8]/70">
              {dataSources.map((ds) => {
                const syncKey = SYNCABLE_SOURCES[ds.sourceId];
                return (
                  <tr key={ds.sourceId} className="hover:bg-[#FAF8F2] align-top">
                    <td className="py-3 px-5 max-w-xs">
                      <div className="font-semibold text-[#183D32]">{ds.name}</div>
                      <div className="text-[11px] text-[#4B5B52]">{ds.provider}</div>
                      {ds.missingDataWarning && (
                        <div className="text-[10.5px] text-[#87664D] mt-1">{ds.missingDataWarning}</div>
                      )}
                      {ds.errorMessage && (
                        <div className="text-[10.5px] text-[#C94040] mt-1">Error: {ds.errorMessage}</div>
                      )}
                    </td>
                    <td className="py-3 px-3 text-[11px] text-[#4B5B52]">
                      <div className="font-medium capitalize">{ds.dataKind.replace(/_/g, ' ')}</div>
                      <div>{ds.spatialResolution || '—'}</div>
                      <div className="text-[#6C7B72]">{ds.temporalCoverage || ''}</div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-[#183D32]">
                      {ds.recordsFetched.toLocaleString()}
                    </td>
                    <td className="py-3 px-3 text-[11px] font-mono text-[#4B5B52] whitespace-nowrap">
                      <div>{ds.lastObservationDate || '—'}</div>
                      <div className="text-[#6C7B72]">
                        {ds.lastSuccessAt ? `Synced ${new Date(ds.lastSuccessAt).toLocaleDateString()}` : 'Not synced'}
                      </div>
                    </td>
                    <td className={`py-3 px-3 text-[11px] whitespace-nowrap ${statusStyle(ds.status)}`}>
                      {statusLabel(ds.status)}
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap">
                      {role === 'admin' && syncKey ? (
                        <button
                          type="button"
                          disabled={syncingKey !== null}
                          onClick={() => handleSync(syncKey)}
                          className="px-2.5 py-1 text-[11px] font-medium bg-white border border-[#D9DED8] rounded hover:bg-[#ECE8DD] text-[#183D32] disabled:opacity-40 inline-flex items-center gap-1"
                        >
                          <RefreshCw className={`w-3 h-3 ${syncingKey === syncKey ? 'animate-spin' : ''}`} />
                          Sync Now
                        </button>
                      ) : (
                        <span className="text-[11px] text-[#6C7B72]">
                          {syncKey ? 'Admin only' : 'Manual / API key'}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Admin Tools */}
      {role === 'admin' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <form
            onSubmit={handleAddEvent}
            className="lg:col-span-6 bg-white border border-[#D9DED8] rounded-lg p-5 space-y-3"
          >
            <h2 className="text-base font-semibold text-[#183D32]">{dict.settings.addEventTitle}</h2>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="col-span-2">
                <label className="block text-[#4B5B52] mb-1">{dict.common.location} *</label>
                <input required value={evLocation} onChange={(e) => setEvLocation(e.target.value)} className="w-full h-9 px-3 bg-[#FAF8F2] border border-[#D9DED8] rounded-md" />
              </div>
              <div>
                <label className="block text-[#4B5B52] mb-1">{dict.common.state}</label>
                <select value={evState} onChange={(e) => setEvState(e.target.value)} className="w-full h-9 px-2.5 bg-[#FAF8F2] border border-[#D9DED8] rounded-md">
                  {NORTHEAST_STATES.map((s) => (
                    <option key={s.code} value={s.name}>{tLookup('states', s.name)}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[#4B5B52] mb-1">{dict.common.district}</label>
                <input value={evDistrict} onChange={(e) => setEvDistrict(e.target.value)} className="w-full h-9 px-3 bg-[#FAF8F2] border border-[#D9DED8] rounded-md" />
              </div>
              <div>
                <label className="block text-[#4B5B52] mb-1">Latitude</label>
                <input type="number" step="any" value={evLat} onChange={(e) => setEvLat(e.target.value)} className="w-full h-9 px-3 font-mono bg-[#FAF8F2] border border-[#D9DED8] rounded-md" />
              </div>
              <div>
                <label className="block text-[#4B5B52] mb-1">Longitude</label>
                <input type="number" step="any" value={evLng} onChange={(e) => setEvLng(e.target.value)} className="w-full h-9 px-3 font-mono bg-[#FAF8F2] border border-[#D9DED8] rounded-md" />
              </div>
              <div>
                <label className="block text-[#4B5B52] mb-1">{dict.common.year}</label>
                <input type="number" min={1950} max={2035} value={evYear} onChange={(e) => setEvYear(e.target.value)} className="w-full h-9 px-3 font-mono bg-[#FAF8F2] border border-[#D9DED8] rounded-md" />
              </div>
              <div>
                <label className="block text-[#4B5B52] mb-1">{dict.common.type}</label>
                <select value={evType} onChange={(e) => setEvType(e.target.value as HistoricalLandslideEvent['landslideType'])} className="w-full h-9 px-2.5 bg-[#FAF8F2] border border-[#D9DED8] rounded-md">
                  {LANDSLIDE_TYPES.map((tp) => (
                    <option key={tp} value={tp}>{tLookup('landslideTypes', tp)}</option>
                  ))}
                </select>
              </div>
              <div className="col-span-2">
                <label className="block text-[#4B5B52] mb-1">{dict.common.notes}</label>
                <textarea rows={2} value={evNotes} onChange={(e) => setEvNotes(e.target.value)} className="w-full p-2.5 bg-[#FAF8F2] border border-[#D9DED8] rounded-md" />
              </div>
            </div>
            <button type="submit" className="px-4 py-2 text-xs font-medium bg-[#183D32] text-white rounded-md hover:bg-[#214F41]">
              {dict.settings.addEventBtn}
            </button>
          </form>

          <div className="lg:col-span-6 bg-white border border-[#D9DED8] rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#D9DED8] text-sm font-semibold text-[#183D32]">
              {dict.settings.activityTitle}
            </div>
            <div className="max-h-72 overflow-y-auto divide-y divide-[#D9DED8]/60 text-xs">
              {activityLog.length === 0 ? (
                <div className="p-6 text-center text-[#6C7B72]">No admin audit entries recorded yet.</div>
              ) : (
                activityLog.map((log) => (
                  <div key={log.id} className="px-5 py-3">
                    <div className="font-medium text-[#1D2B24]">{log.action}</div>
                    <div className="text-[#6C7B72] mt-0.5">
                      {log.target} · {log.actor} ({log.role === 'admin' ? dict.topbar.admin : dict.topbar.citizen}) · {log.timestamp}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Registered Accounts Overview */}
          <div className="lg:col-span-6 bg-white border border-[#D9DED8] rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#D9DED8] flex items-center gap-2 text-sm font-semibold text-[#183D32]">
              <Users className="w-4 h-4 text-[#477A5C]" />
              Registered Accounts ({adminUsers.length})
            </div>
            <div className="max-h-60 overflow-y-auto divide-y divide-[#D9DED8]/60 text-xs">
              {adminUsers.length === 0 ? (
                <div className="p-6 text-center text-[#6C7B72]">No user records loaded.</div>
              ) : (
                adminUsers.map((u) => (
                  <div key={u.id} className="px-5 py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-medium text-[#1D2B24] truncate">{u.displayName || u.email}</div>
                      <div className="text-[11px] text-[#6C7B72] truncate">
                        {u.email} · {u.authProvider}
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded font-mono text-[10.5px] uppercase font-semibold shrink-0 ${
                        u.role === 'admin'
                          ? 'bg-[#183D32] text-[#F5F2E9]'
                          : 'bg-[#E8ECE7] text-[#4B5B52]'
                      }`}
                    >
                      {u.role}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Admin Password Rotation */}
          {onChangeAdminPassword && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setErrorMsg(null);
                setAddedMsg(null);
                try {
                  await onChangeAdminPassword({
                    currentPassword: curPw,
                    newPassword: newPw,
                    confirmPassword: confirmPw,
                  });
                  setCurPw('');
                  setNewPw('');
                  setConfirmPw('');
                  setAddedMsg('Administrator password updated. Other admin sessions were signed out.');
                } catch (err) {
                  setErrorMsg(err instanceof Error ? err.message : 'Unable to rotate password.');
                }
              }}
              className="lg:col-span-6 bg-white border border-[#D9DED8] rounded-lg p-5 space-y-3"
            >
              <div className="flex items-center gap-2 text-sm font-semibold text-[#183D32]">
                <KeyRound className="w-4 h-4 text-[#477A5C]" />
                Rotate Administrator Password
              </div>
              <div className="grid grid-cols-1 gap-2.5 text-xs">
                <input
                  required
                  type="password"
                  value={curPw}
                  onChange={(e) => setCurPw(e.target.value)}
                  placeholder="Current administrator password"
                  className="w-full h-9 px-3 bg-[#FAF8F2] border border-[#D9DED8] rounded-md"
                />
                <input
                  required
                  type="password"
                  minLength={12}
                  value={newPw}
                  onChange={(e) => setNewPw(e.target.value)}
                  placeholder="New password (min 12 characters)"
                  className="w-full h-9 px-3 bg-[#FAF8F2] border border-[#D9DED8] rounded-md"
                />
                <input
                  required
                  type="password"
                  minLength={12}
                  value={confirmPw}
                  onChange={(e) => setConfirmPw(e.target.value)}
                  placeholder="Confirm new password"
                  className="w-full h-9 px-3 bg-[#FAF8F2] border border-[#D9DED8] rounded-md"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium bg-[#183D32] text-white rounded-md hover:bg-[#214F41]"
              >
                Update Administrator Password
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
