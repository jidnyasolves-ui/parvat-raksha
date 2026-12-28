import {
  AlertTriangle,
  ArrowRight,
  Bell,
  CloudRain,
  Eye,
  LifeBuoy,
  MapPin,
  MessageSquareWarning,
  PhoneCall,
  ShieldCheck,
  Umbrella,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { GisMapView } from '../components/GisMapView';
import { RiskIndicator } from '../components/RiskIndicator';
import { useI18n } from '../i18n';
import type { DataSyncLogEntry, RainfallTrendPoint } from '../lib/api';
import type {
  AlertRecord,
  CommunityReport,
  ExposedAsset,
  HistoricalLandslideEvent,
  MonitoredLocation,
  PageId,
  RainfallStation,
} from '../types/parvatraksha';

interface OverviewDashboardProps {
  locations: MonitoredLocation[];
  historicalEvents: HistoricalLandslideEvent[];
  totalHistoricalLandslides: number;
  rainfallStations: RainfallStation[];
  rainfallTrendSeries: RainfallTrendPoint[];
  dataSources: DataSyncLogEntry[];
  exposedAssets: ExposedAsset[];
  alerts: AlertRecord[];
  communityReports: CommunityReport[];
  selectedState: string;
  onNavigate: (page: PageId) => void;
  onAcknowledgeAlert: (id: string) => void;
  onSelectLocationForPrediction: (loc: MonitoredLocation) => void;
}

const HERO_IMG = '/src/assets/images/himalayan_ridge_banner_1797929844603.jpg';

export function OverviewDashboard({
  locations,
  historicalEvents,
  rainfallStations,
  rainfallTrendSeries,
  dataSources,
  exposedAssets,
  alerts,
  communityReports,
  selectedState,
  onNavigate,
  onAcknowledgeAlert,
  onSelectLocationForPrediction,
}: OverviewDashboardProps) {
  const { t, tRisk, tLookup, plain } = useI18n();

  const latestWeatherSource = dataSources.find((s) => s.sourceId === 'open_meteo_realtime');
  const hasLiveWeather = locations.some((l) => l.isLiveFeed);

  const liveActiveAlerts = alerts.filter(
    (a) => !a.isDemo && a.lifecycleStatus !== 'cancelled' && !a.acknowledged
  );

  const attentionLocations = [...locations]
    .filter((l) => l.riskLevel !== 'low')
    .sort((a, b) => b.shortTermWarningScore - a.shortTermWarningScore);

  const displayLocations = (attentionLocations.length > 0 ? attentionLocations : [...locations].sort((a, b) => b.shortTermWarningScore - a.shortTermWarningScore)).slice(0, 6);

  const avgRainfall =
    locations.length > 0
      ? Number((locations.reduce((s, l) => s + l.rainfall24hMm, 0) / locations.length).toFixed(1))
      : null;

  const avgRiskScore =
    locations.length > 0
      ? Math.round(locations.reduce((s, l) => s + l.shortTermWarningScore, 0) / locations.length)
      : null;

  const overallLevel =
    avgRiskScore === null
      ? 'low'
      : avgRiskScore >= 78
        ? 'very-high'
        : avgRiskScore >= 62
          ? 'high'
          : avgRiskScore >= 42
            ? 'moderate'
            : 'low';

  const riskGuideItems = [
    {
      level: 'low' as const,
      dot: 'bg-[#3D9565]',
      bg: 'bg-[#EBF5EF]',
      border: 'border-[#3D9565]/25',
      text: 'text-[#235B3C]',
      desc: plain.riskGuide.lowDesc,
    },
    {
      level: 'moderate' as const,
      dot: 'bg-[#E9C34A]',
      bg: 'bg-[#FDF8E4]',
      border: 'border-[#E9C34A]/40',
      text: 'text-[#7A5E08]',
      desc: plain.riskGuide.moderateDesc,
    },
    {
      level: 'high' as const,
      dot: 'bg-[#E87936]',
      bg: 'bg-[#FDF0E7]',
      border: 'border-[#E87936]/35',
      text: 'text-[#9B4614]',
      desc: plain.riskGuide.highDesc,
    },
    {
      level: 'very-high' as const,
      dot: 'bg-[#C94040]',
      bg: 'bg-[#FAEAEA]',
      border: 'border-[#C94040]/30',
      text: 'text-[#8E2424]',
      desc: plain.riskGuide.veryHighDesc,
    },
  ];

  const staySafeCards = [
    {
      title: plain.staySafe.beforeTitle,
      items: plain.staySafe.beforeItems,
      icon: Umbrella,
    },
    {
      title: plain.staySafe.signsTitle,
      items: plain.staySafe.signsItems,
      icon: Eye,
    },
    {
      title: plain.staySafe.duringTitle,
      items: plain.staySafe.duringItems,
      icon: AlertTriangle,
    },
    {
      title: plain.staySafe.helpTitle,
      items: plain.staySafe.helpItems,
      icon: LifeBuoy,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Citizen-First Hero */}
      <section className="relative rounded-xl overflow-hidden border border-[#D9DED8] bg-[#183D32] min-h-[196px] flex items-end">
        <img
          src={HERO_IMG}
          alt={plain.home.heroTitle}
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-50"
        />
        <div
          className="absolute inset-0 bg-gradient-to-r from-[#183D32]/95 via-[#183D32]/78 to-[#183D32]/30"
          aria-hidden="true"
        />
        <div className="relative z-10 w-full p-6 sm:p-8 flex flex-col lg:flex-row lg:items-end justify-between gap-5">
          <div className="max-w-2xl">
            <div className="text-xs sm:text-[13px] text-[#A8BFA5] font-medium mb-1.5">
              {selectedState === 'ALL'
                ? t('dashboard.regionalView')
                : t('dashboard.stateView', { state: tLookup('states', selectedState) })}
              {latestWeatherSource?.lastObservationDate
                ? ` · ${plain.alerts.updatedLabel}: ${latestWeatherSource.lastObservationDate}`
                : hasLiveWeather
                  ? ''
                  : ` · ${plain.home.dataUnavailable}`}
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#F5F2E9] tracking-tight leading-tight">
              {plain.home.heroTitle}
            </h1>
            <p className="text-sm sm:text-[15px] text-[#E4ECE6] mt-2.5 leading-relaxed max-w-xl">
              {plain.home.heroSubtitle}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('community')}
              className="px-5 py-3 text-sm font-semibold bg-[#F5F2E9] hover:bg-white text-[#183D32] rounded-lg transition-colors inline-flex items-center gap-2 shadow-sm whitespace-nowrap"
            >
              <MessageSquareWarning className="w-4 h-4 text-[#9B4614]" aria-hidden="true" />
              {plain.home.reportBtn}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('map')}
              className="px-4 py-3 text-sm font-semibold bg-[#477A5C] hover:bg-[#3A664C] text-white rounded-lg transition-colors whitespace-nowrap"
            >
              {plain.home.openMapBtn}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('emergency')}
              className="px-4 py-3 text-sm font-medium bg-white/10 hover:bg-white/20 text-[#F5F2E9] border border-white/25 rounded-lg transition-colors whitespace-nowrap"
            >
              {plain.home.staySafeBtn}
            </button>
          </div>
        </div>
      </section>

      {/* 4 Clear Citizen Summary Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('rainfall')}
          className="text-left bg-white border border-[#D9DED8] hover:border-[#477A5C]/50 rounded-xl p-5 flex flex-col justify-between transition-colors"
        >
          <div className="flex items-center justify-between text-[#4B5B52] text-[13px] font-medium">
            <span>{plain.home.kpiRainTitle}</span>
            <CloudRain className="w-5 h-5 text-[#477A5C]" aria-hidden="true" />
          </div>
          <div className="mt-3 font-mono tabular-nums text-3xl font-semibold text-[#183D32]">
            {avgRainfall !== null && hasLiveWeather ? (
              <>
                {avgRainfall}{' '}
                <span className="text-sm font-normal text-[#6C7B72]">{t('common.mm')}</span>
              </>
            ) : (
              <span className="text-lg font-sans font-medium text-[#6C7B72]">
                {plain.home.dataUnavailable}
              </span>
            )}
          </div>
          <div className="mt-2 text-xs text-[#6C7B72] leading-snug">
            {latestWeatherSource?.lastObservationDate
              ? `${plain.home.kpiRainSub} (${latestWeatherSource.lastObservationDate})`
              : plain.home.kpiRainSub}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('map')}
          className="text-left bg-white border border-[#D9DED8] hover:border-[#477A5C]/50 rounded-xl p-5 flex flex-col justify-between transition-colors"
        >
          <div className="flex items-center justify-between text-[#4B5B52] text-[13px] font-medium">
            <span>{plain.home.kpiRiskNearTitle}</span>
            <ShieldCheck className="w-5 h-5 text-[#477A5C]" aria-hidden="true" />
          </div>
          <div className="mt-3 space-y-1.5">
            {avgRiskScore !== null ? (
              <>
                <RiskIndicator level={overallLevel} showIcon />
                <div className="text-xs text-[#4B5B52] leading-snug">
                  {overallLevel === 'very-high'
                    ? plain.riskGuide.veryHighDesc
                    : overallLevel === 'high'
                      ? plain.riskGuide.highDesc
                      : overallLevel === 'moderate'
                        ? plain.riskGuide.moderateDesc
                        : plain.riskGuide.lowDesc}
                </div>
              </>
            ) : (
              <span className="text-lg font-medium text-[#6C7B72]">{plain.home.dataUnavailable}</span>
            )}
          </div>
          <div className="mt-2 text-xs text-[#6C7B72]">{plain.home.kpiRiskNearSub}</div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('map')}
          className="text-left bg-white border border-[#D9DED8] hover:border-[#477A5C]/50 rounded-xl p-5 flex flex-col justify-between transition-colors"
        >
          <div className="flex items-center justify-between text-[#4B5B52] text-[13px] font-medium">
            <span>{plain.home.kpiAttentionTitle}</span>
            <MapPin className="w-5 h-5 text-[#E87936]" aria-hidden="true" />
          </div>
          <div className="mt-3 font-mono tabular-nums text-3xl font-semibold text-[#183D32]">
            {attentionLocations.length}{' '}
            <span className="text-sm font-sans font-normal text-[#6C7B72]">/ {locations.length}</span>
          </div>
          <div className="mt-2 text-xs text-[#6C7B72]">{plain.home.kpiAttentionSub}</div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('alerts')}
          className="text-left bg-white border border-[#D9DED8] hover:border-[#477A5C]/50 rounded-xl p-5 flex flex-col justify-between transition-colors"
        >
          <div className="flex items-center justify-between text-[#4B5B52] text-[13px] font-medium">
            <span>{plain.home.kpiWarningsTitle}</span>
            <Bell className="w-5 h-5 text-[#C94040]" aria-hidden="true" />
          </div>
          <div className="mt-3 font-mono tabular-nums text-3xl font-semibold text-[#183D32]">
            {liveActiveAlerts.length}
          </div>
          <div className="mt-2 text-xs text-[#6C7B72]">{plain.home.kpiWarningsSub}</div>
        </button>
      </section>

      {/* Easy 4-Color Risk Guide */}
      <section className="bg-white border border-[#D9DED8] rounded-xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-[#183D32]">{plain.riskGuide.title}</h2>
          <span className="text-xs text-[#6C7B72]">{plain.riskGuide.systemNote}</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {riskGuideItems.map((item) => (
            <div
              key={item.level}
              className={`${item.bg} border ${item.border} rounded-lg p-3.5 space-y-1`}
            >
              <div className={`flex items-center gap-2 text-sm font-semibold ${item.text}`}>
                <span className={`w-3 h-3 rounded-full shrink-0 ${item.dot}`} aria-hidden="true" />
                <span>{tRisk(item.level)}</span>
              </div>
              <p className="text-[12.5px] text-[#1D2B24] leading-snug">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Simple Map + Latest Verified Warnings */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-8 bg-white border border-[#D9DED8] rounded-xl p-4 sm:p-5 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="text-base font-semibold text-[#183D32]">{plain.map.title}</h2>
              <p className="text-xs text-[#6C7B72]">{plain.map.subtitle}</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('map')}
              className="text-xs sm:text-[13px] font-semibold text-[#477A5C] hover:text-[#183D32] inline-flex items-center gap-1 whitespace-nowrap"
            >
              {plain.home.openMapBtn} <ArrowRight className="w-4 h-4" />
            </button>
          </div>
          <GisMapView
            locations={locations}
            historicalEvents={historicalEvents}
            rainfallStations={rainfallStations}
            exposedAssets={exposedAssets}
            communityReports={communityReports}
            selectedState={selectedState}
            heightClass="h-[380px] flex-1"
            onSelectLocation={onSelectLocationForPrediction}
          />
        </div>

        <div className="lg:col-span-4 bg-white border border-[#D9DED8] rounded-xl p-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h2 className="text-base font-semibold text-[#183D32]">
              {plain.home.latestWarningsTitle}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('alerts')}
              className="text-xs font-semibold text-[#477A5C] hover:text-[#183D32] whitespace-nowrap"
            >
              {t('common.viewAll')}
            </button>
          </div>
          <div className="space-y-3 flex-1 overflow-y-auto max-h-[340px] pr-1">
            {liveActiveAlerts.length === 0 ? (
              <div className="py-10 px-3 text-center text-[13px] text-[#4B5B52] bg-[#FAF8F2] border border-[#D9DED8]/70 rounded-lg leading-relaxed">
                {plain.home.noLiveWarnings}
              </div>
            ) : (
              liveActiveAlerts.map((alert) => (
                <div
                  key={alert.id}
                  className="p-3.5 bg-[#FAF8F2] border border-[#D9DED8]/80 rounded-lg space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <RiskIndicator level={alert.riskLevel} showIcon compact />
                    <span className="text-[11px] text-[#6C7B72]">{alert.district}</span>
                  </div>
                  <div className="text-[13.5px] font-semibold text-[#183D32] leading-snug">
                    {alert.title}
                  </div>
                  <p className="text-xs text-[#4B5B52] line-clamp-2 leading-relaxed">
                    {alert.description}
                  </p>
                  <div className="pt-1 flex items-center justify-between text-[11.5px]">
                    <span className="text-[#6C7B72]">
                      {plain.alerts.updatedLabel}: {alert.observedAt || alert.issuedAt}
                    </span>
                    <button
                      type="button"
                      onClick={() => onAcknowledgeAlert(alert.id)}
                      className="font-semibold text-[#477A5C] hover:text-[#183D32] hover:underline"
                    >
                      {t('common.acknowledge')}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      {/* Areas That Need Attention */}
      <section className="bg-white border border-[#D9DED8] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#D9DED8] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#183D32]">{plain.home.areasTitle}</h2>
            <p className="text-xs text-[#6C7B72] mt-0.5">{plain.home.areasSub}</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('prediction')}
            className="text-xs sm:text-[13px] font-semibold text-[#477A5C] hover:text-[#183D32] inline-flex items-center gap-1 whitespace-nowrap"
          >
            {plain.nav.prediction} <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-[#FAF8F2] border-b border-[#D9DED8] text-xs text-[#4B5B52]">
                <th className="py-3 px-5 font-semibold">{plain.home.colArea}</th>
                <th className="py-3 px-4 font-semibold">{plain.home.colRisk}</th>
                <th className="py-3 px-4 font-semibold text-right">{plain.home.colRainToday}</th>
                <th className="py-3 px-4 font-semibold">{plain.home.colUpdated}</th>
                <th className="py-3 px-5 font-semibold text-right" />
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D9DED8]/70">
              {displayLocations.map((loc) => (
                <tr
                  key={loc.id}
                  onClick={() => onSelectLocationForPrediction(loc)}
                  className="hover:bg-[#FAF8F2] cursor-pointer transition-colors"
                >
                  <td className="py-3.5 px-5">
                    <div className="font-semibold text-[#183D32]">{loc.name}</div>
                    <div className="text-xs text-[#6C7B72]">
                      {loc.district}, {tLookup('states', loc.state)}
                    </div>
                  </td>
                  <td className="py-3.5 px-4">
                    <RiskIndicator level={loc.riskLevel} showIcon compact />
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#1D2B24]">
                    {loc.isLiveFeed
                      ? `${loc.rainfall24hMm} ${t('common.mm')}`
                      : plain.home.dataUnavailable}
                  </td>
                  <td className="py-3.5 px-4 text-xs text-[#6C7B72]">
                    {loc.lastObservedAt ?? plain.home.dataUnavailable}
                  </td>
                  <td className="py-3.5 px-5 text-right text-xs font-semibold text-[#477A5C] whitespace-nowrap">
                    {plain.home.checkRiskLink} →
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Stay Safe Quick Guide */}
      <section className="bg-[#FAF8F2] border border-[#D9DED8] rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#183D32]">{plain.staySafe.title}</h2>
            <p className="text-[13px] text-[#4B5B52] mt-0.5">{plain.staySafe.subtitle}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <a
              href="tel:112"
              className="px-4 py-2.5 text-sm font-semibold bg-[#C94040] hover:bg-[#A83232] text-white rounded-lg inline-flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <PhoneCall className="w-4 h-4" aria-hidden="true" />
              {plain.staySafe.callEmergency}
            </a>
            <button
              type="button"
              onClick={() => onNavigate('emergency')}
              className="px-4 py-2.5 text-sm font-semibold bg-white border border-[#D9DED8] hover:bg-[#ECE8DD] text-[#183D32] rounded-lg transition-colors whitespace-nowrap"
            >
              {plain.staySafe.viewFullGuide}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {staySafeCards.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.title}
                className="bg-white border border-[#D9DED8] rounded-lg p-4 space-y-2.5"
              >
                <div className="flex items-center gap-2 text-[#183D32]">
                  <Icon className="w-5 h-5 text-[#477A5C] shrink-0" aria-hidden="true" />
                  <h3 className="text-sm font-semibold leading-snug">{card.title}</h3>
                </div>
                <ul className="space-y-2 text-[12.5px] text-[#4B5B52] list-disc pl-4 leading-relaxed">
                  {card.items.slice(0, 3).map((step, i) => (
                    <li key={i}>{step}</li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </section>

      {/* Calm Rainfall Trend + Recent Community Reports */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 bg-white border border-[#D9DED8] rounded-xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base font-semibold text-[#183D32]">
                {plain.home.rainfallTrendTitle}
              </h2>
              <p className="text-xs text-[#6C7B72]">{plain.home.rainfallTrendSub}</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('rainfall')}
              className="text-xs font-semibold text-[#477A5C] hover:text-[#183D32] whitespace-nowrap"
            >
              {plain.nav.rainfall} →
            </button>
          </div>
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={rainfallTrendSeries} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="skRain" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#183D32" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#183D32" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="mlRain" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#477A5C" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#477A5C" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E9E4" vertical={false} />
                <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#4B5B52' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#4B5B52' }} axisLine={false} tickLine={false} unit={t('common.mm')} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FAF8F2',
                    border: '1px solid #D9DED8',
                    borderRadius: 6,
                    fontSize: 12,
                  }}
                />
                <Area type="monotone" dataKey="meghalayaMm" name={t('dashboard.seriesMeghalaya')} stroke="#477A5C" fill="url(#mlRain)" strokeWidth={1.8} />
                <Area type="monotone" dataKey="sikkimMm" name={t('dashboard.seriesSikkim')} stroke="#183D32" fill="url(#skRain)" strokeWidth={2.2} />
                <Area type="monotone" dataKey="thresholdMm" name={t('dashboard.seriesThreshold')} stroke="#C94040" strokeDasharray="4 4" fill="none" strokeWidth={1.5} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-4 bg-white border border-[#D9DED8] rounded-xl p-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h2 className="text-base font-semibold text-[#183D32]">
              {plain.home.recentReportsTitle}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('community')}
              className="text-xs font-semibold text-[#477A5C] hover:text-[#183D32] whitespace-nowrap"
            >
              {plain.home.reportBtn}
            </button>
          </div>
          <div className="space-y-3 flex-1">
            {communityReports.length === 0 ? (
              <div className="p-4 text-[13px] text-[#4B5B52] bg-[#FAF8F2] border border-[#D9DED8]/70 rounded-lg leading-relaxed">
                {plain.home.noReportsYet}
              </div>
            ) : (
              communityReports.slice(0, 3).map((cr) => (
                <div key={cr.id} className="pb-3 border-b border-[#D9DED8]/60 last:border-b-0">
                  <div className="text-sm font-medium text-[#1D2B24] truncate">{cr.title}</div>
                  <div className="text-xs text-[#6C7B72] mt-0.5">
                    {tLookup('hazardCategories', cr.category)} · {cr.district} ·{' '}
                    <span
                      className={
                        cr.status === 'Verified'
                          ? 'text-[#235B3C] font-semibold'
                          : 'text-[#87664D] font-semibold'
                      }
                    >
                      {cr.status === 'Verified'
                        ? t('common.verified')
                        : cr.status === 'Rejected'
                          ? t('common.rejected')
                          : t('common.unverified')}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
          <button
            type="button"
            onClick={() => onNavigate('community')}
            className="mt-4 w-full py-2.5 text-sm font-semibold bg-[#477A5C] hover:bg-[#3A664C] text-white rounded-lg transition-colors"
          >
            {plain.home.reportBtn}
          </button>
        </div>
      </section>
    </div>
  );
}
