import type { TranslationDict } from './en';
import { nag } from './nag';

// Extensible Naga language registry — add additional Naga languages (Sümi, Lotha, Konyak, Chang, etc.)
// by copying this shape and calling registerLocale() in src/i18n/index.tsx.
function deepMerge<T extends Record<string, any>>(base: T, patch: Record<string, any>): T {
  const out: any = Array.isArray(base) ? [...base] : { ...base };
  for (const key of Object.keys(patch)) {
    const bv = (base as any)[key];
    const pv = patch[key];
    if (
      pv &&
      typeof pv === 'object' &&
      !Array.isArray(pv) &&
      bv &&
      typeof bv === 'object' &&
      !Array.isArray(bv)
    ) {
      out[key] = deepMerge(bv, pv);
    } else {
      out[key] = pv;
    }
  }
  return out as T;
}

// Ao Naga (Chungli) — extensible module layered cleanly over Nagamese bridge
export const ao: TranslationDict = deepMerge(nag, {
  brand: {
    tagline: 'Tetsübatem Metettsü. Taküm Kumzüktsü.',
    footerSlogan: 'Tashitak asünung külemi.',
  },
  nav: {
    dashboard: 'Dashboard',
    prediction: 'AI Tetsüba Metettsü',
    map: 'Live GIS Map',
    rainfall: 'Tzünglu Reprangtsü',
    history: 'Otsü Data',
    alerts: 'Osang & Tashi',
    vulnerability: 'Tetsüba Tesem',
    community: 'Nübur Report',
    research: 'Inyak & Analysis',
    emergency: 'Kanga Nüngdak Yaritep',
    reports: 'Report & Download',
    settings: 'Settings & Admin',
  },
  risk: {
    low: 'Tetsüba Ajema',
    moderate: 'Tetsüba Tsungta',
    high: 'Tetsüba Tuluba',
    veryHigh: 'Kanga Tuluba Tetsüba',
    shortLow: 'Ajema',
    shortModerate: 'Tsungta',
    shortHigh: 'Tuluba',
    shortVeryHigh: 'Kanga Tuluba',
  },
  banner: {
    prototypeNotice: 'Research Prototype · IMD/GSI data malokdang sample data sayür. Iba official sorkari warning masü.',
  },
  dashboard: {
    heroTitle: 'Ali Tentsü Tetsüba Reprangtsü & Osang',
    openLiveMap: 'Live GIS Map Lapok',
    reportIncident: 'Report Yoktsü',
    kpiAvgRain: '24h Tzünglu',
    kpiOverallRisk: 'Tetsüba Ajunga',
    kpiHighRiskZones: 'Tetsüba Tuluba Tesem',
    kpiActiveWarnings: 'Active Osang',
  },
});

// Angami Naga (Tenyidie) — extensible module layered cleanly over Nagamese bridge
export const ang: TranslationDict = deepMerge(nag, {
  brand: {
    tagline: 'Mho Khrietha Tho. Khruo Kekuo.',
    footerSlogan: 'Puokrie-u kiu kehou.',
  },
  nav: {
    dashboard: 'Dashboard',
    prediction: 'AI Mho Khrietha',
    map: 'Live GIS Map',
    rainfall: 'Terhü Puo',
    history: 'Kechü Data',
    alerts: 'Ketho & Mho-si',
    vulnerability: 'Mho Kekhrü',
    community: 'Thenyi Report',
    research: 'Research & Analysis',
    emergency: 'Ketho-nu Kechü',
    reports: 'Report & Download',
    settings: 'Settings & Admin',
  },
  risk: {
    low: 'Mho Kechi',
    moderate: 'Mho Medze',
    high: 'Mho Kevi-ko',
    veryHigh: 'Mho Kese-kevi',
    shortLow: 'Kechi',
    shortModerate: 'Medze',
    shortHigh: 'Keviko',
    shortVeryHigh: 'Kese',
  },
  banner: {
    prototypeNotice: 'Research Prototype · IMD/GSI data mu-va-mo sample data pei. Hapu official sorkari warning mo.',
  },
  dashboard: {
    heroTitle: 'Mho Kekhrü Puo & Ketho Mho-si',
    openLiveMap: 'Live GIS Map Lhie',
    reportIncident: 'Report Puo',
    kpiAvgRain: '24h Terhü',
    kpiOverallRisk: 'Mho Peteko',
    kpiHighRiskZones: 'Mho Keviko',
    kpiActiveWarnings: 'Active Ketho',
  },
});
