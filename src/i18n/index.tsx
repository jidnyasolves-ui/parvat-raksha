import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react';
import type { LanguageCode, RiskLevel } from '../types/parvatraksha';
import { as } from './locales/as';
import { brx } from './locales/brx';
import { en, type TranslationDict } from './locales/en';
import { grt } from './locales/grt';
import { hi } from './locales/hi';
import { kha } from './locales/kha';
import { lus } from './locales/lus';
import { mni } from './locales/mni';
import { mr } from './locales/mr';
import { nag } from './locales/nag';
import { ang, ao } from './locales/nagaExt';
import { ne } from './locales/ne';
import { PLAIN_UI, type PlainUiStrings } from './plainUi';

export interface RegisteredLanguage {
  code: LanguageCode;
  name: string;
  nativeName: string;
  regionNote: string;
  reviewKey: 'complete' | 'humanReview' | 'extensible';
  htmlLang: string;
}

export const SUPPORTED_LANGUAGES: RegisteredLanguage[] = [
  { code: 'en', name: 'English', nativeName: 'English', regionNote: 'Primary Reference', reviewKey: 'complete', htmlLang: 'en' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', regionNote: 'Pan-India', reviewKey: 'complete', htmlLang: 'hi' },
  { code: 'mr', name: 'Marathi', nativeName: 'मराठी', regionNote: 'Extended Support', reviewKey: 'complete', htmlLang: 'mr' },
  { code: 'as', name: 'Assamese', nativeName: 'অসমীয়া', regionNote: 'Assam', reviewKey: 'humanReview', htmlLang: 'as' },
  { code: 'brx', name: 'Bodo', nativeName: 'बड़ो', regionNote: 'Assam (BTR)', reviewKey: 'humanReview', htmlLang: 'brx' },
  { code: 'mni', name: 'Manipuri (Meitei)', nativeName: 'মৈতৈলোন্', regionNote: 'Manipur', reviewKey: 'humanReview', htmlLang: 'mni' },
  { code: 'kha', name: 'Khasi', nativeName: 'Ka Ktien Khasi', regionNote: 'Meghalaya', reviewKey: 'humanReview', htmlLang: 'kha' },
  { code: 'grt', name: 'Garo', nativeName: 'A·chik', regionNote: 'Meghalaya', reviewKey: 'humanReview', htmlLang: 'grt' },
  { code: 'lus', name: 'Mizo', nativeName: 'Mizo ṭawng', regionNote: 'Mizoram', reviewKey: 'humanReview', htmlLang: 'lus' },
  { code: 'ne', name: 'Nepali', nativeName: 'नेपाली', regionNote: 'Sikkim & Hills', reviewKey: 'humanReview', htmlLang: 'ne' },
  { code: 'nag', name: 'Nagamese', nativeName: 'Nagamese', regionNote: 'Nagaland', reviewKey: 'humanReview', htmlLang: 'nag' },
  { code: 'ao', name: 'Ao Naga (Chungli)', nativeName: 'Ao Naga', regionNote: 'Nagaland · Extensible', reviewKey: 'extensible', htmlLang: 'njo' },
  { code: 'ang', name: 'Angami Naga (Tenyidie)', nativeName: 'Tenyidie', regionNote: 'Nagaland · Extensible', reviewKey: 'extensible', htmlLang: 'njm' },
];

const LOCALE_REGISTRY: Record<LanguageCode, TranslationDict> = {
  en,
  hi,
  mr,
  as,
  brx,
  mni,
  kha,
  grt,
  lus,
  ne,
  nag,
  ao,
  ang,
};

function resolvePath(obj: unknown, path: string): unknown {
  const parts = path.split('.');
  let current: any = obj;
  for (const part of parts) {
    if (current == null || typeof current !== 'object' || !(part in current)) {
      return undefined;
    }
    current = current[part];
  }
  return current;
}

function interpolate(template: string, vars?: Record<string, string | number>): string {
  if (!vars) return template;
  return template.replace(/\{\{(\w+)\}\}/g, (_, key: string) =>
    key in vars ? String(vars[key]) : ''
  );
}

export interface I18nContextValue {
  language: LanguageCode;
  setLanguage: (code: LanguageCode) => void;
  dict: TranslationDict;
  plain: PlainUiStrings;
  t: (key: string, vars?: Record<string, string | number>) => string;
  tRisk: (level: RiskLevel, short?: boolean) => string;
  tLookup: (group: 'states' | 'hazardCategories' | 'assetCategories' | 'landslideTypes' | 'materials' | 'movements' | 'verification' | 'months', value: string) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({
  language,
  setLanguage,
  children,
}: {
  language: LanguageCode;
  setLanguage: (code: LanguageCode) => void;
  children: ReactNode;
}) {
  const dict = LOCALE_REGISTRY[language] ?? en;
  const plain = PLAIN_UI[language] ?? PLAIN_UI.en;

  // Update <html lang="..."> for screen readers & Unicode font shaping
  useEffect(() => {
    const meta = SUPPORTED_LANGUAGES.find((l) => l.code === language);
    document.documentElement.lang = meta?.htmlLang ?? 'en';
  }, [language]);

  const value = useMemo<I18nContextValue>(() => {
    const t = (key: string, vars?: Record<string, string | number>): string => {
      const val = resolvePath(dict, key) ?? resolvePath(en, key);
      if (typeof val === 'string') {
        return interpolate(val, vars);
      }
      return key;
    };

    const tRisk = (level: RiskLevel, short = false): string => {
      if (short) {
        return level === 'very-high'
          ? dict.risk.shortVeryHigh
          : level === 'high'
            ? dict.risk.shortHigh
            : level === 'moderate'
              ? dict.risk.shortModerate
              : dict.risk.shortLow;
      }
      return level === 'very-high'
        ? dict.risk.veryHigh
        : level === 'high'
          ? dict.risk.high
          : level === 'moderate'
            ? dict.risk.moderate
            : dict.risk.low;
    };

    const tLookup = (
      group:
        | 'states'
        | 'hazardCategories'
        | 'assetCategories'
        | 'landslideTypes'
        | 'materials'
        | 'movements'
        | 'verification'
        | 'months',
      raw: string
    ): string => {
      const map = dict.common[group] as Record<string, string>;
      return map?.[raw] ?? raw;
    };

    return { language, setLanguage, dict, plain, t, tRisk, tLookup };
  }, [dict, plain, language, setLanguage]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used inside I18nProvider');
  }
  return ctx;
}
