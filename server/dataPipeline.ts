import { sql } from 'drizzle-orm';
import { db, pool } from '../src/db/index.ts';
import { upsertDataSyncLog } from '../src/db/queries.ts';
import {
  alerts,
  communityReports,
  historicalLandslides,
  monitoredLocations,
  nrscDistrictExposure,
  rainfallObservations,
  terrainProfiles,
} from '../src/db/schema.ts';
import {
  INITIAL_ALERTS,
  INITIAL_COMMUNITY_REPORTS,
  INITIAL_MONITORED_LOCATIONS,
} from '../src/data/northeastData.ts';

const NE_STATES = [
  'Sikkim',
  'Assam',
  'Arunachal Pradesh',
  'Meghalaya',
  'Manipur',
  'Mizoram',
  'Nagaland',
  'Tripura',
];

const GSI_BASE_URL = 'https://bharatlas.com/api/v1/layers/gsi_landslide_inventory/export';
const NRSC_DISTRICTS_URL = 'https://bharatlas.com/api/v1/layers/landslide_districts/export';

// Robust RFC 4180 CSV parser (handles quoted commas, escaped quotes, embedded newlines)
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field);
        field = '';
      } else if (ch === '\r' && next === '\n') {
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim());
  const out: Record<string, string>[] = [];
  for (let r = 1; r < rows.length; r++) {
    const vals = rows[r];
    if (vals.length === 1 && !vals[0].trim()) continue;
    const obj: Record<string, string> = {};
    for (let c = 0; c < headers.length; c++) {
      obj[headers[c]] = (vals[c] ?? '').trim();
    }
    out.push(obj);
  }
  return out;
}

function fetchWithTimeout(url: string, timeoutMs = 20000): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  return fetch(url, {
    signal: ctrl.signal,
    headers: { 'User-Agent': 'ParvatRaksha/1.0 (SIH 2026 Research Prototype)' },
  }).finally(() => clearTimeout(timer));
}

function extractYear(raw: Record<string, string>): number | null {
  const candidates = [raw.SLIDE_NO, raw.CITATION, raw.ABSTRACT, raw.REMARKS];
  for (const s of candidates) {
    if (!s) continue;
    const m = s.match(/\b(19[5-9]\d|20[0-2]\d)\b/);
    if (m) return Number(m[1]);
  }
  return null;
}

function normalizeMaterial(raw: string): string {
  const v = (raw || '').toLowerCase();
  if (v.includes('rock') && (v.includes('soil') || v.includes('debris'))) return 'Mixed Rock & Soil';
  if (v.includes('debris')) return 'Debris';
  if (v.includes('rock')) return 'Rock';
  if (v.includes('earth') || v.includes('soil') || v.includes('mud')) return 'Earth';
  return raw ? raw.slice(0, 40) : 'Mixed Rock & Soil';
}

function normalizeMovement(raw: string): string {
  const v = (raw || '').toLowerCase();
  if (v.includes('flow')) return 'Flow';
  if (v.includes('fall')) return 'Fall';
  if (v.includes('topple')) return 'Topple';
  if (v.includes('rotat')) return 'Rotational';
  if (v.includes('translat') || v.includes('planar') || v.includes('wedge')) return 'Translational';
  return 'Translational';
}

function normalizeLandslideType(matRaw: string, movRaw: string): string {
  const mov = (movRaw || '').toLowerCase();
  const mat = (matRaw || '').toLowerCase();
  if (mov.includes('complex')) return 'Complex';
  if (mov.includes('flow')) return 'Debris Flow';
  if (mov.includes('fall') || (mat.includes('rock') && mov.includes('topple'))) return 'Rockfall';
  if (mov.includes('rotat') && mat.includes('earth')) return 'Slump';
  return 'Slide';
}

function degreeToCardinal(deg: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round(((deg % 360) + 360) % 360 / 45) % 8];
}

// Horn's (1981) 3x3 finite-difference slope & aspect algorithm
function computeSlopeAndAspect(grid: number[][], spacingM: number): {
  slopeDeg: number;
  aspectDeg: number;
  aspectCardinal: string;
  roughnessM: number;
} {
  // grid[row][col]: row 0 = North, row 2 = South; col 0 = West, col 2 = East
  const z1 = grid[0][0], z2 = grid[0][1], z3 = grid[0][2];
  const z4 = grid[1][0], z5 = grid[1][1], z6 = grid[1][2];
  const z7 = grid[2][0], z8 = grid[2][1], z9 = grid[2][2];

  const dzdx = ((z3 + 2 * z6 + z9) - (z1 + 2 * z4 + z7)) / (8 * spacingM);
  const dzdy = ((z7 + 2 * z8 + z9) - (z1 + 2 * z2 + z3)) / (8 * spacingM);

  const slopeRad = Math.atan(Math.sqrt(dzdx * dzdx + dzdy * dzdy));
  const slopeDeg = Math.round(((slopeRad * 180) / Math.PI) * 10) / 10;

  let aspectDeg = (Math.atan2(dzdy, -dzdx) * 180) / Math.PI;
  if (aspectDeg < 0) aspectDeg = 90.0 - aspectDeg;
  else if (aspectDeg > 90.0) aspectDeg = 360.0 - aspectDeg + 90.0;
  else aspectDeg = 90.0 - aspectDeg;
  aspectDeg = Math.round((((aspectDeg % 360) + 360) % 360) * 10) / 10;

  const flat = [z1, z2, z3, z4, z5, z6, z7, z8, z9];
  const roughnessM = Math.round((Math.max(...flat) - Math.min(...flat)) * 10) / 10;

  return {
    slopeDeg,
    aspectDeg,
    aspectCardinal: degreeToCardinal(aspectDeg),
    roughnessM,
  };
}

