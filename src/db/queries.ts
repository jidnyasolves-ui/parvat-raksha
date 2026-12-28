import { and, desc, eq, ilike, or, sql } from 'drizzle-orm';
import { db, pool } from './index.ts';
import {
  activityLog,
  alerts,
  communityReports,
  dataSyncLogs,
  gpmImergGranules,
  historicalLandslides,
  infrastructureAssets,
  mlModelRuns,
  monitoredLocations,
  nrscDistrictExposure,
  predictionHistory,
  rainfallObservations,
  satelliteAnalysisRecords,
  satelliteObservations,
  soilGeologyProfiles,
  statesDistricts,
  terrainProfiles,
  users,
} from './schema.ts';

function wrapDbError(label: string, error: unknown): never {
  console.error(`Database error [${label}]:`, error);
  throw new Error('Database request failed. Please try again later.', { cause: error });
}

export async function getOrCreateFirebaseUser(
  uid: string,
  email: string,
  displayName: string | null
) {
  try {
    const normalizedEmail = email.trim().toLowerCase();
    // Never elevate role on Firebase sign-in — preserve existing DB role or default to 'user'
    const existingByUid = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (existingByUid.length > 0) {
      const [updated] = await db
        .update(users)
        .set({ email: normalizedEmail, displayName, updatedAt: new Date() })
        .where(eq(users.uid, uid))
        .returning();
      return updated;
    }

    const existingByEmail = await db
      .select()
      .from(users)
      .where(eq(users.email, normalizedEmail))
      .limit(1);
    if (existingByEmail.length > 0) {
      const [updated] = await db
        .update(users)
        .set({
          displayName: existingByEmail[0].displayName ?? displayName,
          updatedAt: new Date(),
        })
        .where(eq(users.id, existingByEmail[0].id))
        .returning();
      return updated;
    }

    const [inserted] = await db
      .insert(users)
      .values({
        uid,
        email: normalizedEmail,
        displayName,
        authProvider: 'firebase',
        role: 'user',
      })
      .returning();
    return inserted;
  } catch (error) {
    wrapDbError('getOrCreateFirebaseUser', error);
  }
}

export async function listUsersForAdmin() {
  try {
    return await db
      .select({
        id: users.id,
        uid: users.uid,
        email: users.email,
        displayName: users.displayName,
        role: users.role,
        authProvider: users.authProvider,
        createdAt: users.createdAt,
        updatedAt: users.updatedAt,
      })
      .from(users)
      .orderBy(desc(users.role), desc(users.createdAt));
  } catch (error) {
    wrapDbError('listUsersForAdmin', error);
  }
}

export async function listMyCommunityReports(uid: string) {
  try {
    return await db
      .select()
      .from(communityReports)
      .where(eq(communityReports.submittedByUid, uid))
      .orderBy(desc(communityReports.createdAt));
  } catch (error) {
    wrapDbError('listMyCommunityReports', error);
  }
}

export async function listMonitoredLocations(filters?: {
  state?: string;
  district?: string;
  search?: string;
}) {
  try {
    const conditions = [];
    if (filters?.state && filters.state !== 'ALL') {
      conditions.push(eq(monitoredLocations.state, filters.state));
    }
    if (filters?.district && filters.district !== 'ALL') {
      conditions.push(eq(monitoredLocations.district, filters.district));
    }
    if (filters?.search && filters.search.trim()) {
      const pattern = `%${filters.search.trim()}%`;
      conditions.push(
        or(
          ilike(monitoredLocations.name, pattern),
          ilike(monitoredLocations.district, pattern),
          ilike(monitoredLocations.state, pattern),
          ilike(monitoredLocations.keyCorridor, pattern),
          ilike(monitoredLocations.geology, pattern)
        )
      );
    }
    return await db
      .select()
      .from(monitoredLocations)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(monitoredLocations.shortTermWarningScore));
  } catch (error) {
    wrapDbError('listMonitoredLocations', error);
  }
}

