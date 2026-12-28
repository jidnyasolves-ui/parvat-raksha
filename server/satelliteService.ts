import { pool } from '../src/db/index.ts';
import { upsertDataSyncLog } from '../src/db/queries.ts';

export const NE_STATE_BBOXES: Record<string, [number, number, number, number]> = {
  ALL: [88.0, 21.9, 97.45, 29.45],
  Sikkim: [88.0, 27.05, 88.95, 28.15],
  Assam: [89.68, 24.13, 96.02, 27.97],
  'Arunachal Pradesh': [91.55, 26.65, 97.45, 29.45],
  Meghalaya: [89.82, 25.03, 92.81, 26.12],
  Manipur: [92.98, 23.83, 94.78, 25.69],
  Mizoram: [92.25, 21.94, 93.44, 24.52],
  Nagaland: [93.33, 25.2, 95.24, 27.05],
  Tripura: [91.15, 22.94, 92.34, 24.53],
};

function fetchWithTimeout(url: string, init: RequestInit = {}, timeoutMs = 15000): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  return fetch(url, {
    ...init,
    signal: ctrl.signal,
    headers: {
      'User-Agent': 'ParvatRaksha/1.0 (SIH 2026 Landslide Research Platform)',
      ...(init.headers ?? {}),
    },
  }).finally(() => clearTimeout(timer));
}

