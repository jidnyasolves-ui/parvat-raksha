import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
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
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  Layers,
  Lock,
  Radar,
  RefreshCw,
  Satellite,
  ShieldCheck,
} from 'lucide-react';
import { SatelliteMap } from '../components/SatelliteMap';
import { NORTHEAST_STATES } from '../data/northeastData';
import {
  createSatelliteAnalysisApi,
  fetchGpmRainfall,
  fetchSatelliteAnalyses,
  fetchSatelliteStatus,
  fetchSatelliteWorkflowContext,
  fetchStatesDistricts,
  searchSatelliteCatalog,
  syncSatelliteCatalogsApi,
  verifySatelliteAnalysisApi,
  type GpmRainfallResponse,
  type SatelliteAnalysisRecordItem,
  type SatelliteSceneItem,
  type SatelliteSearchResponse,
  type SatelliteStatusResponse,
  type SatelliteWorkflowContextResponse,
  type StateDistrictRecord,
} from '../lib/api';
import { exportToCsv, exportToPdf } from '../lib/exports';
import type { HistoricalLandslideEvent, MonitoredLocation, UserRole } from '../types/parvatraksha';

interface SatelliteMonitoringPageProps {
  locations: MonitoredLocation[];
  historicalEvents: HistoricalLandslideEvent[];
  selectedState: string;
  role: UserRole;
  isAuthenticated: boolean;
}

type SatTab = 'sentinel2' | 'sentinel1' | 'gpm' | 'workflow';

const VERIFICATION_STATUSES: SatelliteAnalysisRecordItem['verificationStatus'][] = [
  'Unverified Candidate',
  'Under Review',
  'Verified Change',
  'False Positive / Cloud Artifact',
];

function proxyThumb(url: string | null): string | null {
  if (!url) return null;
  if (url.startsWith('https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/') && url.endsWith('/preview.jpg')) {
    return `/api/satellite/image-proxy?url=${encodeURIComponent(url)}`;
  }
  return null;
}

function defaultDateRange(): { start: string; end: string } {
  const end = '2026-12-22';
  const start = '2026-09-01';
  return { start, end };
}

