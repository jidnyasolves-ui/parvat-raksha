import {
  boolean,
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

// Authenticated users (local email/password accounts and Firebase Google Sign-In regular users)
export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    email: text('email').notNull(),
    displayName: text('display_name'),
    passwordHash: text('password_hash'), // format: scrypt:<salt_hex>:<hash_hex>
    authProvider: text('auth_provider').notNull().default('local'), // 'local' | 'firebase'
    role: text('role').notNull().default('user'), // 'user' | 'admin' (at most one admin account)
    notificationPrefs: jsonb('notification_prefs')
      .$type<{
        emailAlerts: boolean;
        smsAlerts: boolean;
        browserAlerts: boolean;
        preferredState: string;
        minRiskLevel: 'low' | 'moderate' | 'high' | 'very-high';
      }>()
      .notNull()
      .default({
        emailAlerts: false,
        smsAlerts: false,
        browserAlerts: false,
        preferredState: 'ALL',
        minRiskLevel: 'high',
      }),
    phoneE164: text('phone_e164'),
    consentEmailAt: timestamp('consent_email_at'),
    consentBrowserAt: timestamp('consent_browser_at'),
    consentSmsAt: timestamp('consent_sms_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('users_email_uidx').on(table.email)]
);

// Server-side opaque session tokens (only SHA-256 hash is stored; raw token is never persisted)
export const authSessions = pgTable('auth_sessions', {
  tokenHash: text('token_hash').primaryKey(),
  userId: integer('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  sessionRole: text('session_role').notNull().default('user'), // 'user' | 'admin'
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Monitored reference stations across Sikkim + Northeast India enriched with real DEM + weather
export const monitoredLocations = pgTable('monitored_locations', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  state: text('state').notNull(),
  district: text('district').notNull(),
  lat: doublePrecision('lat').notNull(),
  lng: doublePrecision('lng').notNull(),
  // Real terrain metrics derived from Copernicus DEM & NASA SRTM 90m
  elevationCopernicusM: doublePrecision('elevation_copernicus_m'),
  elevationSrtmM: doublePrecision('elevation_srtm_m'),
  slopeDeg: doublePrecision('slope_deg'),
  aspectDeg: doublePrecision('aspect_deg'),
  aspectCardinal: text('aspect_cardinal'),
  terrainRoughnessM: doublePrecision('terrain_roughness_m'),
  terrainSource: text('terrain_source'),
  // Geological / landcover baseline metadata
  soilType: text('soil_type').notNull(),
  geology: text('geology').notNull(),
  landCover: text('land_cover').notNull(),
  drainageIndex: integer('drainage_index').notNull(),
  ndvi: doublePrecision('ndvi'),
  keyCorridor: text('key_corridor').notNull(),
  populationExposedEstimate: integer('population_exposed_estimate'),
  // Latest real-time observations from Open-Meteo / NASA POWER
  rainfall1dMm: doublePrecision('rainfall_1d_mm'),
  rainfall3dMm: doublePrecision('rainfall_3d_mm'),
  rainfall7dMm: doublePrecision('rainfall_7d_mm'),
  rainfallIntensityMmHr: doublePrecision('rainfall_intensity_mm_hr'),
  monthlyRainfallMm: doublePrecision('monthly_rainfall_mm'),
  soilMoisturePct: doublePrecision('soil_moisture_pct'),
  temperatureC: doublePrecision('temperature_c'),
  humidityPct: doublePrecision('humidity_pct'),
  weatherSource: text('weather_source'),
  lastObservedAt: text('last_observed_at'),
  // Derived counts & model predictions
  historicalCount: integer('historical_count').notNull().default(0),
  susceptibilityScore: integer('susceptibility_score'),
  shortTermWarningScore: integer('short_term_warning_score'),
  riskLevel: text('risk_level').notNull().default('low'),
  dataKind: text('data_kind').notNull().default('real_time'), // 'real_time' | 'real_historical' | 'model_prediction'
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Real historical landslide records (GSI Landslide Inventory + admin entries)
// NOTE: A PostGIS geometry(Point,4326) column `geom` with GiST index is also added via SQL extension migration.
export const historicalLandslides = pgTable(
  'historical_landslides',
  {
    id: text('id').primaryKey(),
    slideNo: text('slide_no'),
    objectId: integer('object_id'),
    location: text('location').notNull(),
    state: text('state').notNull(),
    district: text('district').notNull(),
    lat: doublePrecision('lat').notNull(),
    lng: doublePrecision('lng').notNull(),
    eventDate: text('event_date'),
    year: integer('year'),
    landslideType: text('landslide_type').notNull(), // Slide | Debris Flow | Rockfall | Slump | Complex
    material: text('material').notNull(),
    movementType: text('movement_type').notNull(),
    movementRate: text('movement_rate'),
    activity: text('activity'),
    triggering: text('triggering'),
    geology: text('geology'),
    structure: text('structure'),
    geomorphology: text('geomorphology'),
    hydrologicalCondition: text('hydrological_condition'),
    landuseLandcover: text('landuse_landcover'),
    geoscientificCause: text('geoscientific_cause'),
    corridorAffected: text('corridor_affected'),
    infrastructureAffected: text('infrastructure_affected'),
    personsDeath: text('persons_death'),
    peopleAffected: text('people_affected'),
    lengthM: text('length_m'),
    widthM: text('width_m'),
    heightM: text('height_m'),
    areaM2: text('area_m2'),
    associatedRainfallMm: doublePrecision('associated_rainfall_mm'),
    toposheet: text('toposheet'),
    citation: text('citation'),
    remarks: text('remarks'),
    // Data transparency provenance
    dataSource: text('data_source').notNull(),
    sourceUrl: text('source_url'),
    dataKind: text('data_kind').notNull().default('real_historical'),
    verificationStatus: text('verification_status').notNull(),
    spatialResolution: text('spatial_resolution'),
    temporalCoverage: text('temporal_coverage'),
    dataQuality: text('data_quality'),
    accessedAt: timestamp('accessed_at').defaultNow().notNull(),
  }
);

// Real NRSC / ISRO Landslide Atlas of India (2023, Table 3) district exposure ranking
export const nrscDistrictExposure = pgTable('nrsc_district_exposure', {
  id: serial('id').primaryKey(),
  rank: integer('rank').notNull().unique(),
  state: text('state').notNull(),
  district: text('district').notNull(),
  drawnAs: text('drawn_as'),
  note: text('note'),
  bboxXmin: doublePrecision('bbox_xmin'),
  bboxYmin: doublePrecision('bbox_ymin'),
  bboxXmax: doublePrecision('bbox_xmax'),
  bboxYmax: doublePrecision('bbox_ymax'),
  dataSource: text('data_source').notNull(),
  sourceUrl: text('source_url'),
  temporalCoverage: text('temporal_coverage'),
  dataQuality: text('data_quality'),
  accessedAt: timestamp('accessed_at').defaultNow().notNull(),
});

// Real historical & real-time rainfall observations (Open-Meteo, ERA5 Archive, NASA POWER)
export const rainfallObservations = pgTable(
  'rainfall_observations',
  {
    id: serial('id').primaryKey(),
    locationId: text('location_id')
      .notNull()
      .references(() => monitoredLocations.id, { onDelete: 'cascade' }),
    obsDate: text('obs_date').notNull(), // YYYY-MM-DD
    source: text('source').notNull(), // 'open_meteo_realtime' | 'open_meteo_era5' | 'nasa_power'
    dataKind: text('data_kind').notNull(), // 'real_time' | 'real_historical'
    precipMm: doublePrecision('precip_mm'),
    rain1dMm: doublePrecision('rain_1d_mm'),
    rain3dMm: doublePrecision('rain_3d_mm'),
    rain7dMm: doublePrecision('rain_7d_mm'),
    intensityMmHr: doublePrecision('intensity_mm_hr'),
    soilMoisturePct: doublePrecision('soil_moisture_pct'),
    tempC: doublePrecision('temp_c'),
    humidityPct: doublePrecision('humidity_pct'),
    units: text('units').notNull().default('mm/day, °C, %'),
    spatialResolution: text('spatial_resolution'),
    accessedAt: timestamp('accessed_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('rainfall_loc_date_src_uidx').on(table.locationId, table.obsDate, table.source),
  ]
);

// Real terrain profile records derived from Copernicus DEM & NASA SRTM 90m
export const terrainProfiles = pgTable('terrain_profiles', {
  locationId: text('location_id')
    .primaryKey()
    .references(() => monitoredLocations.id, { onDelete: 'cascade' }),
  lat: doublePrecision('lat').notNull(),
  lng: doublePrecision('lng').notNull(),
  elevationCopernicusM: doublePrecision('elevation_copernicus_m'),
  elevationSrtmM: doublePrecision('elevation_srtm_m'),
  elevationAsterM: doublePrecision('elevation_aster_m'),
  slopeDeg: doublePrecision('slope_deg').notNull(),
  aspectDeg: doublePrecision('aspect_deg').notNull(),
  aspectCardinal: text('aspect_cardinal').notNull(),
  roughnessM: doublePrecision('roughness_m').notNull(),
  gridSpacingM: doublePrecision('grid_spacing_m').notNull(),
  elevationGridJson: jsonb('elevation_grid_json'),
  source: text('source').notNull(),
  spatialResolution: text('spatial_resolution').notNull(),
  units: text('units').notNull().default('meters, degrees'),
  accessedAt: timestamp('accessed_at').defaultNow().notNull(),
});

// Genuine trained & evaluated ML model runs (never fabricated percentages)
export const mlModelRuns = pgTable('ml_model_runs', {
  id: serial('id').primaryKey(),
  modelName: text('model_name').notNull(), // 'susceptibility' | 'short_term_forecast'
  algorithm: text('algorithm').notNull(),
  framework: text('framework').notNull(),
  validationMethod: text('validation_method').notNull(),
  threshold: doublePrecision('threshold').notNull(),
  trainSize: integer('train_size').notNull(),
  testSize: integer('test_size').notNull(),
  positiveSamples: integer('positive_samples').notNull(),
  negativeSamples: integer('negative_samples').notNull(),
  tp: integer('tp').notNull(),
  fp: integer('fp').notNull(),
  tn: integer('tn').notNull(),
  fn: integer('fn').notNull(),
  accuracy: doublePrecision('accuracy').notNull(),
  precisionScore: doublePrecision('precision_score').notNull(),
  recallScore: doublePrecision('recall_score').notNull(),
  f1Score: doublePrecision('f1_score').notNull(),
  rocAuc: doublePrecision('roc_auc').notNull(),
  featureImportances: jsonb('feature_importances').notNull(),
  testPredictions: jsonb('test_predictions').notNull(), // held-out probabilities + labels for live threshold slider
  modelParameters: jsonb('model_parameters').notNull(), // learned weights/intercepts/scalers for inference
  datasetProvenance: text('dataset_provenance').notNull(),
  limitationsNote: text('limitations_note').notNull(),
  trainedAt: timestamp('trained_at').defaultNow().notNull(),
});

// Authoritative source retrieval status & audit trail
export const dataSyncLogs = pgTable('data_sync_logs', {
  id: serial('id').primaryKey(),
  sourceId: text('source_id').notNull().unique(),
  name: text('name').notNull(),
  provider: text('provider').notNull(),
  category: text('category').notNull(),
  dataKind: text('data_kind').notNull(), // 'real_time' | 'real_historical' | 'credentials_required' | 'portal_only'
  status: text('status').notNull(), // 'success' | 'partial' | 'error' | 'credentials_required' | 'portal_only'
  endpointUrl: text('endpoint_url'),
  spatialResolution: text('spatial_resolution'),
  temporalCoverage: text('temporal_coverage'),
  units: text('units'),
  recordsFetched: integer('records_fetched').notNull().default(0),
  lastAttemptAt: timestamp('last_attempt_at'),
  lastSuccessAt: timestamp('last_success_at'),
  lastObservationDate: text('last_observation_date'),
  latencyMs: integer('latency_ms'),
  errorMessage: text('error_message'),
  missingDataWarning: text('missing_data_warning'),
  notes: text('notes'),
});

// Alerts & advisories persisted in PostgreSQL
export const alerts = pgTable(
  'alerts',
  {
    id: text('id').primaryKey(),
    title: text('title').notNull(),
    state: text('state').notNull(),
    district: text('district').notNull(),
    location: text('location').notNull(),
    riskLevel: text('risk_level').notNull(),
    issuedAt: text('issued_at').notNull(),
    validUntil: text('valid_until').notNull(),
    description: text('description').notNull(),
    recommendations: jsonb('recommendations').notNull(),
    acknowledged: boolean('acknowledged').notNull().default(false),
    acknowledgedBy: text('acknowledged_by'),
    acknowledgedAt: text('acknowledged_at'),
    sourceType: text('source_type').notNull(), // 'Threshold Trigger' | 'Admin Manual Advisory' | 'Official Agency Warning' | 'Prototype Threshold Trigger'
    classification: text('classification').notNull().default('model_assessment'), // 'official_agency' | 'model_assessment' | 'admin_advisory' | 'demo_scenario'
    lifecycleStatus: text('lifecycle_status').notNull().default('active'), // 'active' | 'updated' | 'cancelled'
    isDemo: boolean('is_demo').notNull().default(false),
    dedupKey: text('dedup_key'),
    ruleId: text('rule_id'),
    reason: text('reason'),
    observedAt: text('observed_at'),
    dataSource: text('data_source'),
    officialAgency: text('official_agency'),
    evidenceJson: jsonb('evidence_json'),
    dataKind: text('data_kind').notNull().default('model_prediction'),
    notificationChannels: jsonb('notification_channels').notNull(),
    createdByUid: text('created_by_uid'),
    updatedByUid: text('updated_by_uid'),
    cancelledAt: text('cancelled_at'),
    cancelledReason: text('cancelled_reason'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('alerts_dedup_key_uidx').on(table.dedupKey)]
);

// Per-user persistent in-app notification inbox & unread state (never stores demo alerts for real users)
export const userNotifications = pgTable(
  'user_notifications',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    alertId: text('alert_id')
      .notNull()
      .references(() => alerts.id, { onDelete: 'cascade' }),
    isRead: boolean('is_read').notNull().default(false),
    readAt: timestamp('read_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('user_notifications_user_alert_uidx').on(table.userId, table.alertId)]
);

// Outbound & in-app delivery audit records with deduplication & honest provider status
export const notificationDeliveries = pgTable(
  'notification_deliveries',
  {
    id: serial('id').primaryKey(),
    alertId: text('alert_id')
      .notNull()
      .references(() => alerts.id, { onDelete: 'cascade' }),
    userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }),
    channel: text('channel').notNull(), // 'in_app' | 'browser_push' | 'email' | 'sms'
    recipientHint: text('recipient_hint'), // Masked email/phone only — never raw secrets
    status: text('status').notNull(), // 'delivered' | 'skipped_no_consent' | 'skipped_provider_unconfigured' | 'failed'
    provider: text('provider').notNull(),
    errorMessage: text('error_message'),
    deliveredAt: timestamp('delivered_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('notif_delivery_alert_user_ch_uidx').on(table.alertId, table.userId, table.channel),
  ]
);

// Browser Push subscriptions (stored only after explicit user consent)
export const pushSubscriptions = pgTable(
  'push_subscriptions',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    endpoint: text('endpoint').notNull(),
    p256dh: text('p256dh').notNull(),
    auth: text('auth').notNull(),
    userAgent: text('user_agent'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('push_sub_endpoint_uidx').on(table.endpoint)]
);

// Community hazard reports persisted in PostgreSQL (always start as Unverified)
export const communityReports = pgTable('community_reports', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  category: text('category').notNull(),
  description: text('description').notNull(),
  state: text('state').notNull(),
  district: text('district').notNull(),
  location: text('location').notNull(),
  lat: doublePrecision('lat').notNull(),
  lng: doublePrecision('lng').notNull(),
  imageDataUrl: text('image_data_url'),
  reportedAt: text('reported_at').notNull(),
  contactInfo: text('contact_info'),
  status: text('status').notNull().default('Unverified'), // 'Unverified' | 'Verified' | 'Rejected'
  adminNote: text('admin_note'),
  reviewedAt: text('reviewed_at'),
  reviewedBy: text('reviewed_by'),
  submittedByUid: text('submitted_by_uid'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Saved prediction history runs
export const predictionHistory = pgTable('prediction_history', {
  id: text('id').primaryKey(),
  createdAt: text('created_at').notNull(),
  locationName: text('location_name').notNull(),
  state: text('state').notNull(),
  district: text('district').notNull(),
  susceptibilityScore: integer('susceptibility_score').notNull(),
  shortTermScore: integer('short_term_score').notNull(),
  riskLevel: text('risk_level').notNull(),
  rainfall24hMm: doublePrecision('rainfall_24h_mm').notNull(),
  rainfall72hMm: doublePrecision('rainfall_72h_mm').notNull(),
  slopeDeg: doublePrecision('slope_deg').notNull(),
  completenessPct: integer('completeness_pct').notNull(),
  modelVersion: text('model_version').notNull().default('v1-real-data'),
  createdAtTs: timestamp('created_at_ts').defaultNow().notNull(),
});

// Audit log
export const activityLog = pgTable('activity_log', {
  id: text('id').primaryKey(),
  timestamp: text('timestamp').notNull(),
  actor: text('actor').notNull(),
  role: text('role').notNull(),
  action: text('action').notNull(),
  target: text('target').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// States & districts directory (8 NE states + NRSC/ISRO 2023 ranked districts)
export const statesDistricts = pgTable(
  'states_districts',
  {
    id: serial('id').primaryKey(),
    state: text('state').notNull(),
    stateCode: text('state_code').notNull(),
    district: text('district').notNull(),
    isPilotRegion: boolean('is_pilot_region').notNull().default(false),
    nrscRank: integer('nrsc_rank'),
    gsiSlideCount: integer('gsi_slide_count').notNull().default(0),
    bboxXmin: doublePrecision('bbox_xmin'),
    bboxYmin: doublePrecision('bbox_ymin'),
    bboxXmax: doublePrecision('bbox_xmax'),
    bboxYmax: doublePrecision('bbox_ymax'),
    populationNote: text('population_note'),
    dataSource: text('data_source').notNull(),
    temporalCoverage: text('temporal_coverage'),
    accessedAt: timestamp('accessed_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('states_districts_state_dist_uidx').on(table.state, table.district)]
);

// Real geological, structural, geomorphological & hydrological profiles aggregated from GSI PostGIS inventory
export const soilGeologyProfiles = pgTable(
  'soil_geology_profiles',
  {
    id: serial('id').primaryKey(),
    state: text('state').notNull(),
    district: text('district').notNull(),
    sampleCount: integer('sample_count').notNull().default(0),
    dominantGeology: text('dominant_geology'),
    dominantStructure: text('dominant_structure'),
    dominantGeomorphology: text('dominant_geomorphology'),
    dominantHydrology: text('dominant_hydrology'),
    dominantLandCover: text('dominant_land_cover'),
    dominantTrigger: text('dominant_trigger'),
    soilGridsClayGkg: doublePrecision('soilgrids_clay_gkg'),
    soilGridsSandGkg: doublePrecision('soilgrids_sand_gkg'),
    soilGridsStatus: text('soilgrids_status').notNull().default('unavailable_timeout'),
    dataSource: text('data_source').notNull(),
    spatialResolution: text('spatial_resolution').notNull(),
    temporalCoverage: text('temporal_coverage'),
    units: text('units'),
    accessedAt: timestamp('accessed_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('soil_geology_state_dist_uidx').on(table.state, table.district)]
);

// Real OpenStreetMap infrastructure assets (roads, bridges, hospitals, schools, settlements)
// NOTE: PostGIS geometry(Point,4326) column `geom` + GiST index added via SQL migration.
export const infrastructureAssets = pgTable('infrastructure_assets', {
  id: text('id').primaryKey(),
  osmId: text('osm_id'),
  osmType: text('osm_type'),
  name: text('name').notNull(),
  category: text('category').notNull(), // Hospital | School | Bridge | National Highway | Town / Settlement
  state: text('state').notNull(),
  district: text('district').notNull(),
  lat: doublePrecision('lat').notNull(),
  lng: doublePrecision('lng').notNull(),
  nearestLandslideId: text('nearest_landslide_id'),
  nearestLandslideKm: doublePrecision('nearest_landslide_km'),
  nearbyLandslides10km: integer('nearby_landslides_10km').notNull().default(0),
  exposureClass: text('exposure_class').notNull().default('Low'), // Potential exposure only, never confirmed damage
  dataSource: text('data_source').notNull(),
  sourceUrl: text('source_url'),
  dataKind: text('data_kind').notNull().default('real_historical'),
  notes: text('notes'),
  accessedAt: timestamp('accessed_at').defaultNow().notNull(),
});

// Real satellite imagery catalog metadata (Sentinel-1 GRD SAR, Sentinel-2 L2A Optical via Earth-Search STAC & Copernicus Data Space)
export const satelliteObservations = pgTable('satellite_observations', {
  id: text('id').primaryKey(), // STAC item ID / Copernicus product ID
  provider: text('provider').notNull(),
  collection: text('collection').notNull(), // sentinel-1-grd | sentinel-2-l2a | gpm-imerg-v07
  platform: text('platform'),
  acquiredAt: text('acquired_at').notNull(),
  cloudCoverPct: doublePrecision('cloud_cover_pct'),
  spatialResolution: text('spatial_resolution').notNull(),
  coverageRegion: text('coverage_region').notNull(),
  bboxMinLng: doublePrecision('bbox_min_lng'),
  bboxMinLat: doublePrecision('bbox_min_lat'),
  bboxMaxLng: doublePrecision('bbox_max_lng'),
  bboxMaxLat: doublePrecision('bbox_max_lat'),
  footprintGeojson: jsonb('footprint_geojson'),
  mgrsTile: text('mgrs_tile'),
  polarizations: text('polarizations'), // e.g. 'VV,VH' for Sentinel-1
  instrumentMode: text('instrument_mode'), // e.g. 'IW' for Sentinel-1
  orbitState: text('orbit_state'), // ascending | descending
  processingLevel: text('processing_level'),
  processingStatus: text('processing_status').notNull().default('catalog_synced'),
  latencyNote: text('latency_note'),
  assetUrl: text('asset_url'),
  thumbnailUrl: text('thumbnail_url'),
  requiresAuth: boolean('requires_auth').notNull().default(false),
  qualityNote: text('quality_note'),
  dataKind: text('data_kind').notNull().default('real_historical'),
  accessedAt: timestamp('accessed_at').defaultNow().notNull(),
});

// Real NASA GPM IMERG V07C granule metadata (from public NASA CMR API)
export const gpmImergGranules = pgTable('gpm_imerg_granules', {
  id: text('id').primaryKey(), // producer_granule_id
  datasetId: text('dataset_id').notNull(),
  obsDate: text('obs_date').notNull(),
  timeStart: text('time_start').notNull(),
  updatedAtRemote: text('updated_at_remote'),
  spatialResolution: text('spatial_resolution').notNull(),
  runType: text('run_type').notNull().default('Late Run (V07C)'),
  latencyNote: text('latency_note'),
  accessUrl: text('access_url'),
  requiresAuth: boolean('requires_auth').notNull().default(true),
  dataSource: text('data_source').notNull().default('NASA GES DISC / CMR (GPM_3IMERGDL V07C)'),
  accessedAt: timestamp('accessed_at').defaultNow().notNull(),
});

// Multi-sensor landslide analysis candidates & expert verification workflow
// NOTE: PostGIS geometry(Point,4326) column `geom` + GiST index added via SQL migration.
export const satelliteAnalysisRecords = pgTable('satellite_analysis_records', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  state: text('state').notNull(),
  district: text('district').notNull(),
  lat: doublePrecision('lat').notNull(),
  lng: doublePrecision('lng').notNull(),
  radiusKm: doublePrecision('radius_km').notNull().default(15),
  startDate: text('start_date').notNull(),
  endDate: text('end_date').notNull(),
  beforeSceneId: text('before_scene_id'),
  afterSceneId: text('after_scene_id'),
  sarSceneId: text('sar_scene_id'),
  gpmGranuleId: text('gpm_granule_id'),
  cloudCoverBeforePct: doublePrecision('cloud_cover_before_pct'),
  cloudCoverAfterPct: doublePrecision('cloud_cover_after_pct'),
  rain7dMm: doublePrecision('rain_7d_mm'),
  rain30dMm: doublePrecision('rain_30d_mm'),
  slopeDeg: doublePrecision('slope_deg'),
  elevationM: doublePrecision('elevation_m'),
  nearbyGsiCount: integer('nearby_gsi_count').notNull().default(0),
  ndviStatus: text('ndvi_status').notNull().default('requires_gee_or_cog'),
  sarDisplacementStatus: text('sar_displacement_status').notNull().default('requires_credentials'),
  processingStatus: text('processing_status').notNull().default('candidate_compiled'),
  verificationStatus: text('verification_status').notNull().default('Unverified Candidate'),
  analystNotes: text('analyst_notes'),
  reviewerNotes: text('reviewer_notes'),
  verifiedBy: text('verified_by'),
  verifiedAt: text('verified_at'),
  createdBy: text('created_by'),
  dataKind: text('data_kind').notNull().default('satellite_observation'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});


