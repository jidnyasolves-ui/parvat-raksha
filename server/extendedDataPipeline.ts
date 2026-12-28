import { pool } from '../src/db/index.ts';
import { upsertDataSyncLog } from '../src/db/queries.ts';

const STATE_CODES: Record<string, string> = {
  Sikkim: 'SK',
  Assam: 'AS',
  'Arunachal Pradesh': 'AR',
  Meghalaya: 'ML',
  Manipur: 'MN',
  Mizoram: 'MZ',
  Nagaland: 'NL',
  Tripura: 'TR',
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

// 1. Populate states_districts from real NRSC 2023 rankings + real GSI PostGIS counts
export async function syncStatesDistricts() {
  const start = Date.now();
  await pool.query(`
    INSERT INTO states_districts (state, state_code, district, is_pilot_region, nrsc_rank, gsi_slide_count, bbox_xmin, bbox_ymin, bbox_xmax, bbox_ymax, population_note, data_source, temporal_coverage, accessed_at)
    SELECT
      n.state,
      COALESCE(
        CASE n.state
          WHEN 'Sikkim' THEN 'SK'
          WHEN 'Assam' THEN 'AS'
          WHEN 'Arunachal Pradesh' THEN 'AR'
          WHEN 'Meghalaya' THEN 'ML'
          WHEN 'Manipur' THEN 'MN'
          WHEN 'Mizoram' THEN 'MZ'
          WHEN 'Nagaland' THEN 'NL'
          WHEN 'Tripura' THEN 'TR'
          ELSE 'NE'
        END, 'NE'
      ),
      n.district,
      (n.state = 'Sikkim'),
      n.rank,
      COALESCE((
        SELECT COUNT(*)::int FROM historical_landslides h
        WHERE lower(h.state) = lower(n.state)
          AND (lower(h.district) = lower(n.district) OR lower(h.district) LIKE '%' || lower(split_part(n.district, ' ', 1)) || '%')
      ), 0),
      n.bbox_xmin, n.bbox_ymin, n.bbox_xmax, n.bbox_ymax,
      CASE WHEN n.state = 'Sikkim' THEN 'Pilot region (Census 2011 district frame; verify 2021 reorganisation)' ELSE 'NRSC 2023 / Census 2011 district frame' END,
      'NRSC / ISRO Landslide Atlas (2023) + GSI PostGIS Inventory',
      '1998–2023',
      NOW()
    FROM nrsc_district_exposure n
    ON CONFLICT (state, district) DO UPDATE SET
      nrsc_rank = EXCLUDED.nrsc_rank,
      gsi_slide_count = EXCLUDED.gsi_slide_count,
      bbox_xmin = EXCLUDED.bbox_xmin,
      bbox_ymin = EXCLUDED.bbox_ymin,
      bbox_xmax = EXCLUDED.bbox_xmax,
      bbox_ymax = EXCLUDED.bbox_ymax,
      accessed_at = NOW();
  `);

  // Also ensure any GSI district not in NRSC Table 3 is represented
  const gsiDists = await pool.query(`
    SELECT state, district, COUNT(*)::int AS cnt
    FROM historical_landslides
    WHERE state IS NOT NULL AND district IS NOT NULL AND TRIM(district) <> ''
    GROUP BY state, district
    ORDER BY state, cnt DESC
  `);
  for (const row of gsiDists.rows as { state: string; district: string; cnt: number }[]) {
    const code = STATE_CODES[row.state] ?? 'NE';
    await pool.query(
      `INSERT INTO states_districts (state, state_code, district, is_pilot_region, gsi_slide_count, data_source, temporal_coverage, accessed_at)
       VALUES ($1, $2, $3, $4, $5, 'GSI Landslide Inventory (PostGIS)', 'Historical GSI Field Surveys', NOW())
       ON CONFLICT (state, district) DO UPDATE SET gsi_slide_count = GREATEST(states_districts.gsi_slide_count, EXCLUDED.gsi_slide_count), accessed_at = NOW()`,
      [row.state, code, row.district, row.state === 'Sikkim', row.cnt]
    );
  }

  const totalRes = await pool.query(`SELECT COUNT(*)::int AS c FROM states_districts`);
  const count = Number(totalRes.rows[0]?.c ?? 0);

  await upsertDataSyncLog({
    sourceId: 'datameet_census_districts',
    name: 'Northeast States & Districts (NRSC / Census Frame)',
    provider: 'NRSC 2023, DataMeet Maps & Census of India frame',
    category: 'Infrastructure',
    dataKind: 'real_historical',
    status: 'success',
    endpointUrl: 'https://projects.datameet.org/maps/',
    spatialResolution: 'District level (Census 2011 frame)',
    temporalCoverage: '2011–2023',
    units: 'Ordinal rank, slide count',
    recordsFetched: count,
    lastAttemptAt: new Date(),
    lastSuccessAt: new Date(),
    lastObservationDate: '2023 Compilation',
    latencyMs: Date.now() - start,
    missingDataWarning: 'Live Census 2021 micro-data API is not publicly exposed; Sikkim district reorganisation (6 districts) differs from 2011 Census 4-district NRSC frame.',
    notes: 'Combines all 66 NRSC Table 3 districts + distinct GSI districts across all 8 Northeastern states.',
  });

  return { count };
}

// 2. Real Geological, Structural, Geomorphological & Hydrological Profiles from 8,535 GSI PostGIS records
export async function syncGeologyProfilesFromGsi() {
  const start = Date.now();
  await pool.query(`
    INSERT INTO soil_geology_profiles (
      state, district, sample_count,
      dominant_geology, dominant_structure, dominant_geomorphology,
      dominant_hydrology, dominant_land_cover, dominant_trigger,
      soilgrids_status, data_source, spatial_resolution, temporal_coverage, units, accessed_at
    )
    SELECT
      state,
      district,
      COUNT(*)::int AS sample_count,
      (MODE() WITHIN GROUP (ORDER BY NULLIF(TRIM(geology), '')))::text AS dominant_geology,
      (MODE() WITHIN GROUP (ORDER BY NULLIF(TRIM(structure), '')))::text AS dominant_structure,
      (MODE() WITHIN GROUP (ORDER BY NULLIF(TRIM(geomorphology), '')))::text AS dominant_geomorphology,
      (MODE() WITHIN GROUP (ORDER BY NULLIF(TRIM(hydrological_condition), '')))::text AS dominant_hydrology,
      (MODE() WITHIN GROUP (ORDER BY NULLIF(TRIM(landuse_landcover), '')))::text AS dominant_land_cover,
      (MODE() WITHIN GROUP (ORDER BY NULLIF(TRIM(triggering), '')))::text AS dominant_trigger,
      'unavailable_timeout',
      'Geological Survey of India (aggregated from PostGIS inventory)',
      '1:50,000 field-survey point aggregation (per district)',
      'Historical GSI Archive',
      'categorical lithology / field classes',
      NOW()
    FROM historical_landslides
    WHERE state IS NOT NULL AND district IS NOT NULL AND TRIM(district) <> ''
    GROUP BY state, district
    ON CONFLICT (state, district) DO UPDATE SET
      sample_count = EXCLUDED.sample_count,
      dominant_geology = EXCLUDED.dominant_geology,
      dominant_structure = EXCLUDED.dominant_structure,
      dominant_geomorphology = EXCLUDED.dominant_geomorphology,
      dominant_hydrology = EXCLUDED.dominant_hydrology,
      dominant_land_cover = EXCLUDED.dominant_land_cover,
      dominant_trigger = EXCLUDED.dominant_trigger,
      accessed_at = NOW();
  `);

  const countRes = await pool.query(`SELECT COUNT(*)::int AS c FROM soil_geology_profiles`);
  const count = Number(countRes.rows[0]?.c ?? 0);

  await upsertDataSyncLog({
    sourceId: 'gsi_geology_profiles',
    name: 'GSI District Geology, Geomorphology & LULC Profiles',
    provider: 'Geological Survey of India (https://www.gsi.gov.in/)',
    category: 'Soil',
    dataKind: 'real_historical',
    status: 'success',
    endpointUrl: 'https://www.gsi.gov.in/',
    spatialResolution: 'District-level mode of 1:50,000 GSI point surveys',
    temporalCoverage: 'Historical Field Surveys',
    units: 'Categorical geological / hydrological attributes',
    recordsFetched: count,
    lastAttemptAt: new Date(),
    lastSuccessAt: new Date(),
    lastObservationDate: 'GSI Archive',
    latencyMs: Date.now() - start,
    missingDataWarning: 'Quantitative SoilGrids clay/sand/bulk-density layers could not be fetched because rest.isric.org timed out from this region.',
    notes: 'Aggregated directly from real GSI inventory rows in PostGIS without synthetic fill.',
  });

  return { count };
}

// 3. Real OpenStreetMap Infrastructure (via respectful rate-limited Nominatim queries, Sikkim Pilot First!)
interface OsmQuerySpec {
  q: string;
  category: string;
  district: string;
  state: string;
}

const SIKKIM_OSM_QUERIES: OsmQuerySpec[] = [
  { q: 'Mangan District Hospital Sikkim', category: 'Hospital', district: 'Mangan', state: 'Sikkim' },
  { q: 'Chungthang hospital Sikkim', category: 'Hospital', district: 'Mangan', state: 'Sikkim' },
  { q: 'STNM Hospital Gangtok Sikkim', category: 'Hospital', district: 'Gangtok', state: 'Sikkim' },
  { q: 'Namchi District Hospital Sikkim', category: 'Hospital', district: 'Namchi', state: 'Sikkim' },
  { q: 'Gyalshing District Hospital Sikkim', category: 'Hospital', district: 'Gyalshing', state: 'Sikkim' },
  { q: 'Singtam Hospital Sikkim', category: 'Hospital', district: 'Gangtok', state: 'Sikkim' },
  { q: 'Mangan Government Senior Secondary School Sikkim', category: 'School', district: 'Mangan', state: 'Sikkim' },
  { q: 'Lachung school Sikkim', category: 'School', district: 'Mangan', state: 'Sikkim' },
  { q: 'Lachen school Sikkim', category: 'School', district: 'Mangan', state: 'Sikkim' },
  { q: 'Dikchu bridge Sikkim', category: 'Bridge', district: 'Mangan', state: 'Sikkim' },
  { q: 'Teesta bridge Rangpo Sikkim', category: 'Bridge', district: 'Pakyong', state: 'Sikkim' },
  { q: 'Sanklang bridge Mangan Sikkim', category: 'Bridge', district: 'Mangan', state: 'Sikkim' },
  { q: 'Chungthang Sikkim', category: 'Town / Settlement', district: 'Mangan', state: 'Sikkim' },
  { q: 'Mangan town Sikkim', category: 'Town / Settlement', district: 'Mangan', state: 'Sikkim' },
  { q: 'Lachen Sikkim', category: 'Town / Settlement', district: 'Mangan', state: 'Sikkim' },
  { q: 'Lachung Sikkim', category: 'Town / Settlement', district: 'Mangan', state: 'Sikkim' },
  { q: 'Rangpo Sikkim', category: 'Town / Settlement', district: 'Pakyong', state: 'Sikkim' },
  { q: 'NH10 Sikkim', category: 'National Highway', district: 'Gangtok', state: 'Sikkim' },
];

export async function syncOsmInfrastructure() {
  const start = Date.now();
  let imported = 0;
  const errors: string[] = [];

  for (const spec of SIKKIM_OSM_QUERIES) {
    try {
      const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(spec.q)}&format=json&limit=1`;
      const res = await fetchWithTimeout(url, {}, 12000);
      if (!res.ok) {
        errors.push(`${spec.q}: HTTP ${res.status}`);
        await new Promise((r) => setTimeout(r, 1100));
        continue;
      }
      const list = (await res.json()) as Array<{
        osm_id?: number;
        osm_type?: string;
        lat?: string;
        lon?: string;
        name?: string;
        display_name?: string;
      }>;
      const item = list[0];
      if (!item || !item.lat || !item.lon) {
        await new Promise((r) => setTimeout(r, 1100));
        continue;
      }

      const lat = Number(item.lat);
      const lng = Number(item.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < 26.5 || lat > 28.5 || lng < 87.5 || lng > 89.2) {
        await new Promise((r) => setTimeout(r, 1100));
        continue;
      }

      const id = `OSM-${item.osm_type ?? 'n'}-${item.osm_id ?? Math.round(lat * 1e5)}`;
      const name = (item.name || item.display_name?.split(',')[0] || spec.q).slice(0, 120);

      await pool.query(
        `INSERT INTO infrastructure_assets (
          id, osm_id, osm_type, name, category, state, district, lat, lng,
          data_source, source_url, data_kind, notes, accessed_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'real_historical',$12,NOW())
        ON CONFLICT (id) DO UPDATE SET
          name = EXCLUDED.name,
          lat = EXCLUDED.lat,
          lng = EXCLUDED.lng,
          accessed_at = NOW()`,
        [
          id,
          String(item.osm_id ?? ''),
          item.osm_type ?? null,
          name,
          spec.category,
          spec.state,
          spec.district,
          lat,
          lng,
          'OpenStreetMap (Nominatim ODbL 1.0)',
          `https://www.openstreetmap.org/${item.osm_type ?? 'node'}/${item.osm_id ?? ''}`,
          item.display_name ?? null,
        ]
      );
      imported += 1;
    } catch (err) {
      errors.push(`${spec.q}: ${err instanceof Error ? err.message : String(err)}`);
    }
    // Strictly respect Nominatim usage policy (<= 1 request/sec)
    await new Promise((r) => setTimeout(r, 1100));
  }

  // Update PostGIS geom + exact distance to nearest GSI landslide + count within 10 km!
  await pool.query(`UPDATE infrastructure_assets SET geom = ST_SetSRID(ST_MakePoint(lng, lat), 4326) WHERE geom IS NULL;`);
  await pool.query(`
    UPDATE infrastructure_assets a
    SET
      nearest_landslide_id = sub.lid,
      nearest_landslide_km = sub.dist_km,
      nearby_landslides_10km = sub.cnt_10km,
      exposure_class = CASE
        WHEN sub.dist_km IS NOT NULL AND sub.dist_km <= 1.5 THEN 'Very High'
        WHEN sub.dist_km IS NOT NULL AND sub.dist_km <= 3.5 THEN 'High'
        WHEN sub.dist_km IS NOT NULL AND sub.dist_km <= 7.0 THEN 'Moderate'
        ELSE 'Low'
      END
    FROM (
      SELECT
        ia.id,
        (
          SELECT h.id FROM historical_landslides h
          WHERE h.geom IS NOT NULL AND ia.geom IS NOT NULL
          ORDER BY ia.geom <-> h.geom
          LIMIT 1
        ) AS lid,
        (
          SELECT ROUND((ST_Distance(ia.geom::geography, h.geom::geography) / 1000.0)::numeric, 2)::float
          FROM historical_landslides h
          WHERE h.geom IS NOT NULL AND ia.geom IS NOT NULL
          ORDER BY ia.geom <-> h.geom
          LIMIT 1
        ) AS dist_km,
        COALESCE((
          SELECT COUNT(*)::int FROM historical_landslides h
          WHERE h.geom IS NOT NULL AND ia.geom IS NOT NULL
            AND ST_DWithin(ia.geom::geography, h.geom::geography, 10000)
        ), 0) AS cnt_10km
      FROM infrastructure_assets ia
    ) sub
    WHERE a.id = sub.id;
  `);

  const countRes = await pool.query(`SELECT COUNT(*)::int AS c FROM infrastructure_assets`);
  const count = Number(countRes.rows[0]?.c ?? 0);

  await upsertDataSyncLog({
    sourceId: 'osm_infrastructure',
    name: 'OpenStreetMap Critical Infrastructure (Sikkim Pilot)',
    provider: 'OpenStreetMap Contributors (ODbL 1.0, Nominatim)',
    category: 'Infrastructure',
    dataKind: 'real_historical',
    status: errors.length === 0 ? 'success' : imported > 0 ? 'partial' : 'error',
    endpointUrl: 'https://www.openstreetmap.org/',
    spatialResolution: 'OSM Point / Way centroids (WGS84)',
    temporalCoverage: 'Live crowd-mapped OSM database',
    units: 'km (PostGIS ST_Distance to GSI slides)',
    recordsFetched: count,
    lastAttemptAt: new Date(),
    lastSuccessAt: count > 0 ? new Date() : null,
    lastObservationDate: new Date().toISOString().slice(0, 10),
    latencyMs: Date.now() - start,
    errorMessage: errors.length ? errors.slice(0, 3).join('; ') : null,
    missingDataWarning: 'Proximity classes indicate potential exposure only — NEVER confirmed damage. Full bulk Overpass polygons require local mirror or Geofabrik PBF import.',
    notes: 'Hospitals, schools, bridges, highways & towns in Sikkim / North Sikkim / Mangan cross-referenced against GSI PostGIS landslides.',
  });

  return { imported, count, errors };
}

