import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Crosshair,
  HelpCircle,
  Info,
  LocateFixed,
  Satellite,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';
import { GisMapView } from '../components/GisMapView';
import { RiskIndicator } from '../components/RiskIndicator';
import { NORTHEAST_STATES } from '../data/northeastData';
import { useI18n } from '../i18n';
import {
  fetchGpmRainfall,
  fetchStatesDistricts,
  type StateDistrictRecord,
} from '../lib/api';
import {
  evaluateLocationRiskStatus,
  getRiskMeta,
  type EffectiveRiskLevel,
} from '../lib/riskEngine';
import type {
  CommunityReport,
  ExposedAsset,
  HistoricalLandslideEvent,
  MonitoredLocation,
  RainfallStation,
} from '../types/parvatraksha';

interface LiveMapPageProps {
  locations: MonitoredLocation[];
  allLocations?: MonitoredLocation[];
  historicalEvents: HistoricalLandslideEvent[];
  rainfallStations: RainfallStation[];
  exposedAssets: ExposedAsset[];
  communityReports: CommunityReport[];
  selectedState: string;
  selectedDistrict?: string;
  searchQuery?: string;
  onStateChange?: (state: string) => void;
  onDistrictChange?: (district: string) => void;
  onSearchChange?: (query: string) => void;
  onInspectPrediction: (loc: MonitoredLocation) => void;
  onOpenSatellite?: () => void;
  onOpenResearch?: () => void;
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function LiveMapPage({
  locations,
  allLocations,
  historicalEvents,
  rainfallStations,
  exposedAssets,
  communityReports,
  selectedState,
  selectedDistrict = 'ALL',
  searchQuery = '',
  onStateChange,
  onDistrictChange,
  onSearchChange,
  onInspectPrediction,
  onOpenSatellite,
  onOpenResearch,
}: LiveMapPageProps) {
  const { t, tRisk, tLookup, plain } = useI18n();

  const poolLocations = allLocations && allLocations.length > 0 ? allLocations : locations;

  // Local fallbacks if parent doesn't supply state/district/search setters
  const [localState, setLocalState] = useState(selectedState);
  const [localDistrict, setLocalDistrict] = useState(selectedDistrict);
  const [localSearch, setLocalSearch] = useState(searchQuery);

  const effectiveState = onStateChange ? selectedState : localState;
  const effectiveDistrict = onDistrictChange ? selectedDistrict : localDistrict;
  const effectiveSearch = onSearchChange ? searchQuery : localSearch;

  const setStateValue = (val: string) => {
    if (onStateChange) onStateChange(val);
    else setLocalState(val);
    if (onDistrictChange) onDistrictChange('ALL');
    else setLocalDistrict('ALL');
    setFocusCoord(null);
  };

  const setDistrictValue = (val: string) => {
    if (onDistrictChange) onDistrictChange(val);
    else setLocalDistrict(val);
    if (val === 'ALL') {
      setFocusCoord(null);
      return;
    }
    const locMatch = poolLocations.find(
      (l) =>
        (effectiveState === 'ALL' || l.state === effectiveState) &&
        l.district.toLowerCase() === val.toLowerCase()
    );
    if (locMatch) {
      setActiveLoc(locMatch);
      setFocusCoord([locMatch.lat, locMatch.lng]);
      return;
    }
    const slideMatch = historicalEvents.find(
      (e) =>
        (effectiveState === 'ALL' || e.state === effectiveState) &&
        e.district.toLowerCase() === val.toLowerCase()
    );
    if (slideMatch) {
      setActiveLoc(null);
      setFocusCoord([slideMatch.lat, slideMatch.lng]);
    } else {
      setActiveLoc(null);
    }
  };

  const setSearchValue = (val: string) => {
    if (onSearchChange) onSearchChange(val);
    else setLocalSearch(val);
  };

  const [riskFilter, setRiskFilter] = useState<EffectiveRiskLevel | 'ALL'>('ALL');
  const [yearFilter, setYearFilter] = useState<number | 'ALL'>('ALL');
  const [activeLoc, setActiveLoc] = useState<MonitoredLocation | null>(locations[0] ?? null);
  const [focusCoord, setFocusCoord] = useState<[number, number] | null>(null);

  // Explicit user-consent geolocation prompt state
  const [showLocationPrompt, setShowLocationPrompt] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locationNote, setLocationNote] = useState<string | null>(null);