export async function listHistoricalLandslides(filters: {
  state?: string;
  district?: string;
  type?: string;
  year?: number;
  search?: string;
  limit?: number;
  offset?: number;
}) {
  try {
    const conditions = [];
    if (filters.state && filters.state !== 'ALL') {
      conditions.push(eq(historicalLandslides.state, filters.state));
    }
    if (filters.district && filters.district !== 'ALL') {
      conditions.push(ilike(historicalLandslides.district, `%${filters.district}%`));
    }
    if (filters.type && filters.type !== 'ALL') {
      conditions.push(eq(historicalLandslides.landslideType, filters.type));
    }
    if (filters.year && !Number.isNaN(filters.year)) {
      conditions.push(eq(historicalLandslides.year, filters.year));
    }
    if (filters.search && filters.search.trim()) {
      const pattern = `%${filters.search.trim()}%`;
      conditions.push(
        or(
          ilike(historicalLandslides.id, pattern),
          ilike(historicalLandslides.slideNo, pattern),
          ilike(historicalLandslides.location, pattern),
          ilike(historicalLandslides.district, pattern),
          ilike(historicalLandslides.state, pattern),
          ilike(historicalLandslides.geology, pattern),
          ilike(historicalLandslides.corridorAffected, pattern),
          ilike(historicalLandslides.citation, pattern),
          ilike(historicalLandslides.remarks, pattern)
        )
      );
    }
    const whereClause = conditions.length ? and(...conditions) : undefined;
    const limit = Math.min(Math.max(filters.limit ?? 250, 1), 2000);
    const offset = Math.max(filters.offset ?? 0, 0);

    const [rows, countRes] = await Promise.all([
      db
        .select()
        .from(historicalLandslides)
        .where(whereClause)
        .orderBy(desc(historicalLandslides.year), historicalLandslides.state, historicalLandslides.id)
        .limit(limit)
        .offset(offset),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(historicalLandslides)
        .where(whereClause),
    ]);

    return { rows, total: countRes[0]?.count ?? 0, limit, offset };
  } catch (error) {
    wrapDbError('listHistoricalLandslides', error);
  }
}

export async function getLandslideStateCounts() {
  try {
    const res = await db
      .select({
        state: historicalLandslides.state,
        count: sql<number>`count(*)::int`,
      })
      .from(historicalLandslides)
      .groupBy(historicalLandslides.state)
      .orderBy(desc(sql`count(*)`));
    return res;
  } catch (error) {
    wrapDbError('getLandslideStateCounts', error);
  }
}

export async function listLandslidesNearbyPostgis(lat: number, lng: number, radiusKm: number) {
  try {
    const radiusM = Math.min(Math.max(radiusKm, 1), 150) * 1000;
    const res = await pool.query(
      `SELECT id, slide_no, location, state, district, lat, lng, year, landslide_type,
              material, movement_type, geology, triggering, data_source,
              ROUND((ST_Distance(geom::geography, ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography) / 1000.0)::numeric, 2) AS distance_km
       FROM historical_landslides
       WHERE geom IS NOT NULL
         AND ST_DWithin(geom::geography, ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography, $3)
       ORDER BY distance_km ASC
       LIMIT 100`,
      [lat, lng, radiusM]
    );
    return res.rows;
  } catch (error) {
    wrapDbError('listLandslidesNearbyPostgis', error);
  }
}

export async function listNrscDistricts(state?: string) {
  try {
    const whereClause = state && state !== 'ALL' ? eq(nrscDistrictExposure.state, state) : undefined;
    return await db
      .select()
      .from(nrscDistrictExposure)
      .where(whereClause)
      .orderBy(nrscDistrictExposure.rank);
  } catch (error) {
    wrapDbError('listNrscDistricts', error);
  }
}

