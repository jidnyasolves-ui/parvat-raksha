import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { ChevronLeft, ChevronRight, Download, Search, Upload, X } from 'lucide-react';
import * as XLSX from 'xlsx';
import { useI18n } from '../i18n';
import { fetchLandslides, importLandslidesApi, type LandslideImportResult, type StateCount } from '../lib/api';
import { exportToCsv, exportToExcel } from '../lib/exports';
import type { HistoricalLandslideEvent, UserRole } from '../types/parvatraksha';

interface HistoricalDatabasePageProps {
  events: HistoricalLandslideEvent[];
  globalState: string;
  totalCount: number;
  stateCounts: StateCount[];
  role?: UserRole;
  onImported?: () => void;
}

const PAGE_SIZE = 50;
const KNOWN_TYPES: HistoricalLandslideEvent['landslideType'][] = [
  'Slide',
  'Debris Flow',
  'Rockfall',
  'Slump',
  'Complex',
];

export function HistoricalDatabasePage({
  events,
  globalState,
  totalCount,
  stateCounts,
  role = 'visitor',
  onImported,
}: HistoricalDatabasePageProps) {
  const { dict, t, tLookup } = useI18n();
  const [search, setSearch] = useState('');
  const [stateFilter, setStateFilter] = useState(globalState);
  const [yearFilter, setYearFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [offset, setOffset] = useState(0);
  const [selectedEvent, setSelectedEvent] = useState<HistoricalLandslideEvent | null>(null);

  const [serverRows, setServerRows] = useState<HistoricalLandslideEvent[]>(events);
  const [serverTotal, setServerTotal] = useState<number>(totalCount || events.length);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<LandslideImportResult | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const effectiveState = stateFilter === 'ALL' && globalState !== 'ALL' ? globalState : stateFilter;

  useEffect(() => {
    setOffset(0);
  }, [effectiveState, yearFilter, typeFilter, search]);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const res = await fetchLandslides({
          state: effectiveState,
          type: typeFilter,
          year: yearFilter,
          search,
          limit: PAGE_SIZE,
          offset,
        });
        if (!active) return;
        setServerRows(res.events);
        setServerTotal(res.total);
      } catch (err) {
        if (!active) return;
        setErrorMsg(err instanceof Error ? err.message : 'Data unavailable — unable to load past landslide records.');
      } finally {
        if (active) setLoading(false);
      }
    }, 200);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [effectiveState, yearFilter, typeFilter, search, offset, reloadTick]);

  const states = useMemo(() => {
    if (stateCounts.length > 0) return stateCounts.map((s) => s.state).sort();
    return Array.from(new Set(events.map((e) => e.state))).sort();
  }, [stateCounts, events]);

  const years = useMemo(() => {
    const yrs = new Set<number>();
    for (let y = 2025; y >= 1990; y -= 1) yrs.add(y);
    events.forEach((e) => {
      if (e.year) yrs.add(e.year);
    });
    return Array.from(yrs)
      .sort((a, b) => b - a)
      .map(String);
  }, [events]);

  const buildRows = () => ({
    headers: [
      dict.history.colEventId,
      'GSI Slide No',
      dict.common.location,
      dict.common.state,
      dict.common.district,
      dict.common.coordinates + ' (Lat)',
      dict.common.coordinates + ' (Lng)',
      dict.common.date,
      dict.common.year,
      dict.common.type,
      dict.history.colMaterial,
      dict.history.modalTypeMovement,
      'Geology',
      'Triggering',
      dict.common.source,
      dict.history.modalVerification,
    ],
    rows: serverRows.map((e) => [
      e.id,
      e.slideNo ?? '',
      e.location,
      tLookup('states', e.state),
      e.district,
      e.lat,
      e.lng,
      e.eventDate ?? dict.common.unavailable,
      e.year ?? dict.common.unavailable,
      tLookup('landslideTypes', e.landslideType),
      tLookup('materials', e.material),
      tLookup('movements', e.movementType),
      e.geology ?? '',
      e.triggering ?? '',
      e.dataSource,
      e.verificationStatus,
    ]),
  });

  const handleCsv = () => {
    const { headers, rows } = buildRows();
    exportToCsv('parvatraksha_gsi_landslides_page', headers, rows);
  };

  const handleExcel = () => {
    const { headers, rows } = buildRows();
    exportToExcel('parvatraksha_gsi_landslides_page', dict.history.title, headers, rows);
  };

  const handleImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setErrorMsg('File exceeds 5 MB limit.');
      return;
    }
    setImporting(true);
    setErrorMsg(null);
    setImportResult(null);
    try {
      const lower = file.name.toLowerCase();
      let res: LandslideImportResult;
      if (lower.endsWith('.csv')) {
        const csvText = await file.text();
        res = await importLandslidesApi({ filename: file.name, csvText });
      } else if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
        const buf = await file.arrayBuffer();
        const wb = XLSX.read(buf, { type: 'array' });
        const sheetName = wb.SheetNames[0];
        if (!sheetName) throw new Error('Workbook contains no sheets.');
        const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[sheetName], {
          defval: '',
        });
        if (rows.length > 2000) {
          throw new Error('Excel imports are limited to 2,000 rows per upload.');
        }
        res = await importLandslidesApi({ filename: file.name, rows });
      } else {
        throw new Error('Unsupported file format. Upload a .csv, .xlsx, or .xls file.');
      }
      setImportResult(res);
      setOffset(0);
      setReloadTick((n) => n + 1);
      onImported?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Bulk import failed.');
    } finally {
      setImporting(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(serverTotal / PAGE_SIZE));
  const currentPage = Math.floor(offset / PAGE_SIZE) + 1;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#183D32] tracking-tight">
            {dict.history.title}
          </h1>
          <p className="text-sm text-[#4B5B52] mt-1 max-w-3xl">
            Historical records from the Geological Survey of India (GSI) ({totalCount.toLocaleString()} records across Northeast India).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {role === 'admin' && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.xlsx,.xls"
                className="hidden"
                onChange={(e) => void handleImportFile(e)}
              />
              <button
                type="button"
                disabled={importing}
                onClick={() => fileInputRef.current?.click()}
                className="px-3 py-2 text-xs font-medium bg-[#183D32] hover:bg-[#214F41] text-white rounded-md inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
              >
                <Upload className="w-3.5 h-3.5" /> {importing ? 'Importing…' : 'Import CSV / Excel'}
              </button>
            </>
          )}
          <button
            type="button"
            onClick={handleCsv}
            className="px-3 py-2 text-xs font-medium bg-white border border-[#D9DED8] rounded-md text-[#1D2B24] hover:bg-[#FAF8F2] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" /> {dict.common.csv}
          </button>
          <button
            type="button"
            onClick={handleExcel}
            className="px-3 py-2 text-xs font-medium bg-[#477A5C] hover:bg-[#3A664C] text-white rounded-md inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" /> {dict.common.downloadExcel}
          </button>
        </div>
      </div>

      {importResult && (
        <div className="p-3 bg-[#E6F2EB] border border-[#3D9565]/30 rounded-md text-xs text-[#235B3C] space-y-1">
          <div>
            <strong>Import complete:</strong> {importResult.inserted} inserted, {importResult.duplicatesSkipped} duplicates skipped, {importResult.invalidRows} invalid rows.
          </div>
          {importResult.sampleErrors.length > 0 && (
            <ul className="list-disc pl-5 text-[11px] text-[#7A5E08]">
              {importResult.sampleErrors.map((err, i) => (
                <li key={i}>{err}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Filters */}
      <div className="bg-white border border-[#D9DED8] rounded-lg p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-[#6C7B72] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={dict.history.searchPlaceholder}
            className="w-full h-9 pl-9 pr-3 text-xs bg-[#FAF8F2] border border-[#D9DED8] rounded-md text-[#1D2B24]"
          />
        </div>
        <select
          value={stateFilter}
          onChange={(e) => setStateFilter(e.target.value)}
          aria-label={dict.common.state}
          className="h-9 px-2.5 text-xs bg-[#FAF8F2] border border-[#D9DED8] rounded-md"
        >
          <option value="ALL">{dict.history.allStates}</option>
          {states.map((s) => {
            const c = stateCounts.find((x) => x.state === s)?.count;
            return (
              <option key={s} value={s}>
                {tLookup('states', s)}{c !== undefined ? ` (${c.toLocaleString()})` : ''}
              </option>
            );
          })}
        </select>
        <select
          value={yearFilter}
          onChange={(e) => setYearFilter(e.target.value)}
          aria-label={dict.common.year}
          className="h-9 px-2.5 text-xs bg-[#FAF8F2] border border-[#D9DED8] rounded-md"
        >
          <option value="ALL">{dict.history.allYears}</option>
          {years.map((y) => (
            <option key={y} value={y}>{y}</option>
          ))}
        </select>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          aria-label={dict.common.type}
          className="h-9 px-2.5 text-xs bg-[#FAF8F2] border border-[#D9DED8] rounded-md"
        >
          <option value="ALL">{dict.history.allTypes}</option>
          {KNOWN_TYPES.map((tp) => (
            <option key={tp} value={tp}>{tLookup('landslideTypes', tp)}</option>
          ))}
        </select>
        <span className="text-xs text-[#6C7B72] font-mono tabular-nums ml-auto">
          {t('common.records', { count: serverTotal.toLocaleString() })}
        </span>
      </div>

      {errorMsg && (
        <div className="p-3 bg-[#F9E7E7] border border-[#C94040]/30 rounded-md text-xs text-[#8E2424]">
          {errorMsg}
        </div>
      )}

      {/* Table */}
      <div className="bg-white border border-[#D9DED8] rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead>
              <tr className="bg-[#FAF8F2] border-b border-[#D9DED8] text-[12px] text-[#4B5B52]">
                <th className="py-2.5 px-4 font-medium">{dict.history.colEventId}</th>
                <th className="py-2.5 px-3 font-medium">{dict.common.location}</th>
                <th className="py-2.5 px-3 font-medium">{dict.dashboard.colStateDistrict}</th>
                <th className="py-2.5 px-3 font-medium">{dict.history.colEventDate}</th>
                <th className="py-2.5 px-3 font-medium">{dict.common.type}</th>
                <th className="py-2.5 px-3 font-medium">{dict.history.colMaterial}</th>
                <th className="py-2.5 px-3 font-medium">Triggering</th>
                <th className="py-2.5 px-4 font-medium">{dict.common.status}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D9DED8]/70">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-xs text-[#6C7B72]">
                    Loading past landslide records…
                  </td>
                </tr>
              ) : serverRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-xs text-[#6C7B72]">
                    {dict.history.empty}
                  </td>
                </tr>
              ) : (
                serverRows.map((ev) => (
                  <tr
                    key={ev.id}
                    onClick={() => setSelectedEvent(ev)}
                    className="hover:bg-[#FAF8F2] cursor-pointer transition-colors"
                  >
                    <td className="py-3 px-4 font-mono text-xs text-[#477A5C] font-medium whitespace-nowrap">
                      {ev.slideNo || ev.id}
                    </td>
                    <td className="py-3 px-3 font-medium text-[#183D32] max-w-[240px] truncate">{ev.location}</td>
                    <td className="py-3 px-3 text-[#4B5B52]">{tLookup('states', ev.state)} · {ev.district}</td>
                    <td className="py-3 px-3 font-mono tabular-nums text-xs text-[#4B5B52] whitespace-nowrap">
                      {ev.eventDate ?? (ev.year ? `${ev.year} (${dict.common.exactNA})` : dict.common.unavailable)}
                    </td>
                    <td className="py-3 px-3 text-[#1D2B24] whitespace-nowrap">{tLookup('landslideTypes', ev.landslideType)}</td>
                    <td className="py-3 px-3 text-[#4B5B52] whitespace-nowrap">{tLookup('materials', ev.material)}</td>
                    <td className="py-3 px-3 text-xs text-[#6C7B72] max-w-[160px] truncate">
                      {ev.triggering || dict.common.unavailable}
                    </td>
                    <td className="py-3 px-4 text-xs font-medium whitespace-nowrap">
                      <span className={ev.dataKind === 'real_historical' ? 'text-[#235B3C]' : 'text-[#87664D]'}>
                        {ev.dataKind === 'real_historical' ? 'Real Historical' : ev.verificationStatus}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-4 py-3 border-t border-[#D9DED8] bg-[#FAF8F2] flex items-center justify-between text-xs text-[#4B5B52]">
          <span className="font-mono tabular-nums">
            Showing {serverTotal === 0 ? 0 : offset + 1}–{Math.min(offset + PAGE_SIZE, serverTotal)} of {serverTotal.toLocaleString()}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={offset === 0 || loading}
              onClick={() => setOffset((o) => Math.max(0, o - PAGE_SIZE))}
              className="px-2.5 py-1.5 bg-white border border-[#D9DED8] rounded-md disabled:opacity-40 inline-flex items-center gap-1 hover:bg-[#ECE8DD]"
            >
              <ChevronLeft className="w-3.5 h-3.5" /> Prev
            </button>
            <span className="font-mono tabular-nums">
              Page {currentPage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={offset + PAGE_SIZE >= serverTotal || loading}
              onClick={() => setOffset((o) => o + PAGE_SIZE)}
              className="px-2.5 py-1.5 bg-white border border-[#D9DED8] rounded-md disabled:opacity-40 inline-flex items-center gap-1 hover:bg-[#ECE8DD]"
            >
              Next <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Record Detail Modal */}
      {selectedEvent && (
        <div
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="event-modal-title"
          onClick={() => setSelectedEvent(null)}
        >
          <div
            className="bg-[#FAF8F2] border border-[#D9DED8] rounded-lg max-w-xl w-full p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-mono text-[#477A5C] font-medium">
                  {selectedEvent.slideNo || selectedEvent.id} · Real Historical Record
                </div>
                <h2 id="event-modal-title" className="text-lg font-bold text-[#183D32] mt-0.5">
                  {selectedEvent.location}
                </h2>
                <div className="text-xs text-[#4B5B52]">
                  {selectedEvent.district}, {tLookup('states', selectedEvent.state)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEvent(null)}
                className="p-1.5 text-[#4B5B52] hover:bg-[#ECE8DD] rounded-md"
                aria-label={dict.history.modalCloseAria}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <dl className="grid grid-cols-2 gap-3 text-xs pt-3 border-t border-[#D9DED8]">
              <div>
                <dt className="text-[#6C7B72]">{dict.history.modalCoords}</dt>
                <dd className="font-mono tabular-nums text-[#1D2B24]">
                  {selectedEvent.lat.toFixed(5)}°N, {selectedEvent.lng.toFixed(5)}°E
                </dd>
              </div>
              <div>
                <dt className="text-[#6C7B72]">{dict.history.colEventDate}</dt>
                <dd className="font-mono tabular-nums text-[#1D2B24]">
                  {selectedEvent.eventDate ?? (selectedEvent.year ? t('history.modalExactUnavail', { year: selectedEvent.year }) : dict.common.unavailable)}
                </dd>
              </div>
              <div>
                <dt className="text-[#6C7B72]">{dict.history.modalTypeMovement}</dt>
                <dd className="text-[#1D2B24]">
                  {tLookup('landslideTypes', selectedEvent.landslideType)} · {tLookup('movements', selectedEvent.movementType)}
                </dd>
              </div>
              <div>
                <dt className="text-[#6C7B72]">{dict.history.modalMaterial}</dt>
                <dd className="text-[#1D2B24]">{tLookup('materials', selectedEvent.material)}</dd>
              </div>
              <div>
                <dt className="text-[#6C7B72]">{dict.history.modalCorridor}</dt>
                <dd className="text-[#1D2B24]">{selectedEvent.corridorAffected}</dd>
              </div>
              <div>
                <dt className="text-[#6C7B72]">Triggering / Activity</dt>
                <dd className="text-[#1D2B24]">
                  {selectedEvent.triggering || dict.common.unavailable}
                  {selectedEvent.activity ? ` · ${selectedEvent.activity}` : ''}
                </dd>
              </div>
              {selectedEvent.geology && (
                <div className="col-span-2">
                  <dt className="text-[#6C7B72]">Geology & Geomorphology</dt>
                  <dd className="text-[#1D2B24]">
                    {selectedEvent.geology}
                    {selectedEvent.geomorphology ? ` — ${selectedEvent.geomorphology}` : ''}
                  </dd>
                </div>
              )}
              {(selectedEvent.infrastructureAffected || selectedEvent.personsDeath || selectedEvent.peopleAffected) && (
                <div className="col-span-2">
                  <dt className="text-[#6C7B72]">Recorded Impact</dt>
                  <dd className="text-[#1D2B24]">
                    {[
                      selectedEvent.infrastructureAffected && `Infra: ${selectedEvent.infrastructureAffected}`,
                      selectedEvent.personsDeath && `Fatalities: ${selectedEvent.personsDeath}`,
                      selectedEvent.peopleAffected && `Affected: ${selectedEvent.peopleAffected}`,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </dd>
                </div>
              )}
            </dl>

            <div className="pt-3 border-t border-[#D9DED8] space-y-1.5 text-xs">
              <div className="font-semibold text-[#183D32]">{dict.history.modalContext}</div>
              <p className="text-[#4B5B52] leading-relaxed">{selectedEvent.notes}</p>
              {selectedEvent.citation && (
                <p className="text-[11px] text-[#4B5B52]">
                  <strong>Citation:</strong> {selectedEvent.citation}
                </p>
              )}
              <div className="text-[11px] text-[#6C7B72] pt-2">
                {dict.common.source}: {selectedEvent.dataSource} · {selectedEvent.spatialResolution ?? 'Point geometry (EPSG:4326)'}
                {selectedEvent.temporalCoverage ? ` · ${selectedEvent.temporalCoverage}` : ''}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
