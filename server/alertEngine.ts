import { and, desc, eq, gte } from 'drizzle-orm';
import { db } from '../src/db/index.ts';
import {
  alerts,
  communityReports,
  dataSyncLogs,
  monitoredLocations,
  satelliteAnalysisRecords,
} from '../src/db/schema.ts';
import { dispatchAlertNotifications, type DispatchSummary, type RiskLevel } from './notificationService.ts';

export interface AlertRuleDoc {
  id: string;
  name: string;
  riskLevel: RiskLevel;
  classification: 'model_assessment' | 'admin_advisory';
  condition: string;
  dataSource: string;
  rationale: string;
}

export const ALERT_RULES: AlertRuleDoc[] = [
  {
    id: 'R1-RAIN-1D-65',
    name: 'Extreme 24-Hour Rainfall Exceedance',
    riskLevel: 'very-high',
    classification: 'model_assessment',
    condition: 'Fresh 1-day precipitation >= 65 mm',
    dataSource: 'Open-Meteo Operational Weather API',
    rationale: 'Aligned with IMD heavy-rainfall day threshold proxy for steep Himalayan slopes.',
  },
  {
    id: 'R2-RAIN-3D-120',
    name: 'Extreme 3-Day Cumulative Rainfall',
    riskLevel: 'very-high',
    classification: 'model_assessment',
    condition: 'Fresh 3-day cumulative precipitation >= 120 mm',
    dataSource: 'Open-Meteo Operational Weather API',
    rationale: 'Sustained 72-hour rainfall rapidly saturates fractured metamorphic and shale regolith.',
  },
  {
    id: 'R3-RAIN-3D-50',
    name: 'Heavy 3-Day Cumulative Rainfall',
    riskLevel: 'high',
    classification: 'model_assessment',
    condition: 'Fresh 3-day cumulative precipitation >= 50 mm',
    dataSource: 'Open-Meteo Operational Weather API',
    rationale: 'Matches ParvatRaksha ML short-term exceedance label threshold across NE stations.',
  },
  {
    id: 'R4-RAIN-COMPOUND',
    name: 'Persistent Saturated Slope Condition',
    riskLevel: 'high',
    classification: 'model_assessment',
    condition: 'Fresh 1-day >= 25 mm AND 7-day >= 80 mm',
    dataSource: 'Open-Meteo Operational Weather API',
    rationale: 'Captures sharp rainfall bursts falling onto pre-saturated week-long antecedent soils.',
  },
  {
    id: 'R5-MODEL-SCORE',
    name: 'Elevated Short-Term Risk Index',
    riskLevel: 'high',
    classification: 'model_assessment',
    condition: 'Fresh weather obs + ML Short-Term Score >= 60 (>= 75 escalates to Very High)',
    dataSource: 'ParvatRaksha L2 Logistic Model + Open-Meteo + Copernicus DEM',
    rationale: 'Combines terrain susceptibility (GSI + DEM) with fresh rainfall forcing.',
  },
  {
    id: 'R6-MOD-SUSC-RAIN',
    name: 'High-Susceptibility Slope Moderate Rain Watch',
    riskLevel: 'moderate',
    classification: 'model_assessment',
    condition: 'Susceptibility Score >= 85 AND fresh 3-day precipitation >= 15 mm',
    dataSource: 'ParvatRaksha Susceptibility Model + Open-Meteo',
    rationale: 'Early situational awareness on historically slide-prone corridors during moderate rain.',
  },
  {
    id: 'R7-VERIFIED-REPORT',
    name: 'Admin-Verified Community Hazard Report',
    riskLevel: 'high',
    classification: 'admin_advisory',
    condition: 'Community hazard report marked Verified by Admin within last 48 hours',
    dataSource: 'Verified Community Field Report',
    rationale: 'Escalates ground-confirmed cracks, blockages, or rockfalls after admin review.',
  },
  {
    id: 'R8-SATELLITE-CHANGE',
    name: 'Admin-Verified Satellite Surface Change',
    riskLevel: 'high',
    classification: 'model_assessment',
    condition: 'Sentinel-1/2 analysis record marked Verified Change within last 7 days',
    dataSource: 'Copernicus Sentinel-1/2 (Admin-Verified)',
    rationale: 'Translates human-verified satellite scar or slope change detections into advisories.',
  },
];

