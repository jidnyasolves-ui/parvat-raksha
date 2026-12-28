import { useState, type ReactNode } from 'react';
import { ArrowLeft, Globe } from 'lucide-react';
import { SUPPORTED_LANGUAGES, useI18n } from '../i18n';
import type { LanguageCode, PageId } from '../types/parvatraksha';

const HIMALAYAN_HERO_IMG = '/src/assets/images/ne_himalayan_mist_auth_1798361359798.jpg';

interface AuthSplitLayoutProps {
  children: ReactNode;
  onNavigate: (page: PageId) => void;
  eyebrow?: string;
  headline?: string;
  description?: string;
  variant?: 'user' | 'admin';
}

function BrandShieldMark({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 28" className={className} fill="none" aria-hidden="true">
      <path
        d="M14 3L24 7.5V14.2C24 19.6 19.7 23.6 14 25.5C8.3 23.6 4 19.6 4 14.2V7.5L14 3Z"
        stroke="#A8BFA5"
        strokeWidth="1.6"
      />
      <path
        d="M7.5 19L12.5 11.5L15.8 16L18 13L21 19H7.5Z"
        fill="#F5F2E9"
        fillOpacity="0.95"
      />
    </svg>
  );
}

export function AuthSplitLayout({
  children,
  onNavigate,
  eyebrow = 'Northeast India · Landslide Early Warning',
  headline = 'Predicting Risks. Protecting Lives.',
  description = 'Real-time terrain monitoring, Sentinel satellite imagery, and community hazard awareness across Sikkim and all eight Northeastern states.',
  variant = 'user',
}: AuthSplitLayoutProps) {
  const { language, setLanguage, t } = useI18n();
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#F5F2E9] text-[#1D2B24]">
      {/* Left Split Panel — Misty Eastern Himalayan Landscape (Desktop) */}
      <aside className="hidden lg:flex lg:w-[50%] xl:w-[54%] relative overflow-hidden bg-[#183D32] flex-col justify-between p-10 xl:p-14 shrink-0">
        {/* Background Landscape with Zero-Broken-Image CSS Fallback */}
        <div
          className="absolute inset-0 bg-gradient-to-br from-[#102921] via-[#183D32] to-[#325947]"
          aria-hidden="true"
        />
        {!imgFailed && (
          <img
            src={HIMALAYAN_HERO_IMG}
            alt="Misty Eastern Himalayan mountain ridges in Sikkim, Northeast India at dawn"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="auth-hero-image absolute inset-0 w-full h-full object-cover object-center"
          />
        )}

        {/* Calm drifting mist layer (compositor-only opacity + transform, zero audio) */}
        <div
          className="auth-mist-layer absolute inset-x-[-10%] bottom-[16%] h-[42%] pointer-events-none"
          style={{
            background:
              'radial-gradient(ellipse 65% 55% at 50% 50%, rgba(245, 242, 233, 0.34), rgba(168, 191, 165, 0.14) 48%, transparent 78%)',
          }}
          aria-hidden="true"
        />

        {/* Measured Contrast Scrim for WCAG AA Legibility */}
        <div
          className={`absolute inset-0 pointer-events-none ${
            variant === 'admin'
              ? 'bg-gradient-to-t from-[#0D231C]/95 via-[#133128]/60 to-[#0F261F]/70'
              : 'bg-gradient-to-t from-[#102921]/92 via-[#183D32]/42 to-[#102921]/55'
          }`}
          aria-hidden="true"
        />

        {/* Top Brand Lockup */}
        <div className="relative z-10 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="flex items-center gap-3 text-left group"
          >
            <div className="w-11 h-11 rounded-xl bg-[#183D32]/85 backdrop-blur-sm border border-[#A8BFA5]/35 flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-[1.03]">
              <BrandShieldMark className="w-6 h-6" />
            </div>
            <div>
              <div className="font-display text-xl font-bold tracking-tight text-[#F5F2E9] leading-tight">
                {t('brand.name')}
              </div>
              <div className="text-[11.5px] text-[#D7E3D5] tracking-wide">
                SIH 2026 · Eastern Himalayas
              </div>
            </div>
          </button>
        </div>

        {/* Lower Editorial Anchor */}
        <div className="relative z-10 max-w-xl space-y-5">
          <div className="text-xs font-medium text-[#D7E3D5] tracking-wide">
            {eyebrow}
          </div>
          <h1 className="font-display font-bold text-[#F5F2E9] text-[clamp(2.1rem,3.3vw,3.15rem)] leading-[1.1] tracking-tight">
            {headline}
          </h1>
          <p className="text-[15px] text-[#E6ECE5] leading-relaxed max-w-lg">
            {description}
          </p>

          <div className="pt-5 border-t border-white/20 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-[#D7E3D5]">
            <span>Risk Maps</span>
            <span aria-hidden="true">·</span>
            <span>Sentinel-1 &amp; Sentinel-2</span>
            <span aria-hidden="true">·</span>
            <span>Published Warnings</span>
            <span aria-hidden="true">·</span>
            <span>Community Reports</span>
          </div>
        </div>
      </aside>

      {/* Mobile Compact Himalayan Header */}
      <div className="lg:hidden relative h-44 overflow-hidden bg-[#183D32] flex flex-col justify-between p-5 shrink-0">
        <div
          className="absolute inset-0 bg-gradient-to-br from-[#102921] via-[#183D32] to-[#325947]"
          aria-hidden="true"
        />
        {!imgFailed && (
          <img
            src={HIMALAYAN_HERO_IMG}
            alt="Misty Eastern Himalayan mountains in Northeast India"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
        )}
        <div
          className="absolute inset-0 bg-gradient-to-t from-[#102921]/92 via-[#183D32]/50 to-[#102921]/55"
          aria-hidden="true"
        />

        <div className="relative z-10 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="flex items-center gap-2.5 text-left"
          >
            <div className="w-9 h-9 rounded-lg bg-[#183D32]/85 border border-[#A8BFA5]/35 flex items-center justify-center shrink-0">
              <BrandShieldMark className="w-5 h-5" />
            </div>
            <span className="font-display font-bold text-lg text-[#F5F2E9] tracking-tight">
              {t('brand.name')}
            </span>
          </button>
        </div>

        <div className="relative z-10">
          <div className="font-display font-bold text-lg text-[#F5F2E9] leading-tight">
            {headline}
          </div>
          <div className="text-[11.5px] text-[#D7E3D5] mt-0.5">{eyebrow}</div>
        </div>
      </div>

      {/* Right Split Panel — Minimal Authentication Surface */}
      <main className="flex-1 flex flex-col justify-between bg-[#F5F2E9] min-h-0 lg:min-h-screen">
        {/* Subtle Top Utility Row */}
        <div className="flex items-center justify-between gap-3 px-5 sm:px-8 pt-5 pb-2">
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#477A5C] hover:text-[#183D32] transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back to Public Dashboard</span>
          </button>

          <div className="flex items-center gap-1.5 shrink-0">
            <Globe className="w-3.5 h-3.5 text-[#477A5C] hidden sm:block" aria-hidden="true" />
            <select
              aria-label={t('topbar.selectLanguage')}
              value={language}
              onChange={(e) => setLanguage(e.target.value as LanguageCode)}
              className="h-8 px-2 text-xs bg-white border border-[#D9DED8] rounded-md text-[#1D2B24] max-w-[140px]"
            >
              {SUPPORTED_LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Centered Form Slot */}
        <div className="flex-1 flex items-center justify-center px-5 sm:px-8 py-6 lg:py-8">
          <div className="w-full max-w-[440px] auth-fade-in">{children}</div>
        </div>

        {/* Quiet Footer */}
        <footer className="px-5 sm:px-8 pb-5 pt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6C7B72]">
          <span>ParvatRaksha · Northeast India Coverage</span>
          <span>GSI · NRSC/ISRO · Copernicus · NASA GPM</span>
        </footer>
      </main>
    </div>
  );
}
