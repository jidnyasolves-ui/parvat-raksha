import { authFetch, getAuthHeaders } from './firebase';
import type {
  ActivityLogEntry,
  AlertRecord,
  CommunityReport,
  HistoricalLandslideEvent,
  MonitoredLocation,
  PredictionHistoryEntry,
  RainfallStation,
  RiskLevel,
} from '../types/parvatraksha';

export interface StateCount {
  state: string;
  count: number;
}

export interface NrscDistrictRanking {
  id: number;
  rank: number;
  state: string;
  district: string;
  drawnAs: string | null;
  note: string | null;
  bboxXmin: number | null;
  bboxYmin: number | null;
  bboxXmax: number | null;
  bboxYmax: number | null;
  dataSource: string;
  sourceUrl: string | null;
  temporalCoverage: string | null;
  dataQuality: string | null;
  accessedAt: string;
}

export interface DataSyncLogEntry {
  id: number;
  sourceId: string;
  name: string;
  provider: string;
  category: string;
  dataKind: string;
  status: string;
  endpointUrl: string | null;
  spatialResolution: string | null;
  temporalCoverage: string | null;
  units: string | null;
  recordsFetched: number;
  lastAttemptAt: string | null;
  lastSuccessAt: string | null;
  lastObservationDate: string | null;
  latencyMs: number | null;
  errorMessage: string | null;
  missingDataWarning: string | null;
  notes: string | null;
}

export interface MlFeatureImportance {
  feature: string;
  weight?: number;
  importance?: number;
  coefficient?: number;
}

export interface MlTestPrediction {
  yTrue: number;
  yProb: number;
}

export interface MlModelRun {
  id: number;
  modelName: string;
  algorithm: string;
  framework: string;
  validationMethod: string;
  threshold: number;
  trainSize: number;
  testSize: number;
  positiveSamples: number;
  negativeSamples: number;
  tp: number;
  fp: number;
  tn: number;
  fn: number;
  accuracy: number;
  precisionScore: number;
  recallScore: number;
  f1Score: number;
  rocAuc: number;
  featureImportances: MlFeatureImportance[];
  testPredictions: MlTestPrediction[];
  datasetProvenance: string;
  limitationsNote: string;
  trainedAt: string;
}

export interface MlMetricsResponse {
  susceptibility: MlModelRun | null;
  shortTermForecast: MlModelRun | null;
  history: Omit<MlModelRun, 'testPredictions'>[];
}

export interface RainfallTrendPoint {
  day: string;
  sikkimMm: number | null;
  meghalayaMm: number | null;
  assamMm: number | null;
  thresholdMm: number;
}

export interface SeasonalTrendPoint {
  month: string;
  avgRainfallMm: number;
}

export interface TerrainProfile {
  locationId: string;
  lat: number;
  lng: number;
  elevationCopernicusM: number | null;
  elevationSrtmM: number | null;
  elevationAsterM: number | null;
  slopeDeg: number;
  aspectDeg: number;
  aspectCardinal: string;
  roughnessM: number;
  gridSpacingM: number;
  source: string;
  spatialResolution: string;
  units: string;
  accessedAt: string;
}

export interface AuthUserProfile {
  uid: string;
  email: string;
  name: string | null;
  role: 'user' | 'admin';
  authProvider?: 'local' | 'firebase';
}

export interface NotificationPreferences {
  emailAlerts: boolean;
  smsAlerts: boolean;
  browserAlerts: boolean;
  preferredState: string;
  minRiskLevel: RiskLevel;
}

export interface ChannelStatusInfo {
  inApp: { configured: true; provider: string; requiresConsent: false };
  browserPush: {
    configured: boolean;
    foregroundSupported: true;
    provider: string;
    missingEnvVars: string[];
  };
  email: {
    configured: boolean;
    provider: string;
    missingEnvVars: string[];
  };
  sms: {
    configured: boolean;
    provider: string;
    missingEnvVars: string[];
  };
}

export interface UserPreferencesResponse {
  preferences: NotificationPreferences;
  phoneE164: string;
  consents: {
    emailGrantedAt: string | null;
    browserGrantedAt: string | null;
    smsGrantedAt: string | null;
  };
  deliveryStatus: {
    emailProviderConfigured: boolean;
    smsProviderConfigured: boolean;
    webPushConfigured: boolean;
  };
  channels: ChannelStatusInfo;
}

export interface UserNotificationItem {
  id: number;
  alertId: string;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
  title: string;
  state: string;
  district: string;
  location: string;
  riskLevel: RiskLevel;
  classification: string;
  lifecycleStatus: string;
  observedAt: string | null;
  dataSource: string | null;
  reason: string | null;
  issuedAt: string;
}

export interface AlertRuleDoc {
  id: string;
  name: string;
  riskLevel: RiskLevel;
  classification: 'model_assessment' | 'admin_advisory';
  condition: string;
  dataSource: string;
  rationale: string;
}