export function getSatelliteCredentialStatus() {
  const hasEarthdata = Boolean(process.env['EARTHDATA_TOKEN']?.trim());
  const hasCdse = Boolean(process.env['CDSE_USERNAME']?.trim() && process.env['CDSE_PASSWORD']?.trim());
  const hasGee = Boolean(process.env['GEE_PROJECT_ID']?.trim() && process.env['GEE_SERVICE_ACCOUNT_JSON']?.trim());
  const hasSentinelHub = Boolean(
    process.env['SENTINELHUB_CLIENT_ID']?.trim() && process.env['SENTINELHUB_CLIENT_SECRET']?.trim()
  );

  return {
    checkedAt: new Date().toISOString(),
    credentialsConfigured: {
      EARTHDATA_TOKEN: hasEarthdata,
      CDSE_CREDENTIALS: hasCdse,
      GEE_SERVICE_ACCOUNT: hasGee,
      SENTINELHUB_OAUTH: hasSentinelHub,
    },
    integrations: [
      {
        id: 'sentinel2_stac',
        name: 'Sentinel-2 L2A Optical (Catalog + Preview Imagery)',
        provider: 'ESA Copernicus via Earth-Search STAC (AWS Public Mirror)',
        mode: 'working_live',
        label: 'Working Live (No API Key)',
        resolution: '10m RGB/NIR · 20m SWIR',
        latency: '1–3 days post-acquisition (optical cloud-limited)',
        details: 'Real scene footprints, cloud cover %, MGRS tiles, public preview.jpg imagery, and COG links.',
        requiredEnvVars: [],
      },
      {
        id: 'sentinel2_ndvi_processing',
        name: 'Sentinel-2 Pixel-wise NDVI / dNDVI Computation',
        provider: 'Google Earth Engine / Python rasterio',
        mode: hasGee ? 'configured' : 'credentials_required',
        label: hasGee ? 'GEE Configured (FastAPI Backend)' : 'Requires GEE or Local Python Backend',
        resolution: '10m (B8 NIR & B4 Red)',
        latency: 'On-demand processing',
        details: 'Requires GEE_PROJECT_ID + GEE_SERVICE_ACCOUNT_JSON or local FastAPI rasterio worker to read COG pixels.',
        requiredEnvVars: ['GEE_PROJECT_ID', 'GEE_SERVICE_ACCOUNT_JSON'],
      },
      {
        id: 'sentinel1_stac',
        name: 'Sentinel-1 GRD C-Band SAR (Metadata & Footprints)',
        provider: 'ESA Copernicus via Earth-Search STAC & CDSE OData',
        mode: 'working_live',
        label: 'Metadata & Footprints Live (No API Key)',
        resolution: '20m×22m (10m pixel spacing, IW VV/VH)',
        latency: '1–3 days post-acquisition (cloud-penetrating)',
        details: 'Real C-Band radar acquisition dates, VV/VH polarization, IW mode, orbit pass, and polygon footprints.',
        requiredEnvVars: [],
      },
      {
        id: 'sentinel1_sar_pixels',
        name: 'Sentinel-1 SAR Backscatter Change & InSAR Displacement',
        provider: 'NASA ASF HyP3 / Copernicus CDSE / Google Earth Engine',
        mode: hasEarthdata || hasCdse || hasGee ? 'configured' : 'credentials_required',
        label: hasEarthdata || hasCdse || hasGee ? 'Credentials Present (FastAPI Ready)' : 'Credentials Required',
        resolution: '10m–20m dB backscatter / InSAR LOS mm',
        latency: 'Delayed (orbital repeat 6–12 days)',
        details: 'Raw Sentinel-1 GeoTIFF/SLC imagery is auth-gated (s3://sentinel-s1-l1c requester-pays or CDSE/ASF/GEE). No fake radar images are generated.',
        requiredEnvVars: ['EARTHDATA_TOKEN', 'CDSE_USERNAME', 'CDSE_PASSWORD'],
      },
      {
        id: 'gpm_imerg_metadata',
        name: 'NASA GPM IMERG V07C (Granule Catalog + GIBS Rain Tiles)',
        provider: 'NASA CMR / NASA GIBS WMTS',
        mode: 'working_live',
        label: 'Working Live (No API Key)',
        resolution: '0.1° × 0.1° (~10 km)',
        latency: 'Delayed ~14–36 hours (Late Run V07C)',
        details: 'Real daily granule availability via NASA CMR plus live precipitation raster map tiles via NASA GIBS WMTS.',
        requiredEnvVars: [],
      },
      {
        id: 'gpm_imerg_netcdf',
        name: 'NASA GPM IMERG Raw NetCDF4 / Zonal Pixel Series',
        provider: 'NASA GES DISC / Google Earth Engine',
        mode: hasEarthdata || hasGee ? 'configured' : 'credentials_required',
        label: hasEarthdata || hasGee ? 'Credentials Present (FastAPI Ready)' : 'Credentials Required',
        resolution: '0.1° × 0.1° daily & half-hourly',
        latency: 'Delayed (~14h Late, ~3.5mo Final)',
        details: 'Direct GES DISC downloads require EARTHDATA_TOKEN. App displays real NASA POWER (GEOSIT) daily precipitation archive alongside GPM metadata.',
        requiredEnvVars: ['EARTHDATA_TOKEN'],
      },
    ],
  };
}

export interface StacSearchOptions {
  collection: 'sentinel-1-grd' | 'sentinel-2-l2a';
  bbox: [number, number, number, number];
  startDate?: string;
  endDate?: string;
  maxCloud?: number;
  limit?: number;
}

export interface NormalizedSatelliteScene {
  id: string;
  collection: 'sentinel-1-grd' | 'sentinel-2-l2a';
  provider: string;
  platform: string;
  acquiredAt: string;
  cloudCoverPct: number | null;
  spatialResolution: string;
  bbox: [number, number, number, number] | null;
  footprintGeojson: unknown | null;
  mgrsTile: string | null;
  polarizations: string | null;
  instrumentMode: string | null;
  orbitState: string | null;
  processingLevel: string;
  processingStatus: string;
  latencyNote: string;
  assetUrl: string | null;
  thumbnailUrl: string | null;
  nirAssetUrl: string | null;
  redAssetUrl: string | null;
  requiresAuth: boolean;
  qualityNote: string;
  dataKind: 'satellite_observation';
}

