import {
  INITIAL_ALERTS,
  INITIAL_COMMUNITY_REPORTS,
  INITIAL_HISTORICAL_EVENTS,
} from '../data/northeastData';
import type {
  ActivityLogEntry,
  AlertRecord,
  CommunityReport,
  HistoricalLandslideEvent,
  LanguageCode,
  PredictionHistoryEntry,
  UserRole,
} from '../types/parvatraksha';

const STORAGE_KEYS = {
  reports: 'parvatraksha_community_reports_v1',
  alerts: 'parvatraksha_alerts_v1',
  history: 'parvatraksha_historical_events_v1',
  predictions: 'parvatraksha_prediction_history_v1',
  activity: 'parvatraksha_activity_log_v1',
  prefs: 'parvatraksha_prefs_v1',
};

export interface UserPrefs {
  language: LanguageCode;
  role: UserRole;
  emailAlertsEnabled: boolean;
  smsAlertsEnabled: boolean;
  browserAlertsEnabled: boolean;
}

const DEFAULT_PREFS: UserPrefs = {
  language: 'en',
  role: 'visitor',
  emailAlertsEnabled: false,
  smsAlertsEnabled: false,
  browserAlertsEnabled: false,
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota errors gracefully
  }
}

export const StorageService = {
  loadCommunityReports(): CommunityReport[] {
    return readJson(STORAGE_KEYS.reports, INITIAL_COMMUNITY_REPORTS);
  },
  saveCommunityReports(data: CommunityReport[]): void {
    writeJson(STORAGE_KEYS.reports, data);
  },

  loadAlerts(): AlertRecord[] {
    return readJson(STORAGE_KEYS.alerts, INITIAL_ALERTS);
  },
  saveAlerts(data: AlertRecord[]): void {
    writeJson(STORAGE_KEYS.alerts, data);
  },

  loadHistoricalEvents(): HistoricalLandslideEvent[] {
    return readJson(STORAGE_KEYS.history, INITIAL_HISTORICAL_EVENTS);
  },
  saveHistoricalEvents(data: HistoricalLandslideEvent[]): void {
    writeJson(STORAGE_KEYS.history, data);
  },

  loadPredictionHistory(): PredictionHistoryEntry[] {
    return readJson(STORAGE_KEYS.predictions, []);
  },
  savePredictionHistory(data: PredictionHistoryEntry[]): void {
    writeJson(STORAGE_KEYS.predictions, data);
  },

  loadActivityLog(): ActivityLogEntry[] {
    return readJson(STORAGE_KEYS.activity, [
      {
        id: 'act-init',
        timestamp: 'Prototype Boot',
        actor: 'System',
        role: 'admin',
        action: 'Initialized reference prototype state',
        target: 'ParvatRaksha Local Workspace',
      },
    ]);
  },
  saveActivityLog(data: ActivityLogEntry[]): void {
    writeJson(STORAGE_KEYS.activity, data);
  },

  loadPrefs(): UserPrefs {
    return { ...DEFAULT_PREFS, ...readJson(STORAGE_KEYS.prefs, DEFAULT_PREFS) };
  },
  savePrefs(prefs: UserPrefs): void {
    writeJson(STORAGE_KEYS.prefs, prefs);
  },

  resetAll(): void {
    Object.values(STORAGE_KEYS).forEach((k) => {
      try {
        window.localStorage.removeItem(k);
      } catch {
        // Ignore
      }
    });
  },
};