// 4. Real Sentinel-2 L2A Satellite Scene Catalog (Earth-Search STAC + Copernicus Data Space)
export async function syncSentinel2Catalog() {
  const start = Date.now();
  let saved = 0;
  let latestDate = '';
  const errors: string[] = [];

  try {
    const res = await fetchWithTimeout(
      'https://earth-search.aws.element84.com/v1/search',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          collections: ['sentinel-2-l2a'],
          bbox: [88.0, 27.0, 88.95, 28.15], // Full Sikkim + North Sikkim/Mangan
          limit: 12,
          sortby: [{ field: 'properties.datetime', direction: 'desc' }],
        }),
      },
      18000
    );
    if (!res.ok) throw new Error(`Earth-Search STAC HTTP ${res.status}`);
    const stac = (await res.json()) as {
      features?: Array<{
        id: string;
        bbox?: number[];
        properties?: Record<string, unknown>;
        assets?: Record<string, { href?: string }>;
      }>;
    };

    for (const f of stac.features ?? []) {
      const p = f.properties ?? {};
      const dt = String(p.datetime ?? '').slice(0, 19);
      const cloud = typeof p['eo:cloud_cover'] === 'number' ? Number(p['eo:cloud_cover']) : null;
      const mgrs = p['mgrs:grid_square']
        ? `${p['mgrs:utm_zone'] ?? ''}${p['mgrs:latitude_band'] ?? ''}${p['mgrs:grid_square'] ?? ''}`
        : null;
      const qualityNote =
        cloud === null
          ? 'Cloud cover metadata absent.'
          : cloud > 50
            ? `High cloud cover (${cloud.toFixed(1)}%) — optical NDVI/land-cover obscured; consider Sentinel-1 SAR.`
            : cloud > 20
              ? `Moderate cloud cover (${cloud.toFixed(1)}%) — partial optical visibility.`
              : `Low cloud cover (${cloud.toFixed(1)}%) — suitable for optical change detection.`;

      await pool.query(
        `INSERT INTO satellite_observations (
          id, provider, collection, platform, acquired_at, cloud_cover_pct,
          spatial_resolution, coverage_region,
          bbox_min_lng, bbox_min_lat, bbox_max_lng, bbox_max_lat,
          mgrs_tile, processing_level, asset_url, thumbnail_url, quality_note, data_kind, accessed_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,'real_historical',NOW())
        ON CONFLICT (id) DO UPDATE SET
          cloud_cover_pct = EXCLUDED.cloud_cover_pct,
          quality_note = EXCLUDED.quality_note,
          accessed_at = NOW()`,
        [
          f.id,
          'ESA Copernicus / Element84 Earth-Search STAC',
          'sentinel-2-l2a',
          String(p.platform ?? 'sentinel-2'),
          dt || new Date().toISOString().slice(0, 10),
          cloud !== null ? Math.round(cloud * 10) / 10 : null,
          '10m–20m multispectral (COG)',
          'Sikkim (incl. North Sikkim / Mangan)',
          f.bbox?.[0] ?? null,
          f.bbox?.[1] ?? null,
          f.bbox?.[2] ?? null,
          f.bbox?.[3] ?? null,
          mgrs,
          'L2A (Bottom-of-Atmosphere Reflectance)',
          f.assets?.visual?.href ?? f.assets?.red?.href ?? null,
          f.assets?.thumbnail?.href ?? null,
          qualityNote,
        ]
      );
      if (dt.slice(0, 10) > latestDate) latestDate = dt.slice(0, 10);
      saved += 1;
    }
  } catch (err) {
    errors.push(err instanceof Error ? err.message : String(err));
  }

  const countRes = await pool.query(`SELECT COUNT(*)::int AS c FROM satellite_observations`);
  const count = Number(countRes.rows[0]?.c ?? 0);

  await upsertDataSyncLog({
    sourceId: 'copernicus_sentinel2',
    name: 'Sentinel-2 L2A Satellite Imagery Catalog (Sikkim)',
    provider: 'ESA Copernicus Data Space / Earth-Search STAC',
    category: 'Satellite',
    dataKind: 'real_historical',
    status: errors.length === 0 ? 'success' : saved > 0 ? 'partial' : 'error',
    endpointUrl: 'https://browser.dataspace.copernicus.eu/',
    spatialResolution: '10m (RGB/NIR), 20m (SWIR)',
    temporalCoverage: 'Recent 2026 acquisitions over Sikkim (6,400+ archived scenes)',
    units: 'Cloud cover %, L2A Reflectance',
    recordsFetched: count,
    lastAttemptAt: new Date(),
    lastSuccessAt: saved > 0 ? new Date() : null,
    lastObservationDate: latestDate || null,
    latencyMs: Date.now() - start,
    errorMessage: errors.length ? errors.join('; ') : null,
    missingDataWarning: 'Catalog metadata only — full COG raster downloads/NDVI composites & Sentinel-1 SAR interferometry require Copernicus/ASF credentials or Google Earth Engine.',
    notes: 'Real cloud-cover metadata fetched live without API keys via Earth-Search STAC (public AWS mirror of ESA Sentinel-2 L2A).',
  });

  return { saved, count, latestDate, errors };
}