const STALE_WEATHER_HOURS = 48;

export interface StationHealthRecord {
  locationId: string;
  name: string;
  state: string;
  district: string;
  status: 'fresh' | 'monitoring_unavailable';
  message: string;
  observedAt: string | null;
  dataSource: string | null;
  rainfall1dMm: number | null;
  rainfall3dMm: number | null;
  rainfall7dMm: number | null;
  shortTermWarningScore: number | null;
  susceptibilityScore: number | null;
  ageHours: number | null;
}

export interface AlertEvaluationSummary {
  evaluatedAt: string;
  stalenessLimitHours: number;
  totalStations: number;
  freshStations: number;
  unavailableStations: number;
  rulesTriggered: number;
  alertsCreated: number;
  duplicatesSkipped: number;
  createdAlertIds: string[];
  deliveries: DispatchSummary[];
  stationHealth: StationHealthRecord[];
  dataFeedStatus: {
    sourceId: string;
    name: string;
    status: string;
    lastObservationDate: string | null;
    recordsFetched: number;
    missingDataWarning: string | null;
  }[];
}

function parseObsAgeHours(obsDate: string | null, fallbackUpdatedAt: Date | null): number | null {
  if (obsDate) {
    // Handles ISO date 'YYYY-MM-DD' or timestamp strings
    const parsed = obsDate.length === 10 ? new Date(`${obsDate}T12:00:00Z`) : new Date(obsDate);
    if (!Number.isNaN(parsed.getTime())) {
      return Math.max(0, Number(((Date.now() - parsed.getTime()) / (1000 * 60 * 60)).toFixed(1)));
    }
  }
  if (fallbackUpdatedAt && !Number.isNaN(fallbackUpdatedAt.getTime())) {
    return Math.max(0, Number(((Date.now() - fallbackUpdatedAt.getTime()) / (1000 * 60 * 60)).toFixed(1)));
  }
  return null;
}

interface CandidateAlert {
  dedupKey: string;
  ruleId: string;
  title: string;
  state: string;
  district: string;
  location: string;
  riskLevel: RiskLevel;
  classification: 'model_assessment' | 'admin_advisory';
  observedAt: string;
  dataSource: string;
  reason: string;
  description: string;
  recommendations: string[];
  evidenceJson: Record<string, unknown>;
}

const DEFAULT_RECS: Record<RiskLevel, string[]> = {
  'very-high': [
    'Avoid unnecessary travel along steep road cuts and verify road status with district control room (1077 / 112).',
    'Monitor official SDMA/IMD advisories; this ParvatRaksha alert is a model-based risk assessment, not an official evacuation order.',
  ],
  high: [
    'Exercise heightened caution near drainage channels, cut slopes, and highway embankments.',
    'Confirm official local warnings via your State Disaster Management Authority before movement.',
  ],
  moderate: [
    'Stay informed about updated rainfall observations and check slope drainage along local roads.',
    'Report new ground cracks, seepage, or falling stones via Community Reports.',
  ],
  low: ['Maintain routine seasonal awareness and verify local conditions before hillside travel.'],
};

