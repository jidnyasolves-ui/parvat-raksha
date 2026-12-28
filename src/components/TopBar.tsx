import { useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck, Globe, LogIn, LogOut, Menu, Search, UserCheck } from 'lucide-react';
import { NORTHEAST_STATES } from '../data/northeastData';
import { SUPPORTED_LANGUAGES, useI18n } from '../i18n';
import type { AuthUserProfile, UserNotificationItem } from '../lib/api';
import type { AlertRecord, LanguageCode, PageId, UserRole } from '../types/parvatraksha';
import { RiskIndicator } from './RiskIndicator';

interface TopBarProps {
  selectedState: string;
  onStateChange: (state: string) => void;
  selectedDistrict: string;
  onDistrictChange: (district: string) => void;
  availableDistricts: string[];
  searchQuery: string;
  onSearchChange: (q: string) => void;
  role: UserRole;
  onRoleToggle: () => void;
  authUser?: AuthUserProfile | null;
  onSignIn?: () => void;
  onSignUp?: () => void;
  onSignOut?: () => void;
  alerts: AlertRecord[];
  notifications?: UserNotificationItem[];
  unreadCount?: number;
  onMarkNotificationRead?: (id: number) => Promise<void>;
  onMarkAllRead?: () => Promise<void>;
  onNavigate: (page: PageId) => void;
  onOpenMobileNav: () => void;
}