// 5. Complete Official Source Registry (transparently tracks every URL from user's specification)
export async function syncOfficialSourceRegistry() {
  const pendingOfficial = [
    {
      sourceId: 'nrsc_bhuvan',
      name: 'NRSC Bhuvan Landslide Inventory & Portal',
      provider: 'NRSC / ISRO',
      category: 'Inventory',
      dataKind: 'portal_only',
      status: 'portal_only',
      endpointUrl: 'https://bhuvan-app1.nrsc.gov.in/disaster/usrtasks/landslide/landslide.php',
      spatialResolution: 'Portal WMS / vector download',
      temporalCoverage: 'Historical inventory',
      units: 'Vector polygons / points',
      recordsFetched: 0,
      missingDataWarning: 'Bhuvan portal timed out / requires browser login or token for vector downloads. NRSC Table 3 rankings are imported via open mirror.',
      notes: 'Reference PDF: https://www.nrsc.gov.in/nrscnew/assets/pdf/atlas/landslide/Landslides_Atlas_of_India_Updated_25Aug2023.pdf',
    },
    {
      sourceId: 'data_gov_in_rain',
      name: 'Open Government Data (data.gov.in) Rainfall Catalog',
      provider: 'Ministry of Electronics & IT / IMD',
      category: 'Rainfall',
      dataKind: 'credentials_required',
      status: 'credentials_required',
      endpointUrl: 'https://data.gov.in/catalog/rainfall',
      spatialResolution: 'District / Subdivision monthly-annual',
      temporalCoverage: '1901–present',
      units: 'mm',
      recordsFetched: 0,
      missingDataWarning: 'Requires free data.gov.in API key (DATA_GOV_IN_API_KEY) for programmatic JSON fetches.',
      notes: 'Set DATA_GOV_IN_API_KEY in server secrets when ready.',
    },
    {
      sourceId: 'asf_sar',
      name: 'Alaska Satellite Facility (Sentinel-1 SAR)',
      provider: 'NASA ASF DAAC',
      category: 'Satellite',
      dataKind: 'credentials_required',
      status: 'credentials_required',
      endpointUrl: 'https://asf.alaska.edu/',
      spatialResolution: '10m–20m C-Band SAR',
      temporalCoverage: '2014–present',
      units: 'dB backscatter / InSAR coherence',
      recordsFetched: 0,
      missingDataWarning: 'SAR granule downloads require NASA Earthdata token (EARTHDATA_TOKEN). Essential for monsoon cloud-penetrating mapping.',
      notes: 'Configure EARTHDATA_TOKEN to enable automated Sentinel-1 scene ingestion.',
    },
    {
      sourceId: 'usgs_gee',
      name: 'USGS EarthExplorer & Google Earth Engine',
      provider: 'USGS / Google',
      category: 'Satellite',
      dataKind: 'credentials_required',
      status: 'credentials_required',
      endpointUrl: 'https://earthengine.google.com/',
      spatialResolution: '10m–30m (Sentinel-2 / Landsat)',
      temporalCoverage: 'Archive–present',
      units: 'NDVI, NDWI, Land Cover',
      recordsFetched: 0,
      missingDataWarning: 'Requires GEE service-account registration or USGS M2M API credentials.',
      notes: 'Portal URLs: https://earthexplorer.usgs.gov/ and https://earthengine.google.com/',
    },
    {
      sourceId: 'census_india',
      name: 'Census of India Demographic Reference',
      provider: 'Office of the Registrar General & Census Commissioner',
      category: 'Infrastructure',
      dataKind: 'portal_only',
      status: 'portal_only',
      endpointUrl: 'https://censusindia.gov.in/',
      spatialResolution: 'Village / District (2011 Census)',
      temporalCoverage: '2011 Census (latest released)',
      units: 'Population count, households',
      recordsFetched: 0,
      missingDataWarning: 'Official Census tables require manual Excel/CSV download; no open REST JSON API.',
      notes: 'Use Admin CSV/Excel import tools for district-level Census CSV files.',
    },
  ];

  for (const r of pendingOfficial) {
    await upsertDataSyncLog(r);
  }
}
