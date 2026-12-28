import {
  Activity,
  BarChart3,
  Bell,
  CloudRain,
  Download,
  History,
  LayoutDashboard,
  Map,
  MessageSquareWarning,
  PhoneCall,
  Satellite,
  Settings,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useI18n } from '../i18n';
import type { PageId, UserRole } from '../types/parvatraksha';

interface SidebarProps {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  unacknowledgedCount: number;
  unverifiedReportsCount: number;
  role: UserRole;
  isOpenMobile: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  activePage,
  onNavigate,
  unacknowledgedCount,
  unverifiedReportsCount,
  role,
  isOpenMobile,
  onCloseMobile,
}: SidebarProps) {
  const { t, plain } = useI18n();

  const navItems: {
    id: PageId;
    label: string;
    icon: typeof LayoutDashboard;
    count?: number;
  }[] = [
    { id: 'dashboard', label: plain.nav.dashboard, icon: LayoutDashboard },
    { id: 'prediction', label: plain.nav.prediction, icon: Activity },
    { id: 'map', label: plain.nav.map, icon: Map },
    { id: 'satellite', label: plain.nav.satellite, icon: Satellite },
    { id: 'rainfall', label: plain.nav.rainfall, icon: CloudRain },
    { id: 'history', label: plain.nav.history, icon: History },
    { id: 'alerts', label: plain.nav.alerts, icon: Bell, count: unacknowledgedCount },
    { id: 'vulnerability', label: plain.nav.vulnerability, icon: ShieldCheck },
    { id: 'community', label: plain.nav.community, icon: MessageSquareWarning, count: role === 'admin' ? unverifiedReportsCount : undefined },
    { id: 'research', label: plain.nav.research, icon: BarChart3 },
    { id: 'emergency', label: plain.nav.emergency, icon: PhoneCall },
    { id: 'reports', label: plain.nav.reports, icon: Download },
    ...(role === 'admin'
      ? [{ id: 'admin' as PageId, label: plain.nav.admin, icon: ShieldCheck }]
      : []),
    { id: 'settings', label: plain.nav.settings, icon: Settings },
  ];

  const handleClick = (id: PageId) => {
    onNavigate(id);
    onCloseMobile();
  };

  return (
    <>
      {isOpenMobile && (
        <div
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-[#183D32] text-[#F5F2E9] flex flex-col transition-transform duration-200 ease-out lg:translate-x-0 lg:static lg:z-auto shrink-0 ${
          isOpenMobile ? 'translate-x-0' : '-translate-x-full'
        }`}
        aria-label={t('nav.primaryAria')}
      >
        {/* Brand Emblem */}
        <div className="px-5 pt-5 pb-4 border-b border-white/10 flex items-start justify-between gap-2">
          <button
            type="button"
            onClick={() => handleClick('dashboard')}
            className="flex items-center gap-3 text-left group min-w-0"
          >
            <div className="w-9 h-9 rounded-lg bg-[#245345] border border-[#A8BFA5]/25 flex items-center justify-center shrink-0">
              <svg viewBox="0 0 28 28" className="w-5 h-5" fill="none" aria-hidden="true">
                <path
                  d="M14 3L24 7.5V14.2C24 19.6 19.7 23.6 14 25.5C8.3 23.6 4 19.6 4 14.2V7.5L14 3Z"
                  stroke="#A8BFA5"
                  strokeWidth="1.6"
                />
                <path
                  d="M7.5 19L12.5 11.5L15.8 16L18 13L21 19H7.5Z"
                  fill="#F5F2E9"
                  fillOpacity="0.9"
                />
              </svg>
            </div>
            <div className="min-w-0">
              <div className="font-display font-bold text-[16px] leading-tight tracking-tight text-[#F5F2E9]">
                {t('brand.name')}
              </div>
              <div className="text-[11px] text-[#A8BFA5] leading-snug mt-0.5 truncate">
                {t('brand.tagline')}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden p-1.5 text-[#A8BFA5] hover:text-white rounded-md"
            aria-label={t('nav.closeMenu')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Nav items */}
        <nav className="flex-1 overflow-y-auto sidebar-scroll py-3 px-3 space-y-0.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleClick(item.id)}
                className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-md text-[13.5px] font-medium transition-colors duration-150 ${
                  active
                    ? 'bg-[#255446] text-white'
                    : 'text-[#D6E1D9] hover:bg-white/6 hover:text-white'
                }`}
                aria-current={active ? 'page' : undefined}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${active ? 'text-[#A8BFA5]' : 'text-[#9CB3A6]'}`}
                    aria-hidden="true"
                  />
                  <span className="truncate whitespace-nowrap">{item.label}</span>
                </span>
                {typeof item.count === 'number' && item.count > 0 && (
                  <span className="font-mono tabular-nums text-[11px] text-[#F5F2E9] opacity-85 shrink-0">
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Footer metadata */}
        <div className="px-5 py-4 border-t border-white/10 text-[11px] text-[#A8BFA5] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate">{t('brand.region')}</span>
            <span className="text-[#F5F2E9]/90 font-medium shrink-0">
              {role === 'admin' ? t('topbar.admin') : role === 'user' ? t('topbar.citizen') : 'Visitor'}
            </span>
          </div>
          <div className="text-[#9AB1A1]/85 leading-relaxed">
            {t('brand.footerSlogan')}
          </div>
          {role !== 'admin' && (
            <button
              type="button"
              onClick={() => handleClick('admin-login')}
              className="text-[11px] text-[#A8BFA5] hover:text-white underline underline-offset-2"
            >
              Administrator Login
            </button>
          )}
        </div>
      </aside>
    </>
  );
}