export interface StationHealthItem {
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

export interface AlertRulesHealthResponse {
  rules: AlertRuleDoc[];
  stationHealth: StationHealthItem[];
  freshStations: number;
  unavailableStations: number;
  dataFeedStatus: {
    sourceId: string;
    name: string;
    status: string;
    lastObservationDate: string | null;
    recordsFetched: number;
    missingDataWarning: string | null;
  }[];
  channelStatus: ChannelStatusInfo;
}

export interface AlertDeliveryRecord {
  id: number;
  channel: string;
  recipientHint: string | null;
  status: string;
  provider: string;
  errorMessage: string | null;
  deliveredAt: string | null;
  createdAt: string;
}

export interface AdminStatusResponse {
  envPasswordConfigured: boolean;
  adminConfigured: boolean;
  setupRequired: boolean;
}

export interface AdminUserRow {
  id: number;
  uid: string;
  email: string;
  displayName: string | null;
  role: string;
  authProvider: string;
  createdAt: string;
  updatedAt: string;
}

export interface DashboardPayload {
  locations: MonitoredLocation[];
  rainfallStations: RainfallStation[];
  totalHistoricalLandslides: number;
  stateCounts: StateCount[];
  alerts: AlertRecord[];
  demoAlerts: AlertRecord[];
  communityReports: CommunityReport[];
  dataSources: DataSyncLogEntry[];
  nrscDistricts: NrscDistrictRanking[];
  rainfallTrendSeries: RainfallTrendPoint[];
}

interface RawLocation {
  id: string;
  name: string;
  state: string;
  district: string;
  lat: number;
  lng: number;
  elevationCopernicusM: number | null;
  elevationSrtmM: number | null;
  slopeDeg: number | null;
  aspectDeg: number | null;
  aspectCardinal: string | null;
  terrainRoughnessM: number | null;
  terrainSource: string | null;
  soilType: string;
  geology: string;
  landCover: string;
  drainageIndex: number;
  ndvi: number | null;
  keyCorridor: string;
  populationExposedEstimate: number | null;
  rainfall1dMm: number | null;
  rainfall3dMm: number | null;
  rainfall7dMm: number | null;
  rainfallIntensityMmHr: number | null;
  monthlyRainfallMm: number | null;
  soilMoisturePct: number | null;
  temperatureC: number | null;
  humidityPct: number | null;
  weatherSource: string | null;
  lastObservedAt: string | null;
  historicalCount: number;
  susceptibilityScore: number | null;
  shortTermWarningScore: number | null;
  riskLevel: string;
  dataKind: string;
  updatedAt?: string;
}

interface RawLandslide {
  id: string;
  slideNo?: string | null;
  location: string;
  state: string;
  district: string;
  lat: number;
  lng: number;
  eventDate?: string | null;
  year?: number | null;
  landslideType: string;
  material: string;
  movementType: string;
  activity?: string | null;
  triggering?: string | null;
  geology?: string | null;
  geomorphology?: string | null;
  corridorAffected?: string | null;
  infrastructureAffected?: string | null;
  personsDeath?: string | null;
  peopleAffected?: string | null;
  associatedRainfallMm?: number | null;
  citation?: string | null;
  remarks?: string | null;
  dataSource: string;
  sourceUrl?: string | null;
  dataKind?: string;
  verificationStatus: string;
  spatialResolution?: string | null;
  temporalCoverage?: string | null;
  dataQuality?: string | null;
  accessedAt?: string | null;
}

function normalizeRisk(level: string): RiskLevel {
  if (level === 'very-high' || level === 'high' || level === 'moderate' || level === 'low') {
    return level;
  }
  return 'low';
}

export function mapDbLocationToUi(r: RawLocation): MonitoredLocation {
  const isLive = Boolean(r.weatherSource && r.weatherSource.toLowerCase().includes('open-meteo'));
  return {
    id: r.id,
    name: r.name,
    state: r.state,
    district: r.district,
    lat: Number(r.lat),
    lng: Number(r.lng),
    elevationM: Math.round(r.elevationCopernicusM ?? r.elevationSrtmM ?? 0),
    elevationSrtmM: r.elevationSrtmM,
    slopeDeg: Number((r.slopeDeg ?? 0).toFixed(1)),
    aspectDeg: r.aspectDeg,
    aspectCardinal: r.aspectCardinal,
    terrainRoughnessM: r.terrainRoughnessM,
    terrainSource: r.terrainSource,
    soilType: r.soilType,
    geology: r.geology,
    landCover: r.landCover,
    drainageIndex: r.drainageIndex,
    rainfall24hMm: Number((r.rainfall1dMm ?? 0).toFixed(1)),
    rainfall72hMm: Number((r.rainfall3dMm ?? 0).toFixed(1)),
    antecedent7dMm: Number((r.rainfall7dMm ?? 0).toFixed(1)),
    rainfallIntensityMmHr: r.rainfallIntensityMmHr,
    monthlyRainfallMm: Number((r.monthlyRainfallMm ?? 0).toFixed(1)),
    soilMoisturePct: Math.round(r.soilMoisturePct ?? 0),
    temperatureC: Number((r.temperatureC ?? 0).toFixed(1)),
    humidityPct: Math.round(r.humidityPct ?? 0),
    ndvi: r.ndvi ?? 0.55,
    historicalCount: r.historicalCount ?? 0,
    susceptibilityScore: r.susceptibilityScore ?? 0,
    shortTermWarningScore: r.shortTermWarningScore ?? 0,
    riskLevel: normalizeRisk(r.riskLevel),
    populationExposedEstimate: r.populationExposedEstimate ?? 0,
    keyCorridor: r.keyCorridor,
    dataSource: r.weatherSource ?? r.terrainSource ?? 'Cloud SQL PostGIS',
    weatherSource: r.weatherSource,
    lastObservedAt: r.lastObservedAt,
    lastUpdated: r.lastObservedAt ?? (r.updatedAt ? new Date(r.updatedAt).toLocaleString() : '—'),
    isLiveFeed: isLive,
    dataKind: r.dataKind,
  };
}

export function buildStationsFromLocations(locs: MonitoredLocation[]): RainfallStation[] {
  return locs.map((loc) => {
    const monthly = loc.monthlyRainfallMm || Number((loc.antecedent7dMm * 4).toFixed(1));
    const normalMonthly = 95;
    const anomalyPct = normalMonthly > 0 ? Math.round(((monthly - normalMonthly) / normalMonthly) * 100) : 0;
    return {
      id: `ST-${loc.id}`,
      name: loc.name,
      state: loc.state,
      district: loc.district,
      lat: loc.lat,
      lng: loc.lng,
      elevationM: loc.elevationM,
      dailyMm: loc.rainfall24hMm,
      threeDayMm: loc.rainfall72hMm,
      weeklyMm: loc.antecedent7dMm,
      intensityMmHr: loc.rainfallIntensityMmHr,
      monthlyMm: monthly,
      normalMonthlyMm: normalMonthly,
      anomalyPct,
      source: loc.weatherSource ?? 'Open-Meteo Real-Time Forecast API',
      spatialResolution: '~9 km (ECMWF/GFS Open-Meteo)',
      availability: loc.isLiveFeed ? 'Real-Time (Open-Meteo)' : 'Feed Not Connected',
      lastUpdated: loc.lastUpdated,
      lastObservedAt: loc.lastObservedAt,
      dataKind: loc.isLiveFeed ? 'real_time' : 'unavailable',
    };
  });
}

function normalizeSlideType(t: string): HistoricalLandslideEvent['landslideType'] {
  if (t === 'Debris Flow' || t === 'Rockfall' || t === 'Slump' || t === 'Complex' || t === 'Slide') {
    return t;
  }
  return 'Slide';
}

function normalizeMaterial(m: string): HistoricalLandslideEvent['material'] {
  if (m === 'Debris' || m === 'Rock' || m === 'Earth' || m === 'Mixed Rock & Soil') return m;
  return 'Mixed Rock & Soil';
}

function normalizeMovement(m: string): HistoricalLandslideEvent['movementType'] {
  if (m === 'Rotational' || m === 'Translational' || m === 'Flow' || m === 'Fall' || m === 'Topple') return m;
  return 'Translational';
}

export function mapDbLandslideToUi(r: RawLandslide): HistoricalLandslideEvent {
  let verificationStatus: HistoricalLandslideEvent['verificationStatus'] = 'GSI Inventory (Real Historical)';
  if (r.verificationStatus === 'Admin Added — Pending Review') verificationStatus = r.verificationStatus;
  else if (r.verificationStatus === 'Publicly Reported') verificationStatus = r.verificationStatus;
  else if (r.verificationStatus === 'Reference Prototype') verificationStatus = r.verificationStatus;

  return {
    id: r.id,
    slideNo: r.slideNo ?? null,
    location: r.location,
    state: r.state,
    district: r.district,
    lat: Number(r.lat),
    lng: Number(r.lng),
    eventDate: r.eventDate ?? null,
    year: r.year ?? null,
    landslideType: normalizeSlideType(r.landslideType),
    material: normalizeMaterial(r.material),
    movementType: normalizeMovement(r.movementType),
    associatedRainfallMm: r.associatedRainfallMm ?? null,
    corridorAffected: r.corridorAffected || 'Not recorded in GSI inventory',
    dataSource: r.dataSource,
    verificationStatus,
    notes: r.remarks || r.geology || 'Imported from authoritative landslide inventory.',
    dataKind: r.dataKind ?? 'real_historical',
    geology: r.geology ?? null,
    triggering: r.triggering ?? null,
    activity: r.activity ?? null,
    geomorphology: r.geomorphology ?? null,
    infrastructureAffected: r.infrastructureAffected ?? null,
    personsDeath: r.personsDeath ?? null,
    peopleAffected: r.peopleAffected ?? null,
    citation: r.citation ?? null,
    sourceUrl: r.sourceUrl ?? null,
    spatialResolution: r.spatialResolution ?? null,
    temporalCoverage: r.temporalCoverage ?? null,
    dataQuality: r.dataQuality ?? null,
    accessedAt: r.accessedAt ?? null,
  };
}

export function mapDbAlertToUi(r: Record<string, unknown>): AlertRecord {
  const ch = (r.notificationChannels ?? {}) as { email?: boolean; sms?: boolean; browser?: boolean };
  const rawSource = String(r.sourceType ?? 'Threshold Trigger');
  let sourceType: AlertRecord['sourceType'] = 'Threshold Trigger';
  if (rawSource === 'Admin Manual Advisory') sourceType = 'Admin Manual Advisory';
  else if (rawSource === 'Official Agency Warning') sourceType = 'Official Agency Warning';
  else if (rawSource === 'Prototype Threshold Trigger') sourceType = 'Prototype Threshold Trigger';

  return {
    id: String(r.id),
    title: String(r.title),
    state: String(r.state),
    district: String(r.district),
    location: String(r.location),
    riskLevel: normalizeRisk(String(r.riskLevel)),
    issuedAt: String(r.issuedAt),
    validUntil: String(r.validUntil),
    description: String(r.description),
    recommendations: Array.isArray(r.recommendations) ? (r.recommendations as string[]) : [],
    acknowledged: Boolean(r.acknowledged),
    acknowledgedBy: r.acknowledgedBy ? String(r.acknowledgedBy) : undefined,
    acknowledgedAt: r.acknowledgedAt ? String(r.acknowledgedAt) : undefined,
    sourceType,
    classification: (r.classification as AlertRecord['classification']) ?? 'model_assessment',
    lifecycleStatus: (r.lifecycleStatus as AlertRecord['lifecycleStatus']) ?? 'active',
    isDemo: Boolean(r.isDemo),
    ruleId: r.ruleId ? String(r.ruleId) : null,
    reason: r.reason ? String(r.reason) : null,
    observedAt: r.observedAt ? String(r.observedAt) : null,
    dataSource: r.dataSource ? String(r.dataSource) : null,
    officialAgency: r.officialAgency ? String(r.officialAgency) : null,
    evidenceJson: (r.evidenceJson as Record<string, unknown> | null) ?? null,
    cancelledAt: r.cancelledAt ? String(r.cancelledAt) : null,
    cancelledReason: r.cancelledReason ? String(r.cancelledReason) : null,
    dataKind: r.dataKind ? String(r.dataKind) : undefined,
    notificationChannels: {
      email: Boolean(ch.email),
      sms: Boolean(ch.sms),
      browser: Boolean(ch.browser),
    },
  };
}

async function readJsonOrThrow<T>(res: Response, fallbackMsg: string): Promise<T> {
  if (!res.ok) {
    let msg = fallbackMsg;
    try {
      const body = (await res.json()) as { error?: string };
      if (body?.error) msg = body.error;
    } catch {
      // ignore non-json error body
    }
    throw new Error(msg);
  }
  return (await res.json()) as T;
}

export async function fetchDashboard(): Promise<DashboardPayload> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/dashboard', { headers });
  const data = await readJsonOrThrow<{
    locations: RawLocation[];
    totalHistoricalLandslides: number;
    stateCounts: StateCount[];
    alerts: Record<string, unknown>[];
    demoAlerts?: Record<string, unknown>[];
    communityReports: CommunityReport[];
    dataSources: DataSyncLogEntry[];
    nrscDistricts: NrscDistrictRanking[];
    rainfallTrendSeries: RainfallTrendPoint[];
  }>(res, 'Failed to load dashboard data from server.');

