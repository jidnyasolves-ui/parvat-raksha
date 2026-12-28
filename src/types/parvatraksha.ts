export type RiskLevel = 'low' | 'moderate' | 'high' | 'very-high';

export type PageId =
  | 'dashboard'
  | 'prediction'
  | 'map'
  | 'satellite'
  | 'rainfall'
  | 'history'
  | 'alerts'
  | 'vulnerability'
  | 'community'
  | 'research'
  | 'emergency'
  | 'reports'
  | 'settings'
  | 'login'
  | 'signup'
  | 'admin'
  | 'admin-login';

export type UserRole = 'visitor' | 'user' | 'admin';

export type LanguageCode =
  | 'en'
  | 'hi'
  | 'mr'
  | 'as'
  | 'brx'
  | 'mni'
  | 'kha'
  | 'grt'
  | 'lus'
  | 'ne'
  | 'nag'
  | 'ao'
  | 'ang';

export interface LanguageOption {
  code: LanguageCode;
  name: string;
  nativeName: string;
  regionNote: string;
  reviewStatus: 'Reviewed Prototype' | 'Partial Translation' | 'Placeholder — Human Review Needed';
}

export interface StateInfo {
  code: string;
  name: string;
  capital: string;
  center: [number, number];
  zoom: number;
  monitoredDistricts: number;
  boundary: [number, number][];
}

export interface MonitoredLocation {
  id: string;
  name: string;
  state: string;
  district: string;
  lat: number;
  lng: number;
  elevationM: number;
  slopeDeg: number;
  soilType: string;
  geology: string;
  landCover: string;
  drainageIndex: number; // 0-100 higher means poorer drainage / higher water concentration
  rainfall24hMm: number; // illustrative prototype baseline
  rainfall72hMm: number;
  antecedent7dMm: number;
  monthlyRainfallMm: number;
  soilMoisturePct: number;
  temperatureC: number;
  humidityPct: number;
  ndvi: number;
  historicalCount: number;
  susceptibilityScore: number; // 0-100 terrain susceptibility
  shortTermWarningScore: number; // 0-100 rainfall-driven prototype index
  riskLevel: RiskLevel;
  populationExposedEstimate: number;
  keyCorridor: string;
  dataSource: string;
  lastUpdated: string;
  isLiveFeed: boolean;
  elevationSrtmM?: number | null;
  aspectDeg?: number | null;
  aspectCardinal?: string | null;
  terrainRoughnessM?: number | null;
  terrainSource?: string | null;
  rainfallIntensityMmHr?: number | null;
  weatherSource?: string | null;
  lastObservedAt?: string | null;
  dataKind?: string;
}

export interface RainfallStation {
  id: string;
  name: string;
  state: string;
  district: string;
  lat: number;
  lng: number;
  elevationM: number;
  dailyMm: number;
  threeDayMm?: number;
  weeklyMm: number;
  intensityMmHr?: number | null;
  monthlyMm: number;
  normalMonthlyMm: number;
  anomalyPct: number;
  source: string;
  spatialResolution: string;
  availability: 'Real-Time (Open-Meteo)' | 'Prototype Sample' | 'Feed Not Connected';
  lastUpdated: string;
  lastObservedAt?: string | null;
  dataKind?: string;
}

export interface HistoricalLandslideEvent {
  id: string;
  slideNo?: string | null;
  location: string;
  state: string;
  district: string;
  lat: number;
  lng: number;
  eventDate: string | null;
  year: number | null;
  landslideType: 'Slide' | 'Debris Flow' | 'Rockfall' | 'Slump' | 'Complex';
  material: 'Debris' | 'Rock' | 'Earth' | 'Mixed Rock & Soil';
  movementType: 'Rotational' | 'Translational' | 'Flow' | 'Fall' | 'Topple';
  associatedRainfallMm: number | null;
  corridorAffected: string;
  dataSource: string;
  verificationStatus:
    | 'GSI Inventory (Real Historical)'
    | 'Publicly Reported'
    | 'Reference Prototype'
    | 'Admin Added — Pending Review';
  notes: string;
  dataKind?: string;
  geology?: string | null;
  triggering?: string | null;
  activity?: string | null;
  geomorphology?: string | null;
  infrastructureAffected?: string | null;
  personsDeath?: string | null;
  peopleAffected?: string | null;
  citation?: string | null;
  sourceUrl?: string | null;
  spatialResolution?: string | null;
  temporalCoverage?: string | null;
  dataQuality?: string | null;
  accessedAt?: string | null;
}

