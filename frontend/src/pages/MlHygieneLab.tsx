import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Award,
  BarChart3,
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  Sparkles,
  UploadCloud,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  apiClient,
  type BatchPredictResponse,
  type HygieneResponse,
  type ModelsResponse,
} from "../api/client";
import { AqiBadge } from "../components/AqiBadge";

type LabSubTab = "hygiene" | "arena" | "batch";

export const MlHygieneLab: React.FC = () => {
  const [subTab, setSubTab] = useState<LabSubTab>("hygiene");
  const [hygiene, setHygiene] = useState<HygieneResponse | null>(null);
  const [models, setModels] = useState<ModelsResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Sub-tab 1 state
  const [hygieneMode, setHygieneMode] = useState<"raw" | "cleaned">("cleaned");

  // Sub-tab 2 state
  const [selectedModelKey, setSelectedModelKey] = useState<string>("lightgbm");

  // Sub-tab 3 state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState<boolean>(false);
  const [batchLoading, setBatchLoading] = useState<boolean>(false);
  const [batchError, setBatchError] = useState<string | null>(null);
  const [batchResult, setBatchResult] = useState<BatchPredictResponse | null>(
    null
  );

  useEffect(() => {
    let active = true;
    Promise.all([apiClient.getHygiene(), apiClient.getModels()])
      .then(([hData, mData]) => {
        if (!active) return;
        setHygiene(hData);
        setModels(mData);
        setSelectedModelKey(mData.best_model || "lightgbm");
      })
      .catch((err) => {
        if (active) {
          setLoadError(
            err instanceof Error ? err.message : "Failed to load ML artifacts"
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const missingBarData = useMemo(() => {
    if (!hygiene) return [];
    return hygiene.columns.map((col) => ({
      column: col,
      raw: hygiene.raw.missing_pct_by_col[col] ?? 0,
      cleaned: hygiene.cleaned.missing_pct_by_col[col] ?? 0,
    }));
  }, [hygiene]);

  const activeModel = useMemo(() => {
    if (!models) return null;
    return (
      models.models.find((m) => m.key === selectedModelKey) || models.models[0]
    );
  }, [models, selectedModelKey]);

  const yEqualsXLine = useMemo(() => {
    if (!activeModel || activeModel.scatter_points.length === 0) return [];
    const maxVal = Math.max(
      ...activeModel.scatter_points.map((p) => Math.max(p.actual, p.predicted)),
      100
    );
    return [
      { actual: 0, predicted: 0 },
      { actual: maxVal, predicted: maxVal },
    ];
  }, [activeModel]);

  const handleBatchFile = async (file: File) => {
    setBatchLoading(true);
    setBatchError(null);
    try {
      const res = await apiClient.batchPredict(file);
      setBatchResult(res);
    } catch (err) {
      setBatchError(
        err instanceof Error ? err.message : "Batch prediction failed"
      );
    } finally {
      setBatchLoading(false);
    }
  };

  const handleDownloadPredictedCsv = () => {
    if (!batchResult) return;
    const raw = atob(batchResult.csv_base64);
    const blob = new Blob([raw], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "airpulse_predicted_aqi.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-sm">
        Loading ML benchmarks and Data Hygiene diagnostics...
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
        {loadError}
      </div>
    );
  }

  const activeSnapshot =
    hygieneMode === "raw" ? hygiene?.raw : hygiene?.cleaned;

  return (
    <div className="space-y-4">
      {/* Sub-Tab Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: "hygiene" as const, label: "Data Hygiene Lab", icon: Database },
            {
              id: "arena" as const,
              label: "Model Arena & Diagnostics",
              icon: BarChart3,
            },
            {
              id: "batch" as const,
              label: "CSV Batch Tester",
              icon: FileSpreadsheet,
            },
          ].map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                  active
                    ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-300"
                    : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <Icon className="h-4 w-4" />
                {t.label}
              </button>
            );
          })}
        </div>

        {hygiene && (
          <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700">
            <Sparkles className="h-3.5 w-3.5" />
            Hygiene RMSE Gain: -{hygiene.hygiene_impact.rmse_gain} pts (
            {hygiene.hygiene_impact.rmse_gain_pct}% improvement)
          </div>
        )}
      </div>

      {/* SUB-TAB 1: DATA HYGIENE LAB */}
      {subTab === "hygiene" && hygiene && activeSnapshot && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Dataset Pipeline State Comparison
              </h2>
              <p className="text-xs text-slate-500">
                Inspect missing values, duplicate removals, and sensor spike
                capping before vs. after chronological per-city hygiene.
              </p>
            </div>
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setHygieneMode("raw")}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                  hygieneMode === "raw"
                    ? "bg-white text-amber-700 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Raw Kaggle Data
              </button>
              <button
                type="button"
                onClick={() => setHygieneMode("cleaned")}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                  hygieneMode === "cleaned"
                    ? "bg-white text-emerald-700 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Cleaned &amp; Weather-Enriched
              </button>
            </div>
          </div>

          {/* KPI Strip */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="text-xs text-slate-500">Total Rows</div>
              <div className="mt-1 text-2xl font-bold text-slate-900">
                {activeSnapshot.total_rows.toLocaleString()}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                {hygieneMode === "raw"
                  ? "Pre-deduplication"
                  : "Valid AQI target rows"}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="text-xs text-slate-500">Duplicates Removed</div>
              <div className="mt-1 text-2xl font-bold text-slate-900">
                {hygiene.raw.duplicate_rows}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                Keyed on (City, Date)
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="text-xs text-slate-500">Overall Missing %</div>
              <div
                className={`mt-1 text-2xl font-bold ${
                  activeSnapshot.overall_missing_pct === 0
                    ? "text-emerald-600"
                    : "text-amber-600"
                }`}
              >
                {activeSnapshot.overall_missing_pct}%
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                Across 12 core columns
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="text-xs text-slate-500">
                {hygieneMode === "raw"
                  ? "Statistical Outliers"
                  : "Outlier Spikes Capped"}
              </div>
              <div className="mt-1 text-2xl font-bold text-cyan-700">
                {hygieneMode === "raw"
                  ? hygiene.raw.outlier_count.toLocaleString()
                  : (hygiene.cleaned.spikes_capped ?? 0).toLocaleString()}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                Physical CPCB ceiling caps
              </div>
            </div>

            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 shadow-sm">
              <div className="text-xs font-medium text-emerald-700">
                Model RMSE Gain
              </div>
              <div className="mt-1 text-2xl font-bold text-emerald-700">
                {hygiene.hygiene_impact.raw_rmse} →{" "}
                {hygiene.hygiene_impact.cleaned_rmse}
              </div>
              <div className="mt-1 text-[11px] text-emerald-700/80">
                R² {hygiene.hygiene_impact.raw_r2} →{" "}
                {hygiene.hygiene_impact.cleaned_r2}
              </div>
            </div>
          </div>

          {/* Missing % Grouped Chart & COVID Lockdown Impact */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <h3 className="mb-3 text-sm font-semibold text-slate-900">
                Missing Percentage by Feature (Raw vs. Cleaned)
              </h3>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={missingBarData}>
                    <CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" />
                    <XAxis
                      dataKey="column"
                      tick={{ fill: "#64748B", fontSize: 10 }}
                      angle={-25}
                      textAnchor="end"
                      height={50}
                    />
                    <YAxis tick={{ fill: "#64748B", fontSize: 11 }} unit="%" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#FFFFFF",
                        borderColor: "#E2E8F0",
                        color: "#0F172A",
                        fontSize: "12px",
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: "11px" }} />
                    <Bar
                      dataKey="raw"
                      name="Raw Kaggle %"
                      fill="#F59E0B"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="cleaned"
                      name="Cleaned %"
                      fill="#10B981"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">
                  2019 vs. 2020 COVID Lockdown Impact (Mar–May Avg AQI)
                </h3>
                <span className="rounded-full bg-cyan-50 px-2.5 py-0.5 text-xs font-medium text-cyan-700 ring-1 ring-cyan-200">
                  {hygiene.lockdown_comparison.overall_2019_avg} →{" "}
                  {hygiene.lockdown_comparison.overall_2020_avg} AQI
                </span>
              </div>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={hygiene.lockdown_comparison.by_city}>
                    <CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" />
                    <XAxis
                      dataKey="city"
                      tick={{ fill: "#64748B", fontSize: 10 }}
                      angle={-25}
                      textAnchor="end"
                      height={50}
                    />
                    <YAxis tick={{ fill: "#64748B", fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#FFFFFF",
                        borderColor: "#E2E8F0",
                        color: "#0F172A",
                        fontSize: "12px",
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: "11px" }} />
                    <Bar
                      dataKey="aqi_2019"
                      name="2019 Pre-Lockdown"
                      fill="#F97316"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="aqi_2020"
                      name="2020 Lockdown"
                      fill="#22C55E"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Correlation Matrix Heatmap */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h3 className="mb-3 text-sm font-semibold text-slate-900">
              Pollutant, AQI &amp; ERA5 Weather Correlation Matrix
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-[11px]">
                <thead>
                  <tr>
                    <th className="p-1.5 text-left text-slate-500">Feature</th>
                    {hygiene.correlations.features.map((f) => (
                      <th key={f} className="p-1.5 text-center text-slate-700">
                        {f}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {hygiene.correlations.features.map((rowFeat, rIdx) => (
                    <tr key={rowFeat}>
                      <td className="p-1.5 font-semibold text-slate-800">
                        {rowFeat}
                      </td>
                      {hygiene.correlations.matrix[rIdx].map((val, cIdx) => {
                        const abs = Math.min(Math.abs(val), 1);
                        const bg =
                          val >= 0
                            ? `rgba(16, 185, 129, ${0.08 + abs * 0.42})`
                            : `rgba(239, 68, 68, ${0.08 + abs * 0.42})`;
                        return (
                          <td
                            key={`${rowFeat}-${cIdx}`}
                            className="border border-slate-200 p-1.5 text-center font-mono text-slate-900"
                            style={{ backgroundColor: bg }}
                          >
                            {val.toFixed(2)}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: MODEL ARENA & DIAGNOSTICS */}
      {subTab === "arena" && models && activeModel && (
        <div className="space-y-4">
          {/* 4 Estimator Cards + Next-Day Forecaster Summary */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
            {models.models.map((m) => {
              const selected = m.key === activeModel.key;
              return (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => setSelectedModelKey(m.key)}
                  className={`rounded-2xl border p-4 text-left shadow-sm transition ${
                    selected
                      ? "border-emerald-500 bg-emerald-50/70 ring-1 ring-emerald-400"
                      : "border-slate-200 bg-white hover:border-slate-300"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-slate-900">
                      {m.name}
                    </span>
                    <div className="flex items-center gap-1">
                      {m.is_best && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                          <Award className="h-3 w-3" /> Best
                        </span>
                      )}
                      {m.is_production && (
                        <span className="rounded-full bg-slate-900 px-2 py-0.5 text-[10px] font-semibold text-white">
                          Prod
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-y-1.5 text-xs">
                    <span className="text-slate-500">RMSE</span>
                    <span className="text-right font-mono font-semibold text-slate-900">
                      {m.rmse}
                    </span>
                    <span className="text-slate-500">MAE</span>
                    <span className="text-right font-mono text-slate-700">
                      {m.mae}
                    </span>
                    <span className="text-slate-500">MSE</span>
                    <span className="text-right font-mono text-slate-700">
                      {m.mse}
                    </span>
                    <span className="text-slate-500">R²</span>
                    <span className="text-right font-mono font-semibold text-emerald-700">
                      {m.r2}
                    </span>
                  </div>
                </button>
              );
            })}

            {/* Forecaster Summary Card */}
            <div className="rounded-2xl border border-cyan-200 bg-cyan-50/70 p-4 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-cyan-900">
                  Next-Day Forecaster
                </span>
                <span className="rounded-full bg-cyan-100 px-2 py-0.5 text-[10px] font-semibold text-cyan-800">
                  XGBoost
                </span>
              </div>
              <p className="mt-1 text-[11px] text-cyan-800/80">
                14 lag + weather features · zero same-day pollutant leakage
              </p>
              <div className="mt-2.5 grid grid-cols-2 gap-y-1 text-xs">
                <span className="text-slate-600">RMSE (Day+1)</span>
                <span className="text-right font-mono font-semibold text-slate-900">
                  {models.forecaster.rmse}
                </span>
                {models.forecaster.persistence_baseline && (
                  <>
                    <span className="text-slate-600">Persistence RMSE</span>
                    <span className="text-right font-mono text-slate-700">
                      {models.forecaster.persistence_baseline.rmse}
                    </span>
                  </>
                )}
                <span className="text-slate-600">MAE</span>
                <span className="text-right font-mono text-slate-700">
                  {models.forecaster.mae}
                </span>
                <span className="text-slate-600">R²</span>
                <span className="text-right font-mono font-semibold text-cyan-700">
                  {models.forecaster.r2}
                </span>
              </div>
            </div>
          </div>

          {/* 3 Synchronized Diagnostic Charts */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {/* Actual vs Predicted */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <h3 className="mb-1 text-sm font-semibold text-slate-900">
                Actual vs. Predicted ({activeModel.name})
              </h3>
              <p className="mb-3 text-xs text-slate-500">
                300 chronological held-out test samples (dashed line: y = x)
              </p>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ScatterChart>
                    <CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" />
                    <XAxis
                      type="number"
                      dataKey="actual"
                      name="Actual AQI"
                      tick={{ fill: "#64748B", fontSize: 10 }}
                    />
                    <YAxis
                      type="number"
                      dataKey="predicted"
                      name="Predicted AQI"
                      tick={{ fill: "#64748B", fontSize: 10 }}
                      width={36}
                    />
                    <Tooltip
                      cursor={{ strokeDasharray: "3 3" }}
                      contentStyle={{
                        backgroundColor: "#FFFFFF",
                        borderColor: "#E2E8F0",
                        color: "#0F172A",
                        fontSize: "11px",
                      }}
                    />
                    <Scatter
                      name="Test Samples"
                      data={activeModel.scatter_points}
                      fill="#059669"
                      fillOpacity={0.65}
                    />
                    <Scatter
                      name="y = x"
                      data={yEqualsXLine}
                      line={{ stroke: "#D97706", strokeDasharray: "4 4", strokeWidth: 2 }}
                      shape={() => <g />}
                    />
                  </ScatterChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Residual Distribution Histogram */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <h3 className="mb-1 text-sm font-semibold text-slate-900">
                Error Residual Distribution
              </h3>
              <p className="mb-3 text-xs text-slate-500">
                Actual minus Predicted AQI centered around 0
              </p>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={activeModel.residual_histogram}>
                    <CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" />
                    <XAxis
                      dataKey="bin_label"
                      tick={{ fill: "#64748B", fontSize: 9 }}
                      interval={2}
                    />
                    <YAxis tick={{ fill: "#64748B", fontSize: 10 }} width={36} />
                    <ReferenceLine x="0..0" stroke="#94A3B8" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#FFFFFF",
                        borderColor: "#E2E8F0",
                        color: "#0F172A",
                        fontSize: "11px",
                      }}
                    />
                    <Bar
                      dataKey="count"
                      name="Test Rows"
                      fill="#0284C7"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Global Feature Importance */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <h3 className="mb-1 text-sm font-semibold text-slate-900">
                Global Feature Importance
              </h3>
              <p className="mb-3 text-xs text-slate-500">
                Normalized weights across 15 city-agnostic features
              </p>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={activeModel.feature_importances.slice(0, 10)}
                    layout="vertical"
                    margin={{ left: 10, right: 15 }}
                  >
                    <CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" />
                    <XAxis
                      type="number"
                      tick={{ fill: "#64748B", fontSize: 10 }}
                    />
                    <YAxis
                      type="category"
                      dataKey="label"
                      width={115}
                      tick={{ fill: "#334155", fontSize: 10 }}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#FFFFFF",
                        borderColor: "#E2E8F0",
                        color: "#0F172A",
                        fontSize: "11px",
                      }}
                    />
                    <Bar
                      dataKey="importance"
                      name="Importance"
                      fill="#7C3AED"
                      radius={[0, 4, 4, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Horizon & Unseen-City Scientific Validation Strip */}
          {(models.forecaster_horizon_eval || models.unseen_city_validation) && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {models.forecaster_horizon_eval && (
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Day 1–5 Recursive Horizon vs. Persistence Baseline
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {models.forecaster_horizon_eval.note}
                  </p>
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-200 text-slate-500">
                        <tr>
                          <th className="py-1.5">Horizon</th>
                          <th className="py-1.5 text-right">Samples</th>
                          <th className="py-1.5 text-right">XGB RMSE</th>
                          <th className="py-1.5 text-right">Persist RMSE</th>
                          <th className="py-1.5 text-right">Gain</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {models.forecaster_horizon_eval.horizons.map((h) => (
                          <tr key={h.horizon_day}>
                            <td className="py-1.5 font-semibold text-slate-800">
                              Day +{h.horizon_day}
                            </td>
                            <td className="py-1.5 text-right font-mono text-slate-600">
                              {h.samples}
                            </td>
                            <td className="py-1.5 text-right font-mono font-semibold text-slate-900">
                              {h.forecaster.rmse}
                            </td>
                            <td className="py-1.5 text-right font-mono text-slate-600">
                              {h.persistence.rmse}
                            </td>
                            <td
                              className={`py-1.5 text-right font-mono font-semibold ${
                                h.rmse_improvement_vs_persistence >= 0
                                  ? "text-emerald-700"
                                  : "text-amber-700"
                              }`}
                            >
                              {h.rmse_improvement_vs_persistence >= 0 ? "+" : ""}
                              {h.rmse_improvement_vs_persistence}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {models.unseen_city_validation && (
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Leave-One-City-Out (LOCO) Unseen-City Validation
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Zero-shot {models.unseen_city_validation.model} generalization across all{" "}
                    {models.unseen_city_validation.city_count} CPCB cities
                  </p>
                  <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                      <div className="text-slate-500">Pooled RMSE</div>
                      <div className="mt-0.5 font-mono text-base font-bold text-slate-900">
                        {models.unseen_city_validation.overall_pooled.rmse}
                      </div>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                      <div className="text-slate-500">Median City RMSE</div>
                      <div className="mt-0.5 font-mono text-base font-bold text-emerald-700">
                        {models.unseen_city_validation.median_city_rmse}
                      </div>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                      <div className="text-slate-500">Mean City R²</div>
                      <div className="mt-0.5 font-mono text-base font-bold text-cyan-700">
                        {models.unseen_city_validation.mean_city_r2}
                      </div>
                    </div>
                  </div>
                  {models.production_selection && (
                    <p className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-[11px] leading-relaxed text-slate-600">
                      <strong className="text-slate-800">Production Selection:</strong>{" "}
                      {models.production_selection.rationale}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 3: CSV BATCH TESTER */}
      {subTab === "batch" && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Vectorized CSV Batch Evaluator
                </h2>
                <p className="text-xs text-slate-500">
                  Upload any CSV with the 15 estimator features (up to 10,000
                  rows). Include an{" "}
                  <code className="rounded bg-slate-100 px-1 py-0.5 text-slate-800">
                    AQI
                  </code>{" "}
                  column to auto-compute live MAE, MSE, RMSE &amp; R².
                </p>
              </div>
              <a
                href={apiClient.sampleCsvUrl()}
                download="sample_test.csv"
                className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100"
              >
                <Download className="h-4 w-4" />
                Download Sample Test CSV
              </a>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                const file = e.dataTransfer.files?.[0];
                if (file) handleBatchFile(file);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`mt-4 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition ${
                dragging
                  ? "border-emerald-500 bg-emerald-50"
                  : "border-slate-300 bg-slate-50 hover:border-slate-400"
              }`}
            >
              <UploadCloud className="mb-2 h-8 w-8 text-emerald-600" />
              <p className="text-sm font-medium text-slate-800">
                {batchLoading
                  ? "Running vectorized LightGBM inference..."
                  : "Drag & drop a CSV file here, or click to browse"}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Max 5 MB · Requires PM2.5, PM10, NO2, SO2, CO, O3, weather &amp;
                calendar columns
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleBatchFile(file);
                }}
              />
            </div>

            {batchError && (
              <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                {batchError}
              </div>
            )}
          </div>

          {batchResult && (
            <div className="space-y-4">
              {/* Summary & Metrics Strip */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex flex-wrap items-center gap-4">
                  <div className="flex items-center gap-2 text-emerald-700">
                    <CheckCircle2 className="h-5 w-5" />
                    <span className="text-sm font-semibold">
                      Scored {batchResult.row_count.toLocaleString()} rows in{" "}
                      {batchResult.latency_ms} ms
                    </span>
                  </div>
                  {batchResult.evaluation_metrics && (
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                      <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1">
                        RMSE:{" "}
                        <strong className="text-slate-900">
                          {batchResult.evaluation_metrics.rmse}
                        </strong>
                      </span>
                      <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1">
                        MAE:{" "}
                        <strong className="text-slate-900">
                          {batchResult.evaluation_metrics.mae}
                        </strong>
                      </span>
                      <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1">
                        MSE:{" "}
                        <strong className="text-slate-900">
                          {batchResult.evaluation_metrics.mse}
                        </strong>
                      </span>
                      <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1">
                        R²:{" "}
                        <strong className="text-emerald-700">
                          {batchResult.evaluation_metrics.r2}
                        </strong>
                      </span>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleDownloadPredictedCsv}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700"
                >
                  <Download className="h-4 w-4" />
                  Download Predicted CSV
                </button>
              </div>

              {/* 50-Row Preview Table */}
              <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <tr>
                      {batchResult.preview_rows[0] &&
                        Object.keys(batchResult.preview_rows[0])
                          .slice(0, 10)
                          .map((col) => (
                            <th key={col} className="px-3 py-2.5 font-semibold">
                              {col}
                            </th>
                          ))}
                      <th className="px-3 py-2.5 font-semibold text-emerald-700">
                        predicted_aqi
                      </th>
                      <th className="px-3 py-2.5 font-semibold">
                        cpcb_category
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {batchResult.preview_rows.map((row, idx) => {
                      const pred = Number(row["predicted_aqi"] ?? 0);
                      const cat = String(row["cpcb_category"] ?? "");
                      const cols = Object.keys(row)
                        .filter(
                          (k) =>
                            k !== "predicted_aqi" && k !== "cpcb_category"
                        )
                        .slice(0, 10);
                      return (
                        <tr key={idx} className="hover:bg-slate-50">
                          {cols.map((col) => (
                            <td key={col} className="px-3 py-2 text-slate-700">
                              {String(row[col] ?? "")}
                            </td>
                          ))}
                          <td className="px-3 py-2 font-mono font-bold text-slate-900">
                            {pred}
                          </td>
                          <td className="px-3 py-2">
                            <AqiBadge aqi={pred} category={cat} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