export function TopBar({
  selectedState,
  onStateChange,
  selectedDistrict,
  onDistrictChange,
  availableDistricts,
  searchQuery,
  onSearchChange,
  role,
  onRoleToggle,
  authUser,
  onSignIn,
  onSignUp,
  onSignOut,
  alerts,
  notifications = [],
  unreadCount,
  onMarkNotificationRead,
  onMarkAllRead,
  onNavigate,
  onOpenMobileNav,
}: TopBarProps) {
  const { language, setLanguage, t, tLookup } = useI18n();
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);

  const liveActiveAlerts = alerts.filter(
    (a) => !a.isDemo && a.lifecycleStatus !== 'cancelled' && !a.acknowledged
  );
  const bellCount = authUser ? (unreadCount ?? 0) : liveActiveAlerts.length;

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  return (
    <header className="sticky top-0 z-30 bg-[#FAF8F2]/95 backdrop-blur-sm border-b border-[#D9DED8]">
      <div className="flex flex-wrap xl:flex-nowrap items-center justify-between gap-3 px-4 sm:px-6 py-2.5">
        {/* Left: Mobile toggle + cascading regional selectors */}
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            type="button"
            onClick={onOpenMobileNav}
            className="lg:hidden p-2 -ml-1 text-[#183D32] hover:bg-[#ECE8DD] rounded-md shrink-0"
            aria-label={t('nav.openMenu')}
          >
            <Menu className="w-5 h-5" />
          </button>

          <div className="hidden md:flex items-center gap-1.5 text-xs text-[#6C7B72] shrink-0">
            <span className="font-medium text-[#183D32] whitespace-nowrap">{t('topbar.regionShort')}</span>
            <span aria-hidden="true">/</span>
          </div>

          <select
            aria-label={t('topbar.selectState')}
            value={selectedState}
            onChange={(e) => {
              onStateChange(e.target.value);
              onDistrictChange('ALL');
            }}
            className="h-9 px-2.5 text-[13px] bg-white border border-[#D9DED8] rounded-md text-[#1D2B24] min-w-[120px] max-w-[175px] truncate shrink-0"
          >
            <option value="ALL">{t('topbar.allStates')}</option>
            {NORTHEAST_STATES.map((st) => (
              <option key={st.code} value={st.name}>
                {tLookup('states', st.name)}
              </option>
            ))}
          </select>

          <select
            aria-label={t('topbar.selectDistrict')}
            value={selectedDistrict}
            onChange={(e) => onDistrictChange(e.target.value)}
            className="h-9 px-2.5 text-[13px] bg-white border border-[#D9DED8] rounded-md text-[#1D2B24] min-w-[115px] max-w-[170px] truncate hidden sm:block shrink-0"
          >
            <option value="ALL">{t('topbar.allDistricts')}</option>
            {availableDistricts.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <div className="relative flex-1 max-w-xs hidden lg:block ml-1">
            <Search className="w-4 h-4 text-[#6C7B72] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={t('topbar.searchPlaceholder')}
              className="w-full h-9 pl-8 pr-3 text-[13px] bg-white border border-[#D9DED8] rounded-md text-[#1D2B24] placeholder:text-[#7E8C84]"
            />
          </div>
        </div>

        {/* Right: Language, Notifications, Role Switch */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <div className="flex items-center gap-1.5">
            <Globe className="w-4 h-4 text-[#477A5C] shrink-0 hidden sm:block" aria-hidden="true" />
            <select
              aria-label={t('topbar.selectLanguage')}
              value={language}
              onChange={(e) => setLanguage(e.target.value as LanguageCode)}
              className="h-9 px-2 text-[12.5px] bg-white border border-[#D9DED8] rounded-md text-[#1D2B24] max-w-[155px]"
            >
              {SUPPORTED_LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.nativeName !== lang.name ? `${lang.name} (${lang.nativeName})` : lang.name}
                </option>
              ))}
            </select>
          </div>

          {/* Notifications dropdown */}
          <div className="relative" ref={notifRef}>
            <button
              type="button"
              onClick={() => setNotifOpen((o) => !o)}
              className="relative h-9 px-2.5 flex items-center gap-1.5 bg-white border border-[#D9DED8] rounded-md text-[#183D32] hover:bg-[#F5F2E9] transition-colors whitespace-nowrap"
              aria-label={t('topbar.viewAdvisories')}
            >
              <Bell className="w-4 h-4" />
              <span className="font-mono tabular-nums text-xs font-medium">{bellCount}</span>
            </button>

            {notifOpen && (
              <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-[#FAF8F2] border border-[#D9DED8] rounded-lg shadow-lg z-50 overflow-hidden">
                <div className="px-4 py-3 border-b border-[#D9DED8] flex items-center justify-between gap-2">
                  <span className="font-display font-semibold text-sm text-[#183D32]">
                    {authUser ? 'My Notifications' : 'Live Advisories'}
                  </span>
                  <div className="flex items-center gap-2">
                    {authUser && bellCount > 0 && onMarkAllRead && (
                      <button
                        type="button"
                        onClick={() => void onMarkAllRead()}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[#477A5C] hover:text-[#183D32]"
                      >
                        <CheckCheck className="w-3 h-3" /> Read all
                      </button>
                    )}
                    <span className="text-xs font-mono tabular-nums text-[#6C7B72] shrink-0">
                      {bellCount} {authUser ? 'unread' : 'active'}
                    </span>
                  </div>
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-[#D9DED8]/70">
                  {authUser ? (
                    notifications.length === 0 ? (
                      <div className="p-4 text-xs text-[#6C7B72]">
                        No live notifications yet. Alerts appear here only when a verified monitoring rule matches your preferences (demo alerts are never sent).
                      </div>
                    ) : (
                      notifications.slice(0, 8).map((n) => (
                        <div
                          key={n.id}
                          className={`p-3.5 transition-colors ${n.isRead ? 'bg-white/60' : 'bg-white'}`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <RiskIndicator level={n.riskLevel} compact />
                            <span className="text-[11px] text-[#6C7B72]">
                              {n.classification === 'official_agency' ? 'Official' : 'Model'} · {tLookup('states', n.state)}
                            </span>
                          </div>
                          <div className="text-[13px] font-medium text-[#1D2B24] leading-snug">
                            {n.title}
                          </div>
                          <div className="flex items-center justify-between gap-2 mt-1">
                            <span className="text-[11px] text-[#6C7B72] truncate">{n.location}</span>
                            {!n.isRead && onMarkNotificationRead && (
                              <button
                                type="button"
                                onClick={() => void onMarkNotificationRead(n.id)}
                                className="text-[11px] font-medium text-[#477A5C] hover:underline shrink-0"
                              >
                                Mark read
                              </button>
                            )}
                          </div>
                        </div>
                      ))
                    )
                  ) : liveActiveAlerts.length === 0 ? (
                    <div className="p-4 text-xs text-[#6C7B72]">
                      No active live alerts right now. Demo scenarios are isolated inside Alerts &amp; Warnings.
                    </div>
                  ) : (
                    liveActiveAlerts.map((alert) => (
                      <div key={alert.id} className="p-3.5 hover:bg-white/70 transition-colors">
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <RiskIndicator level={alert.riskLevel} compact />
                          <span className="text-[11px] text-[#6C7B72]">
                            {alert.classification === 'official_agency' ? 'Official' : 'Model'} · {tLookup('states', alert.state)}
                          </span>
                        </div>
                        <div className="text-[13px] font-medium text-[#1D2B24] leading-snug">
                          {alert.title}
                        </div>
                        <div className="text-[11.5px] text-[#6C7B72] mt-1">{alert.location}</div>
                      </div>
                    ))
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setNotifOpen(false);
                    onNavigate('alerts');
                  }}
                  className="w-full py-2.5 text-xs font-semibold text-[#477A5C] hover:bg-[#ECE8DD]/60 border-t border-[#D9DED8] transition-colors"
                >
                  {t('topbar.openAlertsCenter')}
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {authUser ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onNavigate(role === 'admin' ? 'admin' : 'community')}
                  className={`h-9 px-3 flex items-center gap-1.5 rounded-md text-[12px] font-medium border whitespace-nowrap ${
                    role === 'admin'
                      ? 'bg-[#183D32] text-[#F5F2E9] border-[#183D32] hover:bg-[#214F41]'
                      : 'bg-white text-[#1D2B24] border-[#D9DED8] hover:bg-[#F5F2E9]'
                  }`}
                  title={authUser.email}
                >
                  <UserCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline">
                    {role === 'admin' ? t('topbar.admin') : authUser.name || t('topbar.citizen')}
                  </span>
                </button>
                {onSignOut && (
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="h-9 px-2.5 flex items-center gap-1 rounded-md text-[12px] font-medium bg-white border border-[#D9DED8] text-[#4B5B52] hover:bg-[#F5F2E9]"
                    title="Sign out"
                    aria-label="Sign out"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onSignIn ?? onRoleToggle}
                  className="h-9 px-3 flex items-center gap-1.5 rounded-md text-[12.5px] font-medium border bg-white text-[#183D32] border-[#D9DED8] hover:bg-[#F5F2E9] transition-colors whitespace-nowrap shrink-0"
                >
                  <LogIn className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline">User Login</span>
                </button>
                {onSignUp && (
                  <button
                    type="button"
                    onClick={onSignUp}
                    className="h-9 px-3 flex items-center gap-1.5 rounded-md text-[12.5px] font-medium bg-[#477A5C] text-white hover:bg-[#3A664C] transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>Sign Up</span>
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