  const locations = data.locations.map(mapDbLocationToUi);
  return {
    locations,
    rainfallStations: buildStationsFromLocations(locations),
    totalHistoricalLandslides: data.totalHistoricalLandslides,
    stateCounts: data.stateCounts,
    alerts: (data.alerts ?? []).map(mapDbAlertToUi),
    demoAlerts: (data.demoAlerts ?? []).map(mapDbAlertToUi),
    communityReports: data.communityReports,
    dataSources: data.dataSources,
    nrscDistricts: data.nrscDistricts,
    rainfallTrendSeries: data.rainfallTrendSeries,
  };
}

export async function fetchLandslides(params: {
  state?: string;
  district?: string;
  type?: string;
  year?: string;
  search?: string;
  limit?: number;
  offset?: number;
}): Promise<{
  events: HistoricalLandslideEvent[];
  total: number;
  limit: number;
  offset: number;
  stateCounts: StateCount[];
}> {
  const sp = new URLSearchParams();
  if (params.state && params.state !== 'ALL') sp.set('state', params.state);
  if (params.district && params.district !== 'ALL') sp.set('district', params.district);
  if (params.type && params.type !== 'ALL') sp.set('type', params.type);
  if (params.year && params.year !== 'ALL') sp.set('year', params.year);
  if (params.search?.trim()) sp.set('search', params.search.trim());
  sp.set('limit', String(params.limit ?? 200));
  sp.set('offset', String(params.offset ?? 0));

  const res = await fetch(`/api/landslides?${sp.toString()}`);
  const data = await readJsonOrThrow<{
    rows: RawLandslide[];
    total: number;
    limit: number;
    offset: number;
    stateCounts: StateCount[];
  }>(res, 'Failed to fetch historical landslide records.');

  return {
    events: data.rows.map(mapDbLandslideToUi),
    total: data.total,
    limit: data.limit,
    offset: data.offset,
    stateCounts: data.stateCounts ?? [],
  };
}

