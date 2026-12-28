import { REFERENCE_FEATURE_SAMPLE } from '../data/northeastData';
import type { MonitoredLocation, RiskLevel } from '../types/parvatraksha';

export type EffectiveRiskLevel = RiskLevel | 'unknown';
export const MAX_WEATHER_FRESH_HOURS = 48;

export interface RiskInputParameters {
  rainfall24hMm: number;
  rainfall72hMm: number;
  antecedent7dMm: number;
  slopeDeg: number;
  elevationM: number;
  soilType: string;
  geology: string;
  landCover: string;
  drainageIndex: number; // 0-100 higher means poorer drainage
  historicalCount: number;
  ndvi: number; // 0-1
}

export interface RiskFactorContribution {
  factor: string;
  group: 'Terrain (Susceptibility)' | 'Dynamic (Rainfall Trigger)';
  rawDisplay: string;
  contributionPct: number;
}

export interface RiskAssessmentResult {
  susceptibilityScore: number; // 0-100 static terrain susceptibility
  shortTermWarningScore: number; // 0-100 short-term rainfall trigger index
  combinedIndex: number; // 0-100 display index
  riskLevel: RiskLevel;
  riskLabel: string;
  parameterCompletenessPct: number;
  factors: RiskFactorContribution[];
  precautions: string[];
  methodologyNote: string;
}

const SOIL_WEIGHTS: Record<string, number> = {
  'Loose Colluvial Gravel': 0.9,
  'Coarse Debris & Glacial Till': 0.88,
  'Expansive Clay & Shale': 0.85,
  'Soft Silty Sandstone Soil': 0.8,
  'Weathered Phyllitic Soil': 0.78,
  'Fractured Clayey Colluvium': 0.78,
  'Clayey Silt Over Saprolite': 0.74,
  'Thin Lateritic Mantle': 0.72,
  'Weathered Sandy Shale': 0.68,
  'Gravelly Moraine': 0.66,
  'Mountain Loam': 0.52,
  'Sandy Loam': 0.45,
  'Silty Clay Loam': 0.4,
  'Alluvial Sandy Loam': 0.35,
};

const GEOLOGY_WEIGHTS: Record<string, number> = {
  'Fractured Gneiss & Schist': 0.88,
  'Disang & Barail Shale': 0.86,
  'Disang Shale Flysch': 0.84,
  'Bhuban Sandstone-Shale': 0.82,
  'High-Grade Crystalline Gneiss': 0.78,
  'Daling Group Schist': 0.76,
  'Phyllite & Quartzite': 0.74,
  'Karst Limestone & Sandstone': 0.7,
  'Crystalline Schist': 0.68,
  'Barail Group Sediments': 0.65,
  'Gneiss & Quartzitic Bands': 0.6,
  'Moderate Sandstone & Slate': 0.52,
  'Surma Group Sandstone': 0.44,
  'Stable Slate Formation': 0.4,
};

const LANDCOVER_WEIGHTS: Record<string, number> = {
  'Alpine Scrub & Exposed Slope': 0.9,
  'Dense Urban Hillside': 0.85,
  'Urban Built-up & Terraces': 0.8,
  'Mixed Forest & Road Cut': 0.78,
  'Degraded Hill Forest': 0.76,
  'Steep Riverine Scrub': 0.72,
  'Wet Grassland & Steep Cliffs': 0.7,
  'Sub-alpine & Rock Outcrop': 0.68,
  'Urban Fringe & Forest': 0.62,
  'Cultivated Terraces & Forest': 0.52,
  'Semi-Evergreen Forest': 0.48,
  'Plantations & Moist Forest': 0.42,
  'Dense Temperate Forest': 0.36,
  'Agro-forestry & Cardamom': 0.3,
};

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function classifyRiskLevel(score: number): { level: RiskLevel; label: string } {
  if (score >= 78) return { level: 'very-high', label: 'Very High Risk' };
  if (score >= 62) return { level: 'high', label: 'High Risk' };
  if (score >= 42) return { level: 'moderate', label: 'Moderate Risk' };
  return { level: 'low', label: 'Low Risk' };
}

