import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import {
  AlertTriangle,
  CheckCircle2,
  CloudRain,
  HelpCircle,
  Info,
  Layers,
  Mountain,
  Satellite,
  ShieldAlert,
} from 'lucide-react';
import {
  HIGHWAY_CORRIDORS,
  MAJOR_RIVERS,
  NORTHEAST_STATES,
} from '../data/northeastData';
import { useI18n } from '../i18n';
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

interface GisMapViewProps {
  locations: MonitoredLocation[];
  historicalEvents: HistoricalLandslideEvent[];
  rainfallStations: RainfallStation[];
  exposedAssets: ExposedAsset[];
  communityReports: CommunityReport[];
  selectedState: string;
  riskFilter?: EffectiveRiskLevel | 'ALL';
  yearFilter?: number | 'ALL';
  heightClass?: string;
  focusCoord?: [number, number] | null;
  showControls?: boolean;
  gpmTileDate?: string | null;
  onSelectLocation?: (loc: MonitoredLocation) => void;
  onSelectState?: (stateName: string) => void;
}

type BasemapMode = 'topo' | 'osm' | 'light';

interface LayerState {
  stateBoundaries: boolean;
  riskZones: boolean;
  historical: boolean;
  rainfall: boolean;
  satellite: boolean;
  highways: boolean;
  rivers: boolean;
  infrastructure: boolean;
  community: boolean;
}

function markerSymbolSvg(level: EffectiveRiskLevel): string {
  if (level === 'unknown') {
    return `<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="#414D46" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6.2a2 2 0 1 1 3.2 1.6c-.7.5-1.2 1-1.2 1.8"/><circle cx="8" cy="12.2" r="0.6" fill="#414D46" stroke="none"/></svg>`;
  }
  if (level === 'very-high') {
    return `<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="#FFFFFF" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2.2L14 13H2L8 2.2Z"/><path d="M8 6.4v3"/><circle cx="8" cy="11.2" r="0.5" fill="#FFFFFF" stroke="none"/></svg>`;
  }
  if (level === 'high') {
    return `<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M8 3.5v5.5"/><circle cx="8" cy="12" r="0.8" fill="#FFFFFF" stroke="none"/></svg>`;
  }
  if (level === 'moderate') {
    return `<svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="#4F3D04" stroke-width="2.1" stroke-linecap="round" aria-hidden="true"><circle cx="8" cy="4.2" r="0.7" fill="#4F3D04" stroke="none"/><path d="M8 7v5"/></svg>`;
  }
  return `<svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 8.5l3 3 6-6.5"/></svg>`;
}