export async function fetchRainfall(days = 30): Promise<{
  trendSeries: RainfallTrendPoint[];
  seasonalSeries: SeasonalTrendPoint[];
}> {
  const res = await fetch(`/api/rainfall?days=${days}`);
  const data = await readJsonOrThrow<{
    trendSeries: RainfallTrendPoint[];
    seasonalSeries: SeasonalTrendPoint[];
  }>(res, 'Failed to load rainfall observations.');
  return {
    trendSeries: data.trendSeries ?? [],
    seasonalSeries: data.seasonalSeries ?? [],
  };
}

export async function fetchTerrain(): Promise<TerrainProfile[]> {
  const res = await fetch('/api/terrain');
  const data = await readJsonOrThrow<{ profiles: TerrainProfile[] }>(
    res,
    'Failed to load terrain profiles.'
  );
  return data.profiles ?? [];
}

export async function fetchMlMetrics(): Promise<MlMetricsResponse> {
  const res = await fetch('/api/ml-metrics');
  return readJsonOrThrow<MlMetricsResponse>(res, 'Failed to load ML evaluation metrics.');
}

export async function fetchDataSources(): Promise<{
  sources: DataSyncLogEntry[];
  syncInProgress: boolean;
}> {
  const res = await fetch('/api/data-sources');
  return readJsonOrThrow(res, 'Failed to load data sources registry.');
}

export async function fetchNrscDistricts(state?: string): Promise<NrscDistrictRanking[]> {
  const q = state && state !== 'ALL' ? `?state=${encodeURIComponent(state)}` : '';
  const res = await fetch(`/api/nrsc-districts${q}`);
  const data = await readJsonOrThrow<{ districts: NrscDistrictRanking[] }>(
    res,
    'Failed to load NRSC district rankings.'
  );
  return data.districts ?? [];
}