export function getRiskMeta(level: EffectiveRiskLevel): {
  label: string;
  color: string;
  softBg: string;
  text: string;
  shortDesc: string;
} {
  switch (level) {
    case 'unknown':
      return {
        label: 'Risk unknown',
        color: '#6C7B72',
        softBg: '#EDF0ED',
        text: '#414D46',
        shortDesc: 'Weather or monitoring data is missing or out of date.',
      };
    case 'very-high':
      return {
        label: 'Very High Risk',
        color: '#C94040',
        softBg: '#F9E7E7',
        text: '#8E2424',
        shortDesc: 'Follow official warnings and move to safety if instructed.',
      };
    case 'high':
      return {
        label: 'High Risk',
        color: '#E87936',
        softBg: '#FBECE2',
        text: '#9B4614',
        shortDesc: 'Be careful and avoid risky slopes.',
      };
    case 'moderate':
      return {
        label: 'Moderate Risk',
        color: '#E9C34A',
        softBg: '#FBF4DC',
        text: '#7A5E08',
        shortDesc: 'Stay alert and watch for updates.',
      };
    case 'low':
    default:
      return {
        label: 'Low Risk',
        color: '#3D9565',
        softBg: '#E6F2EB',
        text: '#235B3C',
        shortDesc: 'Conditions are currently less concerning.',
      };
  }
}

export interface LocationRiskEvaluation {
  effectiveRisk: EffectiveRiskLevel;
  isUnknown: boolean;
  isFresh: boolean;
  ageHours: number | null;
  reasonSummary: string;
  contributingReasons: string[];
  dataSourceLabel: string;
  lastUpdatedLabel: string;
}

