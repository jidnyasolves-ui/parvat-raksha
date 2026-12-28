import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import { useI18n } from '../i18n';
import { exportToCsv, exportToExcel, exportToPdf } from '../lib/exports';
import type {
  CommunityReport,
  ExposedAsset,
  HistoricalLandslideEvent,
  MonitoredLocation,
  RainfallStation,
} from '../types/parvatraksha';

interface ReportsExportsPageProps {
  locations: MonitoredLocation[];
  rainfallStations: RainfallStation[];
  historicalEvents: HistoricalLandslideEvent[];
  exposedAssets: ExposedAsset[];
  communityReports: CommunityReport[];
}

interface ReportDefinition {
  id: string;
  title: string;
  description: string;
  recordCount: number;
  filename: string;
  headers: string[];
  rows: (string | number | null | undefined)[][];
}

export function ReportsExportsPage({
  locations,
  rainfallStations,
  historicalEvents,
  exposedAssets,
  communityReports,
}: ReportsExportsPageProps) {
  const { dict, t, tRisk, tLookup } = useI18n();

  const reports: ReportDefinition[] = [
    {
      id: 'district-risk',
      title: dict.reports.items.districtRiskTitle,
      description: dict.reports.items.districtRiskDesc,
      recordCount: locations.length,
      filename: 'parvatraksha_district_risk_report',
      headers: [
        dict.common.location,
        dict.common.state,
        dict.common.district,
        dict.dashboard.colSlope,
        dict.prediction.elevation,
        dict.dashboard.colSusceptibility,
        dict.dashboard.colTriggerScore,
        dict.dashboard.colRiskClass,
        dict.common.status,
      ],
      rows: locations.map((l) => [
        l.name,
        tLookup('states', l.state),
        l.district,
        l.slopeDeg,
        l.elevationM,
        l.susceptibilityScore,
        l.shortTermWarningScore,
        tRisk(l.riskLevel),
        dict.common.sample,
      ]),
    },
    {
      id: 'rainfall',
      title: dict.reports.items.rainfallTitle,
      description: dict.reports.items.rainfallDesc,
      recordCount: rainfallStations.length,
      filename: 'parvatraksha_rainfall_report',
      headers: [
        dict.rainfall.colStation,
        dict.common.state,
        dict.common.district,
        dict.rainfall.colDaily,
        dict.rainfall.colWeekly,
        dict.rainfall.colMonthly,
        dict.rainfall.colAnomaly,
        dict.rainfall.colAvailability,
      ],
      rows: rainfallStations.map((s) => [
        s.name,
        tLookup('states', s.state),
        s.district,
        s.dailyMm,
        s.weeklyMm,
        s.monthlyMm,
        s.anomalyPct,
        tLookup('verification', s.availability),
      ]),
    },
    {
      id: 'historical',
      title: dict.reports.items.historicalTitle,
      description: dict.reports.items.historicalDesc,
      recordCount: historicalEvents.length,
      filename: 'parvatraksha_historical_inventory',
      headers: [
        dict.history.colEventId,
        dict.common.location,
        dict.common.state,
        dict.common.district,
        dict.common.date,
        dict.common.year,
        dict.common.type,
        dict.history.colMaterial,
        dict.history.modalVerification,
      ],
      rows: historicalEvents.map((e) => [
        e.id,
        e.location,
        tLookup('states', e.state),
        e.district,
        e.eventDate ?? dict.common.unavailable,
        e.year,
        tLookup('landslideTypes', e.landslideType),
        tLookup('materials', e.material),
        tLookup('verification', e.verificationStatus),
      ]),
    },
    {
      id: 'risk-assessment',
      title: dict.reports.items.riskAssessmentTitle,
      description: dict.reports.items.riskAssessmentDesc,
      recordCount: locations.length,
      filename: 'parvatraksha_environmental_risk_assessment',
      headers: [
        dict.common.location,
        dict.common.state,
        dict.prediction.soilCharacteristics,
        dict.prediction.geologyConditions,
        dict.prediction.landCover,
        'NDVI (Baseline Ref.)',
        dict.liveMap.soilMoisture,
        dict.prediction.rain24h,
        dict.prediction.rain72h,
      ],
      rows: locations.map((l) => [
        l.name,
        tLookup('states', l.state),
        l.soilType,
        l.geology,
        l.landCover,
        l.ndvi,
        l.soilMoisturePct,
        l.rainfall24hMm,
        l.rainfall72hMm,
      ]),
    },
    {
      id: 'vulnerability',
      title: dict.reports.items.vulnerabilityTitle,
      description: dict.reports.items.vulnerabilityDesc,
      recordCount: exposedAssets.length,
      filename: 'parvatraksha_vulnerability_report',
      headers: [
        'ID',
        dict.common.location,
        dict.common.type,
        dict.common.state,
        dict.common.district,
        dict.common.km,
        dict.map.popupExposure,
        'Source',
        'Accessed At',
      ],
      rows: exposedAssets.map((a) => [
        a.id,
        a.name,
        tLookup('assetCategories', a.category),
        tLookup('states', a.state),
        a.district,
        a.distanceKm,
        a.estimatedExposure,
        a.dataSource ?? a.verificationStatus,
        a.accessedAt ?? 'Data unavailable',
      ]),
    },
    {
      id: 'community',
      title: dict.reports.items.communityTitle,
      description: dict.reports.items.communityDesc,
      recordCount: communityReports.length,
      filename: 'parvatraksha_community_reports',
      headers: [
        'ID',
        dict.common.description,
        dict.common.type,
        dict.common.state,
        dict.common.district,
        dict.common.location,
        'Lat',
        'Lng',
        dict.common.status,
        dict.common.date,
      ],
      rows: communityReports.map((c) => [
        c.id,
        c.title,
        tLookup('hazardCategories', c.category),
        tLookup('states', c.state),
        c.district,
        c.location,
        c.lat,
        c.lng,
        c.status === 'Verified'
          ? dict.common.verified
          : c.status === 'Rejected'
            ? dict.common.rejected
            : dict.common.unverified,
        c.reportedAt,
      ]),
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#183D32] tracking-tight">
          {dict.reports.title}
        </h1>
        <p className="text-sm text-[#4B5B52] mt-1 max-w-2xl">
          {dict.reports.subtitle}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {reports.map((rep) => (
          <div
            key={rep.id}
            className="bg-white border border-[#D9DED8] rounded-lg p-5 flex flex-col justify-between gap-4"
          >
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <h2 className="text-base font-semibold text-[#183D32]">{rep.title}</h2>
                <span className="font-mono tabular-nums text-xs text-[#6C7B72] shrink-0">
                  {t('common.rows', { count: rep.recordCount })}
                </span>
              </div>
              <p className="text-xs text-[#4B5B52] leading-relaxed">{rep.description}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#D9DED8]/70">
              <button
                type="button"
                onClick={() => exportToCsv(rep.filename, rep.headers, rep.rows)}
                className="px-3 py-1.5 text-xs font-medium bg-[#FAF8F2] border border-[#D9DED8] rounded-md text-[#183D32] hover:bg-[#ECE8DD] inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" /> {dict.common.csv}
              </button>
              <button
                type="button"
                onClick={() => exportToExcel(rep.filename, rep.title, rep.headers, rep.rows)}
                className="px-3 py-1.5 text-xs font-medium bg-[#FAF8F2] border border-[#D9DED8] rounded-md text-[#183D32] hover:bg-[#ECE8DD] inline-flex items-center gap-1.5"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-[#477A5C]" /> {dict.common.downloadExcel}
              </button>
              <button
                type="button"
                onClick={() =>
                  exportToPdf(
                    rep.filename,
                    rep.title,
                    `${dict.brand.name} · ${dict.common.prototype} · ${t('common.records', { count: rep.recordCount })}`,
                    rep.headers,
                    rep.rows
                  )
                }
                className="px-3 py-1.5 text-xs font-medium bg-[#477A5C] hover:bg-[#3A664C] text-white rounded-md inline-flex items-center gap-1.5"
              >
                <FileText className="w-3.5 h-3.5" /> {dict.common.downloadPdf}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