export async function seedMonitoredLocationsIfNeeded() {
  for (const loc of INITIAL_MONITORED_LOCATIONS) {
    await db
      .insert(monitoredLocations)
      .values({
        id: loc.id,
        name: loc.name,
        state: loc.state,
        district: loc.district,
        lat: loc.lat,
        lng: loc.lng,
        elevationCopernicusM: loc.elevationM,
        elevationSrtmM: null,
        slopeDeg: loc.slopeDeg,
        aspectDeg: null,
        aspectCardinal: null,
        terrainRoughnessM: null,
        terrainSource: 'Pending DEM sync',
        soilType: loc.soilType,
        geology: loc.geology,
        landCover: loc.landCover,
        drainageIndex: loc.drainageIndex,
        ndvi: loc.ndvi,
        keyCorridor: loc.keyCorridor,
        populationExposedEstimate: loc.populationExposedEstimate,
        historicalCount: 0,
        riskLevel: loc.riskLevel,
        dataKind: 'real_time',
      })
      .onConflictDoNothing({ target: monitoredLocations.id });
  }
  await pool.query(
    `UPDATE monitored_locations SET geom = ST_SetSRID(ST_MakePoint(lng, lat), 4326) WHERE geom IS NULL;`
  );
}

export async function seedOperationalTablesIfNeeded() {
  // Intentionally do not auto-seed sample community reports or demonstration alerts
  // into a live operational database. Real alerts are created only by verified rule
  // evaluations or administrators; isolated demo scenarios are managed explicitly.
  void alerts;
  void communityReports;
  void INITIAL_ALERTS;
  void INITIAL_COMMUNITY_REPORTS;
}