export function evaluateLocationRiskStatus(
  loc: MonitoredLocation,
  maxFreshHours = MAX_WEATHER_FRESH_HOURS
): LocationRiskEvaluation {
  const obsRaw = loc.lastObservedAt?.trim() || null;
  const hasSource = Boolean(loc.weatherSource && loc.weatherSource.trim().length > 0 && loc.isLiveFeed);

  let ageHours: number | null = null;
  if (obsRaw) {
    const parsedMs = /^\d{4}-\d{2}-\d{2}$/.test(obsRaw)
      ? Date.parse(`${obsRaw}T23:59:59Z`)
      : Date.parse(obsRaw);
    if (Number.isFinite(parsedMs)) {
      ageHours = Math.max(0, (Date.now() - parsedMs) / (1000 * 60 * 60));
    }
  }

  const isFresh = hasSource && ageHours !== null && ageHours <= maxFreshHours;
  const isUnknown = !isFresh;

  const dataSourceLabel = loc.weatherSource?.trim()
    ? loc.weatherSource.replace('Operational Weather API (Real-Time)', 'Live Weather Feed')
    : 'No live weather feed connected';

  const lastUpdatedLabel = obsRaw
    ? ageHours !== null && ageHours > maxFreshHours
      ? `${obsRaw} (older than ${maxFreshHours} hours)`
      : obsRaw
    : 'Data unavailable';

  if (isUnknown) {
    const staleReason = !hasSource
      ? 'No live weather feed is currently connected for this area.'
      : !obsRaw
        ? 'No recent observation date is available for this area.'
        : ageHours === null
          ? 'The latest observation timestamp could not be read.'
          : `The latest weather reading (${obsRaw}) is older than ${maxFreshHours} hours.`;

    const extra: string[] = [staleReason];
    if (loc.historicalCount > 0) {
      extra.push(`${loc.historicalCount} past landslide record(s) are on file nearby, so stay cautious in heavy rain.`);
    }
    return {
      effectiveRisk: 'unknown',
      isUnknown: true,
      isFresh: false,
      ageHours,
      reasonSummary: `${staleReason} Showing “Risk unknown” instead of marking it low risk.`,
      contributingReasons: extra,
      dataSourceLabel,
      lastUpdatedLabel,
    };
  }

  const reasons: string[] = [];
  if (loc.rainfall24hMm >= 65) {
    reasons.push(`Very heavy rain today (${loc.rainfall24hMm} mm).`);
  } else if (loc.rainfall24hMm >= 25) {
    reasons.push(`Steady to heavy rain today (${loc.rainfall24hMm} mm).`);
  } else if (loc.rainfall24hMm > 0) {
    reasons.push(`Light rain recorded today (${loc.rainfall24hMm} mm).`);
  } else {
    reasons.push(`No rain recorded today (0 mm) based on the latest reading.`);
  }

  if (loc.rainfall72hMm >= 100) {
    reasons.push(`Heavy rainfall over the past 3 days (${loc.rainfall72hMm} mm) has soaked the soil.`);
  } else if (loc.rainfall72hMm >= 30) {
    reasons.push(`Moderate rainfall over the past 3 days (${loc.rainfall72hMm} mm).`);
  }

  if (loc.slopeDeg >= 30) {
    reasons.push('Steep mountain slopes make soil movement more likely during heavy rain.');
  } else if (loc.slopeDeg >= 20) {
    reasons.push('Hilly slopes here need care during prolonged rainfall.');
  }

  if (loc.historicalCount >= 50) {
    reasons.push(`Many past landslides (${loc.historicalCount}) have been recorded in this area.`);
  } else if (loc.historicalCount > 0) {
    reasons.push(`${loc.historicalCount} past landslide record(s) are documented near this area.`);
  }

  if (loc.soilMoisturePct >= 70) {
    reasons.push(`Soil moisture is high (${loc.soilMoisturePct}%).`);
  }

  const level = loc.riskLevel;
  const summary =
    level === 'very-high'
      ? 'Heavy recent rain on landslide-prone slopes puts this area at very high risk.'
      : level === 'high'
        ? 'Recent rain combined with steep slopes or past slides raises risk here.'
        : level === 'moderate'
          ? loc.rainfall24hMm === 0 && loc.rainfall72hMm === 0
            ? 'Today is dry, but steep slopes or past landslides mean you should still stay alert during rain.'
            : 'Moderate rainfall and hilly ground mean you should stay alert.'
          : 'Recent rainfall is low and current conditions are less concerning.';

  return {
    effectiveRisk: level,
    isUnknown: false,
    isFresh: true,
    ageHours,
    reasonSummary: summary,
    contributingReasons: reasons,
    dataSourceLabel,
    lastUpdatedLabel,
  };
}