  // Real districts directory (all 113 across 8 NE states) + NASA GIBS GPM tile date
  const [districtDirectory, setDistrictDirectory] = useState<StateDistrictRecord[]>([]);
  const [gpmTileDate, setGpmTileDate] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchStatesDistricts(effectiveState)
      .then((list) => {
        if (active) setDistrictDirectory(list);
      })
      .catch(() => {
        if (active) setDistrictDirectory([]);
      });
    return () => {
      active = false;
    };
  }, [effectiveState]);

  useEffect(() => {
    let active = true;
    fetchGpmRainfall(effectiveState, 7)
      .then((res) => {
        if (active) setGpmTileDate(res?.gibsTileLayer?.defaultDate ?? null);
      })
      .catch(() => {
        if (active) setGpmTileDate(null);
      });
    return () => {
      active = false;
    };
  }, [effectiveState]);

  const districtOptions = useMemo(() => {
    const names = new Set<string>();
    poolLocations
      .filter((l) => effectiveState === 'ALL' || l.state === effectiveState)
      .forEach((l) => names.add(l.district));
    districtDirectory
      .filter((d) => effectiveState === 'ALL' || d.state === effectiveState)
      .forEach((d) => names.add(d.district));
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [poolLocations, districtDirectory, effectiveState]);

  const years = useMemo(
    () =>
      Array.from(
        new Set(historicalEvents.map((e) => e.year).filter((y): y is number => y !== null))
      ).sort((a, b) => b - a),
    [historicalEvents]
  );

  const scopedLocations = useMemo(() => {
    const q = effectiveSearch.trim().toLowerCase();
    return poolLocations.filter((l) => {
      if (effectiveState !== 'ALL' && l.state !== effectiveState) return false;
      if (effectiveDistrict !== 'ALL' && l.district.toLowerCase() !== effectiveDistrict.toLowerCase()) {
        return false;
      }
      if (
        q &&
        !`${l.name} ${l.district} ${l.state} ${l.keyCorridor}`.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [poolLocations, effectiveState, effectiveDistrict, effectiveSearch]);

  useEffect(() => {
    if (effectiveDistrict !== 'ALL' && scopedLocations.length === 0) {
      setActiveLoc(null);
      return;
    }
    if (!activeLoc || !scopedLocations.some((l) => l.id === activeLoc.id)) {
      setActiveLoc(scopedLocations[0] ?? null);
    }
  }, [scopedLocations, effectiveDistrict, activeLoc]);

  const filteredLocations = useMemo(
    () =>
      scopedLocations.filter((l) => {
        if (riskFilter === 'ALL') return true;
        return evaluateLocationRiskStatus(l).effectiveRisk === riskFilter;
      }),
    [scopedLocations, riskFilter]
  );

  const scopedHistorical = useMemo(
    () =>
      historicalEvents.filter((ev) => {
        if (effectiveState !== 'ALL' && ev.state !== effectiveState) return false;
        if (
          effectiveDistrict !== 'ALL' &&
          !ev.district.toLowerCase().includes(effectiveDistrict.toLowerCase().split(' ')[0])
        ) {
          return false;
        }
        return true;
      }),
    [historicalEvents, effectiveState, effectiveDistrict]
  );

  const handleFocus = (loc: MonitoredLocation) => {
    setActiveLoc(loc);
    setFocusCoord([loc.lat, loc.lng]);
  };

  const handleConfirmUseLocation = () => {
    setShowLocationPrompt(false);
    if (!navigator.geolocation || poolLocations.length === 0) {
      setLocationNote(plain.map.locationError);
      return;
    }
    setLocating(true);
    setLocationNote(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        let nearest = poolLocations[0];
        let minKm = haversineKm(latitude, longitude, nearest.lat, nearest.lng);
        for (const loc of poolLocations.slice(1)) {
          const d = haversineKm(latitude, longitude, loc.lat, loc.lng);
          if (d < minKm) {
            minKm = d;
            nearest = loc;
          }
        }
        setActiveLoc(nearest);
        setFocusCoord([nearest.lat, nearest.lng]);
        setLocationNote(
          plain.map.nearestArea
            .replace('{{name}}', `${nearest.name} (${nearest.district}, ${nearest.state})`)
            .replace('{{km}}', String(Math.round(minKm)))
        );
        setLocating(false);
      },
      () => {
        setLocationNote(
          'Location permission was not granted. You can still select your state, district, or search manually above.'
        );
        setLocating(false);
      },
      { timeout: 10000 }
    );
  };

  const activeEval = activeLoc ? evaluateLocationRiskStatus(activeLoc) : null;
  const activeMeta = activeEval ? getRiskMeta(activeEval.effectiveRisk) : null;

  const selectedDistrictHasNoStation =
    effectiveDistrict !== 'ALL' && scopedLocations.length === 0;

  const selectedDistrictSlideCount = selectedDistrictHasNoStation
    ? scopedHistorical.length
    : 0;

  const riskFilterButtons: {
    val: EffectiveRiskLevel | 'ALL';
    label: string;
    icon: typeof ShieldAlert | null;
  }[] = [
    { val: 'ALL', label: t('risk.all'), icon: null },
    { val: 'very-high', label: tRisk('very-high', true), icon: ShieldAlert },
    { val: 'high', label: tRisk('high', true), icon: AlertTriangle },
    { val: 'moderate', label: tRisk('moderate', true), icon: Info },
    { val: 'low', label: tRisk('low', true), icon: CheckCircle2 },
    { val: 'unknown', label: 'Unknown', icon: HelpCircle },
  ];

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#183D32] tracking-tight">
            {plain.map.title}
          </h1>
          <p className="text-sm text-[#4B5B52] mt-1 max-w-2xl">
            Explore all eight Northeast states, switch layers easily, and tap any location to see its risk level, reason, source, and last update.
          </p>
        </div>

        <button
          type="button"
          disabled={locating}
          onClick={() => {
            setLocationNote(null);
            setShowLocationPrompt(true);
          }}
          className="min-h-[40px] px-4 py-2 text-xs sm:text-[13px] font-semibold bg-[#183D32] hover:bg-[#214F41] text-white rounded-lg inline-flex items-center gap-2 transition-colors disabled:opacity-60 whitespace-nowrap"
        >
          <LocateFixed className="w-4 h-4" aria-hidden="true" />
          {locating ? plain.map.findingLocation : 'Use My Location'}
        </button>
      </div>

      {/* Explicit Location Permission Confirmation Box */}
      {showLocationPrompt && (
        <div
          role="dialog"
          aria-labelledby="geo-consent-title"
          className="bg-[#FAF8F2] border border-[#183D32]/30 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm"
        >
          <div className="space-y-1">
            <h2 id="geo-consent-title" className="text-sm font-bold text-[#183D32]">
              Allow location access?
            </h2>
            <p className="text-xs text-[#4B5B52] leading-relaxed max-w-xl">
              ParvatRaksha would like to use your device location once to zoom to the nearest monitored area. Your location is not stored or shared. You can also search manually or pick a state and district below.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleConfirmUseLocation}
              className="px-3.5 py-2 text-xs font-semibold bg-[#477A5C] hover:bg-[#3A664C] text-white rounded-lg whitespace-nowrap"
            >
              Allow &amp; Find Area
            </button>
            <button
              type="button"
              onClick={() => setShowLocationPrompt(false)}
              className="px-3.5 py-2 text-xs font-semibold bg-white border border-[#D9DED8] hover:bg-[#ECE8DD] text-[#4B5B52] rounded-lg whitespace-nowrap"
            >
              Not Now
            </button>
          </div>
        </div>
      )}

      {locationNote && (
        <div
          role="status"
          className="px-4 py-2.5 bg-[#EAF4EE] border border-[#3D9565]/30 rounded-lg text-[13px] text-[#1F5437] flex items-center justify-between gap-2"
        >
          <span>{locationNote}</span>
          <button
            type="button"
            onClick={() => setLocationNote(null)}
            className="p-1 text-[#1F5437] hover:bg-[#3D9565]/10 rounded"
            aria-label="Dismiss message"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* State, District, Manual Search & Risk Filter Bar (phone-friendly grid) */}
      <div className="bg-white border border-[#D9DED8] rounded-xl p-3.5 sm:p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div>
            <label htmlFor="map-state-select" className="block text-[11px] font-semibold text-[#4B5B52] mb-1">
              State (8 Northeast States)
            </label>
            <select
              id="map-state-select"
              value={effectiveState}
              onChange={(e) => setStateValue(e.target.value)}
              className="w-full h-10 px-3 text-xs sm:text-[13px] bg-[#FAF8F2] border border-[#D9DED8] rounded-lg text-[#1D2B24]"
            >
              <option value="ALL">All 8 Northeast States</option>
              {NORTHEAST_STATES.map((st) => (
                <option key={st.code} value={st.name}>
                  {tLookup('states', st.name)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="map-district-select" className="block text-[11px] font-semibold text-[#4B5B52] mb-1">
              District
            </label>
            <select
              id="map-district-select"
              value={effectiveDistrict}
              onChange={(e) => setDistrictValue(e.target.value)}
              className="w-full h-10 px-3 text-xs sm:text-[13px] bg-[#FAF8F2] border border-[#D9DED8] rounded-lg text-[#1D2B24]"
            >
              <option value="ALL">All Districts</option>
              {districtOptions.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2 lg:col-span-1">
            <label htmlFor="map-manual-search" className="block text-[11px] font-semibold text-[#4B5B52] mb-1">
              Search town, district, or road
            </label>
            <div className="relative">
              <Search
                className="w-4 h-4 text-[#6C7B72] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="map-manual-search"
                type="search"
                value={effectiveSearch}
                onChange={(e) => setSearchValue(e.target.value)}
                placeholder="e.g. Gangtok, Tawang, NH-10…"
                className="w-full h-10 pl-9 pr-3 text-xs sm:text-[13px] bg-[#FAF8F2] border border-[#D9DED8] rounded-lg text-[#1D2B24]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="map-year-select" className="block text-[11px] font-semibold text-[#4B5B52] mb-1">
              Past landslide year
            </label>
            <select
              id="map-year-select"
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))}
              className="w-full h-10 px-3 text-xs sm:text-[13px] bg-[#FAF8F2] border border-[#D9DED8] rounded-lg text-[#1D2B24]"
            >
              <option value="ALL">{t('liveMap.allEventYears')}</option>
              {years.map((y) => (
                <option key={y} value={y}>
                  {t('liveMap.historicalYear', { year: y })}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Accessible icon + text risk filter buttons */}
        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#D9DED8]/70">
          <span className="text-[11px] font-semibold text-[#6C7B72] mr-1">Filter by risk:</span>
          {riskFilterButtons.map((btn) => {
            const Icon = btn.icon;
            const active = riskFilter === btn.val;
            return (
              <button
                key={btn.val}
                type="button"
                aria-pressed={active}
                onClick={() => setRiskFilter(btn.val)}
                className={`min-h-[32px] px-2.5 py-1 text-xs font-medium rounded-lg inline-flex items-center gap-1 border transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#183D32] text-[#F5F2E9] border-[#183D32]'
                    : 'bg-[#FAF8F2] text-[#4B5B52] border-[#D9DED8] hover:border-[#477A5C] hover:text-[#183D32]'
                }`}
              >
                {Icon && <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
                <span>{btn.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Map + Location Details Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8">
          <GisMapView
            locations={scopedLocations}
            historicalEvents={scopedHistorical}
            rainfallStations={rainfallStations}
            exposedAssets={exposedAssets}
            communityReports={communityReports}
            selectedState={effectiveState}
            riskFilter={riskFilter}
            yearFilter={yearFilter}
            focusCoord={focusCoord}
            gpmTileDate={gpmTileDate}
            heightClass="h-[460px] sm:h-[560px]"
            onSelectLocation={(loc) => setActiveLoc(loc)}
            onSelectState={(stName) => setStateValue(stName)}
          />
        </div>

        <div className="lg:col-span-4 space-y-4">
          {/* Plain-language Location Details Card */}
          <div className="bg-white border border-[#D9DED8] rounded-xl p-5">
            <div className="text-xs font-semibold text-[#477A5C] mb-1.5">
              Location risk details
            </div>

            {selectedDistrictHasNoStation ? (
              <div className="space-y-3">
                <div>
                  <h2 className="text-lg font-bold text-[#183D32]">{effectiveDistrict}</h2>
                  <div className="text-xs text-[#4B5B52]">
                    {effectiveState === 'ALL' ? 'Northeast India' : tLookup('states', effectiveState)}
                  </div>
                </div>
                <div className="p-3 bg-[#EDF0ED] border border-[#6C7B72]/35 rounded-lg space-y-1.5">
                  <RiskIndicator level="unknown" showIcon />
                  <p className="text-[13px] text-[#1D2B24] leading-snug">
                    No live weather station is connected for this district yet. Showing “Risk unknown” instead of marking it low risk.
                  </p>
                  {selectedDistrictSlideCount > 0 && (
                    <p className="text-xs text-[#4B5B52]">
                      {selectedDistrictSlideCount} past landslide record(s) are shown on the map for reference.
                    </p>
                  )}
                </div>
                <dl className="text-xs text-[#4B5B52] space-y-1 pt-2 border-t border-[#D9DED8]/70">
                  <div>
                    <strong className="text-[#183D32]">Data source:</strong> No live weather station connected
                  </div>
                  <div>
                    <strong className="text-[#183D32]">Last updated:</strong> Data unavailable
                  </div>
                </dl>
              </div>
            ) : activeLoc && activeEval && activeMeta ? (
              <div className="space-y-3.5">
                <div>
                  <h2 className="text-lg font-bold text-[#183D32] leading-snug">
                    {activeLoc.name}
                  </h2>
                  <div className="text-xs text-[#4B5B52]">
                    {activeLoc.district}, {tLookup('states', activeLoc.state)}
                  </div>
                </div>

                {/* Risk level badge with icon + label + color */}
                <div
                  className="p-3.5 rounded-lg border space-y-1"
                  style={{
                    backgroundColor: activeMeta.softBg,
                    borderColor: `${activeMeta.color}55`,
                  }}
                >
                  <RiskIndicator level={activeEval.effectiveRisk} showIcon />
                  <p className="text-[13px] text-[#1D2B24] leading-snug">
                    {activeEval.effectiveRisk === 'unknown'
                      ? activeMeta.shortDesc
                      : activeEval.effectiveRisk === 'very-high'
                        ? plain.riskGuide.veryHighDesc
                        : activeEval.effectiveRisk === 'high'
                          ? plain.riskGuide.highDesc
                          : activeEval.effectiveRisk === 'moderate'
                            ? plain.riskGuide.moderateDesc
                            : plain.riskGuide.lowDesc}
                  </p>
                </div>

                {/* Why this risk level was assigned */}
                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-[#183D32]">
                    Why this risk level was assigned
                  </div>
                  <p className="text-[13px] text-[#1D2B24] leading-relaxed">
                    {activeEval.reasonSummary}
                  </p>
                  <ul className="space-y-1 text-xs text-[#4B5B52] list-disc pl-4">
                    {activeEval.contributingReasons.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                  <div className="text-[11px] text-[#6C7B72] pt-0.5">
                    {plain.riskGuide.systemNote}
                  </div>
                </div>

                {/* Data source & Last updated */}
                <dl className="pt-2.5 border-t border-[#D9DED8]/70 text-xs space-y-1.5">
                  <div>
                    <dt className="font-semibold text-[#4B5B52] inline">Data source: </dt>
                    <dd className="text-[#1D2B24] inline">{activeEval.dataSourceLabel}</dd>
                  </div>
                  <div>
                    <dt className="font-semibold text-[#4B5B52] inline">Last updated: </dt>
                    <dd className="text-[#1D2B24] inline">{activeEval.lastUpdatedLabel}</dd>
                  </div>
                </dl>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onInspectPrediction(activeLoc)}
                    className="w-full py-2.5 px-3 bg-[#477A5C] hover:bg-[#3A664C] text-white text-xs font-semibold rounded-lg transition-colors"
                  >
                    {plain.map.checkAreaRisk}
                  </button>
                  {onOpenSatellite && (
                    <button
                      type="button"
                      onClick={onOpenSatellite}
                      className="w-full py-2.5 px-3 bg-[#FAF8F2] hover:bg-[#ECE8DD] border border-[#D9DED8] text-[#183D32] text-xs font-semibold rounded-lg transition-colors inline-flex items-center justify-center gap-1.5"
                    >
                      <Satellite className="w-3.5 h-3.5 text-[#477A5C]" aria-hidden="true" />
                      {plain.map.checkSatellite}
                    </button>
                  )}
                </div>

                {onOpenResearch && (
                  <button
                    type="button"
                    onClick={onOpenResearch}
                    className="w-full text-center text-[11.5px] font-medium text-[#477A5C] hover:text-[#183D32] hover:underline pt-1"
                  >
                    Technical details are in Research &amp; Tech →
                  </button>
                )}
              </div>
            ) : (
              <p className="text-xs text-[#6C7B72] py-4">{t('liveMap.selectPrompt')}</p>
            )}
          </div>

          {/* Monitored Areas List */}
          <div className="bg-white border border-[#D9DED8] rounded-xl flex flex-col overflow-hidden">
            <div className="px-4 py-3 border-b border-[#D9DED8] text-xs font-semibold text-[#183D32] flex items-center justify-between">
              <span>Monitored locations</span>
              <span className="font-mono tabular-nums text-[#6C7B72]">{filteredLocations.length}</span>
            </div>
            <div className="overflow-y-auto max-h-[260px] divide-y divide-[#D9DED8]/60">
              {filteredLocations.length === 0 ? (
                <div className="p-4 text-xs text-[#6C7B72]">
                  {selectedDistrictHasNoStation
                    ? `No live station is connected for ${effectiveDistrict} yet (Risk unknown).`
                    : t('liveMap.noSitesFilter')}
                </div>
              ) : (
                filteredLocations.map((loc) => {
                  const ev = evaluateLocationRiskStatus(loc);
                  return (
                    <button
                      key={loc.id}
                      type="button"
                      onClick={() => handleFocus(loc)}
                      className={`w-full px-4 py-3 text-left flex items-center justify-between gap-2 hover:bg-[#FAF8F2] transition-colors ${
                        activeLoc?.id === loc.id ? 'bg-[#F5F2E9]' : ''
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-[13px] font-semibold text-[#1D2B24] truncate">
                          {loc.name}
                        </div>
                        <div className="text-[11px] text-[#6C7B72]">
                          {loc.district}, {tLookup('states', loc.state)}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <RiskIndicator level={ev.effectiveRisk} showIcon compact />
                        <Crosshair className="w-3.5 h-3.5 text-[#477A5C]" aria-hidden="true" />
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
