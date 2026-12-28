import { useEffect, useRef } from 'react';
import L from 'leaflet';
import type { SatelliteSceneItem } from '../lib/api';
import type { HistoricalLandslideEvent, MonitoredLocation } from '../types/parvatraksha';

interface SatelliteMapProps {
  bbox: [number, number, number, number];
  sentinel2Scenes: SatelliteSceneItem[];
  sentinel1Scenes: SatelliteSceneItem[];
  historicalEvents: HistoricalLandslideEvent[];
  locations: MonitoredLocation[];
  showS2Footprints: boolean;
  showS1Footprints: boolean;
  showGpmTiles: boolean;
  showLandslides: boolean;
  gpmTileDate: string;
  selectedSceneId: string | null;
  onSelectScene?: (scene: SatelliteSceneItem) => void;
  onPickCoord?: (lat: number, lng: number) => void;
  focusCoord?: [number, number] | null;
  heightClass?: string;
}

function esc(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function SatelliteMap({
  bbox,
  sentinel2Scenes,
  sentinel1Scenes,
  historicalEvents,
  locations,
  showS2Footprints,
  showS1Footprints,
  showGpmTiles,
  showLandslides,
  gpmTileDate,
  selectedSceneId,
  onSelectScene,
  onPickCoord,
  focusCoord,
  heightClass = 'h-[430px]',
}: SatelliteMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layersRef = useRef<L.LayerGroup | null>(null);
  const gpmLayerRef = useRef<L.TileLayer | null>(null);
  const onPickCoordRef = useRef(onPickCoord);
  onPickCoordRef.current = onPickCoord;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center: [26.2, 92.6],
      zoom: 7,
      scrollWheelZoom: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map);

    layersRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    map.on('click', (e: L.LeafletMouseEvent) => {
      onPickCoordRef.current?.(Number(e.latlng.lat.toFixed(4)), Number(e.latlng.lng.toFixed(4)));
    });

    return () => {
      map.stop();
      // Prevent Leaflet's uncancelled 250ms _onZoomTransitionEnd timer from firing on a removed map
      (map as unknown as { _animatingZoom?: boolean })._animatingZoom = false;
      map.off();
      map.remove();
      mapRef.current = null;
      layersRef.current = null;
      gpmLayerRef.current = null;
    };
  }, []);

  // Fit bounds when AOI bbox coordinates change
  const [minLng, minLat, maxLng, maxLat] = bbox;
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if ([minLng, minLat, maxLng, maxLat].every(Number.isFinite)) {
      map.fitBounds(
        [
          [minLat, minLng],
          [maxLat, maxLng],
        ],
        { padding: [20, 20], maxZoom: 10 }
      );
    }
  }, [minLng, minLat, maxLng, maxLat]);

  // Pan on focusCoord
  useEffect(() => {
    if (focusCoord && mapRef.current) {
      mapRef.current.setView(focusCoord, 10, { animate: true });
    }
  }, [focusCoord]);

  // Toggle real NASA GIBS IMERG Precipitation Rate WMTS tiles
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (gpmLayerRef.current) {
      map.removeLayer(gpmLayerRef.current);
      gpmLayerRef.current = null;
    }
    if (showGpmTiles && /^\d{4}-\d{2}-\d{2}$/.test(gpmTileDate)) {
      const tileUrl = `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/IMERG_Precipitation_Rate/default/${gpmTileDate}/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png`;
      gpmLayerRef.current = L.tileLayer(tileUrl, {
        opacity: 0.58,
        maxZoom: 12,
        maxNativeZoom: 6,
        attribution: 'NASA GIBS / GPM IMERG Late Run',
      }).addTo(map);
    }
  }, [showGpmTiles, gpmTileDate]);

  // Redraw footprints, stations, AOI box, and historical GSI slides
  useEffect(() => {
    const group = layersRef.current;
    if (!group) return;
    group.clearLayers();

    const [minLng, minLat, maxLng, maxLat] = bbox;
    L.rectangle(
      [
        [minLat, minLng],
        [maxLat, maxLng],
      ],
      {
        color: '#183D32',
        weight: 1.5,
        dashArray: '5 4',
        fill: false,
      }
    ).addTo(group);

    if (showS1Footprints) {
      sentinel1Scenes.forEach((sc) => {
        if (!sc.footprintGeojson) return;
        const isSelected = sc.id === selectedSceneId;
        const layer = L.geoJSON(sc.footprintGeojson as GeoJSON.GeoJsonObject, {
          style: {
            color: isSelected ? '#C94040' : '#4A6FA5',
            weight: isSelected ? 2.6 : 1.4,
            dashArray: '6 4',
            fillColor: '#4A6FA5',
            fillOpacity: isSelected ? 0.16 : 0.05,
          },
        });
        layer.bindPopup(
          `<div style="font-size:12px;line-height:1.45">
            <strong>Sentinel-1 GRD (C-Band SAR)</strong><br/>
            <code>${esc(sc.id)}</code><br/>
            Acquired: <b>${esc(sc.acquiredAt.slice(0, 10))}</b><br/>
            Mode: ${esc(sc.instrumentMode || 'IW')} · Pol: ${esc(sc.polarizations || 'VV, VH')}<br/>
            Orbit: ${esc(sc.orbitState || '—')}<br/>
            <span style="color:#87664D">Metadata live; raw SAR pixels require auth</span>
          </div>`
        );
        layer.on('click', () => onSelectScene?.(sc));
        layer.addTo(group);
      });
    }

    if (showS2Footprints) {
      sentinel2Scenes.forEach((sc) => {
        if (!sc.footprintGeojson) return;
        const isSelected = sc.id === selectedSceneId;
        const cloud = sc.cloudCoverPct ?? 100;
        const stroke = isSelected ? '#183D32' : cloud <= 20 ? '#3D9565' : cloud <= 45 ? '#E9C34A' : '#E87936';
        const layer = L.geoJSON(sc.footprintGeojson as GeoJSON.GeoJsonObject, {
          style: {
            color: stroke,
            weight: isSelected ? 2.8 : 1.5,
            fillColor: stroke,
            fillOpacity: isSelected ? 0.18 : 0.07,
          },
        });
        layer.bindPopup(
          `<div style="font-size:12px;line-height:1.45">
            <strong>Sentinel-2 L2A (Optical)</strong><br/>
            <code>${esc(sc.id)}</code><br/>
            Acquired: <b>${esc(sc.acquiredAt.slice(0, 10))}</b> · Tile: ${esc(sc.mgrsTile || '—')}<br/>
            Cloud Cover: <b>${sc.cloudCoverPct !== null ? `${esc(sc.cloudCoverPct)}%` : 'N/A'}</b><br/>
            Resolution: ${esc(sc.spatialResolution)}
          </div>`
        );
        layer.on('click', () => onSelectScene?.(sc));
        layer.addTo(group);
      });
    }

    if (showLandslides) {
      historicalEvents.slice(0, 200).forEach((ev) => {
        L.circleMarker([ev.lat, ev.lng], {
          radius: 3.5,
          color: '#87664D',
          fillColor: '#87664D',
          fillOpacity: 0.72,
          weight: 1,
        })
          .bindPopup(
            `<div style="font-size:11.5px;line-height:1.4">
              <strong>${esc(ev.location)}</strong><br/>
              ${esc(ev.district)}, ${esc(ev.state)}<br/>
              Year: ${esc(ev.year ?? 'N/A')} · ${esc(ev.landslideType)}<br/>
              Source: ${esc(ev.dataSource)}
            </div>`
          )
          .addTo(group);
      });
    }

    locations.forEach((loc) => {
      L.circleMarker([loc.lat, loc.lng], {
        radius: 5.5,
        color: '#183D32',
        fillColor: '#F5F2E9',
        fillOpacity: 0.95,
        weight: 2,
      })
        .bindPopup(
          `<div style="font-size:11.5px;line-height:1.4">
            <strong>${esc(loc.name)}</strong><br/>
            ${esc(loc.district)}, ${esc(loc.state)}<br/>
            Slope: ${esc(loc.slopeDeg)}° · Elev: ${esc(loc.elevationM)}m<br/>
            GSI slides (15 km): ${esc(loc.historicalCount)}
          </div>`
        )
        .addTo(group);
    });
  }, [
    bbox,
    sentinel2Scenes,
    sentinel1Scenes,
    historicalEvents,
    locations,
    showS2Footprints,
    showS1Footprints,
    showLandslides,
    selectedSceneId,
    onSelectScene,
  ]);

  return (
    <div className="bg-white border border-[#D9DED8] rounded-lg overflow-hidden">
      <div ref={containerRef} className={`w-full ${heightClass} z-0`} />
      <div className="px-4 py-2.5 bg-[#FAF8F2] border-t border-[#D9DED8] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#4B5B52]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 border-2 border-[#3D9565] bg-[#3D9565]/15 inline-block" /> S2 Optical (≤20% cloud)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 border-2 border-dashed border-[#4A6FA5] bg-[#4A6FA5]/10 inline-block" /> S1 C-Band SAR Footprint
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#87664D] inline-block" /> GSI Historical Slide
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full border-2 border-[#183D32] bg-[#F5F2E9] inline-block" /> Monitored Station
          </span>
        </div>
        <span className="text-[#6C7B72]">
          {showGpmTiles ? `NASA GIBS IMERG Layer: ${gpmTileDate} (delayed ~14–36h)` : 'Click map to select analysis coordinates'}
        </span>
      </div>
    </div>
  );
}