export async function fetchPredictionHistory(): Promise<PredictionHistoryEntry[]> {
  const res = await fetch('/api/prediction-history');
  const data = await readJsonOrThrow<{ history: PredictionHistoryEntry[] }>(
    res,
    'Failed to load prediction history.'
  );
  return data.history ?? [];
}

export async function fetchAuthMe(): Promise<AuthUserProfile> {
  const res = await authFetch('/api/auth/me');
  return readJsonOrThrow<AuthUserProfile>(res, 'Unable to verify session.');
}

export async function fetchActivityLog(): Promise<ActivityLogEntry[]> {
  const res = await authFetch('/api/activity-log');
  const data = await readJsonOrThrow<{ logs: ActivityLogEntry[] }>(
    res,
    'Admin sign-in required to view activity log.'
  );
  return data.logs ?? [];
}

export async function acknowledgeAlertApi(id: string): Promise<{ acknowledgedAt: string }> {
  const res = await authFetch(`/api/alerts/${encodeURIComponent(id)}/acknowledge`, {
    method: 'PATCH',
  });
  return readJsonOrThrow(res, 'Please sign in to acknowledge advisories.');
}

export async function createAlertApi(payload: {
  title: string;
  state: string;
  district: string;
  location: string;
  riskLevel: RiskLevel;
  description: string;
  recommendations: string[];
  classification?: 'official_agency' | 'model_assessment' | 'admin_advisory' | 'demo_scenario';
  officialAgency?: string;
  dataSource?: string;
  observedAt?: string;
  reason?: string;
  isDemo?: boolean;
  notificationChannels: { email: boolean; sms: boolean; browser: boolean };
}): Promise<{ id: string; isDemo: boolean; classification: string; deliverySummary: unknown }> {
  const res = await authFetch('/api/alerts', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return readJsonOrThrow(res, 'Admin sign-in required to issue advisories.');
}

export async function updateAlertApi(
  id: string,
  payload: {
    title?: string;
    riskLevel?: RiskLevel;
    description?: string;
    reason?: string;
    officialAgency?: string;
  }
): Promise<{ ok: boolean; id: string; lifecycleStatus: string }> {
  const res = await authFetch(`/api/alerts/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return readJsonOrThrow(res, 'Admin sign-in required to update alerts.');
}

export async function cancelAlertApi(id: string, reason: string): Promise<{ ok: boolean; id: string }> {
  const res = await authFetch(`/api/alerts/${encodeURIComponent(id)}/cancel`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
  return readJsonOrThrow(res, 'Admin sign-in required to cancel alerts.');
}

export async function fetchAlertRulesHealthApi(): Promise<AlertRulesHealthResponse> {
  const res = await fetch('/api/alerts/rules');
  return readJsonOrThrow(res, 'Unable to load alert rules and monitoring data health.');
}

export async function evaluateAlertRulesApi(): Promise<{
  evaluatedAt: string;
  freshStations: number;
  unavailableStations: number;
  totalStations: number;
  rulesTriggered: number;
  alertsCreated: number;
  duplicatesSkipped: number;
}> {
  const res = await authFetch('/api/alerts/evaluate', { method: 'POST' });
  return readJsonOrThrow(res, 'Admin sign-in required to run rule evaluation.');
}

export async function fetchAlertDeliveriesApi(alertId: string): Promise<AlertDeliveryRecord[]> {
  const res = await authFetch(`/api/alerts/${encodeURIComponent(alertId)}/deliveries`);
  const data = await readJsonOrThrow<{ deliveries: AlertDeliveryRecord[] }>(
    res,
    'Admin sign-in required to view delivery status.'
  );
  return data.deliveries ?? [];
}

export async function fetchUserNotificationsApi(): Promise<{
  notifications: UserNotificationItem[];
  unreadCount: number;
  channels: ChannelStatusInfo;
}> {
  const res = await authFetch('/api/notifications');
  return readJsonOrThrow(res, 'Please sign in to view your notifications.');
}

export async function markNotificationReadApi(id: number): Promise<void> {
  const res = await authFetch(`/api/notifications/${id}/read`, { method: 'PATCH' });
  await readJsonOrThrow(res, 'Unable to mark notification as read.');
}

export async function markAllNotificationsReadApi(): Promise<void> {
  const res = await authFetch('/api/notifications/read-all', { method: 'POST' });
  await readJsonOrThrow(res, 'Unable to mark notifications as read.');
}

export async function fetchChannelStatusApi(): Promise<ChannelStatusInfo> {
  const res = await fetch('/api/notifications/channel-status');
  const data = await readJsonOrThrow<{ channels: ChannelStatusInfo }>(res, 'Unable to check channel status.');
  return data.channels;
}

export async function submitCommunityReportApi(payload: {
  title: string;
  category: CommunityReport['category'];
  description: string;
  state: string;
  district: string;
  location: string;
  lat: number;
  lng: number;
  imageDataUrl?: string;
  contactInfo?: string;
}): Promise<{ id: string; status: 'Unverified'; reportedAt: string }> {
  const res = await authFetch('/api/community-reports', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return readJsonOrThrow(res, 'Please sign in to submit a community report.');
}

export async function fetchMyCommunityReportsApi(): Promise<CommunityReport[]> {
  const res = await authFetch('/api/community-reports/mine');
  const data = await readJsonOrThrow<{ reports: CommunityReport[] }>(
    res,
    'Please sign in to view your submitted reports.'
  );
  return data.reports ?? [];
}

export async function registerUserApi(payload: {
  name: string;
  email: string;
  password: string;
}): Promise<{ token: string; user: AuthUserProfile }> {
  const res = await fetch('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return readJsonOrThrow(res, 'Unable to create account.');
}

export async function loginUserApi(payload: {
  email: string;
  password: string;
}): Promise<{ token: string; user: AuthUserProfile }> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return readJsonOrThrow(res, 'Invalid email or password.');
}

export async function logoutApi(): Promise<void> {
  const headers = await getAuthHeaders();
  await fetch('/api/auth/logout', { method: 'POST', headers }).catch(() => {});
}

export async function fetchUserPreferencesApi(): Promise<UserPreferencesResponse> {
  const res = await authFetch('/api/auth/preferences');
  return readJsonOrThrow(res, 'Unable to load notification preferences.');
}

export async function updateUserPreferencesApi(
  prefs: NotificationPreferences & { phoneE164?: string }
): Promise<{
  preferences: NotificationPreferences;
  phoneE164: string;
  consents: { emailGrantedAt: string | null; browserGrantedAt: string | null; smsGrantedAt: string | null };
}> {
  const res = await authFetch('/api/auth/preferences', {
    method: 'PATCH',
    body: JSON.stringify(prefs),
  });
  return readJsonOrThrow(res, 'Unable to save notification preferences.');
}

export async function requestPasswordResetApi(email: string): Promise<{ status: string; message: string }> {
  const res = await fetch('/api/auth/forgot-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });
  return readJsonOrThrow(res, 'Automated password-reset email delivery is not configured yet.');
}

export async function fetchAdminStatusApi(): Promise<AdminStatusResponse> {
  const res = await fetch('/api/auth/admin/status');
  return readJsonOrThrow(res, 'Unable to check administrator status.');
}

export async function setupAdminApi(payload: {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
}): Promise<{ token: string; user: AuthUserProfile }> {
  const res = await fetch('/api/auth/admin/setup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return readJsonOrThrow(res, 'Unable to set up administrator account.');
}

export async function loginAdminApi(payload: {
  email: string;
  password: string;
}): Promise<{ token: string; user: AuthUserProfile }> {
  const res = await fetch('/api/auth/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return readJsonOrThrow(res, 'Invalid administrator credentials.');
}

export async function changeAdminPasswordApi(payload: {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}): Promise<{ ok: boolean }> {
  const res = await authFetch('/api/auth/admin/change-password', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return readJsonOrThrow(res, 'Failed to rotate administrator password.');
}

export async function fetchAdminUsersApi(): Promise<AdminUserRow[]> {
  const res = await authFetch('/api/admin/users');
  const data = await readJsonOrThrow<{ users: AdminUserRow[] }>(
    res,
    'Administrator access required.'
  );
  return data.users ?? [];
}

export async function reviewCommunityReportApi(
  id: string,
  status: 'Verified' | 'Rejected',
  note: string
): Promise<{ id: string; status: string }> {
  const res = await authFetch(`/api/community-reports/${encodeURIComponent(id)}/review`, {
    method: 'PATCH',
    body: JSON.stringify({ status, note }),
  });
  return readJsonOrThrow(res, 'Admin sign-in required to review reports.');
}

export async function createHistoricalLandslideApi(payload: {
  location: string;
  state: string;
  district: string;
  lat: number;
  lng: number;
  year: number;
  landslideType: HistoricalLandslideEvent['landslideType'];
  notes?: string;
}): Promise<{ id: string }> {
  const res = await authFetch('/api/landslides', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return readJsonOrThrow(res, 'Admin sign-in required to add inventory records.');
}

export async function savePredictionApi(
  entry: Omit<PredictionHistoryEntry, 'id' | 'createdAt'>
): Promise<{ id: string; createdAt: string }> {
  const res = await fetch('/api/prediction-history', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(entry),
  });
  return readJsonOrThrow(res, 'Failed to save prediction scenario.');
}

export async function triggerSyncApi(source: string): Promise<{ ok: boolean; source: string; result: unknown }> {
  const res = await authFetch(`/api/sync/${encodeURIComponent(source)}`, {
    method: 'POST',
  });
  return readJsonOrThrow(res, 'Admin sign-in required to trigger data sync.');
}

export interface StateDistrictRecord {
  id: number;
  state: string;
  stateCode: string;
  district: string;
  isPilotRegion: boolean;
  nrscRank: number | null;
  gsiSlideCount: number;
  populationNote: string | null;
  dataSource: string;
  temporalCoverage: string | null;
  accessedAt: string;
}

export interface SoilGeologyProfile {
  id: number;
  state: string;
  district: string;
  sampleCount: number;
  dominantGeology: string | null;
  dominantStructure: string | null;
  dominantGeomorphology: string | null;
  dominantHydrology: string | null;
  dominantLandCover: string | null;
  dominantTrigger: string | null;
  soilGridsClayGkg: number | null;
  soilGridsSandGkg: number | null;
  soilGridsStatus: string;
  dataSource: string;
  spatialResolution: string;
  temporalCoverage: string | null;
  units: string | null;
  accessedAt: string;
}

export interface InfrastructureAssetRecord {
  id: string;
  osmId: string | null;
  osmType: string | null;
  name: string;
  category: string;
  state: string;
  district: string;
  lat: number;
  lng: number;
  nearestLandslideId: string | null;
  nearestLandslideKm: number | null;
  nearbyLandslides10km: number;
  exposureClass: string;
  dataSource: string;
  sourceUrl: string | null;
  dataKind: string;
  notes: string | null;
  accessedAt: string;
}

export interface SatelliteObservationRecord {
  id: string;
  provider: string;
  collection: string;
  platform: string | null;
  acquiredAt: string;
  cloudCoverPct: number | null;
  spatialResolution: string;
  coverageRegion: string;
  mgrsTile: string | null;
  processingLevel: string | null;
  assetUrl: string | null;
  thumbnailUrl: string | null;
  qualityNote: string | null;
  dataKind: string;
  accessedAt: string;
}

export interface RainfallComparisonResponse {
  monthlyRainfall: { month: string; avgRainfallMm: number }[];
  landslidesByYear: { year: number; count: number }[];
  completeness: { total: number; with_exact_date: number; with_year: number };
  transparencyNote: string;
}

export interface LandslideImportResult {
  ok: boolean;
  inserted: number;
  duplicatesSkipped: number;
  invalidRows: number;
  sampleErrors: string[];
}

export async function fetchStatesDistricts(state?: string): Promise<StateDistrictRecord[]> {
  const q = state && state !== 'ALL' ? `?state=${encodeURIComponent(state)}` : '';
  const res = await fetch(`/api/states-districts${q}`);
  const data = await readJsonOrThrow<{ districts: StateDistrictRecord[] }>(
    res,
    'Failed to load states & districts directory.'
  );
  return data.districts ?? [];
}

export async function fetchSoilGeology(state?: string): Promise<{
  profiles: SoilGeologyProfile[];
  source: string;
  soilGridsStatus: string;
}> {
  const q = state && state !== 'ALL' ? `?state=${encodeURIComponent(state)}` : '';
  const res = await fetch(`/api/soil-geology${q}`);
  return readJsonOrThrow(res, 'Failed to load geology & hydrological profiles.');
}

export async function fetchInfrastructure(state?: string): Promise<{
  assets: InfrastructureAssetRecord[];
  exposureNote: string;
  source: string;
}> {
  const q = state && state !== 'ALL' ? `?state=${encodeURIComponent(state)}` : '';
  const res = await fetch(`/api/infrastructure${q}`);
  return readJsonOrThrow(res, 'Failed to load OpenStreetMap infrastructure assets.');
}

export async function fetchSatelliteObservations(): Promise<{
  observations: SatelliteObservationRecord[];
  source: string;
}> {
  const res = await fetch('/api/satellite-observations');
  return readJsonOrThrow(res, 'Failed to load Sentinel-2 satellite observations.');
}

export async function fetchRainfallComparison(): Promise<RainfallComparisonResponse> {
  const res = await fetch('/api/rainfall/landslide-comparison');
  return readJsonOrThrow(res, 'Failed to load rainfall vs landslide comparison.');
}

export async function importLandslidesApi(payload: {
  filename: string;
  csvText?: string;
  rows?: Record<string, unknown>[];
}): Promise<LandslideImportResult> {
  const res = await authFetch('/api/landslides/import', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return readJsonOrThrow(res, 'Admin sign-in required to import landslide records.');
}

export interface SatelliteIntegrationStatusItem {
  id: string;
  name: string;
  provider: string;
  mode: 'working_live' | 'configured' | 'credentials_required';
  label: string;
  resolution: string;
  latency: string;
  details: string;
  requiredEnvVars: string[];
}

export interface SatelliteStatusResponse {
  checkedAt: string;
  credentialsConfigured: Record<string, boolean>;
  integrations: SatelliteIntegrationStatusItem[];
}

export interface SatelliteSceneItem {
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
  dataKind: string;
}

export interface GpmGranuleItem {
  id: string;
  datasetId: string;
  obsDate: string;
  timeStart: string;
  updatedAtRemote: string | null;
  spatialResolution: string;
  runType: string;
  latencyNote: string | null;
  accessUrl: string | null;
  requiresAuth: boolean;
  dataSource: string;
}

export interface SatelliteSearchResponse {
  state: string;
  bbox: [number, number, number, number];
  queriedAt: string;
  dataKind: string;
  sentinel2: { status: string; matched: number; scenes: SatelliteSceneItem[]; error?: string };
  sentinel1: { status: string; matched: number; scenes: SatelliteSceneItem[]; error?: string };
  gpmImerg: { status: string; granules: GpmGranuleItem[]; error?: string };
}

export interface GpmRainfallResponse {
  state: string;
  bbox: [number, number, number, number];
  stationCount: number;
  gpmGranules: GpmGranuleItem[];
  gibsTileLayer: {
    layer: string;
    defaultDate: string;
    tileUrlTemplate: string;
    resolution: string;
    latencyNote: string;
  };
  accumulatedSummary: {
    days1Mm: number;
    days3Mm: number;
    days7Mm: number;
    days14Mm: number;
    days30Mm: number;
    archiveSource: string;
  };
  dailySeries: {
    date: string;
    dailyMm: number;
    maxStationMm: number;
    stationCount: number;
    cumulativeMm: number;
  }[];
  rawNetcdfStatus: string;
}

export interface SatelliteWorkflowContextResponse {
  query: { state: string; lat: number; lng: number; radiusKm: number };
  nearestStation: {
    name: string;
    state: string;
    district: string;
    elevation_copernicus_m: number | null;
    slope_deg: number | null;
    aspect_cardinal: string | null;
    terrain_roughness_m: number | null;
    rain_1d_mm: number | null;
    rain_3d_mm: number | null;
    rain_7d_mm: number | null;
    monthly_rainfall_mm: number | null;
    distance_km: number;
  } | null;
  historicalLandslidesTotalInRadius: number;
  nearbyHistoricalLandslides: {
    id: string;
    slide_no: string | null;
    location: string;
    district: string;
    state: string;
    year: number | null;
    landslide_type: string;
    triggering: string | null;
    distance_km: number;
  }[];
  satelliteCatalogCounts: { collection: string; count: number }[];
  rainfallWindow: { rain7dMm: number; rain30dMm: number } | null;
  disclaimer: string;
}

export interface SatelliteAnalysisRecordItem {
  id: string;
  title: string;
  state: string;
  district: string;
  lat: number;
  lng: number;
  radiusKm: number;
  startDate: string;
  endDate: string;
  beforeSceneId: string | null;
  afterSceneId: string | null;
  sarSceneId: string | null;
  gpmGranuleId: string | null;
  cloudCoverBeforePct: number | null;
  cloudCoverAfterPct: number | null;
  rain7dMm: number | null;
  rain30dMm: number | null;
  slopeDeg: number | null;
  elevationM: number | null;
  nearbyGsiCount: number;
  ndviStatus: string;
  sarDisplacementStatus: string;
  processingStatus: string;
  verificationStatus: 'Unverified Candidate' | 'Under Review' | 'Verified Change' | 'False Positive / Cloud Artifact';
  analystNotes: string | null;
  reviewerNotes: string | null;
  verifiedBy: string | null;
  verifiedAt: string | null;
  createdBy: string | null;
  dataKind: string;
  createdAt: string;
}

export async function fetchSatelliteStatus(): Promise<SatelliteStatusResponse> {
  const res = await fetch('/api/satellite/status');
  return readJsonOrThrow(res, 'Failed to load satellite integration status.');
}

export async function searchSatelliteCatalog(params: {
  state: string;
  startDate?: string;
  endDate?: string;
  maxCloud?: number;
  limit?: number;
  bbox?: string;
}): Promise<SatelliteSearchResponse> {
  const sp = new URLSearchParams();
  sp.set('state', params.state);
  if (params.startDate) sp.set('startDate', params.startDate);
  if (params.endDate) sp.set('endDate', params.endDate);
  if (typeof params.maxCloud === 'number') sp.set('maxCloud', String(params.maxCloud));
  if (typeof params.limit === 'number') sp.set('limit', String(params.limit));
  if (params.bbox) sp.set('bbox', params.bbox);
  const res = await fetch(`/api/satellite/search?${sp.toString()}`);
  return readJsonOrThrow(res, 'Failed to query satellite STAC/CMR catalogs.');
}

export async function fetchGpmRainfall(state: string, days = 30): Promise<GpmRainfallResponse> {
  const sp = new URLSearchParams({ state, days: String(days) });
  const res = await fetch(`/api/satellite/gpm-rainfall?${sp.toString()}`);
  return readJsonOrThrow(res, 'Failed to load NASA GPM rainfall data.');
}

export async function fetchSatelliteWorkflowContext(params: {
  state: string;
  lat: number;
  lng: number;
  radiusKm?: number;
}): Promise<SatelliteWorkflowContextResponse> {
  const sp = new URLSearchParams({
    state: params.state,
    lat: String(params.lat),
    lng: String(params.lng),
    radiusKm: String(params.radiusKm ?? 15),
  });
  const res = await fetch(`/api/satellite/workflow-context?${sp.toString()}`);
  return readJsonOrThrow(res, 'Failed to load integrated landslide workflow context.');
}

export async function fetchSatelliteAnalyses(state?: string): Promise<SatelliteAnalysisRecordItem[]> {
  const q = state && state !== 'ALL' ? `?state=${encodeURIComponent(state)}` : '';
  const res = await fetch(`/api/satellite/analyses${q}`);
  const data = await readJsonOrThrow<{ records: SatelliteAnalysisRecordItem[] }>(
    res,
    'Failed to load satellite analysis candidates.'
  );
  return data.records ?? [];
}

export async function createSatelliteAnalysisApi(payload: {
  title: string;
  state: string;
  district: string;
  lat: number;
  lng: number;
  radiusKm: number;
  startDate: string;
  endDate: string;
  beforeSceneId?: string | null;
  afterSceneId?: string | null;
  sarSceneId?: string | null;
  gpmGranuleId?: string | null;
  cloudCoverBeforePct?: number | null;
  cloudCoverAfterPct?: number | null;
  rain7dMm?: number | null;
  rain30dMm?: number | null;
  slopeDeg?: number | null;
  elevationM?: number | null;
  nearbyGsiCount: number;
  analystNotes?: string | null;
}): Promise<{ id: string; verificationStatus: string }> {
  const res = await authFetch('/api/satellite/analyses', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return readJsonOrThrow(res, 'Sign in required to save satellite analysis candidates.');
}

export async function verifySatelliteAnalysisApi(
  id: string,
  status: SatelliteAnalysisRecordItem['verificationStatus'],
  reviewerNotes: string
): Promise<{ id: string; verificationStatus: string; verifiedAt: string }> {
  const res = await authFetch(`/api/satellite/analyses/${encodeURIComponent(id)}/verify`, {
    method: 'PATCH',
    body: JSON.stringify({ status, reviewerNotes }),
  });
  return readJsonOrThrow(res, 'Admin sign-in required for expert verification.');
}

export async function syncSatelliteCatalogsApi(state = 'Sikkim'): Promise<{ ok: boolean; result: unknown }> {
  const res = await authFetch('/api/satellite/sync', {
    method: 'POST',
    body: JSON.stringify({ state }),
  });
  return readJsonOrThrow(res, 'Admin sign-in required to sync satellite catalogs.');
}


