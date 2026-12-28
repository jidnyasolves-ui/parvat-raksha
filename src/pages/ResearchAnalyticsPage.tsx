import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ExternalLink } from 'lucide-react';
import { useI18n } from '../i18n';
import {
  fetchSatelliteObservations,
  type MlMetricsResponse,
  type MlModelRun,
  type SatelliteObservationRecord,
  type SeasonalTrendPoint,
  type StateCount,
} from '../lib/api';
import type { MonitoredLocation } from '../types/parvatraksha';

interface ResearchAnalyticsPageProps {
  locations: MonitoredLocation[];
  stateCounts: StateCount[];
  totalHistoricalLandslides: number;
  seasonalSeries: SeasonalTrendPoint[];
  mlMetrics: MlMetricsResponse | null;
}

function recomputeMetrics(run: MlModelRun, threshold: number) {
  const preds = Array.isArray(run.testPredictions) ? run.testPredictions : [];
  if (preds.length === 0) {
    return {
      tp: run.tp,
      fp: run.fp,
      tn: run.tn,
      fn: run.fn,
      accuracy: run.accuracy,
      precision: run.precisionScore,
      recall: run.recallScore,
      f1: run.f1Score,
      sampleSize: run.testSize,
    };
  }
  let tp = 0;
  let fp = 0;
  let tn = 0;
  let fn = 0;
  for (const p of preds) {
    const predPos = p.yProb >= threshold ? 1 : 0;
    if (predPos === 1 && p.yTrue === 1) tp += 1;
    else if (predPos === 1 && p.yTrue === 0) fp += 1;
    else if (predPos === 0 && p.yTrue === 0) tn += 1;
    else fn += 1;
  }
  const total = tp + fp + tn + fn || 1;
  const accuracy = (tp + tn) / total;
  const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
  const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
  return { tp, fp, tn, fn, accuracy, precision, recall, f1, sampleSize: total };
}