function sanitizeBbox(raw: [number, number, number, number]): [number, number, number, number] {
  const [minLng, minLat, maxLng, maxLat] = raw;
  if (
    !Number.isFinite(minLng) ||
    !Number.isFinite(minLat) ||
    !Number.isFinite(maxLng) ||
    !Number.isFinite(maxLat) ||
    minLng < 87 ||
    maxLng > 98.5 ||
    minLat < 21 ||
    maxLat > 30.5 ||
    minLng >= maxLng ||
    minLat >= maxLat
  ) {
    return NE_STATE_BBOXES.Sikkim;
  }
  return [minLng, minLat, maxLng, maxLat];
}

export async function searchEarthSearchStac(opts: StacSearchOptions): Promise<{
  matched: number;
  scenes: NormalizedSatelliteScene[];
}> {
  const bbox = sanitizeBbox(opts.bbox);
  const limit = Math.min(Math.max(opts.limit ?? 16, 1), 40);

  const body: Record<string, unknown> = {
    collections: [opts.collection],
    bbox,
    limit,
  };

  if (opts.startDate || opts.endDate) {
    const start = opts.startDate && /^\d{4}-\d{2}-\d{2}$/.test(opts.startDate)
      ? `${opts.startDate}T00:00:00Z`
      : '..';
    const end = opts.endDate && /^\d{4}-\d{2}-\d{2}$/.test(opts.endDate)
      ? `${opts.endDate}T23:59:59Z`
      : '..';
    body['datetime'] = `${start}/${end}`;
  }

  if (opts.collection === 'sentinel-2-l2a' && typeof opts.maxCloud === 'number' && Number.isFinite(opts.maxCloud)) {
    body['query'] = {
      'eo:cloud_cover': { lte: Math.max(0, Math.min(100, opts.maxCloud)) },
    };
  }

  const res = await fetchWithTimeout(
    'https://earth-search.aws.element84.com/v1/search',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    },
    18000
  );

  if (!res.ok) {
    throw new Error(`Earth-Search STAC returned HTTP ${res.status} for ${opts.collection}`);
  }

  const json = (await res.json()) as {
    numberMatched?: number;
    context?: { matched?: number };
    features?: Array<{
      id: string;
      bbox?: number[];
      geometry?: unknown;
      properties?: Record<string, unknown>;
      assets?: Record<string, { href?: string }>;
    }>;
  };

  const matched = Number(json.numberMatched ?? json.context?.matched ?? json.features?.length ?? 0);

  const scenes: NormalizedSatelliteScene[] = (json.features ?? []).map((f) => {
    const p = f.properties ?? {};
    const dt = String(p['datetime'] ?? p['start_datetime'] ?? '').slice(0, 19);
    const bboxArr: [number, number, number, number] | null =
      Array.isArray(f.bbox) && f.bbox.length >= 4
        ? [Number(f.bbox[0]), Number(f.bbox[1]), Number(f.bbox[2]), Number(f.bbox[3])]
        : null;

    if (opts.collection === 'sentinel-1-grd') {
      const pols = Array.isArray(p['sar:polarizations'])
        ? (p['sar:polarizations'] as string[]).join(', ')
        : null;
      const mode = p['sar:instrument_mode'] ? String(p['sar:instrument_mode']) : null;
      const orbit = p['sat:orbit_state'] ? String(p['sat:orbit_state']) : null;
      const resRange = p['sar:resolution_range'];
      const resAz = p['sar:resolution_azimuth'];
      const resolutionStr =
        resRange && resAz ? `${resRange}m×${resAz}m (10m pixel spacing)` : '20m×22m (10m pixel spacing)';
      const rawThumb = f.assets?.['thumbnail']?.href ?? null;
      const safeThumb = rawThumb && rawThumb.startsWith('https://') ? rawThumb : null;

      return {
        id: f.id,
        collection: 'sentinel-1-grd',
        provider: 'ESA Copernicus / Earth-Search STAC (C-Band SAR)',
        platform: String(p['platform'] ?? 'sentinel-1'),
        acquiredAt: dt || 'Unknown',
        cloudCoverPct: null,
        spatialResolution: resolutionStr,
        bbox: bboxArr,
        footprintGeojson: f.geometry ?? null,
        mgrsTile: null,
        polarizations: pols,
        instrumentMode: mode,
        orbitState: orbit,
        processingLevel: 'GRDH (Ground Range Detected)',
        processingStatus: 'metadata_only_sar_auth_required',
        latencyNote: 'Delayed satellite pass (6–12 day repeat cycle; not live video).',
        assetUrl: f.assets?.['vv']?.href ?? f.assets?.['vh']?.href ?? null,
        thumbnailUrl: safeThumb,
        nirAssetUrl: null,
        redAssetUrl: null,
        requiresAuth: true,
        qualityNote: 'All-weather C-Band radar (5.405 GHz) penetrates monsoon cloud cover. Raw GeoTIFF/SLC download requires EARTHDATA_TOKEN, CDSE credentials, or AWS requester-pays.',
        dataKind: 'satellite_observation',
      };
    }

    const cloud = typeof p['eo:cloud_cover'] === 'number' ? Math.round(p['eo:cloud_cover'] * 10) / 10 : null;
    const mgrs = p['mgrs:grid_square']
      ? `${p['mgrs:utm_zone'] ?? ''}${p['mgrs:latitude_band'] ?? ''}${p['mgrs:grid_square'] ?? ''}`
      : null;
    const rawThumb = f.assets?.['thumbnail']?.href ?? null;
    const qualityNote =
      cloud === null
        ? 'Cloud cover metadata absent.'
        : cloud > 50
          ? `High cloud cover (${cloud}%) — optical view obstructed; use Sentinel-1 SAR.`
          : cloud > 20
            ? `Moderate cloud cover (${cloud}%) — partial terrain visibility.`
            : `Low cloud cover (${cloud}%) — suitable for visual comparison & NDVI via GEE/rasterio.`;

    return {
      id: f.id,
      collection: 'sentinel-2-l2a',
      provider: 'ESA Copernicus / Earth-Search STAC (Optical)',
      platform: String(p['platform'] ?? 'sentinel-2'),
      acquiredAt: dt || 'Unknown',
      cloudCoverPct: cloud,
      spatialResolution: '10m (RGB/NIR) · 20m (SWIR)',
      bbox: bboxArr,
      footprintGeojson: f.geometry ?? null,
      mgrsTile: mgrs,
      polarizations: null,
      instrumentMode: 'MSI (Multispectral)',
      orbitState: null,
      processingLevel: 'L2A (Bottom-of-Atmosphere Reflectance)',
      processingStatus: rawThumb ? 'preview_available_ndvi_pending_gee' : 'metadata_only',
      latencyNote: 'Delayed satellite acquisition (typically 1–3 days; not continuous live feed).',
      assetUrl: f.assets?.['visual']?.href ?? null,
      thumbnailUrl: rawThumb,
      nirAssetUrl: f.assets?.['nir']?.href ?? null,
      redAssetUrl: f.assets?.['red']?.href ?? null,
      requiresAuth: false,
      qualityNote,
      dataKind: 'satellite_observation',
    };
  });

  return { matched, scenes };
}