export async function inspectMonitoringHealth(): Promise<{
  stationHealth: StationHealthRecord[];
  freshStations: number;
  unavailableStations: number;
  dataFeedStatus: AlertEvaluationSummary['dataFeedStatus'];
}> {
  const [locs, syncLogs] = await Promise.all([
    db.select().from(monitoredLocations).orderBy(monitoredLocations.state, monitoredLocations.name),
    db.select().from(dataSyncLogs).orderBy(dataSyncLogs.sourceId),
  ]);

  const stationHealth: StationHealthRecord[] = locs.map((loc) => {
    const hasRain =
      typeof loc.rainfall1dMm === 'number' &&
      Number.isFinite(loc.rainfall1dMm) &&
      typeof loc.rainfall3dMm === 'number' &&
      Number.isFinite(loc.rainfall3dMm) &&
      typeof loc.rainfall7dMm === 'number' &&
      Number.isFinite(loc.rainfall7dMm);
    const hasSource = Boolean(loc.weatherSource && loc.weatherSource.trim().length > 0);
    const ageHours = parseObsAgeHours(loc.lastObservedAt, loc.updatedAt);
    const isFresh = hasRain && hasSource && ageHours !== null && ageHours <= STALE_WEATHER_HOURS;

    let message = 'Fresh observation available.';
    if (!hasRain || !hasSource) {
      message = 'Monitoring data unavailable — rainfall observation or source metadata missing.';
    } else if (ageHours === null || ageHours > STALE_WEATHER_HOURS) {
      message = `Monitoring data unavailable — latest observation (${loc.lastObservedAt ?? 'unknown'}) is outdated (${ageHours ?? '?'}h old, limit ${STALE_WEATHER_HOURS}h).`;
    }

    return {
      locationId: loc.id,
      name: loc.name,
      state: loc.state,
      district: loc.district,
      status: isFresh ? 'fresh' : 'monitoring_unavailable',
      message,
      observedAt: loc.lastObservedAt,
      dataSource: loc.weatherSource,
      rainfall1dMm: hasRain ? loc.rainfall1dMm : null,
      rainfall3dMm: hasRain ? loc.rainfall3dMm : null,
      rainfall7dMm: hasRain ? loc.rainfall7dMm : null,
      shortTermWarningScore: loc.shortTermWarningScore,
      susceptibilityScore: loc.susceptibilityScore,
      ageHours,
    };
  });

  const keySources = new Set([
    'open_meteo_realtime',
    'nasa_power',
    'copernicus_sentinel2',
    'asf_sar',
    'nasa_gpm_imerg',
    'imd_rainfall',
    'data_gov_in_rain',
    'ml_pipeline',
  ]);

  const dataFeedStatus = syncLogs
    .filter((s) => keySources.has(s.sourceId))
    .map((s) => ({
      sourceId: s.sourceId,
      name: s.name,
      status: s.status,
      lastObservationDate: s.lastObservationDate,
      recordsFetched: s.recordsFetched,
      missingDataWarning: s.missingDataWarning,
    }));

  const freshStations = stationHealth.filter((s) => s.status === 'fresh').length;
  return {
    stationHealth,
    freshStations,
    unavailableStations: stationHealth.length - freshStations,
    dataFeedStatus,
  };
}