function ModelEvaluationCard({
  title,
  run,
  dict,
}: {
  title: string;
  run: MlModelRun;
  dict: ReturnType<typeof useI18n>['dict'];
}) {
  const [threshold, setThreshold] = useState(run.threshold || 0.5);
  const evalRes = useMemo(() => recomputeMetrics(run, threshold), [run, threshold]);

  const featureChart = useMemo(() => {
    const list = Array.isArray(run.featureImportances) ? run.featureImportances : [];
    return list.map((fw) => ({
      label: fw.feature,
      weight: Number(((fw.importance ?? fw.weight ?? Math.abs(fw.coefficient ?? 0)) * (Math.max(...list.map((x) => x.importance ?? x.weight ?? 0)) <= 1 ? 100 : 1)).toFixed(1)),
    }));
  }, [run.featureImportances]);

  return (
    <div className="bg-white border border-[#D9DED8] rounded-lg p-5 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#D9DED8]/70 pb-4">
        <div className="max-w-2xl">
          <div className="text-[11px] font-medium text-[#235B3C] mb-0.5">
            Real-Data Model · {run.algorithm} · {run.framework}
          </div>
          <h2 className="text-base font-semibold text-[#183D32]">
            {title} (Held-out Test N = {evalRes.sampleSize} · Train N = {run.trainSize})
          </h2>
          <p className="text-xs text-[#6C7B72] mt-1">{run.datasetProvenance}</p>
        </div>
        <div className="w-full sm:w-64">
          <div className="flex justify-between text-xs mb-1">
            <span className="text-[#4B5B52]">{dict.research.decisionThreshold}</span>
            <span className="font-mono tabular-nums font-semibold text-[#183D32]">
              {threshold.toFixed(2)}
            </span>
          </div>
          <input
            type="range"
            min={0.15}
            max={0.9}
            step={0.01}
            value={threshold}
            onChange={(e) => setThreshold(Number(e.target.value))}
            className="w-full accent-[#183D32]"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-[#FAF8F2] border border-[#D9DED8] rounded-md p-3.5">
          <div className="text-xs text-[#6C7B72]">{dict.research.accuracy}</div>
          <div className="font-mono tabular-nums text-xl font-bold text-[#183D32] mt-1">
            {(evalRes.accuracy * 100).toFixed(1)}%
          </div>
        </div>
        <div className="bg-[#FAF8F2] border border-[#D9DED8] rounded-md p-3.5">
          <div className="text-xs text-[#6C7B72]">{dict.research.precision}</div>
          <div className="font-mono tabular-nums text-xl font-bold text-[#183D32] mt-1">
            {(evalRes.precision * 100).toFixed(1)}%
          </div>
        </div>
        <div className="bg-[#FAF8F2] border border-[#D9DED8] rounded-md p-3.5">
          <div className="text-xs text-[#6C7B72]">{dict.research.recall}</div>
          <div className="font-mono tabular-nums text-xl font-bold text-[#183D32] mt-1">
            {(evalRes.recall * 100).toFixed(1)}%
          </div>
        </div>
        <div className="bg-[#FAF8F2] border border-[#D9DED8] rounded-md p-3.5">
          <div className="text-xs text-[#6C7B72]">{dict.research.f1Score}</div>
          <div className="font-mono tabular-nums text-xl font-bold text-[#183D32] mt-1">
            {(evalRes.f1 * 100).toFixed(1)}%
          </div>
        </div>
        <div className="bg-[#FAF8F2] border border-[#D9DED8] rounded-md p-3.5">
          <div className="text-xs text-[#6C7B72]">ROC-AUC</div>
          <div className="font-mono tabular-nums text-xl font-bold text-[#477A5C] mt-1">
            {run.rocAuc.toFixed(3)}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-5">
          <h3 className="text-sm font-semibold text-[#183D32] mb-2">{dict.research.confusionTitle}</h3>
          <table className="w-full text-center text-xs border border-[#D9DED8]">
            <thead>
              <tr className="bg-[#FAF8F2] text-[#4B5B52]">
                <th className="p-2.5 border border-[#D9DED8]">{dict.research.cmHeader}</th>
                <th className="p-2.5 border border-[#D9DED8]">{dict.research.cmPredPos}</th>
                <th className="p-2.5 border border-[#D9DED8]">{dict.research.cmPredNeg}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="p-2.5 font-medium bg-[#FAF8F2] border border-[#D9DED8]">{dict.research.cmActPos}</td>
                <td className="p-3 border border-[#D9DED8] bg-[#E6F2EB] font-mono tabular-nums font-bold text-[#235B3C]">
                  TP: {evalRes.tp}
                </td>
                <td className="p-3 border border-[#D9DED8] bg-[#F9E7E7] font-mono tabular-nums font-bold text-[#8E2424]">
                  FN: {evalRes.fn}
                </td>
              </tr>
              <tr>
                <td className="p-2.5 font-medium bg-[#FAF8F2] border border-[#D9DED8]">{dict.research.cmActNeg}</td>
                <td className="p-3 border border-[#D9DED8] bg-[#FBF4DC] font-mono tabular-nums font-bold text-[#7A5E08]">
                  FP: {evalRes.fp}
                </td>
                <td className="p-3 border border-[#D9DED8] bg-[#E6F2EB]/60 font-mono tabular-nums font-bold text-[#235B3C]">
                  TN: {evalRes.tn}
                </td>
              </tr>
            </tbody>
          </table>
          <div className="text-[11px] text-[#6C7B72] mt-2">
            Validation: {run.validationMethod} · Samples: {run.positiveSamples} pos / {run.negativeSamples} neg
          </div>
        </div>

        <div className="lg:col-span-7">
          <h3 className="text-sm font-semibold text-[#183D32] mb-2">{dict.research.featureTitle}</h3>
          <div className="h-[190px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={featureChart} layout="vertical" margin={{ top: 0, right: 16, left: 10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E9E4" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11, fill: '#4B5B52' }} axisLine={false} tickLine={false} />
                <YAxis dataKey="label" type="category" width={175} tick={{ fontSize: 11, fill: '#1D2B24' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ backgroundColor: '#FAF8F2', border: '1px solid #D9DED8', borderRadius: 6, fontSize: 12 }} />
                <Bar dataKey="weight" name="Relative weight / importance" fill="#183D32" radius={[0, 3, 3, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="text-[11.5px] text-[#4B5B52] bg-[#FAF8F2] border border-[#D9DED8]/80 rounded-md p-3">
        <strong className="text-[#87664D]">Scientific Limitations:</strong> {run.limitationsNote}
      </div>
    </div>
  );
}

export function ResearchAnalyticsPage({
  locations,
  stateCounts,
  totalHistoricalLandslides,
  seasonalSeries,
  mlMetrics,
}: ResearchAnalyticsPageProps) {
  const { dict, tLookup } = useI18n();
  const [satObservations, setSatObservations] = useState<SatelliteObservationRecord[]>([]);
  const [satSource, setSatSource] = useState<string>('');

  useEffect(() => {
    let active = true;
    fetchSatelliteObservations()
      .then((res) => {
        if (!active) return;
        setSatObservations(res.observations ?? []);
        setSatSource(res.source ?? '');
      })
      .catch(() => {
        // non-fatal
      });
    return () => {
      active = false;
    };
  }, []);

  const localizedSeasonal = useMemo(
    () =>
      seasonalSeries.map((row) => ({
        ...row,
        monthLabel: tLookup('months', row.month),
      })),
    [seasonalSeries, tLookup]
  );

  const districtChart = useMemo(
    () =>
      [...locations]
        .sort((a, b) => b.shortTermWarningScore - a.shortTermWarningScore)
        .slice(0, 10)
        .map((l) => ({
          name: l.district,
          susceptibility: l.susceptibilityScore,
          trigger: l.shortTermWarningScore,
        })),
    [locations]
  );

  const stateBreakdown = useMemo(
    () =>
      stateCounts.map((sc) => ({
        state: tLookup('states', sc.state),
        count: sc.count,
      })),
    [stateCounts, tLookup]
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#183D32] tracking-tight">
          {dict.research.title}
        </h1>
        <p className="text-sm text-[#4B5B52] mt-1 max-w-3xl">
          Genuine held-out evaluation of separate terrain susceptibility and short-term rainfall trigger models trained on real PostGIS GSI records, Copernicus DEM terrain, and NASA POWER/Open-Meteo observations. No fabricated metrics or synthetic data.
        </p>
      </div>

      {/* Rainfall Seasonality & GSI State Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 bg-white border border-[#D9DED8] rounded-lg p-5">
          <h2 className="text-base font-semibold text-[#183D32]">
            NASA POWER Monthly Rainfall Seasonality (365-Day Real Archive)
          </h2>
          <p className="text-xs text-[#6C7B72] mb-4">
            Mean monthly precipitation across 14 monitored Northeast India stations (mm/month, real NASA POWER daily records).
          </p>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={localizedSeasonal} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E9E4" vertical={false} />
                <XAxis dataKey="monthLabel" tick={{ fontSize: 11, fill: '#4B5B52' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#4B5B52' }} axisLine={false} tickLine={false} unit=" mm" />
                <Tooltip contentStyle={{ backgroundColor: '#FAF8F2', border: '1px solid #D9DED8', borderRadius: 6, fontSize: 12 }} />
                <Bar dataKey="avgRainfallMm" name="Mean Monthly Rainfall (mm)" fill="#477A5C" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-6 bg-white border border-[#D9DED8] rounded-lg p-5">
          <h2 className="text-base font-semibold text-[#183D32]">
            {dict.research.stateTitle}
          </h2>
          <p className="text-xs text-[#6C7B72] mb-4">
            {totalHistoricalLandslides.toLocaleString()} real GSI landslide inventory records stored in PostgreSQL/PostGIS.
          </p>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stateBreakdown} layout="vertical" margin={{ top: 4, right: 16, left: 20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E9E4" horizontal={false} />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#4B5B52' }} axisLine={false} tickLine={false} />
                <YAxis dataKey="state" type="category" width={120} tick={{ fontSize: 11, fill: '#1D2B24' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ backgroundColor: '#FAF8F2', border: '1px solid #D9DED8', borderRadius: 6, fontSize: 12 }} />
                <Bar dataKey="count" name="GSI Records" fill="#87664D" radius={[0, 3, 3, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* District-wise Risk Comparison */}
      <div className="bg-white border border-[#D9DED8] rounded-lg p-5">
        <h2 className="text-base font-semibold text-[#183D32]">
          {dict.research.districtTitle}
        </h2>
        <p className="text-xs text-[#6C7B72] mb-4">
          {dict.research.districtSub}
        </p>
        <div className="h-[250px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={districtChart} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E9E4" vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#4B5B52' }} axisLine={false} tickLine={false} />
              <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#4B5B52' }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={{ backgroundColor: '#FAF8F2', border: '1px solid #D9DED8', borderRadius: 6, fontSize: 12 }} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar dataKey="susceptibility" name={dict.liveMap.susceptibility} fill="#477A5C" radius={[3, 3, 0, 0]} />
              <Bar dataKey="trigger" name={dict.liveMap.shortTermTrigger} fill="#E87936" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Genuine Real-Data ML Evaluations */}
      {mlMetrics?.susceptibility && (
        <ModelEvaluationCard
          title="Model 1 — Terrain Susceptibility (Static Geology & DEM)"
          run={mlMetrics.susceptibility}
          dict={dict}
        />
      )}

      {mlMetrics?.shortTermForecast && (
        <ModelEvaluationCard
          title="Model 2 — Short-Term Rainfall Trigger Exceedance"
          run={mlMetrics.shortTermForecast}
          dict={dict}
        />
      )}

      {!mlMetrics?.susceptibility && !mlMetrics?.shortTermForecast && (
        <div className="bg-white border border-[#D9DED8] rounded-lg p-6 text-xs text-[#6C7B72]">
          No trained ML evaluation runs found in PostgreSQL yet. Trigger model training from Settings & Admin (admin sign-in required) or run <code className="font-mono">python3 ml/train_models.py</code> with Scikit-learn & XGBoost installed locally.
        </div>
      )}

      {/* Live Copernicus Sentinel-2 L2A Satellite Observations Catalog */}
      <div className="bg-white border border-[#D9DED8] rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-[#D9DED8] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#183D32]">
              Copernicus Sentinel-2 L2A Satellite Observations (Sikkim Pilot)
            </h2>
            <p className="text-xs text-[#6C7B72]">
              {satSource || 'ESA Copernicus Sentinel-2 L2A via Earth-Search STAC'} · Optical imagery is affected by monsoon cloud cover; Sentinel-1 SAR requires NASA Earthdata token.
            </p>
          </div>
          <span className="text-[11px] font-medium text-[#235B3C] font-mono">
            {satObservations.length} scenes
          </span>
        </div>
        <div className="overflow-x-auto max-h-[340px] overflow-y-auto">
          <table className="w-full text-left border-collapse text-[12px]">
            <thead className="sticky top-0 bg-[#FAF8F2]">
              <tr className="border-b border-[#D9DED8] text-[#4B5B52]">
                <th className="py-2.5 px-5 font-medium">Scene ID</th>
                <th className="py-2.5 px-3 font-medium">Acquired</th>
                <th className="py-2.5 px-3 font-medium">Tile</th>
                <th className="py-2.5 px-3 font-medium text-right">Cloud %</th>
                <th className="py-2.5 px-3 font-medium">Level / Res</th>
                <th className="py-2.5 px-3 font-medium">Quality Note</th>
                <th className="py-2.5 px-5 font-medium text-right">Asset</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D9DED8]/70">
              {satObservations.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-xs text-[#6C7B72]">
                    No Sentinel-2 scenes synced yet. Trigger sync from Settings & Admin.
                  </td>
                </tr>
              ) : (
                satObservations.map((obs) => (
                  <tr key={obs.id} className="hover:bg-[#FAF8F2]">
                    <td className="py-2.5 px-5 font-mono text-[11px] text-[#183D32] whitespace-nowrap">{obs.id}</td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-[#4B5B52] whitespace-nowrap">
                      {obs.acquiredAt.slice(0, 10)}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[#4B5B52] whitespace-nowrap">{obs.mgrsTile || '—'}</td>
                    <td className={`py-2.5 px-3 text-right font-mono tabular-nums font-medium ${obs.cloudCoverPct !== null && obs.cloudCoverPct > 30 ? 'text-[#C94040]' : 'text-[#235B3C]'}`}>
                      {obs.cloudCoverPct !== null ? `${obs.cloudCoverPct.toFixed(1)}%` : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-[#4B5B52] whitespace-nowrap">
                      {obs.processingLevel || obs.collection} · {obs.spatialResolution}
                    </td>
                    <td className="py-2.5 px-3 text-[11px] text-[#6C7B72] max-w-[200px] truncate">
                      {obs.qualityNote || '—'}
                    </td>
                    <td className="py-2.5 px-5 text-right whitespace-nowrap">
                      {obs.assetUrl ? (
                        <a
                          href={obs.assetUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[#235B3C] hover:underline font-medium"
                        >
                          STAC <ExternalLink className="w-3 h-3" />
                        </a>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="bg-[#FAF8F2] border border-[#D9DED8] rounded-lg p-4 text-xs text-[#4B5B52]">
        <strong className="text-[#183D32]">Reproducible Python Training Script:</strong> Full Scikit-learn (<code className="font-mono">LogisticRegression</code>, <code className="font-mono">RandomForestClassifier</code>) and <code className="font-mono">XGBClassifier</code> training pipeline is included at <code className="font-mono">ml/train_models.py</code> with dependencies in <code className="font-mono">ml/requirements.txt</code>.
      </div>
    </div>
  );
}