export interface GpmGranuleNormalized {
  id: string;
  datasetId: string;
  obsDate: string;
  timeStart: string;
  updatedAtRemote: string | null;
  spatialResolution: string;
  runType: string;
  latencyNote: string;
  accessUrl: string | null;
  requiresAuth: boolean;
  dataSource: string;
}

export async function searchNasaGpmImergGranules(opts: {
  bbox: [number, number, number, number];
  startDate?: string;
  endDate?: string;
  limit?: number;
}): Promise<GpmGranuleNormalized[]> {
  const bbox = sanitizeBbox(opts.bbox);
  const limit = Math.min(Math.max(opts.limit ?? 14, 1), 30);
  const sp = new URLSearchParams({
    short_name: 'GPM_3IMERGDL',
    bounding_box: bbox.join(','),
    page_size: String(limit),
    sort_key: '-start_date',
  });
  if (opts.startDate && opts.endDate && /^\d{4}-\d{2}-\d{2}$/.test(opts.startDate) && /^\d{4}-\d{2}-\d{2}$/.test(opts.endDate)) {
    sp.set('temporal', `${opts.startDate}T00:00:00Z,${opts.endDate}T23:59:59Z`);
  }

  const res = await fetchWithTimeout(
    `https://cmr.earthdata.nasa.gov/search/granules.json?${sp.toString()}`,
    {},
    15000
  );
  if (!res.ok) {
    throw new Error(`NASA CMR returned HTTP ${res.status}`);
  }

  const data = (await res.json()) as {
    feed?: {
      entry?: Array<{
        producer_granule_id?: string;
        title?: string;
        dataset_id?: string;
        time_start?: string;
        updated?: string;
        links?: Array<{ rel?: string; href?: string }>;
      }>;
    };
  };

  return (data.feed?.entry ?? []).map((e) => {
    const start = String(e.time_start ?? '');
    const obsDate = start.slice(0, 10) || 'Unknown';
    const dataLink = (e.links ?? []).find(
      (l) => l.rel?.includes('/data#') && l.href?.startsWith('https://')
    )?.href ?? null;
    return {
      id: String(e.producer_granule_id ?? e.title ?? `GPM-${obsDate}`),
      datasetId: String(e.dataset_id ?? 'GPM IMERG Late Precipitation L3 1 day 0.1° V07'),
      obsDate,
      timeStart: start,
      updatedAtRemote: e.updated ?? null,
      spatialResolution: '0.1° × 0.1° (~10 km)',
      runType: 'Late Run (V07C)',
      latencyNote: 'Satellite Late Run product is delayed ~14–36 hours; raw NetCDF4 requires EARTHDATA_TOKEN.',
      accessUrl: dataLink,
      requiresAuth: true,
      dataSource: 'NASA GES DISC / CMR (GPM_3IMERGDL V07C)',
    };
  });
}