export async function evaluateMonitoringAlerts(options?: {
  dispatch?: boolean;
  actor?: string;
}): Promise<AlertEvaluationSummary> {
  const shouldDispatch = options?.dispatch !== false;
  const evaluatedAt = new Date().toISOString();
  const { stationHealth, freshStations, unavailableStations, dataFeedStatus } =
    await inspectMonitoringHealth();

  const candidates: CandidateAlert[] = [];

  for (const st of stationHealth) {
    // STRICT RULE: Never invent measurements or warnings when monitoring data is missing or stale.
    if (st.status !== 'fresh' || st.observedAt === null || st.dataSource === null) {
      continue;
    }
    const r1 = st.rainfall1dMm ?? 0;
    const r3 = st.rainfall3dMm ?? 0;
    const r7 = st.rainfall7dMm ?? 0;
    const shortScore = st.shortTermWarningScore ?? 0;
    const suscScore = st.susceptibilityScore ?? 0;

    // Pick highest-severity matching rule per station for clean non-spammy alerts
    let matched: { ruleId: string; riskLevel: RiskLevel; reason: string; titlePrefix: string } | null = null;

    if (r1 >= 65) {
      matched = {
        ruleId: 'R1-RAIN-1D-65',
        riskLevel: 'very-high',
        titlePrefix: 'Extreme 24h Rainfall',
        reason: `1-day rainfall (${r1.toFixed(1)} mm) met threshold >= 65 mm.`,
      };
    } else if (r3 >= 120) {
      matched = {
        ruleId: 'R2-RAIN-3D-120',
        riskLevel: 'very-high',
        titlePrefix: 'Extreme 3-Day Rainfall',
        reason: `3-day cumulative rainfall (${r3.toFixed(1)} mm) met threshold >= 120 mm.`,
      };
    } else if (shortScore >= 75) {
      matched = {
        ruleId: 'R5-MODEL-SCORE',
        riskLevel: 'very-high',
        titlePrefix: 'Very High Model Risk Index',
        reason: `ML short-term warning score (${shortScore}/100) met threshold >= 75.`,
      };
    } else if (r3 >= 50) {
      matched = {
        ruleId: 'R3-RAIN-3D-50',
        riskLevel: 'high',
        titlePrefix: 'Heavy 3-Day Rainfall',
        reason: `3-day cumulative rainfall (${r3.toFixed(1)} mm) met threshold >= 50 mm.`,
      };
    } else if (r1 >= 25 && r7 >= 80) {
      matched = {
        ruleId: 'R4-RAIN-COMPOUND',
        riskLevel: 'high',
        titlePrefix: 'Persistent Saturated Slope',
        reason: `1-day (${r1.toFixed(1)} mm >= 25) and 7-day (${r7.toFixed(1)} mm >= 80) thresholds both exceeded.`,
      };
    } else if (shortScore >= 60) {
      matched = {
        ruleId: 'R5-MODEL-SCORE',
        riskLevel: 'high',
        titlePrefix: 'High Model Risk Index',
        reason: `ML short-term warning score (${shortScore}/100) met threshold >= 60.`,
      };
    } else if (suscScore >= 85 && r3 >= 15) {
      matched = {
        ruleId: 'R6-MOD-SUSC-RAIN',
        riskLevel: 'moderate',
        titlePrefix: 'Moderate Rain on Susceptible Slope',
        reason: `Susceptibility score (${suscScore}/100 >= 85) with 3-day rainfall (${r3.toFixed(1)} mm >= 15).`,
      };
    }

    if (matched) {
      candidates.push({
        dedupKey: `rule:${matched.ruleId}:${st.locationId}:${st.observedAt}:${matched.riskLevel}`,
        ruleId: matched.ruleId,
        title: `${matched.titlePrefix}: ${st.name}`,
        state: st.state,
        district: st.district,
        location: st.name,
        riskLevel: matched.riskLevel,
        classification: 'model_assessment',
        observedAt: st.observedAt,
        dataSource: `${st.dataSource} + ParvatRaksha ML/DEM`,
        reason: matched.reason,
        description: `Automated rule ${matched.ruleId} triggered from verified ${st.dataSource} observations on ${st.observedAt}. Observed rainfall: 1-day ${r1.toFixed(1)} mm, 3-day ${r3.toFixed(1)} mm, 7-day ${r7.toFixed(1)} mm. Susceptibility index: ${suscScore}/100, short-term score: ${shortScore}/100. This is a ParvatRaksha model-based risk assessment, not an official government warning.`,
        recommendations: DEFAULT_RECS[matched.riskLevel],
        evidenceJson: {
          locationId: st.locationId,
          rainfall1dMm: r1,
          rainfall3dMm: r3,
          rainfall7dMm: r7,
          shortTermWarningScore: shortScore,
          susceptibilityScore: suscScore,
          observedAt: st.observedAt,
          dataSource: st.dataSource,
        },
      });
    }
  }

  // Rule R7: Admin-verified community hazard reports from the last 48 hours
  const cutoff48h = new Date(Date.now() - 48 * 60 * 60 * 1000);
  const recentVerifiedReports = await db
    .select()
    .from(communityReports)
    .where(and(eq(communityReports.status, 'Verified'), gte(communityReports.createdAt, cutoff48h)))
    .orderBy(desc(communityReports.createdAt))
    .limit(10);

  for (const rep of recentVerifiedReports) {
    candidates.push({
      dedupKey: `rule:R7-VERIFIED-REPORT:${rep.id}`,
      ruleId: 'R7-VERIFIED-REPORT',
      title: `Verified Hazard Report: ${rep.title}`,
      state: rep.state,
      district: rep.district,
      location: rep.location,
      riskLevel: 'high',
      classification: 'admin_advisory',
      observedAt: rep.reviewedAt ?? rep.reportedAt,
      dataSource: `Admin-Verified Community Report (${rep.id})`,
      reason: `Field report verified by administrator (${rep.reviewedBy ?? 'Admin'}). Category: ${rep.category}.`,
      description: rep.description,
      recommendations: DEFAULT_RECS.high,
      evidenceJson: { reportId: rep.id, category: rep.category, lat: rep.lat, lng: rep.lng },
    });
  }

  // Rule R8: Admin-verified satellite surface change records from the last 7 days
  const cutoff7d = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const recentVerifiedSat = await db
    .select()
    .from(satelliteAnalysisRecords)
    .where(
      and(
        eq(satelliteAnalysisRecords.verificationStatus, 'Verified Change'),
        gte(satelliteAnalysisRecords.createdAt, cutoff7d)
      )
    )
    .orderBy(desc(satelliteAnalysisRecords.createdAt))
    .limit(10);

  for (const sat of recentVerifiedSat) {
    candidates.push({
      dedupKey: `rule:R8-SATELLITE-CHANGE:${sat.id}`,
      ruleId: 'R8-SATELLITE-CHANGE',
      title: `Verified Satellite Surface Change: ${sat.title}`,
      state: sat.state,
      district: sat.district,
      location: `${sat.district} (${sat.lat.toFixed(3)}, ${sat.lng.toFixed(3)})`,
      riskLevel: 'high',
      classification: 'model_assessment',
      observedAt: sat.endDate,
      dataSource: `Copernicus Sentinel-1/2 Analysis (${sat.id})`,
      reason: `Satellite analysis verified as surface change by ${sat.verifiedBy ?? 'Admin'} for window ${sat.startDate} to ${sat.endDate}.`,
      description: sat.reviewerNotes || sat.analystNotes || 'Verified optical/radar surface change candidate.',
      recommendations: DEFAULT_RECS.high,
      evidenceJson: {
        analysisId: sat.id,
        beforeSceneId: sat.beforeSceneId,
        afterSceneId: sat.afterSceneId,
        sarSceneId: sat.sarSceneId,
        rain7dMm: sat.rain7dMm,
      },
    });
  }

  let alertsCreated = 0;
  let duplicatesSkipped = 0;
  const createdAlertIds: string[] = [];
  const deliveries: DispatchSummary[] = [];

  for (const c of candidates) {
    const existing = await db
      .select({ id: alerts.id })
      .from(alerts)
      .where(eq(alerts.dedupKey, c.dedupKey))
      .limit(1);

    if (existing.length > 0) {
      duplicatesSkipped += 1;
      continue;
    }

    const id = `ALT-R-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 900 + 100)}`;
    const issuedAt = `${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST`;

    const inserted = await db
      .insert(alerts)
      .values({
        id,
        title: c.title,
        state: c.state,
        district: c.district,
        location: c.location,
        riskLevel: c.riskLevel,
        issuedAt,
        validUntil: '24 hours from observation — re-evaluated hourly',
        description: c.description,
        recommendations: c.recommendations,
        acknowledged: false,
        sourceType: 'Threshold Trigger',
        classification: c.classification,
        lifecycleStatus: 'active',
        isDemo: false,
        dedupKey: c.dedupKey,
        ruleId: c.ruleId,
        reason: c.reason,
        observedAt: c.observedAt,
        dataSource: c.dataSource,
        evidenceJson: c.evidenceJson,
        dataKind: 'real_time',
        notificationChannels: { email: true, sms: true, browser: true },
        createdByUid: options?.actor ?? 'alert-rule-engine',
      })
      .onConflictDoNothing({ target: alerts.dedupKey })
      .returning({ id: alerts.id });

    if (inserted.length === 0) {
      duplicatesSkipped += 1;
      continue;
    }

    alertsCreated += 1;
    createdAlertIds.push(id);

    if (shouldDispatch) {
      const dispatchSummary = await dispatchAlertNotifications(id);
      deliveries.push(dispatchSummary);
    }
  }

  return {
    evaluatedAt,
    stalenessLimitHours: STALE_WEATHER_HOURS,
    totalStations: stationHealth.length,
    freshStations,
    unavailableStations,
    rulesTriggered: candidates.length,
    alertsCreated,
    duplicatesSkipped,
    createdAlertIds,
    deliveries,
    stationHealth,
    dataFeedStatus,
  };
}