export function calculateRiskAssessment(params: RiskInputParameters): RiskAssessmentResult {
  // 1. Static Terrain Susceptibility (independent of today's rain!)
  const slopeNorm = clamp((params.slopeDeg - 10) / 38, 0, 1);
  const elevNorm = clamp(params.elevationM / 3500, 0, 1);
  const soilNorm = SOIL_WEIGHTS[params.soilType] ?? 0.6;
  const geoNorm = GEOLOGY_WEIGHTS[params.geology] ?? 0.6;
  const lcNorm = LANDCOVER_WEIGHTS[params.landCover] ?? 0.55;
  const drainNorm = clamp(params.drainageIndex / 100, 0, 1);
  const histNorm = clamp(params.historicalCount / 20, 0, 1);
  const vegVulnerability = clamp(1 - params.ndvi, 0, 1);

  const susceptibilityRaw =
    slopeNorm * 0.24 +
    geoNorm * 0.16 +
    soilNorm * 0.14 +
    drainNorm * 0.14 +
    histNorm * 0.13 +
    lcNorm * 0.08 +
    vegVulnerability * 0.06 +
    elevNorm * 0.05;

  const susceptibilityScore = Math.round(clamp(susceptibilityRaw * 100, 5, 98));

  // 2. Short-Term Dynamic Trigger Index (driven by rainfall & antecedent saturation)
  const r24Norm = clamp(params.rainfall24hMm / 120, 0, 1);
  const r72Norm = clamp(params.rainfall72hMm / 250, 0, 1);
  const r7dNorm = clamp(params.antecedent7dMm / 380, 0, 1);

  const dynamicRaw = r24Norm * 0.32 + r72Norm * 0.38 + r7dNorm * 0.3;
  // Interaction term: high rain on steep susceptible slopes compounds failure likelihood
  const shortTermWarningScore = Math.round(
    clamp((dynamicRaw * 0.62 + susceptibilityRaw * 0.38) * 100, 5, 98)
  );

  // Combined visual classification uses short-term trigger index while reporting both separately
  const combinedIndex = Math.round(susceptibilityScore * 0.45 + shortTermWarningScore * 0.55);
  const { level, label } = classifyRiskLevel(shortTermWarningScore);

  const weightedEntries = [
    { factor: '72-Hour Accumulated Rainfall', group: 'Dynamic (Rainfall Trigger)' as const, rawDisplay: `${params.rainfall72hMm} mm`, score: r72Norm * 0.22 },
    { factor: '24-Hour Rainfall Intensity', group: 'Dynamic (Rainfall Trigger)' as const, rawDisplay: `${params.rainfall24hMm} mm`, score: r24Norm * 0.17 },
    { factor: '7-Day Antecedent Rainfall', group: 'Dynamic (Rainfall Trigger)' as const, rawDisplay: `${params.antecedent7dMm} mm`, score: r7dNorm * 0.15 },
    { factor: 'Slope Angle', group: 'Terrain (Susceptibility)' as const, rawDisplay: `${params.slopeDeg}°`, score: slopeNorm * 0.16 },
    { factor: 'Drainage Impedance', group: 'Terrain (Susceptibility)' as const, rawDisplay: `${params.drainageIndex}/100`, score: drainNorm * 0.08 },
    { factor: 'Geology & Lithology', group: 'Terrain (Susceptibility)' as const, rawDisplay: params.geology, score: geoNorm * 0.07 },
    { factor: 'Soil Characteristics', group: 'Terrain (Susceptibility)' as const, rawDisplay: params.soilType, score: soilNorm * 0.06 },
    { factor: 'Historical Occurrence Density', group: 'Terrain (Susceptibility)' as const, rawDisplay: `${params.historicalCount} records`, score: histNorm * 0.05 },
    { factor: 'Land Cover & Vegetation (NDVI)', group: 'Terrain (Susceptibility)' as const, rawDisplay: `NDVI ${params.ndvi.toFixed(2)}`, score: (lcNorm * 0.5 + vegVulnerability * 0.5) * 0.04 },
  ];

  const totalScore = weightedEntries.reduce((sum, e) => sum + e.score, 0) || 1;
  const factors: RiskFactorContribution[] = weightedEntries
    .map((e) => ({
      factor: e.factor,
      group: e.group,
      rawDisplay: e.rawDisplay,
      contributionPct: Math.round((e.score / totalScore) * 100),
    }))
    .sort((a, b) => b.contributionPct - a.contributionPct);

  // Completeness computed deterministically from valid inputs
  const filledChecks = [
    params.rainfall24hMm >= 0,
    params.rainfall72hMm >= 0,
    params.antecedent7dMm >= 0,
    params.slopeDeg > 0,
    params.elevationM > 0,
    Boolean(params.soilType),
    Boolean(params.geology),
    Boolean(params.landCover),
    params.drainageIndex >= 0,
    params.historicalCount >= 0,
    params.ndvi >= 0,
  ];
  const parameterCompletenessPct = Math.round((filledChecks.filter(Boolean).length / filledChecks.length) * 100);

  const precautions =
    level === 'very-high'
      ? [
          'Do not treat this prototype score as an official evacuation order — confirm with local SDMA/DEOC (1070 / 1077).',
          'Restrict non-essential movement along steep road cuts, culverts, and valley riverbanks.',
          'Prepare emergency essentials and identify elevated, stable assembly ground verified by local authorities.',
          'Watch for warning signs: bulging retaining walls, leaning utility poles, new cracks, or sudden muddy springs.',
        ]
      : level === 'high'
        ? [
            'Follow local traffic advisories on mountain corridors after heavy rain spells.',
            'Inspect downhill drains and household retaining structures for blockage or seepage.',
            'Keep emergency contact numbers (112 / 1070 / 1077) accessible offline.',
          ]
        : level === 'moderate'
          ? [
              'Clear roadside and terrace stormwater channels to prevent pore-pressure buildup.',
              'Track multi-day rainfall accumulation during active monsoon troughs.',
            ]
          : [
              'Maintain routine vegetative slope stabilization and drainage inspections.',
              'Continue reporting early surface cracks or rockfalls via the Community Reports module.',
            ];

  return {
    susceptibilityScore,
    shortTermWarningScore,
    combinedIndex,
    riskLevel: level,
    riskLabel: label,
    parameterCompletenessPct,
    factors,
    precautions,
    methodologyNote:
      'Transparent weighted multi-criteria prototype index separating static terrain susceptibility from short-term rainfall forcing. It is NOT a trained national XGBoost deployment until verified GSI/IMD event-time datasets are linked.',
  };
}

