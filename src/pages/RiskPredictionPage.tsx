import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Info, RotateCcw, Save } from 'lucide-react';
import { RiskIndicator } from '../components/RiskIndicator';
import { useI18n } from '../i18n';
import {
  GEOLOGY_OPTIONS,
  LANDCOVER_OPTIONS,
  SOIL_OPTIONS,
  calculateRiskAssessment,
  type RiskInputParameters,
} from '../lib/riskEngine';
import type { MonitoredLocation, PredictionHistoryEntry } from '../types/parvatraksha';

interface RiskPredictionPageProps {
  locations: MonitoredLocation[];
  preselectedLocation: MonitoredLocation | null;
  predictionHistory: PredictionHistoryEntry[];
  onSavePrediction: (entry: PredictionHistoryEntry) => void;
}

export function RiskPredictionPage({
  locations,
  preselectedLocation,
  predictionHistory,
  onSavePrediction,
}: RiskPredictionPageProps) {
  const { t, dict, tLookup } = useI18n();
  const defaultLoc = preselectedLocation ?? locations[0];
  const [selectedLocId, setSelectedLocId] = useState<string>(defaultLoc?.id ?? '');
  const [params, setParams] = useState<RiskInputParameters>({
    rainfall24hMm: defaultLoc?.rainfall24hMm ?? 58,
    rainfall72hMm: defaultLoc?.rainfall72hMm ?? 132,
    antecedent7dMm: defaultLoc?.antecedent7dMm ?? 196,
    slopeDeg: defaultLoc?.slopeDeg ?? 34,
    elevationM: defaultLoc?.elevationM ?? 1650,
    soilType: defaultLoc?.soilType ?? SOIL_OPTIONS[0],
    geology: defaultLoc?.geology ?? GEOLOGY_OPTIONS[0],
    landCover: defaultLoc?.landCover ?? LANDCOVER_OPTIONS[0],
    drainageIndex: defaultLoc?.drainageIndex ?? 70,
    historicalCount: defaultLoc?.historicalCount ?? 10,
    ndvi: defaultLoc?.ndvi ?? 0.52,
  });

  useEffect(() => {
    if (!preselectedLocation) return;
    setSelectedLocId(preselectedLocation.id);
    setParams({
      rainfall24hMm: preselectedLocation.rainfall24hMm,
      rainfall72hMm: preselectedLocation.rainfall72hMm,
      antecedent7dMm: preselectedLocation.antecedent7dMm,
      slopeDeg: preselectedLocation.slopeDeg,
      elevationM: preselectedLocation.elevationM,
      soilType: preselectedLocation.soilType,
      geology: preselectedLocation.geology,
      landCover: preselectedLocation.landCover,
      drainageIndex: preselectedLocation.drainageIndex,
      historicalCount: preselectedLocation.historicalCount,
      ndvi: preselectedLocation.ndvi,
    });
  }, [preselectedLocation]);

  const activeLoc = locations.find((l) => l.id === selectedLocId) ?? locations[0];
  const result = useMemo(() => calculateRiskAssessment(params), [params]);

  const localizedFactors = useMemo(
    () =>
      result.factors.map((f) => ({
        ...f,
        label: (dict.prediction.factorNames as Record<string, string>)[f.factor] ?? f.factor,
      })),
    [result.factors, dict.prediction.factorNames]
  );

  const localizedPrecautions =
    result.riskLevel === 'very-high'
      ? dict.prediction.precautions.veryHigh
      : result.riskLevel === 'high'
        ? dict.prediction.precautions.high
        : result.riskLevel === 'moderate'
          ? dict.prediction.precautions.moderate
          : dict.prediction.precautions.low;

  const handleLoadLocation = (id: string) => {
    setSelectedLocId(id);
    const loc = locations.find((l) => l.id === id);
    if (!loc) return;
    setParams({
      rainfall24hMm: loc.rainfall24hMm,
      rainfall72hMm: loc.rainfall72hMm,
      antecedent7dMm: loc.antecedent7dMm,
      slopeDeg: loc.slopeDeg,
      elevationM: loc.elevationM,
      soilType: loc.soilType,
      geology: loc.geology,
      landCover: loc.landCover,
      drainageIndex: loc.drainageIndex,
      historicalCount: loc.historicalCount,
      ndvi: loc.ndvi,
    });
  };

  const handleSaveRun = () => {
    if (!activeLoc) return;
    onSavePrediction({
      id: `PRED-${Date.now()}`,
      createdAt: new Date().toLocaleString(),
      locationName: activeLoc.name,
      state: activeLoc.state,
      district: activeLoc.district,
      susceptibilityScore: result.susceptibilityScore,
      shortTermScore: result.shortTermWarningScore,
      riskLevel: result.riskLevel,
      rainfall24hMm: params.rainfall24hMm,
      rainfall72hMm: params.rainfall72hMm,
      slopeDeg: params.slopeDeg,
      completenessPct: result.parameterCompletenessPct,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#183D32] tracking-tight">
            {t('prediction.title')}
          </h1>
          <p className="text-sm text-[#4B5B52] mt-1 max-w-3xl">
            {t('prediction.subtitlePrefix')}{' '}
            <strong className="font-semibold text-[#183D32]">{t('prediction.subtitleSusceptibility')}</strong>{' '}
            {t('prediction.subtitleMid')}{' '}
            <strong className="font-semibold text-[#183D32]">{t('prediction.subtitleTrigger')}</strong>{' '}
            {t('prediction.subtitleSuffix')}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => activeLoc && handleLoadLocation(activeLoc.id)}
            className="px-3 py-2 text-xs font-medium bg-white border border-[#D9DED8] rounded-md text-[#1D2B24] hover:bg-[#FAF8F2] inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" /> {t('prediction.resetBaseline')}
          </button>
          <button
            type="button"
            onClick={handleSaveRun}
            className="px-4 py-2 text-xs font-medium bg-[#477A5C] hover:bg-[#3A664C] text-white rounded-md inline-flex items-center gap-1.5"
          >
            <Save className="w-3.5 h-3.5" /> {t('prediction.saveRun')}
          </button>
        </div>
      </div>

      <div className="bg-[#FAF8F2] border border-[#D9DED8] rounded-lg px-4 py-3 text-xs text-[#4B5B52] flex items-start gap-2.5">
        <Info className="w-4 h-4 text-[#87664D] shrink-0 mt-0.5" aria-hidden="true" />
        <div>
          <strong className="text-[#183D32]">Baseline Data:</strong> Area height, slope, rainfall, and past landslide counts come from live weather feeds and historical records. Adjusting the sliders tests “what-if” scenarios only. Technical accuracy details are in Research &amp; Tech.
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-5 bg-white border border-[#D9DED8] rounded-lg p-5 space-y-5">
          <div>
            <label htmlFor="pred-loc" className="block text-xs font-semibold text-[#183D32] mb-1.5">
              {t('prediction.presetLabel')}
            </label>
            <select
              id="pred-loc"
              value={selectedLocId}
              onChange={(e) => handleLoadLocation(e.target.value)}
              className="w-full h-9 px-3 text-sm bg-[#FAF8F2] border border-[#D9DED8] rounded-md text-[#1D2B24]"
            >
              {locations.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.name} — {loc.district}, {tLookup('states', loc.state)}
                </option>
              ))}
            </select>
          </div>

          <div className="pt-3 border-t border-[#D9DED8]/70 space-y-3.5">
            <h2 className="text-xs font-semibold text-[#87664D]">{t('prediction.dynamicHeading')}</h2>
            {[
              ['rainfall24hMm', t('prediction.rain24h'), 0, 200],
              ['rainfall72hMm', t('prediction.rain72h'), 0, 400],
              ['antecedent7dMm', t('prediction.rain7d'), 0, 600],
            ].map(([key, label, min, max]) => {
              const k = key as 'rainfall24hMm' | 'rainfall72hMm' | 'antecedent7dMm';
              return (
                <div key={k}>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-[#4B5B52]">{label as string}</span>
                    <span className="font-mono tabular-nums font-medium text-[#183D32]">
                      {params[k]} {t('common.mm')}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={min as number}
                    max={max as number}
                    value={params[k]}
                    onChange={(e) => setParams((p) => ({ ...p, [k]: Number(e.target.value) }))}
                    className="w-full accent-[#477A5C]"
                  />
                </div>
              );
            })}
          </div>

          <div className="pt-3 border-t border-[#D9DED8]/70 space-y-3.5">
            <h2 className="text-xs font-semibold text-[#477A5C]">{t('prediction.terrainHeading')}</h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-[#4B5B52]">{t('prediction.slopeAngle')}</span>
                  <span className="font-mono tabular-nums font-medium">{params.slopeDeg}°</span>
                </div>
                <input type="range" min={5} max={60} value={params.slopeDeg} onChange={(e) => setParams((p) => ({ ...p, slopeDeg: Number(e.target.value) }))} className="w-full accent-[#183D32]" />
              </div>
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-[#4B5B52]">{t('prediction.elevation')}</span>
                  <span className="font-mono tabular-nums font-medium">{params.elevationM}m</span>
                </div>
                <input type="range" min={100} max={4500} step={50} value={params.elevationM} onChange={(e) => setParams((p) => ({ ...p, elevationM: Number(e.target.value) }))} className="w-full accent-[#183D32]" />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-[#4B5B52]">{t('prediction.drainageImpedance')}</span>
                  <span className="font-mono tabular-nums font-medium">{params.drainageIndex}</span>
                </div>
                <input type="range" min={10} max={100} value={params.drainageIndex} onChange={(e) => setParams((p) => ({ ...p, drainageIndex: Number(e.target.value) }))} className="w-full accent-[#183D32]" />
              </div>
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-[#4B5B52]">{t('prediction.ndviLabel')}</span>
                  <span className="font-mono tabular-nums font-medium">{params.ndvi.toFixed(2)}</span>
                </div>
                <input type="range" min={0.1} max={0.95} step={0.01} value={params.ndvi} onChange={(e) => setParams((p) => ({ ...p, ndvi: Number(e.target.value) }))} className="w-full accent-[#183D32]" />
              </div>
            </div>

            <div>
              <label className="block text-xs text-[#4B5B52] mb-1">{t('prediction.soilCharacteristics')}</label>
              <select value={params.soilType} onChange={(e) => setParams((p) => ({ ...p, soilType: e.target.value }))} className="w-full h-9 px-2.5 text-xs bg-[#FAF8F2] border border-[#D9DED8] rounded-md">
                {SOIL_OPTIONS.map((o) => <option key={o}>{o}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#4B5B52] mb-1">{t('prediction.geologyConditions')}</label>
              <select value={params.geology} onChange={(e) => setParams((p) => ({ ...p, geology: e.target.value }))} className="w-full h-9 px-2.5 text-xs bg-[#FAF8F2] border border-[#D9DED8] rounded-md">
                {GEOLOGY_OPTIONS.map((o) => <option key={o}>{o}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#4B5B52] mb-1">{t('prediction.landCover')}</label>
              <select value={params.landCover} onChange={(e) => setParams((p) => ({ ...p, landCover: e.target.value }))} className="w-full h-9 px-2.5 text-xs bg-[#FAF8F2] border border-[#D9DED8] rounded-md">
                {LANDCOVER_OPTIONS.map((o) => <option key={o}>{o}</option>)}
              </select>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 space-y-5">
          <div className="bg-white border border-[#D9DED8] rounded-lg p-5">
            <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#D9DED8]/70">
              <div>
                <div className="text-xs text-[#6C7B72]">{t('prediction.resultLabel')}</div>
                <h2 className="text-lg font-semibold text-[#183D32] mt-0.5">
                  {activeLoc?.name ?? t('prediction.customScenario')}
                </h2>
                <div className="text-xs text-[#4B5B52]">
                  {activeLoc ? `${activeLoc.district}, ${tLookup('states', activeLoc.state)}` : t('prediction.customInputs')} · {t('prediction.completeness', { pct: result.parameterCompletenessPct })}
                </div>
                <div className="text-[11px] font-mono text-[#6C7B72] mt-1">
                  Model version: v1-gsi-copernicus-openmeteo · Assessed: {new Date().toLocaleString()}
                </div>
              </div>
              <RiskIndicator level={result.riskLevel} showIcon />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 pt-4">
              <div>
                <div className="text-xs text-[#6C7B72]">{t('prediction.terrainSusceptibility')}</div>
                <div className="font-mono tabular-nums text-3xl font-bold text-[#183D32] mt-1">
                  {result.susceptibilityScore}<span className="text-sm font-normal text-[#6C7B72]">/100</span>
                </div>
                <div className="text-[11px] text-[#6C7B72] mt-1">{t('prediction.terrainSub')}</div>
              </div>
              <div>
                <div className="text-xs text-[#6C7B72]">{t('prediction.triggerIndex')}</div>
                <div className="font-mono tabular-nums text-3xl font-bold text-[#87664D] mt-1">
                  {result.shortTermWarningScore}<span className="text-sm font-normal text-[#6C7B72]">/100</span>
                </div>
                <div className="text-[11px] text-[#6C7B72] mt-1">{t('prediction.triggerSub')}</div>
              </div>
              <div>
                <div className="text-xs text-[#6C7B72]">{t('prediction.modelConfidence')}</div>
                <div className="text-sm font-semibold text-[#4B5B52] mt-2">{t('prediction.notCalibrated')}</div>
                <div className="text-[11px] text-[#6C7B72] mt-1">{t('prediction.notCalibratedSub')}</div>
              </div>
            </div>
          </div>

          <div className="bg-white border border-[#D9DED8] rounded-lg p-5">
            <h3 className="text-base font-semibold text-[#183D32]">{t('prediction.factorsTitle')}</h3>
            <p className="text-xs text-[#6C7B72] mb-4">{t('prediction.factorsSub')}</p>
            <div className="h-[250px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={localizedFactors} layout="vertical" margin={{ top: 4, right: 18, left: 10, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E9E4" horizontal={false} />
                  <XAxis type="number" unit="%" tick={{ fontSize: 11, fill: '#4B5B52' }} axisLine={false} tickLine={false} />
                  <YAxis dataKey="label" type="category" width={170} tick={{ fontSize: 11, fill: '#1D2B24' }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ backgroundColor: '#FAF8F2', border: '1px solid #D9DED8', borderRadius: 6, fontSize: 12 }} />
                  <Bar dataKey="contributionPct" name={t('prediction.relativeWeight')} fill="#477A5C" radius={[0, 3, 3, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white border border-[#D9DED8] rounded-lg p-5">
            <h3 className="text-base font-semibold text-[#183D32] mb-2">{t('prediction.precautionsTitle')}</h3>
            <ul className="space-y-2 text-[13px] text-[#4B5B52] list-disc pl-5">
              {localizedPrecautions.map((p, i) => (
                <li key={i} className="leading-relaxed">{p}</li>
              ))}
            </ul>
            <p className="text-[11px] text-[#6C7B72] mt-4 pt-3 border-t border-[#D9DED8]/70">
              {t('prediction.methodologyNote')}
            </p>
          </div>
        </div>
      </div>

      <div className="bg-white border border-[#D9DED8] rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#D9DED8] flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#183D32]">{t('prediction.historyTitle')}</h3>
          <span className="font-mono tabular-nums text-xs text-[#6C7B72]">
            {t('common.runsCount', { count: predictionHistory.length })}
          </span>
        </div>
        {predictionHistory.length === 0 ? (
          <div className="p-6 text-center text-xs text-[#6C7B72]">{t('prediction.historyEmpty')}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[12.5px]">
              <thead>
                <tr className="bg-[#FAF8F2] border-b border-[#D9DED8] text-[#4B5B52]">
                  <th className="py-2 px-4 font-medium">{t('prediction.colSavedAt')}</th>
                  <th className="py-2 px-3 font-medium">{t('common.location')}</th>
                  <th className="py-2 px-3 font-medium text-right">{t('prediction.colRainPair')}</th>
                  <th className="py-2 px-3 font-medium text-right">{t('dashboard.colSlope')}</th>
                  <th className="py-2 px-3 font-medium text-right">{t('dashboard.colSusceptibility')}</th>
                  <th className="py-2 px-3 font-medium text-right">{t('dashboard.colTriggerScore')}</th>
                  <th className="py-2 px-4 font-medium">{t('prediction.colClass')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D9DED8]/60">
                {predictionHistory.map((h) => (
                  <tr key={h.id}>
                    <td className="py-2.5 px-4 text-[#6C7B72] font-mono tabular-nums">{h.createdAt}</td>
                    <td className="py-2.5 px-3 font-medium text-[#183D32]">{h.locationName} ({h.district})</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">{h.rainfall24hMm} / {h.rainfall72hMm} {t('common.mm')}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">{h.slopeDeg}°</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">{h.susceptibilityScore}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold">{h.shortTermScore}</td>
                    <td className="py-2.5 px-4"><RiskIndicator level={h.riskLevel} compact /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