export async function syncAllSatelliteCatalogs(regionKey = 'Sikkim') {
  const start = Date.now();
  const bbox = NE_STATE_BBOXES[regionKey] ?? NE_STATE_BBOXES.Sikkim;
  const errors: string[] = [];
  let s1Saved = 0;
  let s2Saved = 0;
  let gpmSaved = 0;
  let latestS1 = '';
  let latestS2 = '';
  let latestGpm = '';

  // 1. Sentinel-2 L2A (with preview.jpg & Polygon footprints)
  try {
    const s2 = await searchEarthSearchStac({
      collection: 'sentinel-2-l2a',
      bbox,
      maxCloud: 60,
      limit: 18,
    });
    for (const sc of s2.scenes) {
      await pool.query(
        `INSERT INTO satellite_observations (
          id, provider, collection, platform, acquired_at, cloud_cover_pct,
          spatial_resolution, coverage_region,
          bbox_min_lng, bbox_min_lat, bbox_max_lng, bbox_max_lat, footprint_geojson,
          mgrs_tile, polarizations, instrument_mode, orbit_state,
          processing_level, processing_status, latency_note, asset_url, thumbnail_url,
          requires_auth, quality_note, data_kind, accessed_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,'real_historical',NOW())
        ON CONFLICT (id) DO UPDATE SET
          cloud_cover_pct = EXCLUDED.cloud_cover_pct,
          footprint_geojson = EXCLUDED.footprint_geojson,
          processing_status = EXCLUDED.processing_status,
          latency_note = EXCLUDED.latency_note,
          thumbnail_url = EXCLUDED.thumbnail_url,
          asset_url = EXCLUDED.asset_url,
          quality_note = EXCLUDED.quality_note,
          accessed_at = NOW()`,
        [
          sc.id, sc.provider, sc.collection, sc.platform, sc.acquiredAt, sc.cloudCoverPct,
          sc.spatialResolution, regionKey === 'ALL' ? 'Northeast India' : regionKey,
          sc.bbox?.[0] ?? null, sc.bbox?.[1] ?? null, sc.bbox?.[2] ?? null, sc.bbox?.[3] ?? null,
          sc.footprintGeojson ? JSON.stringify(sc.footprintGeojson) : null,
          sc.mgrsTile, sc.polarizations, sc.instrumentMode, sc.orbitState,
          sc.processingLevel, sc.processingStatus, sc.latencyNote, sc.assetUrl, sc.thumbnailUrl,
          sc.requiresAuth, sc.qualityNote,
        ]
      );
      if (sc.acquiredAt.slice(0, 10) > latestS2) latestS2 = sc.acquiredAt.slice(0, 10);
      s2Saved += 1;
    }
  } catch (err) {
    errors.push(`S2: ${err instanceof Error ? err.message : String(err)}`);
  }

  // 2. Sentinel-1 GRD C-Band SAR (real footprints + VV/VH metadata)
  try {
    const s1 = await searchEarthSearchStac({
      collection: 'sentinel-1-grd',
      bbox,
      limit: 14,
    });
    for (const sc of s1.scenes) {
      await pool.query(
        `INSERT INTO satellite_observations (
          id, provider, collection, platform, acquired_at, cloud_cover_pct,
          spatial_resolution, coverage_region,
          bbox_min_lng, bbox_min_lat, bbox_max_lng, bbox_max_lat, footprint_geojson,
          mgrs_tile, polarizations, instrument_mode, orbit_state,
          processing_level, processing_status, latency_note, asset_url, thumbnail_url,
          requires_auth, quality_note, data_kind, accessed_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,'real_historical',NOW())
        ON CONFLICT (id) DO UPDATE SET
          footprint_geojson = EXCLUDED.footprint_geojson,
          polarizations = EXCLUDED.polarizations,
          instrument_mode = EXCLUDED.instrument_mode,
          orbit_state = EXCLUDED.orbit_state,
          processing_status = EXCLUDED.processing_status,
          latency_note = EXCLUDED.latency_note,
          quality_note = EXCLUDED.quality_note,
          accessed_at = NOW()`,
        [
          sc.id, sc.provider, sc.collection, sc.platform, sc.acquiredAt, null,
          sc.spatialResolution, regionKey === 'ALL' ? 'Northeast India' : regionKey,
          sc.bbox?.[0] ?? null, sc.bbox?.[1] ?? null, sc.bbox?.[2] ?? null, sc.bbox?.[3] ?? null,
          sc.footprintGeojson ? JSON.stringify(sc.footprintGeojson) : null,
          null, sc.polarizations, sc.instrumentMode, sc.orbitState,
          sc.processingLevel, sc.processingStatus, sc.latencyNote, sc.assetUrl, sc.thumbnailUrl,
          true, sc.qualityNote,
        ]
      );
      if (sc.acquiredAt.slice(0, 10) > latestS1) latestS1 = sc.acquiredAt.slice(0, 10);
      s1Saved += 1;
    }
  } catch (err) {
    errors.push(`S1: ${err instanceof Error ? err.message : String(err)}`);
  }

  // 3. NASA GPM IMERG V07C Granules (public NASA CMR catalog)
  try {
    const granules = await searchNasaGpmImergGranules({ bbox, limit: 15 });
    for (const g of granules) {
      await pool.query(
        `INSERT INTO gpm_imerg_granules (
          id, dataset_id, obs_date, time_start, updated_at_remote,
          spatial_resolution, run_type, latency_note, access_url, requires_auth, data_source, accessed_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,NOW())
        ON CONFLICT (id) DO UPDATE SET
          updated_at_remote = EXCLUDED.updated_at_remote,
          latency_note = EXCLUDED.latency_note,
          access_url = EXCLUDED.access_url,
          accessed_at = NOW()`,
        [
          g.id, g.datasetId, g.obsDate, g.timeStart, g.updatedAtRemote,
          g.spatialResolution, g.runType, g.latencyNote, g.accessUrl, g.requiresAuth, g.dataSource,
        ]
      );
      if (g.obsDate > latestGpm) latestGpm = g.obsDate;
      gpmSaved += 1;
    }
  } catch (err) {
    errors.push(`GPM: ${err instanceof Error ? err.message : String(err)}`);
  }

  // Update data_sync_logs transparently
  await upsertDataSyncLog({
    sourceId: 'copernicus_sentinel2',
    name: 'Sentinel-2 L2A Satellite Imagery Catalog & Previews',
    provider: 'ESA Copernicus / Earth-Search STAC',
    category: 'Satellite',
    dataKind: 'real_historical',
    status: s2Saved > 0 ? 'success' : 'error',
    endpointUrl: 'https://earth-search.aws.element84.com/v1/search',
    spatialResolution: '10m (RGB/NIR), 20m (SWIR)',
    temporalCoverage: 'Live STAC search across all 8 NE states',
    units: 'Cloud cover %, L2A Reflectance',
    recordsFetched: s2Saved,
    lastAttemptAt: new Date(),
    lastSuccessAt: s2Saved > 0 ? new Date() : null,
    lastObservationDate: latestS2 || null,
    latencyMs: Date.now() - start,
    missingDataWarning: 'Public preview.jpg imagery works without keys. Calibrated pixel-wise NDVI/dNDVI requires GEE or local Python rasterio.',
    notes: 'Synced real Sentinel-2 L2A footprints, cloud cover %, and preview URLs.',
  });

  await upsertDataSyncLog({
    sourceId: 'asf_sar',
    name: 'Copernicus Sentinel-1 GRD C-Band SAR (Metadata & Footprints)',
    provider: 'ESA Copernicus / Earth-Search STAC & NASA ASF',
    category: 'Satellite',
    dataKind: 'real_historical',
    status: s1Saved > 0 ? 'partial' : 'credentials_required',
    endpointUrl: 'https://earth-search.aws.element84.com/v1/search',
    spatialResolution: '20m×22m (10m pixel spacing, IW VV/VH)',
    temporalCoverage: '2014–present (delayed 6–12d repeat)',
    units: 'dB backscatter / InSAR coherence',
    recordsFetched: s1Saved,
    lastAttemptAt: new Date(),
    lastSuccessAt: s1Saved > 0 ? new Date() : null,
    lastObservationDate: latestS1 || null,
    latencyMs: Date.now() - start,
    missingDataWarning: 'Scene footprints & VV/VH metadata are live. Raw SAR raster pixels & InSAR displacement require EARTHDATA_TOKEN, CDSE credentials, or GEE.',
    notes: 'Synced real Sentinel-1 GRD metadata without generating synthetic radar images.',
  });

  await upsertDataSyncLog({
    sourceId: 'nasa_gpm_imerg',
    name: 'NASA GPM IMERG V07C Precipitation Granules & GIBS Tiles',
    provider: 'NASA GES DISC / CMR / GIBS WMTS',
    category: 'Rainfall',
    dataKind: 'real_historical',
    status: gpmSaved > 0 ? 'partial' : 'credentials_required',
    endpointUrl: 'https://cmr.earthdata.nasa.gov/search/granules.json',
    spatialResolution: '0.1° × 0.1° (~10 km)',
    temporalCoverage: '2000–present (Late Run ~14–36h delay)',
    units: 'mm/day, mm/hr',
    recordsFetched: gpmSaved,
    lastAttemptAt: new Date(),
    lastSuccessAt: gpmSaved > 0 ? new Date() : null,
    lastObservationDate: latestGpm || null,
    latencyMs: Date.now() - start,
    missingDataWarning: 'Granule catalog & GIBS map tiles are live with no key. Raw NetCDF4 pixel extraction requires EARTHDATA_TOKEN or GEE.',
    notes: 'Synced real GPM_3IMERGDL V07C daily granule metadata.',
  });

  return { s1Saved, s2Saved, gpmSaved, latestS1, latestS2, latestGpm, errors };
}
