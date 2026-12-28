import { useState, type ChangeEvent, type FormEvent } from 'react';
import { CheckCircle2, Lock, MapPin, Upload, XCircle } from 'lucide-react';
import { NORTHEAST_STATES } from '../data/northeastData';
import { useI18n } from '../i18n';
import type { CommunityReport, PageId, UserRole } from '../types/parvatraksha';

interface CommunityReportsPageProps {
  reports: CommunityReport[];
  myReports?: CommunityReport[];
  role: UserRole;
  isAuthenticated?: boolean;
  onNavigate?: (page: PageId) => void;
  onAddReport: (report: {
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
  }) => Promise<void>;
  onReviewReport: (id: string, status: 'Verified' | 'Rejected', note: string) => Promise<void>;
}

const ROAD_IMG = '/src/assets/images/sikkim_mountain_road_1797929842830.jpg';

const CATEGORIES: CommunityReport['category'][] = [
  'Landslide Occurrence',
  'Road Blockage',
  'Ground Cracks',
  'Slope Instability',
  'Falling Rocks',
  'Unusual Environmental Change',
];

export function CommunityReportsPage({
  reports,
  myReports = [],
  role,
  isAuthenticated = false,
  onNavigate,
  onAddReport,
  onReviewReport,
}: CommunityReportsPageProps) {
  const { dict, t, tLookup, plain } = useI18n();
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<CommunityReport['category']>('Road Blockage');
  const [description, setDescription] = useState('');
  const [state, setState] = useState('Sikkim');
  const [district, setDistrict] = useState('Gangtok');
  const [location, setLocation] = useState('');
  const [lat, setLat] = useState('27.330');
  const [lng, setLng] = useState('88.610');
  const [contactInfo, setContactInfo] = useState('');
  const [imageDataUrl, setImageDataUrl] = useState<string | undefined>(undefined);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'MINE' | 'Unverified' | 'Verified' | 'Rejected'>(
    role === 'admin' ? 'ALL' : 'Verified'
  );
  const [gpsFeedback, setGpsFeedback] = useState('');
  const [validationError, setValidationError] = useState('');
  const [submittedNotice, setSubmittedNotice] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const statusLabel = (st: 'ALL' | 'MINE' | 'Unverified' | 'Verified' | 'Rejected') => {
    if (st === 'ALL') return dict.risk.all;
    if (st === 'MINE') return `My Reports (${myReports.length})`;
    if (st === 'Verified') return dict.common.verified;
    if (st === 'Rejected') return dict.common.rejected;
    return dict.common.unverified;
  };

  const handleImageChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setGpsFeedback(dict.community.imgTooLarge);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImageDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleUseGps = () => {
    if (!navigator.geolocation) {
      setGpsFeedback(dict.community.gpsUnavailable);
      return;
    }
    setGpsFeedback(dict.community.gpsRequesting);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(5));
        setLng(pos.coords.longitude.toFixed(5));
        setGpsFeedback(dict.community.gpsSuccess);
      },
      () => {
        setGpsFeedback(dict.community.gpsDenied);
      }
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      setValidationError('Please sign in to submit a community report.');
      return;
    }
    const parsedLat = Number(lat);
    const parsedLng = Number(lng);
    if (
      !title.trim() ||
      !location.trim() ||
      !description.trim() ||
      Number.isNaN(parsedLat) ||
      Number.isNaN(parsedLng)
    ) {
      setValidationError(dict.community.validationRequired);
      return;
    }

    setValidationError('');
    setSubmitting(true);
    try {
      await onAddReport({
        title: title.trim(),
        category,
        description: description.trim(),
        state,
        district: district.trim() || state,
        location: location.trim(),
        lat: parsedLat,
        lng: parsedLng,
        imageDataUrl,
        contactInfo: contactInfo.trim() || undefined,
      });

      setTitle('');
      setDescription('');
      setLocation('');
      setContactInfo('');
      setImageDataUrl(undefined);
      setSubmittedNotice(true);
      if (role !== 'admin') setStatusFilter('MINE');
      setTimeout(() => setSubmittedNotice(false), 5000);
    } catch (err) {
      setValidationError(err instanceof Error ? err.message : 'Unable to submit report.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReview = async (id: string, status: 'Verified' | 'Rejected', note: string) => {
    setValidationError('');
    try {
      await onReviewReport(id, status, note);
    } catch (err) {
      setValidationError(err instanceof Error ? err.message : 'Unable to review report.');
    }
  };

  const filteredReports =
    statusFilter === 'MINE'
      ? myReports
      : reports.filter((r) => statusFilter === 'ALL' || r.status === statusFilter);

  const filterTabs: ('ALL' | 'MINE' | 'Unverified' | 'Verified' | 'Rejected')[] =
    role === 'admin'
      ? ['ALL', 'Unverified', 'Verified', 'Rejected']
      : isAuthenticated
        ? ['Verified', 'MINE']
        : ['Verified'];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#183D32] tracking-tight">
          {plain.report.buttonLabel}
        </h1>
        <p className="text-sm text-[#4B5B52] mt-1 max-w-2xl">
          {plain.report.simpleSubtitle}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Report Submission Form (Signed-in Users & Admin) */}
        {!isAuthenticated ? (
          <div className="lg:col-span-5 bg-white border border-[#D9DED8] rounded-lg p-6 space-y-4">
            <div className="w-10 h-10 rounded-lg bg-[#E6F2EB] flex items-center justify-center text-[#183D32]">
              <Lock className="w-5 h-5" />
            </div>
            <h2 className="text-base font-semibold text-[#183D32]">
              Sign In to Submit & Track Reports
            </h2>
            <p className="text-xs text-[#4B5B52] leading-relaxed">
              Visitors can browse verified community hazard reports without an account. To submit a new report or track whether your submission has been verified by the administrator, please sign in or create a free regular user account.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => onNavigate?.('login')}
                className="px-4 py-2 text-xs font-semibold bg-[#477A5C] hover:bg-[#3A664C] text-white rounded-md"
              >
                User Login
              </button>
              <button
                type="button"
                onClick={() => onNavigate?.('signup')}
                className="px-4 py-2 text-xs font-semibold bg-white hover:bg-[#FAF8F2] border border-[#D9DED8] text-[#183D32] rounded-md"
              >
                Create Account
              </button>
            </div>
          </div>
        ) : (
        <form
          onSubmit={handleSubmit}
          noValidate
          className="lg:col-span-5 bg-white border border-[#D9DED8] rounded-lg p-5 space-y-4"
        >
          <h2 className="text-base font-semibold text-[#183D32]">{plain.report.buttonLabel}</h2>

          {submittedNotice && (
            <div className="p-3 bg-[#E6F2EB] border border-[#3D9565]/30 rounded-md text-xs text-[#235B3C]">
              {dict.community.submittedNotice}
            </div>
          )}

          {validationError && (
            <div className="p-3 bg-[#F9E7E7] border border-[#C94040]/30 rounded-md text-xs text-[#8E2424]">
              {validationError}
            </div>
          )}

          <div className="space-y-3 text-xs">
            <div>
              <label className="block font-medium text-[#4B5B52] mb-1">{dict.community.fieldTitle}</label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={dict.community.fieldTitlePlaceholder}
                className="w-full h-9 px-3 bg-[#FAF8F2] border border-[#D9DED8] rounded-md"
              />
            </div>

            <div>
              <label className="block font-medium text-[#4B5B52] mb-1">{dict.community.fieldCategory}</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as CommunityReport['category'])}
                className="w-full h-9 px-2.5 bg-[#FAF8F2] border border-[#D9DED8] rounded-md"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{tLookup('hazardCategories', c)}</option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-[#4B5B52] mb-1">{dict.community.fieldState}</label>
                <select
                  value={state}
                  onChange={(e) => setState(e.target.value)}
                  className="w-full h-9 px-2.5 bg-[#FAF8F2] border border-[#D9DED8] rounded-md"
                >
                  {NORTHEAST_STATES.map((s) => (
                    <option key={s.code} value={s.name}>{tLookup('states', s.name)}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-[#4B5B52] mb-1">{dict.community.fieldDistrict}</label>
                <input
                  required
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  className="w-full h-9 px-3 bg-[#FAF8F2] border border-[#D9DED8] rounded-md"
                />
              </div>
            </div>

            <div>
              <label className="block font-medium text-[#4B5B52] mb-1">{dict.community.fieldLocation}</label>
              <input
                required
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder={dict.community.fieldLocationPlaceholder}
                className="w-full h-9 px-3 bg-[#FAF8F2] border border-[#D9DED8] rounded-md"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-medium text-[#4B5B52]">{dict.community.fieldGps}</label>
                <button
                  type="button"
                  onClick={handleUseGps}
                  className="text-[11px] font-medium text-[#477A5C] hover:underline inline-flex items-center gap-1"
                >
                  <MapPin className="w-3 h-3" /> {dict.community.useGps}
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  required
                  type="number"
                  step="any"
                  value={lat}
                  onChange={(e) => setLat(e.target.value)}
                  placeholder={dict.community.latPlaceholder}
                  className="h-9 px-3 font-mono bg-[#FAF8F2] border border-[#D9DED8] rounded-md"
                />
                <input
                  required
                  type="number"
                  step="any"
                  value={lng}
                  onChange={(e) => setLng(e.target.value)}
                  placeholder={dict.community.lngPlaceholder}
                  className="h-9 px-3 font-mono bg-[#FAF8F2] border border-[#D9DED8] rounded-md"
                />
              </div>
              {gpsFeedback && <div className="text-[11px] text-[#6C7B72] mt-1">{gpsFeedback}</div>}
            </div>

            <div>
              <label className="block font-medium text-[#4B5B52] mb-1">{dict.community.fieldDesc}</label>
              <textarea
                required
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={dict.community.fieldDescPlaceholder}
                className="w-full p-3 bg-[#FAF8F2] border border-[#D9DED8] rounded-md"
              />
            </div>

            <div>
              <label className="block font-medium text-[#4B5B52] mb-1">{dict.community.fieldPhoto}</label>
              <label className="flex items-center justify-center gap-2 h-10 border border-dashed border-[#A8BFA5] rounded-md bg-[#FAF8F2] text-[#477A5C] cursor-pointer hover:bg-[#ECE8DD]/60">
                <Upload className="w-3.5 h-3.5" />
                <span>{imageDataUrl ? dict.community.changePhoto : dict.community.attachPhoto}</span>
                <input type="file" accept="image/*" onChange={handleImageChange} className="hidden" />
              </label>
              {imageDataUrl && (
                <img
                  src={imageDataUrl}
                  alt={dict.community.attachPhoto}
                  className="mt-2 h-28 w-full object-cover rounded-md border border-[#D9DED8]"
                />
              )}
            </div>

            <div>
              <label className="block font-medium text-[#4B5B52] mb-1">{dict.community.fieldContact}</label>
              <input
                value={contactInfo}
                onChange={(e) => setContactInfo(e.target.value)}
                placeholder={dict.community.fieldContactPlaceholder}
                className="w-full h-9 px-3 bg-[#FAF8F2] border border-[#D9DED8] rounded-md"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 bg-[#477A5C] hover:bg-[#3A664C] disabled:opacity-50 text-white text-sm font-semibold rounded-lg transition-colors"
          >
            {submitting ? 'Submitting…' : plain.report.buttonLabel}
          </button>
        </form>
        )}

        {/* Right: Report Queue + Contextual Road Photo */}
        <div className="lg:col-span-7 space-y-4">
          <div className="relative h-36 rounded-lg overflow-hidden border border-[#D9DED8]">
            <img
              src={ROAD_IMG}
              alt={dict.community.roadBannerTitle}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#183D32]/85 via-[#183D32]/55 to-transparent flex items-center p-5">
              <div className="max-w-md text-[#F5F2E9]">
                <div className="text-xs text-[#A8BFA5] font-medium">{dict.community.roadBannerLabel}</div>
                <div className="text-base font-semibold mt-0.5 leading-snug">
                  {dict.community.roadBannerTitle}
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 p-1 bg-[#E8ECE7] rounded-md">
              {filterTabs.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1 text-xs font-medium rounded ${statusFilter === st ? 'bg-white text-[#183D32] shadow-sm' : 'text-[#4B5B52]'}`}
                >
                  {statusLabel(st)}
                </button>
              ))}
            </div>
            <span className="text-xs font-mono tabular-nums text-[#6C7B72]">
              {t('common.reportsCount', { count: filteredReports.length })}
            </span>
          </div>

          <div className="space-y-3">
            {filteredReports.length === 0 ? (
              <div className="bg-white border border-[#D9DED8] rounded-lg p-8 text-center text-xs text-[#6C7B72]">
                {dict.community.empty}
              </div>
            ) : (
              filteredReports.map((rep) => (
                <article
                  key={rep.id}
                  className="bg-white border border-[#D9DED8] rounded-lg p-4 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[#87664D]">
                      {tLookup('hazardCategories', rep.category)} · <span className="font-mono text-[#6C7B72]">{rep.id}</span>
                      {rep.isOwnReport && (
                        <span className="ml-2 text-[#235B3C] font-semibold">· Your submission</span>
                      )}
                    </span>
                    <span
                      className={`text-xs font-semibold ${
                        rep.status === 'Verified'
                          ? 'text-[#235B3C]'
                          : rep.status === 'Rejected'
                            ? 'text-[#6C7B72]'
                            : 'text-[#9B4614]'
                      }`}
                    >
                      {statusLabel(rep.status)}
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold text-[#183D32]">{rep.title}</h3>
                  <p className="text-xs text-[#4B5B52] leading-relaxed">{rep.description}</p>
                  {rep.imageDataUrl && (
                    <img
                      src={rep.imageDataUrl}
                      alt={rep.title}
                      className="h-36 w-full max-w-sm object-cover rounded-md border border-[#D9DED8]"
                    />
                  )}
                  <div className="text-[11px] text-[#6C7B72] flex flex-wrap gap-x-3 gap-y-1">
                    <span>{rep.location}, {rep.district} ({tLookup('states', rep.state)})</span>
                    <span className="font-mono tabular-nums">
                      {rep.lat.toFixed(4)}°N, {rep.lng.toFixed(4)}°E
                    </span>
                    <span>{rep.reportedAt}</span>
                  </div>

                  {role === 'admin' && rep.status === 'Unverified' && (
                    <div className="pt-2.5 border-t border-[#D9DED8]/70 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleReview(rep.id, 'Verified', dict.community.adminVerifyNote)}
                        className="px-3 py-1.5 text-xs font-medium bg-[#3D9565] text-white rounded-md hover:bg-[#2F7850] inline-flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> {dict.community.verifyBtn}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleReview(rep.id, 'Rejected', dict.community.adminRejectNote)}
                        className="px-3 py-1.5 text-xs font-medium bg-white border border-[#D9DED8] text-[#C94040] rounded-md hover:bg-[#F9E7E7] inline-flex items-center gap-1"
                      >
                        <XCircle className="w-3.5 h-3.5" /> {dict.community.rejectBtn}
                      </button>
                    </div>
                  )}
                  {rep.adminNote && (
                    <div className="text-[11px] text-[#4B5B52] pt-2 border-t border-[#D9DED8]/60">
                      {dict.community.reviewNote} {rep.adminNote} ({rep.reviewedBy})
                    </div>
                  )}
                </article>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