export async function listRainfallObservations(params: {
  locationId?: string;
  source?: string;
  days?: number;
}) {
  try {
    const conditions = [];
    if (params.locationId) {
      conditions.push(eq(rainfallObservations.locationId, params.locationId));
    }
    if (params.source) {
      conditions.push(eq(rainfallObservations.source, params.source));
    }
    const maxRows = Math.min(Math.max((params.days ?? 30) * 20, 30), 6000);
    return await db
      .select()
      .from(rainfallObservations)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(rainfallObservations.obsDate))
      .limit(maxRows);
  } catch (error) {
    wrapDbError('listRainfallObservations', error);
  }
}

export async function listTerrainProfiles() {
  try {
    return await db.select().from(terrainProfiles).orderBy(desc(terrainProfiles.slopeDeg));
  } catch (error) {
    wrapDbError('listTerrainProfiles', error);
  }
}

export async function getLatestMlModelRuns() {
  try {
    const all = await db.select().from(mlModelRuns).orderBy(desc(mlModelRuns.trainedAt));
    const latest = new Map<string, (typeof all)[number]>();
    for (const run of all) {
      if (!latest.has(run.modelName)) {
        latest.set(run.modelName, run);
      }
    }
    return {
      susceptibility: latest.get('susceptibility') ?? null,
      shortTermForecast: latest.get('short_term_forecast') ?? null,
      history: all.slice(0, 10).map(({ testPredictions: _tp, modelParameters: _mp, ...rest }) => rest),
    };
  } catch (error) {
    wrapDbError('getLatestMlModelRuns', error);
  }
}

export async function listDataSyncLogs() {
  try {
    return await db.select().from(dataSyncLogs).orderBy(dataSyncLogs.sourceId);
  } catch (error) {
    wrapDbError('listDataSyncLogs', error);
  }
}

export async function upsertDataSyncLog(row: {
  sourceId: string;
  name: string;
  provider: string;
  category: string;
  dataKind: string;
  status: string;
  endpointUrl?: string | null;
  spatialResolution?: string | null;
  temporalCoverage?: string | null;
  units?: string | null;
  recordsFetched?: number;
  lastAttemptAt?: Date | null;
  lastSuccessAt?: Date | null;
  lastObservationDate?: string | null;
  latencyMs?: number | null;
  errorMessage?: string | null;
  missingDataWarning?: string | null;
  notes?: string | null;
}) {
  try {
    await db
      .insert(dataSyncLogs)
      .values({
        sourceId: row.sourceId,
        name: row.name,
        provider: row.provider,
        category: row.category,
        dataKind: row.dataKind,
        status: row.status,
        endpointUrl: row.endpointUrl ?? null,
        spatialResolution: row.spatialResolution ?? null,
        temporalCoverage: row.temporalCoverage ?? null,
        units: row.units ?? null,
        recordsFetched: row.recordsFetched ?? 0,
        lastAttemptAt: row.lastAttemptAt ?? new Date(),
        lastSuccessAt: row.lastSuccessAt ?? null,
        lastObservationDate: row.lastObservationDate ?? null,
        latencyMs: row.latencyMs ?? null,
        errorMessage: row.errorMessage ?? null,
        missingDataWarning: row.missingDataWarning ?? null,
        notes: row.notes ?? null,
      })
      .onConflictDoUpdate({
        target: dataSyncLogs.sourceId,
        set: {
          status: row.status,
          recordsFetched: row.recordsFetched ?? 0,
          lastAttemptAt: row.lastAttemptAt ?? new Date(),
          ...(row.lastSuccessAt ? { lastSuccessAt: row.lastSuccessAt } : {}),
          ...(row.lastObservationDate !== undefined ? { lastObservationDate: row.lastObservationDate } : {}),
          ...(row.latencyMs !== undefined ? { latencyMs: row.latencyMs } : {}),
          errorMessage: row.errorMessage ?? null,
          missingDataWarning: row.missingDataWarning ?? null,
          ...(row.notes !== undefined ? { notes: row.notes } : {}),
          ...(row.temporalCoverage !== undefined ? { temporalCoverage: row.temporalCoverage } : {}),
        },
      });
  } catch (error) {
    wrapDbError('upsertDataSyncLog', error);
  }
}

