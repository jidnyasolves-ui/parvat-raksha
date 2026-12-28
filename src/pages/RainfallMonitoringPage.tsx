import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useI18n } from '../i18n';
import {
  fetchRainfallComparison,
  type RainfallComparisonResponse,
  type RainfallTrendPoint,
  type SeasonalTrendPoint,
} from '../lib/api';
import type { MonitoredLocation, RainfallStation } from '../types/parvatraksha';

interface RainfallMonitoringPageProps {
  locations: MonitoredLocation[];
  stations: RainfallStation[];
  trendSeries: RainfallTrendPoint[];
  seasonalSeries: SeasonalTrendPoint[];
  lastObservedDate?: string | null;
}

const STATION_IMG = '/src/assets/images/weather_monitoring_station_1797929844707.jpg';

export function RainfallMonitoringPage({
  locations,
  stations,
  trendSeries,
  seasonalSeries,
  lastObservedDate,
}: RainfallMonitoringPageProps) {
  const { t, tLookup } = useI18n();
  const [comparison, setComparison] = useState<RainfallComparisonResponse | null>(null);

  useEffect(() => {
    let active = true;
    fetchRainfallComparison()
      .then((res) => {
        if (active) setComparison(res);
      })
      .catch(() => {
        // non-fatal
      });
    return () => {
      active = false;
    };
  }, []);

  const avgDaily = Number((stations.reduce((s, x) => s + x.dailyMm, 0) / (stations.length || 1)).toFixed(1));
  const avgWeekly = Number((stations.reduce((s, x) => s + x.weeklyMm, 0) / (stations.length || 1)).toFixed(1));
  const avgMonthly = Number((stations.reduce((s, x) => s + x.monthlyMm, 0) / (stations.length || 1)).toFixed(1));
  const avgAnomaly = Math.round(stations.reduce((s, x) => s + x.anomalyPct, 0) / (stations.length || 1));

  const avgTemp = (locations.reduce((s, l) => s + l.temperatureC, 0) / (locations.length || 1)).toFixed(1);
  const avgSoil = Math.round(locations.reduce((s, l) => s + l.soilMoisturePct, 0) / (locations.length || 1));
  const avgHum = Math.round(locations.reduce((s, l) => s + l.humidityPct, 0) / (locations.length || 1));
  const liveCount = stations.filter((s) => s.dataKind === 'real_time').length;

  const seasonalData = seasonalSeries.map((d) => ({
    ...d,
    monthLabel: tLookup('months', d.month),
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#183D32] tracking-tight">
            {t('rainfall.title')}
          </h1>
          <p className="text-sm text-[#4B5B52] mt-1 max-w-2xl">
            Real-time Open-Meteo precipitation & soil moisture paired with NASA POWER 365-day historical rainfall records.
          </p>
        </div>
        <div className="text-xs text-[#235B3C] font-medium whitespace-nowrap">
          {liveCount > 0
            ? `Real-Time: ${liveCount} Open-Meteo stations${lastObservedDate ? ` · Obs: ${lastObservedDate}` : ''}`
            : t('rainfall.feedStatus')}
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#D9DED8] rounded-lg p-4">
          <div className="text-xs text-[#4B5B52]">{t('rainfall.kpiDaily')}</div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-[#183D32] mt-1">
            {avgDaily} <span className="text-xs font-normal text-[#6C7B72]">{t('common.mm')}</span>
          </div>
          <div className="text-[11px] text-[#6C7B72] mt-1">{t('rainfall.kpiDailySub')}</div>
        </div>
        <div className="bg-white border border-[#D9DED8] rounded-lg p-4">
          <div className="text-xs text-[#4B5B52]">{t('rainfall.kpiWeekly')}</div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-[#183D32] mt-1">
            {avgWeekly} <span className="text-xs font-normal text-[#6C7B72]">{t('common.mm')}</span>
          </div>
          <div className="text-[11px] text-[#6C7B72] mt-1">{t('rainfall.kpiWeeklySub')}</div>
        </div>
        <div className="bg-white border border-[#D9DED8] rounded-lg p-4">
          <div className="text-xs text-[#4B5B52]">{t('rainfall.kpiMonthly')}</div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-[#183D32] mt-1">
            {avgMonthly} <span className="text-xs font-normal text-[#6C7B72]">{t('common.mm')}</span>
          </div>
          <div className="text-[11px] text-[#6C7B72] mt-1">{t('rainfall.kpiMonthlySub')}</div>
        </div>
        <div className="bg-white border border-[#D9DED8] rounded-lg p-4">
          <div className="text-xs text-[#4B5B52]">{t('rainfall.kpiAnomaly')}</div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-[#183D32] mt-1">
            {avgAnomaly >= 0 ? `+${avgAnomaly}` : avgAnomaly}%
          </div>
          <div className="text-[11px] text-[#6C7B72] mt-1">{t('rainfall.kpiAnomalySub')}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white border border-[#D9DED8] rounded-lg p-5">
          <h2 className="text-base font-semibold text-[#183D32]">{t('rainfall.dailyChartTitle')}</h2>
          <p className="text-xs text-[#6C7B72] mb-4">{t('rainfall.dailyChartSub')}</p>
          <div className="h-[270px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trendSeries} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E9E4" vertical={false} />
                <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#4B5B52' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#4B5B52' }} axisLine={false} tickLine={false} unit={t('common.mm')} />
                <Tooltip contentStyle={{ backgroundColor: '#FAF8F2', border: '1px solid #D9DED8', borderRadius: 6, fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line type="monotone" dataKey="sikkimMm" name={tLookup('states', 'Sikkim')} stroke="#183D32" strokeWidth={2.2} dot={{ r: 2.5 }} />
                <Line type="monotone" dataKey="meghalayaMm" name={tLookup('states', 'Meghalaya')} stroke="#477A5C" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="assamMm" name={t('rainfall.seriesAssam')} stroke="#87664D" strokeWidth={1.8} dot={false} />
                <Line type="monotone" dataKey="thresholdMm" name={t('dashboard.seriesThreshold')} stroke="#C94040" strokeDasharray="4 4" dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-[#D9DED8] rounded-lg p-5">
          <h2 className="text-base font-semibold text-[#183D32]">{t('rainfall.monthlyChartTitle')}</h2>
          <p className="text-xs text-[#6C7B72] mb-4">{t('rainfall.monthlyChartSub')}</p>
          <div className="h-[270px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={seasonalData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E9E4" vertical={false} />
                <XAxis dataKey="monthLabel" tick={{ fontSize: 11, fill: '#4B5B52' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#4B5B52' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ backgroundColor: '#FAF8F2', border: '1px solid #D9DED8', borderRadius: 6, fontSize: 12 }} />
                <Bar dataKey="avgRainfallMm" name={t('rainfall.seriesAvgMonthly')} fill="#477A5C" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-4 rounded-lg overflow-hidden border border-[#D9DED8] bg-[#183D32] relative min-h-[220px]">
          <img src={STATION_IMG} alt={t('rainfall.stationImgAlt')} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent flex flex-col justify-end p-4 text-[#F5F2E9]">
            <div className="text-xs font-medium text-[#A8BFA5]">{t('rainfall.fieldArchLabel')}</div>
            <div className="text-sm font-semibold mt-0.5">{t('rainfall.fieldArchTitle')}</div>
          </div>
        </div>

        <div className="lg:col-span-8 grid grid-cols-2 sm:grid-cols-3 gap-4">
          <div className="bg-white border border-[#D9DED8] rounded-lg p-4">
            <div className="text-xs text-[#6C7B72]">{t('rainfall.envSoilMoisture')}</div>
            <div className="font-mono tabular-nums text-xl font-semibold text-[#183D32] mt-1">{avgSoil}%</div>
            <div className="text-[11px] text-[#6C7B72] mt-1">{t('rainfall.envSoilSub')}</div>
          </div>
          <div className="bg-white border border-[#D9DED8] rounded-lg p-4">
            <div className="text-xs text-[#6C7B72]">{t('rainfall.envTemp')}</div>
            <div className="font-mono tabular-nums text-xl font-semibold text-[#183D32] mt-1">{avgTemp}°C</div>
            <div className="text-[11px] text-[#6C7B72] mt-1">{t('rainfall.envTempSub')}</div>
          </div>
          <div className="bg-white border border-[#D9DED8] rounded-lg p-4">
            <div className="text-xs text-[#6C7B72]">{t('rainfall.envHumidity')}</div>
            <div className="font-mono tabular-nums text-xl font-semibold text-[#183D32] mt-1">{avgHum}%</div>
            <div className="text-[11px] text-[#6C7B72] mt-1">{t('rainfall.envHumiditySub')}</div>
          </div>
          <div className="bg-white border border-[#D9DED8] rounded-lg p-4">
            <div className="text-xs text-[#6C7B72]">{t('rainfall.envNdvi')}</div>
            <div className="text-sm font-semibold text-[#87664D] mt-1.5">Data unavailable</div>
            <div className="text-[11px] text-[#6C7B72] mt-1">Calibrated Sentinel-2 NDVI requires GEE / rasterio</div>
          </div>
          <div className="bg-white border border-[#D9DED8] rounded-lg p-4">
            <div className="text-xs text-[#6C7B72]">{t('rainfall.envDem')}</div>
            <div className="text-sm font-semibold text-[#235B3C] mt-1.5">Copernicus + SRTM 90m</div>
            <div className="text-[11px] text-[#6C7B72] mt-1">Elevation &amp; slope map data (technical details in Research &amp; Tech)</div>
          </div>
          <div className="bg-white border border-[#D9DED8] rounded-lg p-4">
            <div className="text-xs text-[#6C7B72]">IMD / GPM IMERG Raw</div>
            <div className="text-sm font-semibold text-[#87664D] mt-1.5">Credentials Required</div>
            <div className="text-[11px] text-[#6C7B72] mt-1">Open-Meteo & NASA POWER active instead</div>
          </div>
        </div>
      </div>

      <div className="bg-white border border-[#D9DED8] rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-[#D9DED8]">
          <h2 className="text-base font-semibold text-[#183D32]">{t('rainfall.tableTitle')}</h2>
          <p className="text-xs text-[#6C7B72]">{t('rainfall.tableSub')}</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead>
              <tr className="bg-[#FAF8F2] border-b border-[#D9DED8] text-[12px] text-[#4B5B52]">
                <th className="py-2.5 px-5 font-medium">{t('rainfall.colStation')}</th>
                <th className="py-2.5 px-3 font-medium">{t('common.state')}</th>
                <th className="py-2.5 px-3 font-medium text-right">{t('rainfall.colDaily')}</th>
                <th className="py-2.5 px-3 font-medium text-right">{t('rainfall.colWeekly')}</th>
                <th className="py-2.5 px-3 font-medium text-right">{t('rainfall.colMonthly')}</th>
                <th className="py-2.5 px-3 font-medium text-right">{t('rainfall.colAnomaly')}</th>
                <th className="py-2.5 px-3 font-medium">{t('rainfall.colResolution')}</th>
                <th className="py-2.5 px-5 font-medium">{t('rainfall.colAvailability')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D9DED8]/70">
              {stations.map((st) => (
                <tr key={st.id} className="hover:bg-[#FAF8F2]">
                  <td className="py-3 px-5 font-medium text-[#183D32]">
                    <div>{st.name}</div>
                    <div className="text-[11px] font-normal text-[#6C7B72]">
                      {st.source} · Obs: {st.lastObservedAt ?? 'Data unavailable'}
                    </div>
                  </td>
                  <td className="py-3 px-3 text-[#4B5B52]">{tLookup('states', st.state)}</td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums">{st.dailyMm} {t('common.mm')}</td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums">{st.weeklyMm} {t('common.mm')}</td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums">{st.monthlyMm} {t('common.mm')}</td>
                  <td className={`py-3 px-3 text-right font-mono tabular-nums font-medium ${st.anomalyPct > 15 ? 'text-[#C94040]' : st.anomalyPct > 0 ? 'text-[#9B4614]' : 'text-[#235B3C]'}`}>
                    {st.anomalyPct >= 0 ? `+${st.anomalyPct}` : st.anomalyPct}%
                  </td>
                  <td className="py-3 px-3 text-xs text-[#4B5B52]">{st.spatialResolution}</td>
                  <td className="py-3 px-5 text-xs font-medium whitespace-nowrap">
                    <span className={st.dataKind === 'real_time' ? 'text-[#235B3C]' : 'text-[#87664D]'}>
                      {st.availability}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {comparison && (
        <div className="bg-white border border-[#D9DED8] rounded-lg p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#183D32]">
                GSI Historical Landslide Records by Year & Timestamp Completeness
              </h2>
              <p className="text-xs text-[#6C7B72] mt-0.5 max-w-3xl">
                {comparison.transparencyNote}
              </p>
            </div>
            <div className="flex flex-wrap gap-3 text-xs font-mono tabular-nums">
              <div className="bg-[#FAF8F2] border border-[#D9DED8] rounded px-3 py-1.5">
                <span className="text-[#6C7B72]">Total: </span>
                <strong className="text-[#183D32]">{comparison.completeness.total.toLocaleString()}</strong>
              </div>
              <div className="bg-[#FAF8F2] border border-[#D9DED8] rounded px-3 py-1.5">
                <span className="text-[#6C7B72]">With Year: </span>
                <strong className="text-[#183D32]">{comparison.completeness.with_year.toLocaleString()}</strong>
              </div>
              <div className="bg-[#FAF8F2] border border-[#D9DED8] rounded px-3 py-1.5">
                <span className="text-[#6C7B72]">Exact Date: </span>
                <strong className="text-[#87664D]">{comparison.completeness.with_exact_date.toLocaleString()}</strong>
              </div>
            </div>
          </div>
          {comparison.landslidesByYear.length > 0 && (
            <div className="h-[220px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={comparison.landslidesByYear.slice(-25)} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E9E4" vertical={false} />
                  <XAxis dataKey="year" tick={{ fontSize: 11, fill: '#4B5B52' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#4B5B52' }} axisLine={false} tickLine={false} allowDecimals={false} />
                  <Tooltip contentStyle={{ backgroundColor: '#FAF8F2', border: '1px solid #D9DED8', borderRadius: 6, fontSize: 12 }} />
                  <Bar dataKey="count" name="GSI Records (by Year)" fill="#87664D" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