export function SatelliteMonitoringPage({
  locations,
  historicalEvents,
  selectedState,
  role,
  isAuthenticated,
}: SatelliteMonitoringPageProps) {
  const { start: initStart, end: initEnd } = defaultDateRange();
  const [regionState, setRegionState] = useState<string>(selectedState === 'ALL' ? 'Sikkim' : selectedState);
  const [districtFilter, setDistrictFilter] = useState<string>('ALL');
  const [startDate, setStartDate] = useState(initStart);
  const [endDate, setEndDate] = useState(initEnd);
  const [maxCloud, setMaxCloud] = useState(40);
  const [activeTab, setActiveTab] = useState<SatTab>('sentinel2');

  const [statusData, setStatusData] = useState<SatelliteStatusResponse | null>(null);
  const [searchData, setSearchData] = useState<SatelliteSearchResponse | null>(null);
  const [gpmData, setGpmData] = useState<GpmRainfallResponse | null>(null);
  const [districts, setDistricts] = useState<StateDistrictRecord[]>([]);
  const [analyses, setAnalyses] = useState<SatelliteAnalysisRecordItem[]>([]);
  const [workflowCtx, setWorkflowCtx] = useState<SatelliteWorkflowContextResponse | null>(null);

  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  // Map toggles
  const [showS2, setShowS2] = useState(true);
  const [showS1, setShowS1] = useState(true);
  const [showGpmTiles, setShowGpmTiles] = useState(false);
  const [showSlides, setShowSlides] = useState(true);
  const [selectedSceneId, setSelectedSceneId] = useState<string | null>(null);
  const [focusCoord, setFocusCoord] = useState<[number, number] | null>(null);

  // Before/After Sentinel-2 comparison
  const [beforeSceneId, setBeforeSceneId] = useState<string>('');
  const [afterSceneId, setAfterSceneId] = useState<string>('');
  const [splitPct, setSplitPct] = useState(50);

  // Workflow candidate creation
  const [targetLat, setTargetLat] = useState(27.51);
  const [targetLng, setTargetLng] = useState(88.54);
  const [radiusKm, setRadiusKm] = useState(15);
  const [candTitle, setCandTitle] = useState('');
  const [candNotes, setCandNotes] = useState('');
  const [reviewDraft, setReviewDraft] = useState<Record<string, { status: SatelliteAnalysisRecordItem['verificationStatus']; note: string }>>({});

  useEffect(() => {
    if (selectedState !== 'ALL' && selectedState !== regionState) {
      setRegionState(selectedState);
    }
  }, [selectedState]);

  const loadSatelliteData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [status, search, gpm, dists, recs] = await Promise.all([
        fetchSatelliteStatus(),
        searchSatelliteCatalog({
          state: regionState,
          startDate,
          endDate,
          maxCloud,
          limit: 16,
        }),
        fetchGpmRainfall(regionState, 30),
        fetchStatesDistricts(regionState),
        fetchSatelliteAnalyses(regionState === 'ALL' ? undefined : regionState),
      ]);
      setStatusData(status);
      setSearchData(search);
      setGpmData(gpm);
      setDistricts(dists);
      setAnalyses(recs);

      const s2List = search.sentinel2.scenes;
      if (s2List.length >= 2) {
        setAfterSceneId((prev) => (s2List.some((s) => s.id === prev) ? prev : s2List[0].id));
        const sameTileOlder = s2List.find(
          (s, i) => i > 0 && s.mgrsTile && s.mgrsTile === s2List[0].mgrsTile
        );
        setBeforeSceneId((prev) =>
          s2List.some((s) => s.id === prev) ? prev : (sameTileOlder ?? s2List[s2List.length - 1]).id
        );
      } else if (s2List.length === 1) {
        setAfterSceneId(s2List[0].id);
        setBeforeSceneId(s2List[0].id);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to query satellite data services.');
    } finally {
      setLoading(false);
    }
  }, [regionState, startDate, endDate, maxCloud]);

  useEffect(() => {
    void loadSatelliteData();
  }, [loadSatelliteData]);

  // Keep workflow context synced to selected coordinate
  useEffect(() => {
    let active = true;
    fetchSatelliteWorkflowContext({
      state: regionState,
      lat: targetLat,
      lng: targetLng,
      radiusKm,
    })
      .then((res) => {
        if (active) setWorkflowCtx(res);
      })
      .catch(() => {
        // non-fatal
      });
    return () => {
      active = false;
    };
  }, [regionState, targetLat, targetLng, radiusKm]);

  const s2Scenes = searchData?.sentinel2.scenes ?? [];
  const s1Scenes = searchData?.sentinel1.scenes ?? [];
  const gpmGranules = (searchData?.gpmImerg.granules?.length ? searchData.gpmImerg.granules : gpmData?.gpmGranules) ?? [];
  const bbox: [number, number, number, number] = searchData?.bbox ?? [88.0, 27.05, 88.95, 28.15];

  const beforeScene = useMemo(() => s2Scenes.find((s) => s.id === beforeSceneId) ?? null, [s2Scenes, beforeSceneId]);
  const afterScene = useMemo(() => s2Scenes.find((s) => s.id === afterSceneId) ?? null, [s2Scenes, afterSceneId]);

  const filteredLandslides = useMemo(
    () =>
      historicalEvents.filter(
        (e) =>
          (regionState === 'ALL' || e.state === regionState) &&
          (districtFilter === 'ALL' || e.district === districtFilter)
      ),
    [historicalEvents, regionState, districtFilter]
  );

  const filteredStations = useMemo(
    () => locations.filter((l) => regionState === 'ALL' || l.state === regionState),
    [locations, regionState]
  );

  const handleDistrictChange = (distName: string) => {
    setDistrictFilter(distName);
    const matchStation = filteredStations.find(
      (s) => s.district.toLowerCase().includes(distName.toLowerCase().split(' ')[0])
    );
    if (matchStation) {
      setTargetLat(matchStation.lat);
      setTargetLng(matchStation.lng);
      setFocusCoord([matchStation.lat, matchStation.lng]);
    }
  };

  const handleSyncCatalogs = async () => {
    setSyncing(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      await syncSatelliteCatalogsApi(regionState);
      setInfoMsg(`Synced real Sentinel-1, Sentinel-2 & NASA GPM IMERG catalogs for ${regionState} into PostGIS.`);
      await loadSatelliteData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Satellite catalog sync failed.');
    } finally {
      setSyncing(false);
    }
  };

  const handleCreateCandidate = async (e: FormEvent) => {
    e.preventDefault();
    if (!candTitle.trim()) return;
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      await createSatelliteAnalysisApi({
        title: candTitle.trim(),
        state: regionState === 'ALL' ? 'Sikkim' : regionState,
        district: districtFilter === 'ALL' ? (workflowCtx?.nearestStation?.district ?? regionState) : districtFilter,
        lat: targetLat,
        lng: targetLng,
        radiusKm,
        startDate,
        endDate,
        beforeSceneId: beforeScene?.id ?? null,
        afterSceneId: afterScene?.id ?? null,
        sarSceneId: s1Scenes[0]?.id ?? null,
        gpmGranuleId: gpmGranules[0]?.id ?? null,
        cloudCoverBeforePct: beforeScene?.cloudCoverPct ?? null,
        cloudCoverAfterPct: afterScene?.cloudCoverPct ?? null,
        rain7dMm: gpmData?.accumulatedSummary.days7Mm ?? null,
        rain30dMm: gpmData?.accumulatedSummary.days30Mm ?? null,
        slopeDeg: workflowCtx?.nearestStation?.slope_deg ?? null,
        elevationM: workflowCtx?.nearestStation?.elevation_copernicus_m ?? null,
        nearbyGsiCount: workflowCtx?.historicalLandslidesTotalInRadius ?? 0,
        analystNotes: candNotes.trim() || null,
      });
      setCandTitle('');
      setCandNotes('');
      setInfoMsg('Saved candidate analysis record (Unverified Candidate — awaits expert review).');
      setAnalyses(await fetchSatelliteAnalyses(regionState === 'ALL' ? undefined : regionState));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save analysis candidate.');
    }
  };

  const handleVerifyCandidate = async (id: string) => {
    const draft = reviewDraft[id];
    if (!draft) return;
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      await verifySatelliteAnalysisApi(id, draft.status, draft.note);
      setInfoMsg(`Updated verification status for ${id} to "${draft.status}".`);
      setAnalyses(await fetchSatelliteAnalyses(regionState === 'ALL' ? undefined : regionState));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Expert verification failed.');
    }
  };

  const handleDownloadCsv = () => {
    const headers = ['Sensor', 'Scene / Granule ID', 'Date', 'Resolution', 'Cloud % / Mode', 'Processing Status', 'Auth Required', 'Source'];
    const rows = [
      ...s2Scenes.map((s) => [
        'Sentinel-2 L2A', s.id, s.acquiredAt.slice(0, 10), s.spatialResolution,
        s.cloudCoverPct !== null ? `${s.cloudCoverPct}% cloud` : 'N/A', s.processingStatus, s.requiresAuth ? 'Yes' : 'No', s.provider,
      ]),
      ...s1Scenes.map((s) => [
        'Sentinel-1 GRD', s.id, s.acquiredAt.slice(0, 10), s.spatialResolution,
        `${s.instrumentMode || 'IW'} / ${s.polarizations || 'VV,VH'}`, s.processingStatus, 'Yes (raw pixels)', s.provider,
      ]),
      ...gpmGranules.map((g) => [
        'NASA GPM IMERG V07C', g.id, g.obsDate, g.spatialResolution,
        g.runType, 'metadata_synced', 'Yes (NetCDF4)', g.dataSource,
      ]),
    ];
    exportToCsv(`parvatraksha_satellite_report_${regionState}_${endDate}`, headers, rows);
  };

  const handleDownloadPdf = () => {
    const headers = ['Sensor', 'Scene / Granule ID', 'Date', 'Cloud / Mode', 'Status'];
    const rows = [
      ...s2Scenes.slice(0, 10).map((s) => [
        'S2 L2A', s.id, s.acquiredAt.slice(0, 10), s.cloudCoverPct !== null ? `${s.cloudCoverPct}%` : 'N/A', 'Preview Live',
      ]),
      ...s1Scenes.slice(0, 8).map((s) => [
        'S1 GRD SAR', s.id, s.acquiredAt.slice(0, 10), s.polarizations || 'VV,VH', 'Metadata Live',
      ]),
      ...gpmGranules.slice(0, 6).map((g) => [
        'GPM IMERG', g.id, g.obsDate, g.runType, 'Catalog Live',
      ]),
    ];
    exportToPdf(
      `parvatraksha_satellite_report_${regionState}_${endDate}`,
      `Satellite Observation Report — ${regionState}`,
      `Date Window: ${startDate} to ${endDate} · Satellite Observations (NOT confirmed landslide detections or AI predictions)`,
      headers,
      rows
    );
  };

  const handleSelectSceneFromMap = (sc: SatelliteSceneItem) => {
    setSelectedSceneId(sc.id);
    if (sc.collection === 'sentinel-2-l2a') {
      setActiveTab('sentinel2');
      setAfterSceneId(sc.id);
    } else {
      setActiveTab('sentinel1');
    }
  };

  const latestGpmDate = gpmData?.gibsTileLayer.defaultDate ?? gpmGranules[0]?.obsDate ?? '2026-12-20';
  const beforeThumb = proxyThumb(beforeScene?.thumbnailUrl ?? null);
  const afterThumb = proxyThumb(afterScene?.thumbnailUrl ?? null);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#477A5C] mb-1">
            <Satellite className="w-3.5 h-3.5" /> Satellite Observations · Distinct from AI Predictions
          </div>
          <h1 className="text-2xl font-bold text-[#183D32] tracking-tight">
            Satellite Monitoring & Multi-Sensor Analysis
          </h1>
          <p className="text-sm text-[#4B5B52] mt-1 max-w-3xl">
            Real Copernicus Sentinel-1 SAR metadata, Sentinel-2 L2A optical imagery & previews, and NASA GPM IMERG V07C rainfall observations across Northeast India. Satellite passes are delayed (not continuous live video).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {role === 'admin' && (
            <button
              type="button"
              disabled={syncing}
              onClick={() => void handleSyncCatalogs()}
              className="px-3 py-2 text-xs font-medium bg-[#183D32] hover:bg-[#214F41] text-white rounded-md inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              {syncing ? 'Syncing…' : 'Sync to PostGIS'}
            </button>
          )}
          <button
            type="button"
            onClick={handleDownloadCsv}
            className="px-3 py-2 text-xs font-medium bg-white border border-[#D9DED8] rounded-md text-[#1D2B24] hover:bg-[#FAF8F2] inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> Report CSV
          </button>
          <button
            type="button"
            onClick={handleDownloadPdf}
            className="px-3 py-2 text-xs font-medium bg-[#477A5C] hover:bg-[#3A664C] text-white rounded-md inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> Report PDF
          </button>
        </div>
      </div>

      {/* Honest Integration Status Grid */}
      {statusData && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {statusData.integrations.map((item) => {
            const live = item.mode === 'working_live';
            const conf = item.mode === 'configured';
            return (
              <div
                key={item.id}
                className="bg-white border border-[#D9DED8] rounded-lg p-3.5 flex flex-col justify-between gap-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="text-xs font-semibold text-[#183D32] leading-snug">{item.name}</div>
                  <span
                    className={`shrink-0 inline-flex items-center gap-1 text-[10.5px] font-semibold px-1.5 py-0.5 rounded ${
                      live
                        ? 'bg-[#E6F2EB] text-[#235B3C]'
                        : conf
                          ? 'bg-[#FBF4DC] text-[#7A5E08]'
                          : 'bg-[#F4EFE6] text-[#87664D]'
                    }`}
                  >
                    {live ? <CheckCircle2 className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                    {item.label}
                  </span>
                </div>
                <div className="text-[11px] text-[#4B5B52] leading-relaxed">{item.details}</div>
                <div className="text-[10.5px] text-[#6C7B72] font-mono">
                  {item.resolution} · {item.latency}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Alerts */}
      {errorMsg && (
        <div className="p-3 bg-[#F9E7E7] border border-[#C94040]/30 rounded-md text-xs text-[#8E2424]">{errorMsg}</div>
      )}
      {infoMsg && (
        <div className="p-3 bg-[#E6F2EB] border border-[#3D9565]/30 rounded-md text-xs text-[#235B3C]">{infoMsg}</div>
      )}

      {/* Filter Bar */}
      <div className="bg-white border border-[#D9DED8] rounded-lg p-4 flex flex-wrap items-end gap-3">
        <div>
          <label className="block text-[11px] text-[#4B5B52] mb-1">State / AOI</label>
          <select
            value={regionState}
            onChange={(e) => {
              setRegionState(e.target.value);
              setDistrictFilter('ALL');
            }}
            className="h-9 px-2.5 text-xs bg-[#FAF8F2] border border-[#D9DED8] rounded-md min-w-[150px]"
          >
            <option value="ALL">All NE India</option>
            {NORTHEAST_STATES.map((s) => (
              <option key={s.code} value={s.name}>{s.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] text-[#4B5B52] mb-1">District Focus</label>
          <select
            value={districtFilter}
            onChange={(e) => handleDistrictChange(e.target.value)}
            className="h-9 px-2.5 text-xs bg-[#FAF8F2] border border-[#D9DED8] rounded-md min-w-[150px]"
          >
            <option value="ALL">All Districts</option>
            {districts.map((d) => (
              <option key={d.id} value={d.district}>
                {d.district} {d.nrscRank ? `(NRSC #${d.nrscRank})` : ''}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] text-[#4B5B52] mb-1">Start Date</label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="h-9 px-2.5 text-xs bg-[#FAF8F2] border border-[#D9DED8] rounded-md font-mono"
          />
        </div>
        <div>
          <label className="block text-[11px] text-[#4B5B52] mb-1">End Date</label>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="h-9 px-2.5 text-xs bg-[#FAF8F2] border border-[#D9DED8] rounded-md font-mono"
          />
        </div>
        <div className="min-w-[140px]">
          <label className="block text-[11px] text-[#4B5B52] mb-1">
            S2 Max Cloud: <strong className="font-mono text-[#183D32]">{maxCloud}%</strong>
          </label>
          <input
            type="range"
            min={5}
            max={100}
            step={5}
            value={maxCloud}
            onChange={(e) => setMaxCloud(Number(e.target.value))}
            className="w-full accent-[#477A5C]"
          />
        </div>
        <button
          type="button"
          disabled={loading}
          onClick={() => void loadSatelliteData()}
          className="h-9 px-4 text-xs font-medium bg-[#477A5C] hover:bg-[#3A664C] text-white rounded-md inline-flex items-center gap-1.5 ml-auto disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          {loading ? 'Querying…' : 'Query Live Feeds'}
        </button>
      </div>

      {/* Layer Controls + Map */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[#183D32]">
            <Layers className="w-3.5 h-3.5 text-[#477A5C]" /> Map Layers:
          </span>
          {[
            ['Sentinel-2 Optical Footprints', showS2, setShowS2],
            ['Sentinel-1 SAR Footprints', showS1, setShowS1],
            ['NASA GIBS GPM IMERG Rain Tiles', showGpmTiles, setShowGpmTiles],
            ['GSI Historical Slides', showSlides, setShowSlides],
          ].map(([label, checked, setter]) => (
            <label key={label as string} className="inline-flex items-center gap-1.5 cursor-pointer text-[#4B5B52]">
              <input
                type="checkbox"
                checked={checked as boolean}
                onChange={(e) => (setter as (v: boolean) => void)(e.target.checked)}
                className="accent-[#183D32]"
              />
              {label as string}
            </label>
          ))}
        </div>
        <SatelliteMap
          bbox={bbox}
          sentinel2Scenes={s2Scenes}
          sentinel1Scenes={s1Scenes}
          historicalEvents={filteredLandslides}
          locations={filteredStations}
          showS2Footprints={showS2}
          showS1Footprints={showS1}
          showGpmTiles={showGpmTiles}
          showLandslides={showSlides}
          gpmTileDate={latestGpmDate}
          selectedSceneId={selectedSceneId}
          onSelectScene={handleSelectSceneFromMap}
          onPickCoord={(lat, lng) => {
            setTargetLat(lat);
            setTargetLng(lng);
            setActiveTab('workflow');
          }}
          focusCoord={focusCoord}
        />
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 p-1 bg-[#E8ECE7] rounded-lg w-fit">
        {(
          [
            ['sentinel2', `Sentinel-2 Optical (${s2Scenes.length})`],
            ['sentinel1', `Sentinel-1 SAR (${s1Scenes.length})`],
            ['gpm', `NASA GPM Rainfall (${gpmGranules.length})`],
            ['workflow', `Analysis & Verification (${analyses.length})`],
          ] as [SatTab, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id)}
            className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors ${
              activeTab === id ? 'bg-white text-[#183D32] shadow-sm' : 'text-[#4B5B52] hover:text-[#183D32]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: SENTINEL-2 OPTICAL & BEFORE/AFTER COMPARISON */}
      {activeTab === 'sentinel2' && (
        <div className="space-y-5">
          {/* Before / After Comparison Slider */}
          <div className="bg-white border border-[#D9DED8] rounded-lg p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[#183D32]">
                  Sentinel-2 L2A Before & After Image Comparison
                </h2>
                <p className="text-xs text-[#6C7B72]">
                  Select two real ESA Sentinel-2 acquisitions (same MGRS tile recommended for geometric alignment). Previews are true-color L2A quicklooks served directly via Earth-Search.
                </p>
              </div>
              <span className="text-[11px] font-mono text-[#87664D] bg-[#F4EFE6] px-2.5 py-1 rounded">
                NDVI / dNDVI pixels: requires GEE or local rasterio
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-[#4B5B52] mb-1 font-medium">Before Scene (Earlier)</label>
                <select
                  value={beforeSceneId}
                  onChange={(e) => setBeforeSceneId(e.target.value)}
                  className="w-full h-9 px-2.5 bg-[#FAF8F2] border border-[#D9DED8] rounded-md font-mono text-[11px]"
                >
                  {s2Scenes.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.acquiredAt.slice(0, 10)} · {s.mgrsTile || '—'} · {s.cloudCoverPct ?? 'N/A'}% cloud · {s.id}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[#4B5B52] mb-1 font-medium">After Scene (Later)</label>
                <select
                  value={afterSceneId}
                  onChange={(e) => setAfterSceneId(e.target.value)}
                  className="w-full h-9 px-2.5 bg-[#FAF8F2] border border-[#D9DED8] rounded-md font-mono text-[11px]"
                >
                  {s2Scenes.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.acquiredAt.slice(0, 10)} · {s.mgrsTile || '—'} · {s.cloudCoverPct ?? 'N/A'}% cloud · {s.id}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {beforeThumb && afterThumb ? (
              <div className="space-y-2">
                <div className="relative w-full max-w-2xl mx-auto aspect-square sm:aspect-[4/3] bg-[#183D32] rounded-lg overflow-hidden border border-[#D9DED8]">
                  <img
                    src={afterThumb}
                    alt={`After Sentinel-2 ${afterScene?.acquiredAt.slice(0, 10)}`}
                    className="absolute inset-0 w-full h-full object-contain"
                  />
                  <div
                    className="absolute inset-0 overflow-hidden"
                    style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
                  >
                    <img
                      src={beforeThumb}
                      alt={`Before Sentinel-2 ${beforeScene?.acquiredAt.slice(0, 10)}`}
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div
                    className="absolute top-0 bottom-0 w-0.5 bg-[#F2B544] pointer-events-none"
                    style={{ left: `${splitPct}%` }}
                  />
                  <span className="absolute top-2 left-2 bg-black/70 text-[#F5F2E9] text-[10.5px] font-mono px-2 py-0.5 rounded">
                    BEFORE: {beforeScene?.acquiredAt.slice(0, 10)} ({beforeScene?.cloudCoverPct ?? 'N/A'}% cloud)
                  </span>
                  <span className="absolute top-2 right-2 bg-black/70 text-[#F5F2E9] text-[10.5px] font-mono px-2 py-0.5 rounded">
                    AFTER: {afterScene?.acquiredAt.slice(0, 10)} ({afterScene?.cloudCoverPct ?? 'N/A'}% cloud)
                  </span>
                </div>
                <div className="max-w-2xl mx-auto flex items-center gap-3 text-xs text-[#4B5B52]">
                  <span>Before</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={splitPct}
                    onChange={(e) => setSplitPct(Number(e.target.value))}
                    className="flex-1 accent-[#183D32]"
                    aria-label="Before and after comparison slider"
                  />
                  <span>After</span>
                </div>
                {beforeScene?.mgrsTile !== afterScene?.mgrsTile && (
                  <p className="text-[11px] text-[#87664D] text-center">
                    Note: Selected scenes cover different MGRS tiles ({beforeScene?.mgrsTile} vs {afterScene?.mgrsTile}). Pick matching tiles for direct side-by-side terrain comparison.
                  </p>
                )}
              </div>
            ) : (
              <div className="p-8 text-center text-xs text-[#6C7B72] bg-[#FAF8F2] border border-dashed border-[#D9DED8] rounded-md">
                {loading
                  ? 'Loading real Sentinel-2 L2A scenes from Earth-Search STAC…'
                  : 'No public Sentinel-2 preview imagery available for the current date/cloud filter. Try increasing max cloud cover or widening the date range.'}
              </div>
            )}
          </div>

          {/* Scene Gallery */}
          <div className="bg-white border border-[#D9DED8] rounded-lg p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[#183D32]">
                Sentinel-2 L2A Scene Gallery ({searchData?.sentinel2.matched.toLocaleString() ?? 0} total matching in STAC)
              </h2>
              <span className="text-xs text-[#6C7B72]">Source: ESA Copernicus L2A · Earth-Search Public Mirror</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {s2Scenes.map((sc) => {
                const thumb = proxyThumb(sc.thumbnailUrl);
                return (
                  <div
                    key={sc.id}
                    className={`border rounded-lg overflow-hidden bg-[#FAF8F2] flex flex-col ${
                      sc.id === selectedSceneId ? 'border-[#183D32] ring-1 ring-[#183D32]' : 'border-[#D9DED8]'
                    }`}
                  >
                    <div className="aspect-[4/3] bg-[#183D32] relative flex items-center justify-center">
                      {thumb ? (
                        <img src={thumb} alt={sc.id} className="w-full h-full object-cover" loading="lazy" />
                      ) : (
                        <span className="text-[11px] text-[#A8BFA5]">Preview unavailable</span>
                      )}
                      <span
                        className={`absolute top-2 right-2 text-[10px] font-mono px-1.5 py-0.5 rounded font-semibold ${
                          (sc.cloudCoverPct ?? 100) <= 20
                            ? 'bg-[#3D9565] text-white'
                            : (sc.cloudCoverPct ?? 100) <= 45
                              ? 'bg-[#F2B544] text-[#1D2B24]'
                              : 'bg-[#C94040] text-white'
                        }`}
                      >
                        {sc.cloudCoverPct !== null ? `${sc.cloudCoverPct}% cloud` : 'N/A'}
                      </span>
                    </div>
                    <div className="p-3 space-y-1.5 text-[11px] flex-1 flex flex-col justify-between">
                      <div>
                        <div className="font-mono font-semibold text-[#183D32] truncate" title={sc.id}>{sc.id}</div>
                        <div className="text-[#4B5B52]">
                          {sc.acquiredAt.slice(0, 10)} · Tile {sc.mgrsTile || '—'} · {sc.platform}
                        </div>
                        <div className="text-[#6C7B72] line-clamp-2 mt-0.5">{sc.qualityNote}</div>
                      </div>
                      <div className="flex items-center justify-between pt-1.5 border-t border-[#D9DED8]/70">
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => setBeforeSceneId(sc.id)}
                            className="text-[#477A5C] hover:underline font-medium"
                          >
                            Set Before
                          </button>
                          <button
                            type="button"
                            onClick={() => setAfterSceneId(sc.id)}
                            className="text-[#183D32] hover:underline font-medium"
                          >
                            Set After
                          </button>
                        </div>
                        {sc.assetUrl && (
                          <a href={sc.assetUrl} target="_blank" rel="noreferrer" className="text-[#87664D] hover:underline inline-flex items-center gap-0.5">
                            TCI <ExternalLink className="w-2.5 h-2.5" />
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: SENTINEL-1 SAR & DISPLACEMENT READINESS */}
      {activeTab === 'sentinel1' && (
        <div className="space-y-4">
          <div className="bg-[#FAF8F2] border border-[#D9DED8] rounded-lg p-4 flex items-start gap-3 text-xs text-[#4B5B52]">
            <Radar className="w-5 h-5 text-[#4A6FA5] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-semibold text-[#183D32]">
                Sentinel-1 C-Band SAR (Cloud-Penetrating Radar) — Transparent Availability Notice
              </div>
              <p>
                Acquisition dates, orbital pass directions, VV/VH polarization modes, and polygon footprints below are <strong>real live metadata</strong> from ESA Copernicus via Earth-Search STAC ({searchData?.sentinel1.matched.toLocaleString() ?? 0} archived scenes matching this region).
                Raw radar GeoTIFF/SLC imagery and interferometric surface displacement (InSAR mm LOS) require authenticated access (<code className="font-mono">EARTHDATA_TOKEN</code> for ASF HyP3, <code className="font-mono">CDSE_USERNAME</code>/<code className="font-mono">CDSE_PASSWORD</code>, or <code className="font-mono">GEE_SERVICE_ACCOUNT_JSON</code> in the Python FastAPI backend at <code className="font-mono">backend/app/satellite.py</code>). No synthetic radar imagery is displayed.
              </p>
            </div>
          </div>

          <div className="bg-white border border-[#D9DED8] rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#D9DED8] flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#183D32]">Sentinel-1 GRD Acquisitions ({s1Scenes.length} shown)</h2>
              <span className="text-[11px] font-mono text-[#6C7B72]">C-Band 5.405 GHz · Repeat cycle 6–12 days</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[12px]">
                <thead className="bg-[#FAF8F2] border-b border-[#D9DED8] text-[#4B5B52]">
                  <tr>
                    <th className="py-2.5 px-5 font-medium">Scene ID</th>
                    <th className="py-2.5 px-3 font-medium">Acquired</th>
                    <th className="py-2.5 px-3 font-medium">Platform</th>
                    <th className="py-2.5 px-3 font-medium">Mode / Pol</th>
                    <th className="py-2.5 px-3 font-medium">Orbit</th>
                    <th className="py-2.5 px-3 font-medium">Resolution</th>
                    <th className="py-2.5 px-5 font-medium">Pixel Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D9DED8]/70">
                  {s1Scenes.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-xs text-[#6C7B72]">
                        No Sentinel-1 GRD scenes found for this AOI and date range.
                      </td>
                    </tr>
                  ) : (
                    s1Scenes.map((sc) => (
                      <tr
                        key={sc.id}
                        onClick={() => setSelectedSceneId(sc.id)}
                        className={`hover:bg-[#FAF8F2] cursor-pointer ${sc.id === selectedSceneId ? 'bg-[#E6F2EB]/40' : ''}`}
                      >
                        <td className="py-2.5 px-5 font-mono text-[11px] text-[#183D32] whitespace-nowrap">{sc.id}</td>
                        <td className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap">{sc.acquiredAt.slice(0, 10)}</td>
                        <td className="py-2.5 px-3 whitespace-nowrap">{sc.platform}</td>
                        <td className="py-2.5 px-3 font-mono whitespace-nowrap">{sc.instrumentMode || 'IW'} · {sc.polarizations || 'VV,VH'}</td>
                        <td className="py-2.5 px-3 capitalize whitespace-nowrap">{sc.orbitState || '—'}</td>
                        <td className="py-2.5 px-3 text-[#4B5B52] whitespace-nowrap">{sc.spatialResolution}</td>
                        <td className="py-2.5 px-5 text-[#87664D] whitespace-nowrap">
                          <span className="inline-flex items-center gap-1">
                            <Lock className="w-3 h-3" /> Auth required (metadata live)
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: NASA GPM IMERG RAINFALL */}
      {activeTab === 'gpm' && gpmData && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            {[
              ['1-Day Sat. Merged', gpmData.accumulatedSummary.days1Mm],
              ['3-Day Accumulated', gpmData.accumulatedSummary.days3Mm],
              ['7-Day Accumulated', gpmData.accumulatedSummary.days7Mm],
              ['14-Day Accumulated', gpmData.accumulatedSummary.days14Mm],
              ['30-Day Accumulated', gpmData.accumulatedSummary.days30Mm],
            ].map(([label, val]) => (
              <div key={label as string} className="bg-white border border-[#D9DED8] rounded-lg p-4">
                <div className="text-[11px] text-[#4B5B52]">{label as string}</div>
                <div className="font-mono tabular-nums text-xl font-bold text-[#183D32] mt-1">
                  {val} <span className="text-xs font-normal text-[#6C7B72]">mm</span>
                </div>
              </div>
            ))}
          </div>

          <div className="bg-white border border-[#D9DED8] rounded-lg p-5 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-[#183D32]">
                  Daily & Cumulative Satellite-Merged Precipitation ({regionState})
                </h2>
                <p className="text-xs text-[#6C7B72]">
                  {gpmData.accumulatedSummary.archiveSource}. Toggle &ldquo;NASA GIBS GPM IMERG Rain Tiles&rdquo; above the map to overlay actual <code className="font-mono">0.1°</code> GPM precipitation tiles ({latestGpmDate}, delayed ~14–36h).
                </p>
              </div>
              <span className="text-[11px] font-medium text-[#87664D] whitespace-nowrap">
                Raw NetCDF4: {gpmData.rawNetcdfStatus === 'token_configured' ? 'Token Configured' : 'EARTHDATA_TOKEN required'}
              </span>
            </div>
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={gpmData.dailySeries} margin={{ top: 8, right: 16, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E9E4" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 10.5, fill: '#4B5B52' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#4B5B52' }} axisLine={false} tickLine={false} unit=" mm" />
                  <Tooltip contentStyle={{ backgroundColor: '#FAF8F2', border: '1px solid #D9DED8', borderRadius: 6, fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="dailyMm" name="Daily Mean (mm)" fill="#477A5C" radius={[2, 2, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="h-[200px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={gpmData.dailySeries} margin={{ top: 8, right: 16, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E9E4" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 10.5, fill: '#4B5B52' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#4B5B52' }} axisLine={false} tickLine={false} unit=" mm" />
                  <Tooltip contentStyle={{ backgroundColor: '#FAF8F2', border: '1px solid #D9DED8', borderRadius: 6, fontSize: 12 }} />
                  <Line type="monotone" dataKey="cumulativeMm" name="30-Day Cumulative (mm)" stroke="#183D32" strokeWidth={2.2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white border border-[#D9DED8] rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#D9DED8]">
              <h3 className="text-sm font-semibold text-[#183D32]">NASA CMR GPM IMERG Late Run V07C Granules</h3>
              <p className="text-xs text-[#6C7B72]">Delayed ~14–36 hours post-observation; never labeled as live real-time.</p>
            </div>
            <div className="overflow-x-auto max-h-[300px] overflow-y-auto">
              <table className="w-full text-left border-collapse text-[12px]">
                <thead className="sticky top-0 bg-[#FAF8F2] border-b border-[#D9DED8] text-[#4B5B52]">
                  <tr>
                    <th className="py-2 px-5 font-medium">Granule ID</th>
                    <th className="py-2 px-3 font-medium">Obs Date</th>
                    <th className="py-2 px-3 font-medium">Run / Resolution</th>
                    <th className="py-2 px-5 font-medium text-right">GES DISC Link</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D9DED8]/70">
                  {gpmGranules.map((g) => (
                    <tr key={g.id} className="hover:bg-[#FAF8F2]">
                      <td className="py-2 px-5 font-mono text-[11px] text-[#183D32]">{g.id}</td>
                      <td className="py-2 px-3 font-mono tabular-nums whitespace-nowrap">{g.obsDate}</td>
                      <td className="py-2 px-3 text-[#4B5B52] whitespace-nowrap">{g.runType} · {g.spatialResolution}</td>
                      <td className="py-2 px-5 text-right whitespace-nowrap">
                        {g.accessUrl ? (
                          <a href={g.accessUrl} target="_blank" rel="noreferrer" className="text-[#87664D] hover:underline inline-flex items-center gap-1">
                            Auth Required <ExternalLink className="w-3 h-3" />
                          </a>
                        ) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: INTEGRATED LANDSLIDE ANALYSIS & EXPERT VERIFICATION */}
      {activeTab === 'workflow' && (
        <div className="space-y-5">
          <div className="bg-[#FBF4DC] border border-[#E9C34A]/50 rounded-lg p-3.5 flex items-start gap-2.5 text-xs text-[#6B5206]">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <strong>Verification Policy:</strong> This workflow combines satellite scenes, rainfall, DEM terrain, and historical GSI records to flag candidate locations for expert review. <strong>It does NOT claim confirmed landslide detection without human/field validation.</strong>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-6 bg-white border border-[#D9DED8] rounded-lg p-5 space-y-4">
              <h2 className="text-base font-semibold text-[#183D32]">Multi-Sensor Area Context (PostGIS)</h2>
              <div className="grid grid-cols-3 gap-2.5 text-xs">
                <div>
                  <label className="block text-[#6C7B72] mb-1">Lat</label>
                  <input type="number" step="0.01" value={targetLat} onChange={(e) => setTargetLat(Number(e.target.value))} className="w-full h-8 px-2 font-mono bg-[#FAF8F2] border border-[#D9DED8] rounded" />
                </div>
                <div>
                  <label className="block text-[#6C7B72] mb-1">Lng</label>
                  <input type="number" step="0.01" value={targetLng} onChange={(e) => setTargetLng(Number(e.target.value))} className="w-full h-8 px-2 font-mono bg-[#FAF8F2] border border-[#D9DED8] rounded" />
                </div>
                <div>
                  <label className="block text-[#6C7B72] mb-1">Radius (km)</label>
                  <input type="number" min={1} max={100} value={radiusKm} onChange={(e) => setRadiusKm(Number(e.target.value))} className="w-full h-8 px-2 font-mono bg-[#FAF8F2] border border-[#D9DED8] rounded" />
                </div>
              </div>

              {workflowCtx && (
                <dl className="grid grid-cols-2 gap-3 text-xs pt-2 border-t border-[#D9DED8]">
                  <div>
                    <dt className="text-[#6C7B72]">Nearest Monitored Station</dt>
                    <dd className="font-semibold text-[#183D32]">{workflowCtx.nearestStation?.name ?? '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-[#6C7B72]">GSI Slides within {radiusKm} km</dt>
                    <dd className="font-mono font-bold text-[#87664D]">{workflowCtx.historicalLandslidesTotalInRadius}</dd>
                  </div>
                  <div>
                    <dt className="text-[#6C7B72]">Copernicus DEM Elevation / Slope</dt>
                    <dd className="font-mono text-[#1D2B24]">
                      {workflowCtx.nearestStation?.elevation_copernicus_m?.toFixed(0) ?? '—'} m · {workflowCtx.nearestStation?.slope_deg?.toFixed(1) ?? '—'}°
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#6C7B72]">Station 7d Rainfall</dt>
                    <dd className="font-mono text-[#1D2B24]">{workflowCtx.nearestStation?.rain_7d_mm?.toFixed(1) ?? '—'} mm</dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-[#6C7B72]">Linked Satellite Scenes</dt>
                    <dd className="text-[11px] font-mono text-[#4B5B52]">
                      Before: {beforeScene?.id ?? 'None'} · After: {afterScene?.id ?? 'None'} · SAR: {s1Scenes[0]?.id ?? 'None'}
                    </dd>
                  </div>
                </dl>
              )}
            </div>

            <form onSubmit={handleCreateCandidate} className="lg:col-span-6 bg-white border border-[#D9DED8] rounded-lg p-5 space-y-3">
              <div className="flex items-center gap-2 text-[#183D32]">
                <ShieldCheck className="w-4 h-4 text-[#477A5C]" />
                <h2 className="text-base font-semibold">Log Candidate Change for Expert Verification</h2>
              </div>
              <input
                required
                value={candTitle}
                onChange={(e) => setCandTitle(e.target.value)}
                placeholder="e.g., NH-10 Mangan slope vegetation anomaly review"
                className="w-full h-9 px-3 text-xs bg-[#FAF8F2] border border-[#D9DED8] rounded-md"
              />
              <textarea
                rows={3}
                value={candNotes}
                onChange={(e) => setCandNotes(e.target.value)}
                placeholder="Observed visual change, cloud shadow caveats, or field report correlation…"
                className="w-full p-2.5 text-xs bg-[#FAF8F2] border border-[#D9DED8] rounded-md"
              />
              <button
                type="submit"
                disabled={!isAuthenticated}
                className="px-4 py-2 text-xs font-medium bg-[#183D32] hover:bg-[#214F41] text-white rounded-md disabled:opacity-45"
              >
                {isAuthenticated ? 'Save Unverified Candidate' : 'Sign In (Settings) to Log Candidates'}
              </button>
            </form>
          </div>

          <div className="bg-white border border-[#D9DED8] rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#D9DED8]">
              <h3 className="text-sm font-semibold text-[#183D32]">Expert Verification Queue ({analyses.length})</h3>
            </div>
            {analyses.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#6C7B72]">
                No candidate landslide change records logged yet. Select an area on the map and log a candidate above.
              </div>
            ) : (
              <div className="divide-y divide-[#D9DED8]/70">
                {analyses.map((rec) => {
                  const draft = reviewDraft[rec.id] ?? { status: rec.verificationStatus, note: rec.reviewerNotes ?? '' };
                  return (
                    <div key={rec.id} className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
                      <div className="space-y-1 max-w-2xl">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-semibold text-[#477A5C]">{rec.id}</span>
                          <span className="font-semibold text-[#183D32]">{rec.title}</span>
                          <span className="px-2 py-0.5 rounded bg-[#F4EFE6] text-[#87664D] font-medium text-[10.5px]">
                            {rec.verificationStatus}
                          </span>
                        </div>
                        <div className="text-[#4B5B52]">
                          {rec.district}, {rec.state} ({rec.lat.toFixed(3)}°N, {rec.lng.toFixed(3)}°E) · Slope: {rec.slopeDeg ?? '—'}° · 7d Rain: {rec.rain7dMm ?? '—'} mm · GSI ≤{rec.radiusKm}km: <strong>{rec.nearbyGsiCount}</strong>
                        </div>
                        {rec.analystNotes && <div className="text-[#6C7B72]">{rec.analystNotes}</div>}
                        {rec.verifiedBy && (
                          <div className="text-[11px] text-[#235B3C]">
                            Reviewed by {rec.verifiedBy} · {rec.verifiedAt} {rec.reviewerNotes ? `— ${rec.reviewerNotes}` : ''}
                          </div>
                        )}
                      </div>
                      {role === 'admin' && (
                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            value={draft.status}
                            onChange={(e) =>
                              setReviewDraft((p) => ({
                                ...p,
                                [rec.id]: { ...draft, status: e.target.value as SatelliteAnalysisRecordItem['verificationStatus'] },
                              }))
                            }
                            className="h-8 px-2 bg-[#FAF8F2] border border-[#D9DED8] rounded text-[11px]"
                          >
                            {VERIFICATION_STATUSES.map((st) => (
                              <option key={st} value={st}>{st}</option>
                            ))}
                          </select>
                          <input
                            value={draft.note}
                            onChange={(e) =>
                              setReviewDraft((p) => ({ ...p, [rec.id]: { ...draft, note: e.target.value } }))
                            }
                            placeholder="Expert note…"
                            className="h-8 px-2 bg-[#FAF8F2] border border-[#D9DED8] rounded text-[11px] w-40"
                          />
                          <button
                            type="button"
                            onClick={() => void handleVerifyCandidate(rec.id)}
                            className="h-8 px-3 bg-[#477A5C] hover:bg-[#3A664C] text-white rounded text-[11px] font-medium"
                          >
                            Update
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