export async function listAlerts(options?: { isDemo?: boolean }) {
  try {
    const whereClause =
      typeof options?.isDemo === 'boolean' ? eq(alerts.isDemo, options.isDemo) : undefined;
    return await db
      .select()
      .from(alerts)
      .where(whereClause)
      .orderBy(desc(alerts.createdAt));
  } catch (error) {
    wrapDbError('listAlerts', error);
  }
}

export async function listCommunityReports() {
  try {
    return await db.select().from(communityReports).orderBy(desc(communityReports.createdAt));
  } catch (error) {
    wrapDbError('listCommunityReports', error);
  }
}

export async function listPredictionHistory() {
  try {
    return await db.select().from(predictionHistory).orderBy(desc(predictionHistory.createdAtTs)).limit(30);
  } catch (error) {
    wrapDbError('listPredictionHistory', error);
  }
}

export async function listActivityLog() {
  try {
    return await db.select().from(activityLog).orderBy(desc(activityLog.createdAt)).limit(50);
  } catch (error) {
    wrapDbError('listActivityLog', error);
  }
}

export async function addActivityLog(actor: string, role: string, action: string, target: string) {
  try {
    await db.insert(activityLog).values({
      id: `act-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST',
      actor,
      role,
      action,
      target,
    });
  } catch (error) {
    console.error('Non-fatal activity log error:', error);
  }
}

export async function listStatesDistricts(state?: string) {
  try {
    const whereClause = state && state !== 'ALL' ? eq(statesDistricts.state, state) : undefined;
    return await db
      .select()
      .from(statesDistricts)
      .where(whereClause)
      .orderBy(desc(statesDistricts.isPilotRegion), statesDistricts.nrscRank, desc(statesDistricts.gsiSlideCount));
  } catch (error) {
    wrapDbError('listStatesDistricts', error);
  }
}

export async function listSoilGeologyProfiles(state?: string) {
  try {
    const whereClause = state && state !== 'ALL' ? eq(soilGeologyProfiles.state, state) : undefined;
    return await db
      .select()
      .from(soilGeologyProfiles)
      .where(whereClause)
      .orderBy(desc(soilGeologyProfiles.sampleCount));
  } catch (error) {
    wrapDbError('listSoilGeologyProfiles', error);
  }
}

export async function listInfrastructureAssets(state?: string) {
  try {
    const whereClause = state && state !== 'ALL' ? eq(infrastructureAssets.state, state) : undefined;
    return await db
      .select()
      .from(infrastructureAssets)
      .where(whereClause)
      .orderBy(infrastructureAssets.nearestLandslideKm);
  } catch (error) {
    wrapDbError('listInfrastructureAssets', error);
  }
}

export async function listSatelliteObservations(collection?: string) {
  try {
    const whereClause = collection && collection !== 'ALL'
      ? eq(satelliteObservations.collection, collection)
      : undefined;
    return await db
      .select()
      .from(satelliteObservations)
      .where(whereClause)
      .orderBy(desc(satelliteObservations.acquiredAt));
  } catch (error) {
    wrapDbError('listSatelliteObservations', error);
  }
}

export async function listGpmImergGranules(limit = 30) {
  try {
    return await db
      .select()
      .from(gpmImergGranules)
      .orderBy(desc(gpmImergGranules.obsDate))
      .limit(Math.min(Math.max(limit, 1), 100));
  } catch (error) {
    wrapDbError('listGpmImergGranules', error);
  }
}

export async function listSatelliteAnalyses(state?: string) {
  try {
    const whereClause = state && state !== 'ALL'
      ? eq(satelliteAnalysisRecords.state, state)
      : undefined;
    return await db
      .select()
      .from(satelliteAnalysisRecords)
      .where(whereClause)
      .orderBy(desc(satelliteAnalysisRecords.createdAt));
  } catch (error) {
    wrapDbError('listSatelliteAnalyses', error);
  }
}