export interface ModelEvalResult {
  sampleSize: number;
  threshold: number;
  tp: number;
  fp: number;
  tn: number;
  fn: number;
  accuracy: number;
  precision: number;
  recall: number;
  f1: number;
  featureWeights: { feature: string; weight: number }[];
}

// Live calculated evaluation over REFERENCE_FEATURE_SAMPLE (never hardcoded percentages!)
export function evaluateReferencePrototypeModel(threshold = 0.52): ModelEvalResult {
  const weights = {
    slopeDeg: 0.28,
    rain72hMm: 0.26,
    antecedent7dMm: 0.16,
    soilMoisturePct: 0.14,
    drainageIndex: 0.11,
    ndviInverse: 0.05,
  };

  let tp = 0;
  let fp = 0;
  let tn = 0;
  let fn = 0;

  for (const row of REFERENCE_FEATURE_SAMPLE) {
    const score =
      clamp((row.slopeDeg - 15) / 30, 0, 1) * weights.slopeDeg +
      clamp(row.rain72hMm / 240, 0, 1) * weights.rain72hMm +
      clamp(row.antecedent7dMm / 360, 0, 1) * weights.antecedent7dMm +
      clamp((row.soilMoisturePct - 35) / 55, 0, 1) * weights.soilMoisturePct +
      clamp((row.drainageIndex - 25) / 60, 0, 1) * weights.drainageIndex +
      clamp(1 - row.ndvi, 0, 1) * weights.ndviInverse;

    const predicted = score >= threshold ? 1 : 0;
    if (predicted === 1 && row.observedEvent === 1) tp++;
    else if (predicted === 1 && row.observedEvent === 0) fp++;
    else if (predicted === 0 && row.observedEvent === 0) tn++;
    else fn++;
  }

  const total = REFERENCE_FEATURE_SAMPLE.length;
  const accuracy = (tp + tn) / total;
  const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
  const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;

  return {
    sampleSize: total,
    threshold,
    tp,
    fp,
    tn,
    fn,
    accuracy,
    precision,
    recall,
    f1,
    featureWeights: [
      { feature: 'Slope Angle (deg)', weight: Math.round(weights.slopeDeg * 100) },
      { feature: '72h Accumulated Rainfall', weight: Math.round(weights.rain72hMm * 100) },
      { feature: '7d Antecedent Rainfall', weight: Math.round(weights.antecedent7dMm * 100) },
      { feature: 'Soil Moisture (%)', weight: Math.round(weights.soilMoisturePct * 100) },
      { feature: 'Drainage Impedance', weight: Math.round(weights.drainageIndex * 100) },
      { feature: 'Vegetation Loss (1 - NDVI)', weight: Math.round(weights.ndviInverse * 100) },
    ],
  };
}

export const SOIL_OPTIONS = Object.keys(SOIL_WEIGHTS);
export const GEOLOGY_OPTIONS = Object.keys(GEOLOGY_WEIGHTS);
export const LANDCOVER_OPTIONS = Object.keys(LANDCOVER_WEIGHTS);