export type AlertClassification =
  | 'official_agency'
  | 'model_assessment'
  | 'admin_advisory'
  | 'demo_scenario';

export type AlertLifecycleStatus = 'active' | 'updated' | 'cancelled';

export interface AlertRecord {
  id: string;
  title: string;
  state: string;
  district: string;
  location: string;
  riskLevel: RiskLevel;
  issuedAt: string;
  validUntil: string;
  description: string;
  recommendations: string[];
  acknowledged: boolean;
  acknowledgedBy?: string;
  acknowledgedAt?: string;
  sourceType: 'Prototype Threshold Trigger' | 'Threshold Trigger' | 'Admin Manual Advisory' | 'Official Agency Warning';
  classification?: AlertClassification;
  lifecycleStatus?: AlertLifecycleStatus;
  isDemo?: boolean;
  ruleId?: string | null;
  reason?: string | null;
  observedAt?: string | null;
  dataSource?: string | null;
  officialAgency?: string | null;
  evidenceJson?: Record<string, unknown> | null;
  cancelledAt?: string | null;
  cancelledReason?: string | null;
  dataKind?: string;
  notificationChannels: {
    email: boolean;
    sms: boolean;
    browser: boolean;
  };
}

export interface ExposedAsset {
  id: string;
  name: string;
  category: 'Village / Settlement' | 'National Highway' | 'State Highway' | 'Hospital' | 'School' | 'Bridge' | 'Public Infrastructure';
  state: string;
  district: string;
  lat: number;
  lng: number;
  nearestRiskZoneId: string;
  distanceKm: number;
  estimatedExposure: 'Low' | 'Moderate' | 'High' | 'Very High';
  populationNote: string;
  notes: string;
  verificationStatus: 'Reference Asset — Verify Locally' | 'OpenStreetMap (ODbL 1.0)';
  dataSource?: string;
  sourceUrl?: string | null;
  accessedAt?: string;
  nearbyLandslides10km?: number;
}

export interface CommunityReport {
  id: string;
  title: string;
  category:
    | 'Landslide Occurrence'
    | 'Road Blockage'
    | 'Ground Cracks'
    | 'Slope Instability'
    | 'Falling Rocks'
    | 'Unusual Environmental Change';
  description: string;
  state: string;
  district: string;
  location: string;
  lat: number;
  lng: number;
  imageDataUrl?: string;
  reportedAt: string;
  contactInfo?: string;
  status: 'Unverified' | 'Verified' | 'Rejected';
  adminNote?: string;
  reviewedAt?: string;
  reviewedBy?: string;
  submittedByUid?: string | null;
  isOwnReport?: boolean;
}

export interface EmergencyContact {
  id: string;
  authority: string;
  state: string;
  category: 'National Emergency' | 'State Disaster Authority' | 'District Control Room' | 'Hospital & Trauma' | 'Verified Shelter Note';
  phone: string;
  coverage: string;
  verificationStatus: 'Official Public Helpline' | 'Requires Local Verification';
  notes: string;
}

export interface PredictionHistoryEntry {
  id: string;
  createdAt: string;
  locationName: string;
  state: string;
  district: string;
  susceptibilityScore: number;
  shortTermScore: number;
  riskLevel: RiskLevel;
  rainfall24hMm: number;
  rainfall72hMm: number;
  slopeDeg: number;
  completenessPct: number;
}

export interface DataSourceConnector {
  id: string;
  name: string;
  provider: string;
  category: 'Inventory' | 'Rainfall' | 'Elevation & Terrain' | 'Satellite' | 'Soil' | 'Base Map';
  spatialResolution: string;
  updateCadence: string;
  endpointPattern: string;
  status: 'Connected (Public Tiles)' | 'Architecture Ready — API Key Needed' | 'Dataset Import Pending';
  description: string;
}

export interface ActivityLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  role: UserRole;
  action: string;
  target: string;
}