export function GisMapView({
  locations,
  historicalEvents,
  rainfallStations,
  exposedAssets,
  communityReports,
  selectedState,
  riskFilter = 'ALL',
  yearFilter = 'ALL',
  heightClass = 'h-[420px]',
  focusCoord = null,
  showControls = true,
  gpmTileDate = null,
  onSelectLocation,
  onSelectState,
}: GisMapViewProps) {
  const { t, tRisk, tLookup } = useI18n();
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const gpmLayerRef = useRef<L.TileLayer | null>(null);
  const overlayGroupRef = useRef<L.LayerGroup | null>(null);

  const [basemap, setBasemap] = useState<BasemapMode>('topo');
  const [layersOpen, setLayersOpen] = useState(false);
  const [layers, setLayers] = useState<LayerState>({
    stateBoundaries: true,
    riskZones: true,
    historical: true,
    rainfall: false,
    satellite: false,
    highways: true,
    rivers: false,
    infrastructure: false,
    community: true,
  });

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [26.25, 92.2],
      zoom: 6,
      zoomControl: true,
      scrollWheelZoom: true,
    });

    overlayGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.stop();
      // Prevent Leaflet's uncancelled 250ms _onZoomTransitionEnd timer from firing on a removed map
      (map as unknown as { _animatingZoom?: boolean })._animatingZoom = false;
      map.off();
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      gpmLayerRef.current = null;
      overlayGroupRef.current = null;
    };
  }, []);

  // Switch basemap between standard maps and real Esri World Imagery satellite tiles
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }

    const tileConfig: Record<BasemapMode | 'satellite', { url: string; attribution: string; maxZoom: number }> = {
      osm: {
        url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 18,
      },
      topo: {
        url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
        attribution: '&copy; OpenStreetMap, SRTM | &copy; OpenTopoMap',
        maxZoom: 17,
      },
      light: {
        url: 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png',
        attribution: '&copy; OpenStreetMap &copy; CARTO',
        maxZoom: 18,
      },
      satellite: {
        url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        attribution: 'Imagery &copy; Esri, Maxar, Earthstar Geographics',
        maxZoom: 17,
      },
    };

    const cfg = layers.satellite ? tileConfig.satellite : tileConfig[basemap];
    tileLayerRef.current = L.tileLayer(cfg.url, {
      maxZoom: cfg.maxZoom,
      attribution: cfg.attribution,
    }).addTo(map);
    tileLayerRef.current.bringToBack();
  }, [basemap, layers.satellite]);

  // Overlay real NASA GIBS GPM IMERG satellite rainfall tiles when Rainfall switch is ON
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (gpmLayerRef.current) {
      map.removeLayer(gpmLayerRef.current);
      gpmLayerRef.current = null;
    }
    if (layers.rainfall && gpmTileDate && /^\d{4}-\d{2}-\d{2}$/.test(gpmTileDate)) {
      const tileUrl = `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/IMERG_Precipitation_Rate/default/${gpmTileDate}/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png`;
      gpmLayerRef.current = L.tileLayer(tileUrl, {
        opacity: 0.52,
        maxZoom: 12,
        maxNativeZoom: 6,
        attribution: 'Rainfall overlay: NASA GIBS / GPM IMERG',
      }).addTo(map);
    }
  }, [layers.rainfall, gpmTileDate]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (focusCoord) {
      map.flyTo(focusCoord, 11, { duration: 0.7 });
      return;
    }
    if (selectedState === 'ALL') {
      map.flyTo([26.25, 92.2], 6, { duration: 0.7 });
    } else {
      const st = NORTHEAST_STATES.find((s) => s.name === selectedState);
      if (st) {
        map.flyTo(st.center, st.zoom, { duration: 0.7 });
      }
    }
  }, [selectedState, focusCoord]);

  useEffect(() => {
    const group = overlayGroupRef.current;
    if (!group) return;
    group.clearLayers();

    const esc = (v: unknown): string =>
      String(v ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

    const isSat = layers.satellite;

    if (layers.stateBoundaries) {
      NORTHEAST_STATES.forEach((st) => {
        const isSelected = selectedState === st.name;
        const poly = L.polygon(st.boundary, {
          color: isSat ? (isSelected ? '#F2B544' : '#F5F2E9') : isSelected ? '#183D32' : '#477A5C',
          weight: isSelected ? 2.5 : 1.3,
          dashArray: isSelected ? undefined : '4 4',
          fillColor: isSat ? '#F5F2E9' : '#A8BFA5',
          fillOpacity: isSelected ? 0.14 : 0.04,
        }).bindTooltip(`${esc(tLookup('states', st.name))}`, { sticky: true, direction: 'top' });

        if (onSelectState) {
          poly.on('click', () => onSelectState(st.name));
        }
        poly.addTo(group);

        // Permanent crisp state label so all 8 NE states are easy to spot
        const labelColor = isSat
          ? 'color:#F5F2E9;text-shadow:0 1px 3px rgba(0,0,0,0.85);'
          : isSelected
            ? 'color:#183D32;text-shadow:0 0 4px rgba(255,255,255,0.95);'
            : 'color:#2F4F42;text-shadow:0 0 4px rgba(255,255,255,0.95);';
        const stateLabelIcon = L.divIcon({
          className: 'custom-state-label',
          html: `<div style="font-size:${isSelected ? '11.5px' : '10.5px'};font-weight:${isSelected ? 700 : 600};letter-spacing:0.02em;white-space:nowrap;pointer-events:none;transform:translate(-50%,-50%);${labelColor}">${esc(tLookup('states', st.name))}</div>`,
          iconSize: [0, 0],
        });
        L.marker(st.center, {
          icon: stateLabelIcon,
          interactive: false,
          keyboard: false,
          zIndexOffset: -200,
        }).addTo(group);
      });
    }

    if (layers.rivers) {
      MAJOR_RIVERS.forEach((r) => {
        L.polyline(r.points, {
          color: '#3A7B99',
          weight: 2.2,
          opacity: 0.78,
        })
          .bindPopup(`<strong>${esc(r.name)}</strong>`)
          .addTo(group);
      });
    }

    if (layers.highways) {
      HIGHWAY_CORRIDORS.forEach((hw) => {
        L.polyline(hw.points, {
          color: isSat ? '#F2B544' : '#87664D',
          weight: 2.5,
          opacity: 0.85,
          dashArray: '6 4',
        })
          .bindPopup(
            `<div style="font-size:12px;"><strong>${esc(hw.name)}</strong><br/><span>${esc(tLookup('states', hw.state))}</span><br/><span style="color:#4B5B52">${esc(hw.riskNote)}</span></div>`
          )
          .addTo(group);
      });
    }

    if (layers.riskZones) {
      locations
        .filter((l) => {
          if (riskFilter === 'ALL') return true;
          const ev = evaluateLocationRiskStatus(l);
          return ev.effectiveRisk === riskFilter;
        })
        .forEach((loc) => {
          const evaluation = evaluateLocationRiskStatus(loc);
          const meta = getRiskMeta(evaluation.effectiveRisk);
          const labelText =
            evaluation.effectiveRisk === 'unknown'
              ? meta.label
              : tRisk(evaluation.effectiveRisk);

          L.circle([loc.lat, loc.lng], {
            radius: 7500,
            color: meta.color,
            weight: evaluation.isUnknown ? 1.5 : 1,
            dashArray: evaluation.isUnknown ? '5 4' : undefined,
            fillColor: meta.color,
            fillOpacity: evaluation.isUnknown ? 0.12 : 0.18,
          }).addTo(group);

          if (!evaluation.isUnknown && (evaluation.effectiveRisk === 'high' || evaluation.effectiveRisk === 'very-high')) {
            const pulseClass =
              evaluation.effectiveRisk === 'very-high' ? 'risk-pulse-very-high' : 'risk-pulse-high';
            const pulseIcon = L.divIcon({
              className: 'custom-risk-pulse-marker',
              html:
                evaluation.effectiveRisk === 'very-high'
                  ? `<div class="risk-pulse-wrapper ${pulseClass}"><span class="risk-pulse-ring"></span><span class="risk-pulse-ring risk-pulse-ring-delay"></span></div>`
                  : `<div class="risk-pulse-wrapper ${pulseClass}"><span class="risk-pulse-ring"></span></div>`,
              iconSize: [34, 34],
              iconAnchor: [17, 17],
            });
            L.marker([loc.lat, loc.lng], {
              icon: pulseIcon,
              interactive: false,
              keyboard: false,
              zIndexOffset: -50,
            }).addTo(group);
          }

          const size = evaluation.effectiveRisk === 'very-high' ? 24 : 21;
          const borderStyle = evaluation.isUnknown
            ? '2px dashed #414D46'
            : '2px solid #183D32';
          const bgStyle = evaluation.isUnknown ? '#EDF0ED' : meta.color;

          const riskIcon = L.divIcon({
            className: 'custom-risk-symbol-marker',
            html: `<div role="img" aria-label="${esc(labelText)}" style="width:${size}px;height:${size}px;border-radius:9999px;background:${bgStyle};border:${borderStyle};display:flex;align-items:center;justify-content:center;box-shadow:0 1px 4px rgba(0,0,0,0.28);cursor:pointer;">${markerSymbolSvg(evaluation.effectiveRisk)}</div>`,
            iconSize: [size, size],
            iconAnchor: [size / 2, size / 2],
          });

          const marker = L.marker([loc.lat, loc.lng], {
            icon: riskIcon,
            title: `${loc.name} — ${labelText}`,
          });

          marker.bindPopup(
            `<div style="min-width:225px;max-width:270px;font-size:12.5px;line-height:1.45;color:#1D2B24;">
              <div style="font-weight:700;color:#183D32;font-size:13.5px;margin-bottom:2px;">${esc(loc.name)}</div>
              <div style="color:#4B5B52;font-size:11.5px;margin-bottom:7px;">${esc(loc.district)}, ${esc(tLookup('states', loc.state))}</div>
              <div style="display:inline-flex;align-items:center;gap:5px;padding:3px 8px;border-radius:6px;background:${meta.softBg};color:${meta.text};font-weight:700;font-size:12px;margin-bottom:7px;border:1px solid ${meta.color}40;">
                ${esc(labelText)}
              </div>
              <div style="margin-bottom:6px;"><strong style="color:#183D32;">Why:</strong> ${esc(evaluation.reasonSummary)}</div>
              <div style="font-size:11px;color:#4B5B52;border-top:1px solid #D9DED8;padding-top:5px;">
                <div><strong>Source:</strong> ${esc(evaluation.dataSourceLabel)}</div>
                <div><strong>Last updated:</strong> ${esc(evaluation.lastUpdatedLabel)}</div>
              </div>
            </div>`
          );

          if (onSelectLocation) {
            marker.on('click', () => onSelectLocation(loc));
          }
          marker.addTo(group);
        });
    }

    if (layers.historical) {
      historicalEvents
        .filter((ev) => yearFilter === 'ALL' || ev.year === yearFilter)
        .forEach((ev) => {
          const yearLabel = ev.eventDate ?? (ev.year ? `${ev.year}` : 'Date unavailable');
          L.circleMarker([ev.lat, ev.lng], {
            radius: 4.5,
            color: '#FAF8F2',
            weight: 1.4,
            fillColor: '#5B3D28',
            fillOpacity: 0.9,
          })
            .bindPopup(
              `<div style="min-width:200px;font-size:12px;line-height:1.45;">
                <div style="font-size:10.5px;color:#87664D;font-weight:700;">Past landslide record</div>
                <div style="font-weight:700;color:#183D32;">${esc(ev.location)}</div>
                <div style="color:#4B5B52;margin:2px 0;">${esc(tLookup('landslideTypes', ev.landslideType))} · ${esc(yearLabel)}</div>
                <div style="font-size:10.5px;color:#6C7B72;margin-top:4px;"><strong>Source:</strong> ${esc(ev.dataSource)}</div>
              </div>`
            )
            .addTo(group);
        });
    }

    if (layers.rainfall) {
      rainfallStations.forEach((st) => {
        const hasLive = st.availability === 'Real-Time (Open-Meteo)' && Boolean(st.lastObservedAt);
        const rainText = hasLive ? `${st.dailyMm} mm today · ${st.weeklyMm} mm (7 days)` : 'Data unavailable';
        L.circleMarker([st.lat, st.lng], {
          radius: 5.5,
          color: '#1D4E6B',
          weight: 1.5,
          fillColor: hasLive ? '#52A3C7' : '#A9B2AC',
          fillOpacity: 0.92,
        })
          .bindPopup(
            `<div style="font-size:12px;line-height:1.45;">
              <div style="font-size:10.5px;color:#1D4E6B;font-weight:700;">Rainfall station</div>
              <strong>${esc(st.name)}</strong><br/>
              ${esc(rainText)}<br/>
              <span style="font-size:10.5px;color:#6C7B72;"><strong>Source:</strong> ${esc(st.source)}<br/><strong>Last updated:</strong> ${esc(st.lastObservedAt ?? 'Data unavailable')}</span>
            </div>`
          )
          .addTo(group);
      });
    }

    if (layers.infrastructure) {
      exposedAssets.forEach((ast) => {
        const icon = L.divIcon({
          className: 'custom-infra-marker',
          html: `<div style="width:10px;height:10px;background:#183D32;border:2px solid #FAF8F2;transform:rotate(45deg);box-shadow:0 1px 3px rgba(0,0,0,.3);"></div>`,
          iconSize: [10, 10],
          iconAnchor: [5, 5],
        });
        L.marker([ast.lat, ast.lng], { icon })
          .bindPopup(
            `<div style="font-size:12px;">
              <div style="font-size:10.5px;color:#477A5C;font-weight:600;">${esc(tLookup('assetCategories', ast.category))}</div>
              <strong>${esc(ast.name)}</strong><br/>
              <span style="font-size:10.5px;color:#6C7B72;">${esc(ast.dataSource ?? tLookup('verification', ast.verificationStatus))}</span>
            </div>`
          )
          .addTo(group);
      });
    }

    if (layers.community) {
      communityReports.forEach((cr) => {
        const col = cr.status === 'Verified' ? '#3D9565' : cr.status === 'Rejected' ? '#6C7B72' : '#F2B544';
        const statusText =
          cr.status === 'Verified'
            ? t('common.verified')
            : cr.status === 'Rejected'
              ? t('common.rejected')
              : t('common.unverified');
        L.circleMarker([cr.lat, cr.lng], {
          radius: 5.5,
          color: '#183D32',
          weight: 1.2,
          fillColor: col,
          fillOpacity: 0.92,
        })
          .bindPopup(
            `<div style="font-size:12px;max-width:220px;">
              <div style="font-size:10.5px;font-weight:600;color:#87664D;">Community report · ${esc(statusText)}</div>
              <strong>${esc(cr.title)}</strong><br/>
              <span style="color:#4B5B52;">${esc(tLookup('hazardCategories', cr.category))} · ${esc(cr.location)}</span>
            </div>`
          )
          .addTo(group);
      });
    }
  }, [
    locations,
    historicalEvents,
    rainfallStations,
    exposedAssets,
    communityReports,
    layers,
    selectedState,
    riskFilter,
    yearFilter,
    onSelectLocation,
    onSelectState,
    t,
    tRisk,
    tLookup,
  ]);

  const toggleLayer = (key: keyof LayerState) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const quickSwitches: {
    key: keyof LayerState;
    label: string;
    icon: typeof ShieldAlert;
  }[] = [
    { key: 'riskZones', label: 'Risk zones', icon: ShieldAlert },
    { key: 'rainfall', label: 'Rainfall', icon: CloudRain },
    { key: 'historical', label: 'Landslide records', icon: Mountain },
    { key: 'satellite', label: 'Satellite imagery', icon: Satellite },
  ];

  return (
    <div className="w-full rounded-xl overflow-hidden border border-[#D9DED8] bg-white">
      {/* Simple, phone-friendly switches above the map */}
      {showControls && (
        <div className="relative px-3 py-2.5 bg-[#FAF8F2] border-b border-[#D9DED8] flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Map data switches">
            {quickSwitches.map((sw) => {
              const Icon = sw.icon;
              const active = layers[sw.key];
              return (
                <button
                  key={sw.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleLayer(sw.key)}
                  className={`min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors border whitespace-nowrap ${
                    active
                      ? 'bg-[#183D32] text-[#F5F2E9] border-[#183D32]'
                      : 'bg-white text-[#4B5B52] border-[#D9DED8] hover:border-[#477A5C] hover:text-[#183D32]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{sw.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 ml-auto">
            {!layers.satellite && (
              <div className="hidden sm:flex items-center gap-0.5 p-0.5 bg-[#E8ECE7] rounded-md">
                {(['topo', 'osm', 'light'] as BasemapMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setBasemap(mode)}
                    className={`px-2 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                      basemap === mode
                        ? 'bg-white text-[#183D32] shadow-sm'
                        : 'text-[#4B5B52] hover:text-[#183D32]'
                    }`}
                  >
                    {mode === 'topo' ? t('map.topo') : mode === 'osm' ? t('map.osm') : t('map.clean')}
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => setLayersOpen((o) => !o)}
              className="min-h-[34px] px-2.5 py-1.5 text-xs font-medium bg-white border border-[#D9DED8] text-[#183D32] hover:bg-[#ECE8DD] rounded-lg inline-flex items-center gap-1 whitespace-nowrap"
              aria-expanded={layersOpen}
              aria-label={t('map.toggleAria')}
            >
              <Layers className="w-3.5 h-3.5" aria-hidden="true" />
              <span>More</span>
            </button>
          </div>

          {layersOpen && (
            <div className="absolute right-3 top-full mt-1.5 z-[500] bg-white border border-[#D9DED8] rounded-xl p-3.5 shadow-lg w-60 text-xs space-y-2">
              {!layers.satellite && (
                <div className="sm:hidden pb-2 border-b border-[#D9DED8]/70 space-y-1.5">
                  <div className="font-semibold text-[#183D32]">Map style</div>
                  <div className="grid grid-cols-3 gap-1">
                    {(['topo', 'osm', 'light'] as BasemapMode[]).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setBasemap(mode)}
                        className={`py-1.5 text-[11px] font-medium rounded border ${
                          basemap === mode
                            ? 'bg-[#183D32] text-white border-[#183D32]'
                            : 'bg-[#FAF8F2] text-[#4B5B52] border-[#D9DED8]'
                        }`}
                      >
                        {mode === 'topo' ? t('map.topo') : mode === 'osm' ? t('map.osm') : t('map.clean')}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="font-semibold text-[#183D32]">{t('map.overlayTitle')}</div>
              {(
                [
                  ['stateBoundaries', '8 Northeast state outlines'],
                  ['highways', 'Main roads & highways'],
                  ['rivers', 'Major rivers'],
                  ['infrastructure', 'Nearby public places'],
                  ['community', 'Community reports'],
                ] as [keyof LayerState, string][]
              ).map(([key, label]) => (
                <label key={key} className="flex items-center gap-2 text-[#1D2B24] cursor-pointer py-0.5">
                  <input
                    type="checkbox"
                    checked={layers[key]}
                    onChange={() => toggleLayer(key)}
                    className="accent-[#477A5C] rounded w-3.5 h-3.5"
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Map canvas */}
      <div className={`relative w-full ${heightClass} bg-[#E8ECE7]`}>
        <div ref={containerRef} className="w-full h-full z-0" />
      </div>

      {/* Clear legend below map (never covers pins on phones) with icons + labels + colours */}
      <div className="px-3.5 py-2.5 bg-[#FAF8F2] border-t border-[#D9DED8] space-y-1.5 text-[11.5px] text-[#1D2B24]">
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5">
          <span className="inline-flex items-center gap-1 font-medium text-[#235B3C]">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#3D9565]" aria-hidden="true" />
            {t('map.legendLow')}
          </span>
          <span className="inline-flex items-center gap-1 font-medium text-[#7A5E08]">
            <Info className="w-3.5 h-3.5 text-[#C99B17]" aria-hidden="true" />
            {t('map.legendModerate')}
          </span>
          <span className="inline-flex items-center gap-1 font-medium text-[#9B4614]">
            <AlertTriangle className="w-3.5 h-3.5 text-[#E87936]" aria-hidden="true" />
            {t('map.legendHigh')}
          </span>
          <span className="inline-flex items-center gap-1 font-medium text-[#8E2424]">
            <ShieldAlert className="w-3.5 h-3.5 text-[#C94040]" aria-hidden="true" />
            {t('map.legendVeryHigh')}
          </span>
          <span className="inline-flex items-center gap-1 font-medium text-[#414D46]">
            <HelpCircle className="w-3.5 h-3.5 text-[#6C7B72]" aria-hidden="true" />
            Risk unknown
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#4B5B52]">
            <span className="w-2.5 h-2.5 rounded-full bg-[#5B3D28] border border-white" aria-hidden="true" />
            {t('map.legendHistorical')}
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#4B5B52]">
            <span className="w-2.5 h-2.5 rounded-full bg-[#52A3C7] border border-[#1D4E6B]" aria-hidden="true" />
            Rainfall station
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#4B5B52]">
            <span className="w-3.5 h-0.5 bg-[#87664D] inline-block" aria-hidden="true" />
            {t('map.legendCorridor')}
          </span>
        </div>

        {(layers.rainfall || layers.satellite) && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#6C7B72] pt-1 border-t border-[#D9DED8]/60">
            {layers.rainfall && (
              <span>
                Rainfall overlay:{' '}
                {gpmTileDate
                  ? `NASA GIBS GPM IMERG (${gpmTileDate}, delayed ~14–36h)`
                  : 'Satellite rain tile unavailable — showing station points only'}
              </span>
            )}
            {layers.satellite && (
              <span>Satellite basemap: Esri World Imagery (not live video)</span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