// 1. REAL GSI LANDSLIDE INVENTORY (via Bharatlas CC0-1.0 open mirror of GSI Bhukosh/Bhusanket)
export async function syncGsiLandslides(perStateCap = 200) {
  const start = Date.now();
  let totalImported = 0;
  const errors: string[] = [];

  // Always import ALL Sikkim records (694), and up to `perStateCap` for sister states
  for (const state of NE_STATES) {
    const cap = state === 'Sikkim' ? 1000 : perStateCap;
    try {
      const url = `${GSI_BASE_URL}?format=csv&STATE=${encodeURIComponent(state)}&limit=${cap}`;
      const res = await fetchWithTimeout(url, 25000);
      if (!res.ok) {
        errors.push(`${state}: HTTP ${res.status}`);
        continue;
      }
      const csvText = await res.text();
      const rows = parseCsv(csvText);

      const batch: (typeof historicalLandslides.$inferInsert)[] = [];
      for (const r of rows) {
        const lat = Number(r.LATITUDE || r._lat);
        const lng = Number(r.LONGITUDE || r._lng);
        if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < 20 || lat > 31 || lng < 87 || lng > 98) {
          continue;
        }
        const objId = r.OBJECTID ? Number(r.OBJECTID) : null;
        const slideNo = r.SLIDE_NO || null;
        const id = slideNo
          ? `GSI-${slideNo.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 48)}`
          : `GSI-${state.slice(0, 2).toUpperCase()}-${objId ?? Math.random().toString(36).slice(2, 8)}`;

        const materialRaw = r.MATERIAL_TYPE || '';
        const movementRaw = r.MOVEMENT_TYPE || '';
        const year = extractYear(r);

        batch.push({
          id,
          slideNo,
          objectId: Number.isFinite(objId) ? objId : null,
          location: r.SLIDE_NAME || r.NH_SH_LOCATION || `${r.DISTRICT || state} GSI Record`,
          state: r.STATE || state,
          district: r.DISTRICT || state,
          lat,
          lng,
          eventDate: r.INITIATION && /^\d{4}-\d{2}-\d{2}/.test(r.INITIATION) ? r.INITIATION.slice(0, 10) : null,
          year,
          landslideType: normalizeLandslideType(materialRaw, movementRaw),
          material: normalizeMaterial(materialRaw),
          movementType: normalizeMovement(movementRaw),
          movementRate: r.MOVEMENT_RATE || null,
          activity: r.ACTIVITY || null,
          triggering: r.TRIGGERING || null,
          geology: r.GEOLOGY || null,
          structure: r.STRUCTURE || null,
          geomorphology: r.GEOMORPHOLOGY || null,
          hydrologicalCondition: r.HYDROLOGICAL_CONDITION || null,
          landuseLandcover: r.LANDUSE_LANDCOVER || null,
          geoscientificCause: r.GEOSCIENTIFIC_CAUSE || null,
          corridorAffected: r.NH_SH_LOCATION || null,
          infrastructureAffected: r.INFRASTRUCTURE_AFFECTED || null,
          personsDeath: r.PERSONS_DEATH || null,
          peopleAffected: r.PEOPLE_AFFECTED || null,
          lengthM: r.LENGTH || null,
          widthM: r.WIDTH || null,
          heightM: r.HEIGHT || null,
          areaM2: r.LS_AREA || null,
          associatedRainfallMm: null, // Not provided in raw GSI inventory CSV
          toposheet: r.TOPOSHEET || null,
          citation: r.CITATION || null,
          remarks: r.REMARKS || r.ABSTRACT || null,
          dataSource: 'Geological Survey of India (GSI Landslide Inventory via Bharatlas CC0 mirror)',
          sourceUrl: 'https://bharatlas.com/view/gsi_landslide_inventory',
          dataKind: 'real_historical',
          verificationStatus: 'Publicly Reported',
          spatialResolution: '1:50,000 / Point Vector',
          temporalCoverage: year ? `Field Survey (${year})` : 'Historical GSI Archive',
          dataQuality: 'Official GSI point inventory; exact event dates often absent when compiled from seasonal mapping.',
          accessedAt: new Date(),
        });
      }

      // Insert in chunks of 100
      for (let i = 0; i < batch.length; i += 100) {
        const chunk = batch.slice(i, i + 100);
        await db.insert(historicalLandslides).values(chunk).onConflictDoNothing({ target: historicalLandslides.id });
      }
      totalImported += batch.length;
    } catch (err) {
      errors.push(`${state}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  // Populate PostGIS geometry column + refresh per-location nearby historical count (within 15 km!)
  await pool.query(
    `UPDATE historical_landslides SET geom = ST_SetSRID(ST_MakePoint(lng, lat), 4326) WHERE geom IS NULL;`
  );
  await pool.query(
    `UPDATE monitored_locations m
     SET historical_count = COALESCE((
       SELECT COUNT(*)::int FROM historical_landslides h
       WHERE h.geom IS NOT NULL AND m.geom IS NOT NULL
         AND ST_DWithin(h.geom::geography, m.geom::geography, 15000)
     ), 0);`
  );

  const countRow = await db.select({ count: sql<number>`count(*)::int` }).from(historicalLandslides);
  const dbCount = countRow[0]?.count ?? 0;

  await upsertDataSyncLog({
    sourceId: 'gsi_inventory',
    name: 'GSI Landslide Inventory (Bhukosh / Bhusanket)',
    provider: 'Geological Survey of India (via Bharatlas CC0-1.0)',
    category: 'Inventory',
    dataKind: 'real_historical',
    status: errors.length === 0 ? 'success' : totalImported > 0 ? 'partial' : 'error',
    endpointUrl: GSI_BASE_URL,
    spatialResolution: '1:50,000 Point Vector',
    temporalCoverage: 'Historical Field Surveys (incl. 2016–2023 mapping)',
    units: 'degrees (WGS84), meters',
    recordsFetched: dbCount,
    lastAttemptAt: new Date(),
    lastSuccessAt: totalImported > 0 ? new Date() : null,
    lastObservationDate: 'Archive (non-live)',
    latencyMs: Date.now() - start,
    errorMessage: errors.length ? errors.join('; ') : null,
    missingDataWarning: 'Exact event dates and co-located rain gauge values are often omitted in GSI field survey records.',
    notes: 'Full Sikkim inventory + Northeast India regional sample imported into PostGIS with WGS84 GiST spatial index.',
  });

  return { imported: totalImported, dbCount, errors };
}

// 2. REAL NRSC / ISRO LANDSLIDE ATLAS OF INDIA (2023, Table 3)
export async function syncNrscDistrictExposure() {
  const start = Date.now();
  let total = 0;
  const errors: string[] = [];

  for (const state of NE_STATES) {
    try {
      const url = `${NRSC_DISTRICTS_URL}?format=csv&state=${encodeURIComponent(state)}`;
      const res = await fetchWithTimeout(url, 15000);
      if (!res.ok) {
        errors.push(`${state}: HTTP ${res.status}`);
        continue;
      }
      const rows = parseCsv(await res.text());
      for (const r of rows) {
        const rank = Number(r.rank);
        if (!Number.isFinite(rank)) continue;
        await db
          .insert(nrscDistrictExposure)
          .values({
            rank,
            state: r.state || state,
            district: r.district || state,
            drawnAs: r.drawn_as || null,
            note: r.note || null,
            bboxXmin: r.xmin ? Number(r.xmin) : null,
            bboxYmin: r.ymin ? Number(r.ymin) : null,
            bboxXmax: r.xmax ? Number(r.xmax) : null,
            bboxYmax: r.ymax ? Number(r.ymax) : null,
            dataSource: 'NRSC / ISRO Landslide Atlas of India (2023, Table 3)',
            sourceUrl: 'https://bharatlas.com/view/landslide_districts',
            temporalCoverage: '1998–2022 Atlas Exposure Compilation',
            dataQuality: 'Official district socio-economic & landslide exposure ranking (1 = most exposed).',
            accessedAt: new Date(),
          })
          .onConflictDoUpdate({
            target: nrscDistrictExposure.rank,
            set: {
              state: r.state || state,
              district: r.district || state,
              drawnAs: r.drawn_as || null,
              note: r.note || null,
              accessedAt: new Date(),
            },
          });
        total++;
      }
    } catch (err) {
      errors.push(`${state}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  await upsertDataSyncLog({
    sourceId: 'nrsc_atlas',
    name: 'NRSC / ISRO Landslide Atlas of India (Table 3)',
    provider: 'NRSC, ISRO/DOS (via Bharatlas)',
    category: 'Inventory',
    dataKind: 'real_historical',
    status: errors.length === 0 ? 'success' : total > 0 ? 'partial' : 'error',
    endpointUrl: NRSC_DISTRICTS_URL,
    spatialResolution: 'District-level (2011 Census boundaries)',
    temporalCoverage: '1998–2022 Atlas Compilation',
    units: 'Ordinal Exposure Rank (1–147)',
    recordsFetched: total,
    lastAttemptAt: new Date(),
    lastSuccessAt: total > 0 ? new Date() : null,
    lastObservationDate: '2023 Atlas Release',
    latencyMs: Date.now() - start,
    errorMessage: errors.length ? errors.join('; ') : null,
    missingDataWarning: 'District exposure rank reflects socio-economic exposure, not a real-time slope hazard forecast.',
    notes: 'Non-commercial reference attribution: NRSC, ISRO/DOS.',
  });

  return { imported: total, errors };
}

// 3. REAL TERRAIN DATA: Copernicus DEM (Open-Meteo Elevation) + NASA SRTM 90m (OpenTopoData)
export async function syncTerrainData() {
  const start = Date.now();
  const locs = await db.select().from(monitoredLocations);
  const spacingDeg = 0.002; // ~222m spacing for stable Horn 3x3 gradient
  const spacingM = 222.4;
  let updated = 0;
  const errors: string[] = [];

  for (const loc of locs) {
    try {
      const lats: number[] = [];
      const lngs: number[] = [];
      for (const dLat of [spacingDeg, 0, -spacingDeg]) {
        for (const dLng of [-spacingDeg, 0, spacingDeg]) {
          lats.push(Number((loc.lat + dLat).toFixed(5)));
          lngs.push(Number((loc.lng + dLng).toFixed(5)));
        }
      }

      // Query Copernicus DEM via Open-Meteo Elevation API
      const copUrl = `https://api.open-meteo.com/v1/elevation?latitude=${lats.join(',')}&longitude=${lngs.join(',')}`;
      const copRes = await fetchWithTimeout(copUrl, 12000);
      if (!copRes.ok) throw new Error(`Copernicus elevation HTTP ${copRes.status}`);
      const copJson = (await copRes.json()) as { elevation: number[] };
      const elevs = copJson.elevation;
      if (!Array.isArray(elevs) || elevs.length !== 9) throw new Error('Invalid elevation grid');

      const grid = [
        elevs.slice(0, 3),
        elevs.slice(3, 6),
        elevs.slice(6, 9),
      ];
      const copCenter = elevs[4];
      const { slopeDeg, aspectDeg, aspectCardinal, roughnessM } = computeSlopeAndAspect(grid, spacingM);

      // Query NASA SRTM 90m via OpenTopoData (optional cross-check)
      let srtmCenter: number | null = null;
      try {
        const srtmRes = await fetchWithTimeout(
          `https://api.opentopodata.org/v1/srtm90m?locations=${loc.lat},${loc.lng}`,
          8000
        );
        if (srtmRes.ok) {
          const sj = (await srtmRes.json()) as { results?: { elevation?: number }[] };
          if (typeof sj.results?.[0]?.elevation === 'number') {
            srtmCenter = sj.results[0].elevation;
          }
        }
      } catch {
        // Non-fatal SRTM cross-check failure
      }

      await db
        .insert(terrainProfiles)
        .values({
          locationId: loc.id,
          lat: loc.lat,
          lng: loc.lng,
          elevationCopernicusM: copCenter,
          elevationSrtmM: srtmCenter,
          elevationAsterM: null,
          slopeDeg,
          aspectDeg,
          aspectCardinal,
          roughnessM,
          gridSpacingM: spacingM,
          elevationGridJson: grid,
          source: 'Copernicus DEM (Open-Meteo Elevation) + NASA SRTM 90m (OpenTopoData)',
          spatialResolution: '90m DEM (3×3 Horn gradient, ~222m spacing)',
          units: 'meters, degrees',
          accessedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: terrainProfiles.locationId,
          set: {
            elevationCopernicusM: copCenter,
            elevationSrtmM: srtmCenter,
            slopeDeg,
            aspectDeg,
            aspectCardinal,
            roughnessM,
            elevationGridJson: grid,
            accessedAt: new Date(),
          },
        });

      await db
        .update(monitoredLocations)
        .set({
          elevationCopernicusM: copCenter,
          elevationSrtmM: srtmCenter,
          slopeDeg,
          aspectDeg,
          aspectCardinal,
          terrainRoughnessM: roughnessM,
          terrainSource: srtmCenter !== null
            ? 'Copernicus DEM + NASA SRTM 90m (Horn 3×3)'
            : 'Copernicus DEM (Horn 3×3)',
          updatedAt: new Date(),
        })
        .where(sql`id = ${loc.id}`);

      updated++;
      // Small courtesy delay for OpenTopoData public rate limit
      await new Promise((r) => setTimeout(r, 1100));
    } catch (err) {
      errors.push(`${loc.id}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  await upsertDataSyncLog({
    sourceId: 'copernicus_srtm_dem',
    name: 'Copernicus DEM & NASA SRTM 90m Terrain',
    provider: 'ESA / Open-Meteo Elevation & OpenTopoData (SRTM)',
    category: 'Elevation & Terrain',
    dataKind: 'real_historical',
    status: errors.length === 0 ? 'success' : updated > 0 ? 'partial' : 'error',
    endpointUrl: 'https://api.open-meteo.com/v1/elevation',
    spatialResolution: '90m DEM (Horn 3×3 slope/aspect)',
    temporalCoverage: 'Static Elevation Baseline',
    units: 'meters, degrees',
    recordsFetched: updated,
    lastAttemptAt: new Date(),
    lastSuccessAt: updated > 0 ? new Date() : null,
    lastObservationDate: 'DEM Baseline',
    latencyMs: Date.now() - start,
    errorMessage: errors.length ? errors.join('; ') : null,
    missingDataWarning: null,
    notes: 'Real elevation, slope angle, aspect (degrees & cardinal), and local terrain roughness computed via Horn (1981) 3×3 gradient.',
  });

  return { updated, errors };
}

// 4. REAL-TIME RAINFALL: Open-Meteo Forecast API (last 14 days + today, hourly precipitation & soil moisture)
export async function syncRealtimeRainfall() {
  const start = Date.now();
  const locs = await db.select().from(monitoredLocations);
  let recordsSaved = 0;
  let latestDate = '';
  const errors: string[] = [];

  for (const loc of locs) {
    try {
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${loc.lat}&longitude=${loc.lng}&daily=precipitation_sum,temperature_2m_mean,relative_humidity_2m_mean&hourly=precipitation,soil_moisture_0_to_7cm&past_days=14&forecast_days=1&timezone=Asia%2FKolkata`;
      const res = await fetchWithTimeout(url, 15000);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const j = (await res.json()) as {
        daily: {
          time: string[];
          precipitation_sum: (number | null)[];
          temperature_2m_mean: (number | null)[];
          relative_humidity_2m_mean: (number | null)[];
        };
        hourly?: {
          time: string[];
          precipitation: (number | null)[];
          soil_moisture_0_to_7cm: (number | null)[];
        };
      };

      const times = j.daily.time ?? [];
      const precips = j.daily.precipitation_sum ?? [];
      const temps = j.daily.temperature_2m_mean ?? [];
      const hums = j.daily.relative_humidity_2m_mean ?? [];

      // Group hourly peak precipitation (mm/hr) and mean soil moisture by YYYY-MM-DD
      const maxHourlyByDay = new Map<string, number>();
      const soilByDay = new Map<string, number[]>();
      if (j.hourly?.time) {
        for (let i = 0; i < j.hourly.time.length; i++) {
          const d = j.hourly.time[i].slice(0, 10);
          const hp = j.hourly.precipitation?.[i];
          if (typeof hp === 'number') {
            maxHourlyByDay.set(d, Math.max(maxHourlyByDay.get(d) ?? 0, hp));
          }
          const sm = j.hourly.soil_moisture_0_to_7cm?.[i];
          if (typeof sm === 'number') {
            const arr = soilByDay.get(d) ?? [];
            arr.push(sm);
            soilByDay.set(d, arr);
          }
        }
      }

      const toSave: (typeof rainfallObservations.$inferInsert)[] = [];
      let last1d = 0, last3d = 0, last7d = 0, lastIntensity = 0, lastSoil = 0, lastTemp = 0, lastHum = 0;
      let lastObsDate = '';

      for (let i = 0; i < times.length; i++) {
        const d = times[i];
        const p = typeof precips[i] === 'number' ? precips[i]! : 0;
        const r1 = p;
        const r3 = [i - 2, i - 1, i].reduce((s, idx) => s + (idx >= 0 ? precips[idx] ?? 0 : 0), 0);
        const r7 = [i - 6, i - 5, i - 4, i - 3, i - 2, i - 1, i].reduce(
          (s, idx) => s + (idx >= 0 ? precips[idx] ?? 0 : 0),
          0
        );
        const smArr = soilByDay.get(d) ?? [];
        const smPct = smArr.length
          ? Math.round((smArr.reduce((a, b) => a + b, 0) / smArr.length) * 100 * 10) / 10
          : null;
        const intensity = Math.round((maxHourlyByDay.get(d) ?? 0) * 10) / 10;

        toSave.push({
          locationId: loc.id,
          obsDate: d,
          source: 'open_meteo_realtime',
          dataKind: 'real_time',
          precipMm: Math.round(p * 10) / 10,
          rain1dMm: Math.round(r1 * 10) / 10,
          rain3dMm: Math.round(r3 * 10) / 10,
          rain7dMm: Math.round(r7 * 10) / 10,
          intensityMmHr: intensity,
          soilMoisturePct: smPct,
          tempC: typeof temps[i] === 'number' ? Math.round(temps[i]! * 10) / 10 : null,
          humidityPct: typeof hums[i] === 'number' ? Math.round(hums[i]! * 10) / 10 : null,
          units: 'mm/day, mm/hr, °C, %',
          spatialResolution: '~9–11 km operational grid (Open-Meteo)',
          accessedAt: new Date(),
        });

        last1d = r1;
        last3d = r3;
        last7d = r7;
        lastIntensity = intensity;
        lastSoil = smPct ?? lastSoil;
        lastTemp = typeof temps[i] === 'number' ? temps[i]! : lastTemp;
        lastHum = typeof hums[i] === 'number' ? hums[i]! : lastHum;
        lastObsDate = d;
      }

      for (const row of toSave) {
        await db
          .insert(rainfallObservations)
          .values(row)
          .onConflictDoUpdate({
            target: [rainfallObservations.locationId, rainfallObservations.obsDate, rainfallObservations.source],
            set: {
              precipMm: row.precipMm,
              rain1dMm: row.rain1dMm,
              rain3dMm: row.rain3dMm,
              rain7dMm: row.rain7dMm,
              intensityMmHr: row.intensityMmHr,
              soilMoisturePct: row.soilMoisturePct,
              tempC: row.tempC,
              humidityPct: row.humidityPct,
              accessedAt: new Date(),
            },
          });
      }

      // Compute rolling 30-day total if ERA5 observations exist, else fallback to 14d scaled label
      const monthlyRes = await pool.query(
        `SELECT COALESCE(SUM(precip_mm), 0)::float AS total
         FROM (
           SELECT DISTINCT ON (obs_date) obs_date, precip_mm
           FROM rainfall_observations
           WHERE location_id = $1 AND obs_date >= to_char(CURRENT_DATE - INTERVAL '30 days', 'YYYY-MM-DD')
           ORDER BY obs_date, CASE source WHEN 'open_meteo_realtime' THEN 1 WHEN 'open_meteo_era5' THEN 2 ELSE 3 END
         ) t`,
        [loc.id]
      );
      const monthlySum = Math.round((Number(monthlyRes.rows[0]?.total ?? 0)) * 10) / 10;

      await db
        .update(monitoredLocations)
        .set({
          rainfall1dMm: Math.round(last1d * 10) / 10,
          rainfall3dMm: Math.round(last3d * 10) / 10,
          rainfall7dMm: Math.round(last7d * 10) / 10,
          rainfallIntensityMmHr: Math.round(lastIntensity * 10) / 10,
          monthlyRainfallMm: monthlySum,
          soilMoisturePct: Math.round(lastSoil * 10) / 10,
          temperatureC: Math.round(lastTemp * 10) / 10,
          humidityPct: Math.round(lastHum * 10) / 10,
          weatherSource: 'Open-Meteo Operational Weather API (Real-Time)',
          lastObservedAt: lastObsDate,
          dataKind: 'real_time',
          updatedAt: new Date(),
        })
        .where(sql`id = ${loc.id}`);

      recordsSaved += toSave.length;
      if (lastObsDate > latestDate) latestDate = lastObsDate;
    } catch (err) {
      errors.push(`${loc.id}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  await upsertDataSyncLog({
    sourceId: 'open_meteo_realtime',
    name: 'Open-Meteo Real-Time Rainfall & Soil Moisture',
    provider: 'Open-Meteo (ECMWF / GFS / ICON blend)',
    category: 'Rainfall',
    dataKind: 'real_time',
    status: errors.length === 0 ? 'success' : recordsSaved > 0 ? 'partial' : 'error',
    endpointUrl: 'https://api.open-meteo.com/v1/forecast',
    spatialResolution: '~9–11 km operational grid',
    temporalCoverage: 'Past 14 days + Today (Hourly → Daily)',
    units: 'mm/day, mm/hr, °C, %',
    recordsFetched: recordsSaved,
    lastAttemptAt: new Date(),
    lastSuccessAt: recordsSaved > 0 ? new Date() : null,
    lastObservationDate: latestDate || null,
    latencyMs: Date.now() - start,
    errorMessage: errors.length ? errors.join('; ') : null,
    missingDataWarning: null,
    notes: 'Live scheduled refresh every 60 min. Computes 1-day, 3-day, 7-day accumulated rainfall and peak hourly intensity.',
  });

  return { recordsSaved, latestDate, errors };
}

// 5. REAL HISTORICAL RAINFALL: NASA POWER Daily Point API (MERRA-2 / GPM-corrected PRECTOTCORR)
export async function syncNasaPowerHistorical() {
  const start = Date.now();
  const locs = await db.select().from(monitoredLocations);
  const endD = new Date();
  endD.setDate(endD.getDate() - 3); // NASA POWER ~2-3 day latency
  const startD = new Date(endD);
  startD.setDate(startD.getDate() - 365); // 1 full year of real daily observations!

  const fmt = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, '');
  let totalSaved = 0;
  let latestObs = '';
  const errors: string[] = [];

  for (const loc of locs) {
    try {
      const url = `https://power.larc.nasa.gov/api/temporal/daily/point?parameters=PRECTOTCORR,T2M,RH2M,GWETTOP&community=RE&longitude=${loc.lng}&latitude=${loc.lat}&start=${fmt(startD)}&end=${fmt(endD)}&format=JSON`;
      const res = await fetchWithTimeout(url, 25000);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as {
        properties?: {
          parameter?: {
            PRECTOTCORR?: Record<string, number>;
            T2M?: Record<string, number>;
            RH2M?: Record<string, number>;
            GWETTOP?: Record<string, number>;
          };
        };
      };
      const params = json.properties?.parameter;
      const precip = params?.PRECTOTCORR ?? {};
      const temp = params?.T2M ?? {};
      const hum = params?.RH2M ?? {};
      const wet = params?.GWETTOP ?? {};

      const dates = Object.keys(precip).sort();
      const batch: (typeof rainfallObservations.$inferInsert)[] = [];
      for (let i = 0; i < dates.length; i++) {
        const k = dates[i];
        const rawP = precip[k];
        if (rawP === -999 || rawP === undefined) continue;
        const obsDate = `${k.slice(0, 4)}-${k.slice(4, 6)}-${k.slice(6, 8)}`;
        const pVal = Math.max(0, rawP);
        const r3 = [i - 2, i - 1, i].reduce((s, idx) => {
          if (idx < 0) return s;
          const v = precip[dates[idx]];
          return s + (v !== undefined && v !== -999 ? Math.max(0, v) : 0);
        }, 0);
        const r7 = [i - 6, i - 5, i - 4, i - 3, i - 2, i - 1, i].reduce((s, idx) => {
          if (idx < 0) return s;
          const v = precip[dates[idx]];
          return s + (v !== undefined && v !== -999 ? Math.max(0, v) : 0);
        }, 0);

        const rawSoil = wet[k];
        const rawTemp = temp[k];
        const rawHum = hum[k];

        batch.push({
          locationId: loc.id,
          obsDate,
          source: 'nasa_power',
          dataKind: 'real_historical',
          precipMm: Math.round(pVal * 10) / 10,
          rain1dMm: Math.round(pVal * 10) / 10,
          rain3dMm: Math.round(r3 * 10) / 10,
          rain7dMm: Math.round(r7 * 10) / 10,
          intensityMmHr: null,
          soilMoisturePct: rawSoil !== undefined && rawSoil !== -999 ? Math.round(rawSoil * 100 * 10) / 10 : null,
          tempC: rawTemp !== undefined && rawTemp !== -999 ? Math.round(rawTemp * 10) / 10 : null,
          humidityPct: rawHum !== undefined && rawHum !== -999 ? Math.round(rawHum * 10) / 10 : null,
          units: 'mm/day, °C, %',
          spatialResolution: '0.5° × 0.625° (MERRA-2 / GPM IMERG)',
          accessedAt: new Date(),
        });
        if (obsDate > latestObs) latestObs = obsDate;
      }

      // Batch insert in chunks of 100
      for (let i = 0; i < batch.length; i += 100) {
        const chunk = batch.slice(i, i + 100);
        await db
          .insert(rainfallObservations)
          .values(chunk)
          .onConflictDoNothing();
      }
      totalSaved += batch.length;
    } catch (err) {
      errors.push(`${loc.id}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  await upsertDataSyncLog({
    sourceId: 'nasa_power',
    name: 'NASA POWER Satellite/MERRA-2 Daily Precipitation',
    provider: 'NASA Langley Research Center (POWER API)',
    category: 'Rainfall',
    dataKind: 'real_historical',
    status: errors.length === 0 ? 'success' : totalSaved > 0 ? 'partial' : 'error',
    endpointUrl: 'https://power.larc.nasa.gov/api/temporal/daily/point',
    spatialResolution: '0.5° × 0.625° global grid',
    temporalCoverage: `Past 365 days (up to ${latestObs || 'latest available'})`,
    units: 'mm/day (PRECTOTCORR), °C (T2M), % (RH2M, GWETTOP)',
    recordsFetched: totalSaved,
    lastAttemptAt: new Date(),
    lastSuccessAt: totalSaved > 0 ? new Date() : null,
    lastObservationDate: latestObs || null,
    latencyMs: Date.now() - start,
    errorMessage: errors.length ? errors.join('; ') : null,
    missingDataWarning: 'NASA POWER has a typical 2–4 day processing latency; it is labeled Real Historical, not live.',
    notes: 'Precipitation corrected with satellite/gauge products (PRECTOTCORR) + topsoil wetness (GWETTOP).',
  });

  return { totalSaved, latestObs, errors };
}

// Register honest status entries for external sources that require credentials, downloads, or government portals
export async function registerPendingExternalConnectors() {
  const registry = [
    {
      sourceId: 'imd_rainfall',
      name: 'IMD Gridded & AWS Rainfall',
      provider: 'India Meteorological Department (IMD)',
      category: 'Rainfall',
      dataKind: 'credentials_required',
      status: 'credentials_required',
      endpointUrl: 'https://mausam.imd.gov.in / imdlib',
      spatialResolution: '0.25° Grid / Point AWS',
      temporalCoverage: '1901–present (historical archive)',
      units: 'mm/day',
      recordsFetched: 0,
      missingDataWarning: 'Requires IMD API credentials or manual NetCDF/GRD import via imdlib. Open-Meteo & NASA POWER are active in its place.',
      notes: 'Set IMD_API_KEY in server secrets when institutional API access is granted.',
    },
    {
      sourceId: 'nasa_gpm_imerg',
      name: 'NASA GPM IMERG Early/Late Raw Granules',
      provider: 'NASA Earthdata GES DISC',
      category: 'Rainfall',
      dataKind: 'credentials_required',
      status: 'credentials_required',
      endpointUrl: 'https://gpm1.gesdisc.eosdis.nasa.gov',
      spatialResolution: '0.1° (~10 km), 30-min',
      temporalCoverage: '2000–present',
      units: 'mm/hr',
      recordsFetched: 0,
      missingDataWarning: 'Raw HDF5 IMERG tiles require NASA Earthdata Login token (EARTHDATA_TOKEN). Bias-corrected daily NASA POWER data is currently live.',
      notes: 'Configure EARTHDATA_TOKEN in server environment variables to enable raw IMERG granule ingestion.',
    },
    {
      sourceId: 'chirps',
      name: 'CHIRPS Daily Rainfall Archive',
      provider: 'UCSB Climate Hazards Center',
      category: 'Rainfall',
      dataKind: 'portal_only',
      status: 'portal_only',
      endpointUrl: 'https://data.chc.ucsb.edu/products/CHIRPS-2.0/',
      spatialResolution: '0.05° (~5 km)',
      temporalCoverage: '1981–present',
      units: 'mm/day',
      recordsFetched: 0,
      missingDataWarning: 'Direct ClimateSERV API timed out / returned temp-path error during probe. Requires scheduled GeoTIFF COG download.',
      notes: 'Open-Meteo ERA5 & NASA POWER daily precipitation archives provide real historical rainfall coverage.',
    },
    {
      sourceId: 'isric_soilgrids',
      name: 'ISRIC SoilGrids 2.0 Properties',
      provider: 'ISRIC World Soil Information',
      category: 'Soil',
      dataKind: 'portal_only',
      status: 'portal_only',
      endpointUrl: 'https://rest.isric.org/soilgrids/v2.0/properties/query',
      spatialResolution: '250m Raster',
      temporalCoverage: 'Static Baseline',
      units: 'g/kg, kg/dm³',
      recordsFetched: 0,
      missingDataWarning: 'ISRIC SoilGrids REST endpoint timed out (>20s) from this server region. Manual WCS/GeoTIFF import supported.',
      notes: 'Retaining GSI geological descriptions and documented baseline soil types until SoilGrids WCS responds.',
    },
    {
      sourceId: 'bhusanket_direct',
      name: 'GSI Bhusanket Live Portal Feed',
      provider: 'Geological Survey of India (NLFC)',
      category: 'Inventory',
      dataKind: 'portal_only',
      status: 'portal_only',
      endpointUrl: 'https://bhusanket.gsi.gov.in/',
      spatialResolution: 'Portal HTML (no open JSON API)',
      temporalCoverage: 'Live portal (auth/browser only)',
      units: 'Alerts / bulletins',
      recordsFetched: 0,
      missingDataWarning: 'Official Bhusanket portal serves HTML without a public REST JSON API. Historical GSI inventory is imported via Bharatlas CC0 mirror.',
      notes: 'Always cross-check live official warnings at bhusanket.gsi.gov.in and SDMA/NDMA (1070 / 1078).',
    },
  ];

  for (const r of registry) {
    await upsertDataSyncLog(r);
  }
}
