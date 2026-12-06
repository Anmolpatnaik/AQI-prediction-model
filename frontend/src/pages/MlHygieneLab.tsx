import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Award,
  BarChart3,
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  Info,
  Sparkles,
  UploadCloud,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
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
import { SectionCard } from "../components/ui/SectionCard";
import { StatCard } from "../components/ui/StatCard";

type LabSubTab = "hygiene" | "arena" | "batch";

const METRIC_DEFINITIONS = [
  {
    name: "MAE (Mean Absolute Error)",
    desc: "Average absolute error in AQI points; treats all errors linearly.",
  },
  {
    name: "MSE (Mean Squared Error)",
    desc: "Average squared error; heavily penalizes large outlier errors.",
  },
  {
    name: "RMSE (Root Mean Squared Error)",
    desc: "Square root of MSE in AQI units; primary benchmark for extreme spikes.",
  },
  {
    name: "R² (Coefficient of Determination)",
    desc: "Share of AQI variance explained (1.00 = perfect fit, 0 = mean baseline).",
  },
];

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
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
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
        setSelectedModelKey(mData.production_model || mData.best_model || "lightgbm");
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

  const rmseComparisonData = useMemo(() => {
    if (!hygiene) return [];
    return [
      {
        stage: "Raw (dropna only)",
        rmse: hygiene.hygiene_impact.raw_rmse,
        r2: hygiene.hygiene_impact.raw_r2,
        fill: "#F59E0B",
      },
      {
        stage: "Cleaned (Causal Hygiene)",
        rmse: hygiene.hygiene_impact.cleaned_rmse,
        r2: hygiene.hygiene_impact.cleaned_r2,
        fill: "#0D9488",
      },
    ];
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
    if (!file.name.toLowerCase().endsWith(".csv") && file.type !== "text/csv") {
      setBatchError("Unsupported file type. Please upload a valid .csv file.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setBatchError("File exceeds the 5 MB upload limit.");
      return;
    }

    setSelectedFileName(file.name);
    setBatchLoading(true);
    setBatchError(null);
    try {
      const res = await apiClient.batchPredict(file);
      setBatchResult(res);
    } catch (err) {
      setBatchResult(null);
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
      <div className="animate-pulse space-y-4">
        <div className="h-14 rounded-2xl border border-[#E2E8F0] bg-white" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div key={idx} className="h-24 rounded-2xl border border-[#E2E8F0] bg-white" />
          ))}
        </div>
        <div className="h-80 rounded-2xl border border-[#E2E8F0] bg-white" />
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
    <div className="space-y-5">
      {/* Sub-Tab Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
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
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
                  active
                    ? "border border-[#99F6E4] bg-[#F0FDFA] text-[#0F766E]"
                    : "border border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] hover:bg-slate-100 hover:text-[#0F172A]"
                }`}
              >
                <Icon className="h-4 w-4" />
                {t.label}
              </button>
            );
          })}
        </div>

        {hygiene && (
          <div className="inline-flex items-center gap-2 rounded-xl border border-[#99F6E4] bg-[#F0FDFA] px-3 py-1.5 text-xs font-semibold text-[#0F766E]">
            <Sparkles className="h-3.5 w-3.5 text-[#0D9488]" />
            Hygiene RMSE Gain: -{hygiene.hygiene_impact.rmse_gain} pts (
            {hygiene.hygiene_impact.rmse_gain_pct}% improvement)
          </div>
        )}
      </div>

      {/* SUB-TAB 1: DATA HYGIENE LAB */}
      {subTab === "hygiene" && hygiene && activeSnapshot && (
        <div className="space-y-5">
          <SectionCard
            title="Raw vs. Cleaned Dataset State Comparison"
            subtitle={
              hygiene.dataset_coverage ||
              "Kaggle India CPCB dataset (2015–Jul 2020) enriched with Open-Meteo ERA5 weather; leakage-free causal forward-fill & train-only imputation."
            }
            headerRight={
              <div className="inline-flex rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-1">
                <button
                  type="button"
                  onClick={() => setHygieneMode("raw")}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    hygieneMode === "raw"
                      ? "bg-white text-amber-700 shadow-sm ring-1 ring-[#E2E8F0]"
                      : "text-[#64748B] hover:text-[#0F172A]"
                  }`}
                >
                  Raw Kaggle Data
                </button>
                <button
                  type="button"
                  onClick={() => setHygieneMode("cleaned")}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    hygieneMode === "cleaned"
                      ? "bg-white text-[#0F766E] shadow-sm ring-1 ring-[#E2E8F0]"
                      : "text-[#64748B] hover:text-[#0F172A]"
                  }`}
                >
                  Cleaned &amp; Weather-Enriched
                </button>
              </div>
            }
          >
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              <StatCard
                label="Total Rows"
                value={activeSnapshot.total_rows.toLocaleString()}
                subtext={
                  hygieneMode === "raw"
                    ? "Raw enriched records"
                    : "Valid observed AQI rows"
                }
              />
              <StatCard
                label="Duplicates Removed"
                value={hygiene.raw.duplicate_rows}
                subtext="Checked on (City, Date)"
              />
              <StatCard
                label="Overall Missing %"
                value={`${activeSnapshot.overall_missing_pct}%`}
                subtext="Across 12 core columns"
                tone={activeSnapshot.overall_missing_pct === 0 ? "accent" : "warning"}
              />
              <StatCard
                label={
                  hygieneMode === "raw"
                    ? "Statistical Outliers"
                    : "Outlier Spikes Capped"
                }
                value={
                  hygieneMode === "raw"
                    ? hygiene.raw.outlier_count.toLocaleString()
                    : (hygiene.cleaned.spikes_capped ?? 0).toLocaleString()
                }
                subtext="Train-fitted q99.9 / physical caps"
              />
              <StatCard
                label="Model RMSE Gain"
                value={`${hygiene.hygiene_impact.raw_rmse} → ${hygiene.hygiene_impact.cleaned_rmse}`}
                subtext={`R² ${hygiene.hygiene_impact.raw_r2} → ${hygiene.hygiene_impact.cleaned_r2}`}
                tone="accent"
              />
            </div>
          </SectionCard>

          {/* Missing-Value Treatment & RMSE Improvement */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <SectionCard
              className="lg:col-span-7"
              title="Missing-Value Treatment by Feature"
              subtitle="Per-column missingness before vs. after causal 7-day forward-fill and train-only medians"
            >
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={missingBarData}>
                    <CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" />
                    <XAxis
                      dataKey="column"
                      tick={{ fill: "#64748B", fontSize: 10 }}
                      angle={-25}
                      textAnchor="end"
                      height={54}
                    />
                    <YAxis tick={{ fill: "#64748B", fontSize: 11 }} unit="%" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#FFFFFF",
                        borderColor: "#E2E8F0",
                        borderRadius: "10px",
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
                      fill="#0D9488"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </SectionCard>

            <SectionCard
              className="lg:col-span-5"
              title="Data Hygiene Accuracy Impact (RMSE)"
              subtitle="Apples-to-apples LightGBM evaluation on identical chronological test split"
            >
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={rmseComparisonData} barSize={56}>
                    <CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" />
                    <XAxis
                      dataKey="stage"
                      tick={{ fill: "#0F172A", fontSize: 11 }}
                    />
                    <YAxis
                      tick={{ fill: "#64748B", fontSize: 11 }}
                      label={{
                        value: "Test RMSE (lower is better)",
                        angle: -90,
                        position: "insideLeft",
                        fill: "#64748B",
                        fontSize: 10,
                      }}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#FFFFFF",
                        borderColor: "#E2E8F0",
                        borderRadius: "10px",
                        color: "#0F172A",
                        fontSize: "12px",
                      }}
                    />
                    <Bar dataKey="rmse" name="Test RMSE" radius={[6, 6, 0, 0]}>
                      {rmseComparisonData.map((entry) => (
                        <Cell key={entry.stage} fill={entry.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </SectionCard>
          </div>

          {/* COVID-19 Lockdown & Correlation Matrix */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <SectionCard
              className="lg:col-span-5"
              title="COVID-19 Lockdown Seasonal Drop (Mar–May)"
              subtitle="2019 baseline vs. 2020 nationwide lockdown across top polluted hubs"
              headerRight={
                <span className="rounded-full border border-[#99F6E4] bg-[#F0FDFA] px-2.5 py-0.5 text-xs font-semibold tabular-nums text-[#0F766E]">
                  {hygiene.lockdown_comparison.overall_2019_avg} →{" "}
                  {hygiene.lockdown_comparison.overall_2020_avg} AQI
                </span>
              }
            >
              <div className="h-80 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={hygiene.lockdown_comparison.by_city}>
                    <CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" />
                    <XAxis
                      dataKey="city"
                      tick={{ fill: "#64748B", fontSize: 10 }}
                      angle={-25}
                      textAnchor="end"
                      height={54}
                    />
                    <YAxis tick={{ fill: "#64748B", fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#FFFFFF",
                        borderColor: "#E2E8F0",
                        borderRadius: "10px",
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
            </SectionCard>

            <SectionCard
              className="lg:col-span-7"
              title="Pollutant, AQI &amp; ERA5 Weather Correlation Matrix"
              subtitle="Pearson correlation across cleaned 2015–Jul 2020 observations"
              headerRight={
                <div className="flex items-center gap-3 text-[11px] text-[#64748B]">
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-sm bg-[#0D9488]/60" />
                    Positive
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-sm bg-[#EF4444]/60" />
                    Negative
                  </span>
                </div>
              }
            >
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-[11px] tabular-nums">
                  <thead>
                    <tr>
                      <th className="p-1.5 text-left font-semibold text-[#64748B]">
                        Feature
                      </th>
                      {hygiene.correlations.features.map((f) => (
                        <th
                          key={f}
                          className="p-1.5 text-center font-semibold text-[#0F172A]"
                        >
                          {f}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {hygiene.correlations.features.map((rowFeat, rIdx) => (
                      <tr key={rowFeat}>
                        <td className="p-1.5 font-semibold text-[#0F172A]">
                          {rowFeat}
                        </td>
                        {hygiene.correlations.matrix[rIdx].map((val, cIdx) => {
                          const abs = Math.min(Math.abs(val), 1);
                          const bg =
                            val >= 0
                              ? `rgba(13, 148, 136, ${0.06 + abs * 0.42})`
                              : `rgba(239, 68, 68, ${0.06 + abs * 0.42})`;
                          return (
                            <td
                              key={`${rowFeat}-${cIdx}`}
                              className="border border-[#E2E8F0] p-1.5 text-center font-mono text-[#0F172A]"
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
            </SectionCard>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: MODEL ARENA & DIAGNOSTICS */}
      {subTab === "arena" && models && activeModel && (
        <div className="space-y-5">
          {/* Distinction Banner + Metric Explainer */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="flex items-start gap-3 rounded-2xl border border-[#99F6E4] bg-[#F0FDFA] p-4 lg:col-span-5">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0D9488]" />
              <div className="space-y-1 text-xs leading-relaxed text-[#0F172A]">
                <div className="font-semibold text-[#0F766E]">
                  AQI Estimation vs. Next-Day Forecasting
                </div>
                <p className="text-[#0F172A]/85">
                  <strong>Estimators</strong> (4 cards below) map 15 same-day
                  pollutant, weather &amp; calendar inputs to AQI (used for live
                  CAMS estimates &amp; What-If simulations).{" "}
                  <strong>Next-Day Forecaster</strong> (cyan card) predicts future
                  daily AQI from 14 calendar-day lag &amp; weather inputs with{" "}
                  <em>zero same-day pollutant leakage</em>.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:col-span-7 xl:grid-cols-4">
              {METRIC_DEFINITIONS.map((m) => (
                <div
                  key={m.name}
                  className="rounded-2xl border border-[#E2E8F0] bg-white p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
                >
                  <div className="text-xs font-bold text-[#0F172A]">{m.name}</div>
                  <p className="mt-1 text-[11px] leading-snug text-[#64748B]">
                    {m.desc}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* 4 Estimator Cards + Next-Day Forecaster Summary */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
            {models.models.map((m) => {
              const selected = m.key === activeModel.key;
              return (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => setSelectedModelKey(m.key)}
                  className={`rounded-2xl border p-4 text-left shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors ${
                    selected
                      ? "border-[#0D9488] bg-[#F0FDFA]/70 ring-1 ring-[#0D9488]"
                      : "border-[#E2E8F0] bg-white hover:border-slate-300"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="text-sm font-bold text-[#0F172A]">
                      {m.name}
                    </span>
                    <div className="flex items-center gap-1">
                      {m.is_best && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#CCFBF1] px-2 py-0.5 text-[10px] font-semibold text-[#0F766E]">
                          <Award className="h-3 w-3" /> Best
                        </span>
                      )}
                      {m.is_production && (
                        <span className="rounded-full bg-[#0F172A] px-2 py-0.5 text-[10px] font-semibold text-white">
                          Production
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-y-1.5 text-xs tabular-nums">
                    <span className="text-[#64748B]">RMSE</span>
                    <span className="text-right font-mono font-bold text-[#0F172A]">
                      {m.rmse}
                    </span>
                    <span className="text-[#64748B]">MAE</span>
                    <span className="text-right font-mono text-[#0F172A]">
                      {m.mae}
                    </span>
                    <span className="text-[#64748B]">MSE</span>
                    <span className="text-right font-mono text-[#64748B]">
                      {m.mse}
                    </span>
                    <span className="text-[#64748B]">R²</span>
                    <span className="text-right font-mono font-bold text-[#0D9488]">
                      {m.r2}
                    </span>
                  </div>
                </button>
              );
            })}

            {/* Forecaster Summary Card */}
            <div className="rounded-2xl border border-cyan-200 bg-cyan-50/60 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-cyan-950">
                  Next-Day Forecaster
                </span>
                <span className="rounded-full bg-cyan-100 px-2 py-0.5 text-[10px] font-semibold text-cyan-800">
                  XGBoost
                </span>
              </div>
              <p className="mt-1 text-[11px] text-cyan-900/80">
                14 calendar-day lag + weather features · zero same-day pollutants
              </p>
              <div className="mt-2.5 grid grid-cols-2 gap-y-1 text-xs tabular-nums">
                <span className="text-[#64748B]">RMSE (Day+1)</span>
                <span className="text-right font-mono font-bold text-[#0F172A]">
                  {models.forecaster.rmse}
                </span>
                {models.forecaster.persistence_baseline && (
                  <>
                    <span className="text-[#64748B]">Persistence RMSE</span>
                    <span className="text-right font-mono text-[#64748B]">
                      {models.forecaster.persistence_baseline.rmse}
                    </span>
                  </>
                )}
                <span className="text-[#64748B]">MAE</span>
                <span className="text-right font-mono text-[#0F172A]">
                  {models.forecaster.mae}
                </span>
                <span className="text-[#64748B]">R²</span>
                <span className="text-right font-mono font-bold text-cyan-800">
                  {models.forecaster.r2}
                </span>
              </div>
            </div>
          </div>

          {/* 3 Synchronized Diagnostic Charts */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            <SectionCard
              title={`Actual vs. Predicted (${activeModel.name})`}
              subtitle="300 chronological held-out test samples (dashed: y = x)"
            >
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
                      width={38}
                    />
                    <Tooltip
                      cursor={{ strokeDasharray: "3 3" }}
                      contentStyle={{
                        backgroundColor: "#FFFFFF",
                        borderColor: "#E2E8F0",
                        borderRadius: "10px",
                        color: "#0F172A",
                        fontSize: "11px",
                      }}
                    />
                    <Scatter
                      name="Test Samples"
                      data={activeModel.scatter_points}
                      fill="#0D9488"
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
            </SectionCard>

            <SectionCard
              title="Error Residual Distribution"
              subtitle="Actual minus Predicted AQI centered around 0"
            >
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={activeModel.residual_histogram}>
                    <CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" />
                    <XAxis
                      dataKey="bin_label"
                      tick={{ fill: "#64748B", fontSize: 9 }}
                      interval={2}
                    />
                    <YAxis tick={{ fill: "#64748B", fontSize: 10 }} width={38} />
                    <ReferenceLine x="0..0" stroke="#64748B" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#FFFFFF",
                        borderColor: "#E2E8F0",
                        borderRadius: "10px",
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
            </SectionCard>

            <SectionCard
              title="Global Feature Importance"
              subtitle="Normalized weights across 15 city-agnostic features"
            >
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={activeModel.feature_importances.slice(0, 10)}
                    layout="vertical"
                    margin={{ left: 10, right: 16 }}
                  >
                    <CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" />
                    <XAxis
                      type="number"
                      tick={{ fill: "#64748B", fontSize: 10 }}
                    />
                    <YAxis
                      type="category"
                      dataKey="label"
                      width={120}
                      tick={{ fill: "#0F172A", fontSize: 10 }}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#FFFFFF",
                        borderColor: "#E2E8F0",
                        borderRadius: "10px",
                        color: "#0F172A",
                        fontSize: "11px",
                      }}
                    />
                    <Bar
                      dataKey="importance"
                      name="Importance"
                      fill="#0D9488"
                      radius={[0, 4, 4, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </SectionCard>
          </div>

          {/* Horizon & LOCO Unseen-City Validation */}
          {(models.forecaster_horizon_eval || models.unseen_city_validation) && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              {models.forecaster_horizon_eval && (
                <SectionCard
                  title="Day 1–5 Recursive Forecaster vs. Persistence Baseline"
                  subtitle={models.forecaster_horizon_eval.note}
                >
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs tabular-nums">
                      <thead className="border-b border-[#E2E8F0] text-[#64748B]">
                        <tr>
                          <th className="py-2">Horizon</th>
                          <th className="py-2 text-right">Windows</th>
                          <th className="py-2 text-right">XGB RMSE</th>
                          <th className="py-2 text-right">Persist RMSE</th>
                          <th className="py-2 text-right">XGB R²</th>
                          <th className="py-2 text-right">Gain</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {models.forecaster_horizon_eval.horizons.map((h) => (
                          <tr key={h.horizon_day}>
                            <td className="py-2 font-semibold text-[#0F172A]">
                              Day +{h.horizon_day}
                            </td>
                            <td className="py-2 text-right font-mono text-[#64748B]">
                              {h.samples.toLocaleString()}
                            </td>
                            <td className="py-2 text-right font-mono font-bold text-[#0F172A]">
                              {h.forecaster.rmse}
                            </td>
                            <td className="py-2 text-right font-mono text-[#64748B]">
                              {h.persistence.rmse}
                            </td>
                            <td className="py-2 text-right font-mono text-[#0D9488]">
                              {h.forecaster.r2}
                            </td>
                            <td
                              className={`py-2 text-right font-mono font-semibold ${
                                h.rmse_improvement_vs_persistence >= 0
                                  ? "text-[#0F766E]"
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

                  {models.production_selection && (
                    <div className="mt-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-[11px] leading-relaxed text-[#64748B]">
                      <strong className="text-[#0F172A]">
                        Production Selection ({models.production_selection.production_model}):
                      </strong>{" "}
                      {models.production_selection.rationale}
                    </div>
                  )}
                </SectionCard>
              )}

              {models.unseen_city_validation && (
                <SectionCard
                  title="Leave-One-City-Out (LOCO) Unseen-City Validation"
                  subtitle={`Zero-shot ${models.unseen_city_validation.model} generalization across all ${models.unseen_city_validation.city_count} CPCB training cities`}
                >
                  <div className="grid grid-cols-3 gap-2.5 text-xs">
                    <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                      <div className="text-[#64748B]">Pooled RMSE</div>
                      <div className="mt-0.5 font-mono text-base font-bold tabular-nums text-[#0F172A]">
                        {models.unseen_city_validation.overall_pooled.rmse}
                      </div>
                    </div>
                    <div className="rounded-xl border border-[#99F6E4] bg-[#F0FDFA] p-3">
                      <div className="text-[#0F766E]">Median City RMSE</div>
                      <div className="mt-0.5 font-mono text-base font-bold tabular-nums text-[#0F766E]">
                        {models.unseen_city_validation.median_city_rmse}
                      </div>
                    </div>
                    <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                      <div className="text-[#64748B]">Mean City R²</div>
                      <div className="mt-0.5 font-mono text-base font-bold tabular-nums text-[#0284C7]">
                        {models.unseen_city_validation.mean_city_r2}
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 max-h-56 overflow-y-auto rounded-xl border border-[#E2E8F0]">
                    <table className="w-full text-left text-xs tabular-nums">
                      <thead className="sticky top-0 border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]">
                        <tr>
                          <th className="px-3 py-2">Held-Out City</th>
                          <th className="px-3 py-2 text-right">Rows</th>
                          <th className="px-3 py-2 text-right">MAE</th>
                          <th className="px-3 py-2 text-right">RMSE</th>
                          <th className="px-3 py-2 text-right">R²</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {models.unseen_city_validation.per_city.map((c) => (
                          <tr key={c.city} className="hover:bg-[#F8FAFC]">
                            <td className="px-3 py-1.5 font-medium text-[#0F172A]">
                              {c.city}
                            </td>
                            <td className="px-3 py-1.5 text-right font-mono text-[#64748B]">
                              {c.rows}
                            </td>
                            <td className="px-3 py-1.5 text-right font-mono text-[#64748B]">
                              {c.mae}
                            </td>
                            <td className="px-3 py-1.5 text-right font-mono font-semibold text-[#0F172A]">
                              {c.rmse}
                            </td>
                            <td className="px-3 py-1.5 text-right font-mono text-[#0D9488]">
                              {c.r2}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </SectionCard>
              )}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 3: CSV BATCH TESTER */}
      {subTab === "batch" && (
        <div className="space-y-5">
          <SectionCard
            title="Vectorized CSV Batch Evaluator"
            subtitle="Upload any CSV containing the 15 estimator features (up to 5 MB / 10,000 rows). Include an AQI column to compute live MAE, MSE, RMSE & R²."
            headerRight={
              <a
                href={apiClient.sampleCsvUrl()}
                download="sample_test.csv"
                className="inline-flex items-center gap-2 rounded-xl border border-[#99F6E4] bg-[#F0FDFA] px-4 py-2 text-xs font-semibold text-[#0F766E] transition-colors hover:bg-[#CCFBF1]"
              >
                <Download className="h-4 w-4" />
                Download Sample Test CSV
              </a>
            }
          >
            <div
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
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
              className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-colors ${
                dragging
                  ? "border-[#0D9488] bg-[#F0FDFA]"
                  : "border-[#E2E8F0] bg-[#F8FAFC] hover:border-[#0D9488]/60"
              }`}
            >
              <UploadCloud className="mb-2.5 h-9 w-9 text-[#0D9488]" />
              <p className="text-sm font-semibold text-[#0F172A]">
                {batchLoading
                  ? `Scoring ${selectedFileName || "CSV"} with LightGBM...`
                  : selectedFileName
                    ? `Selected: ${selectedFileName} — click or drop another CSV to re-run`
                    : "Drag & drop a CSV file here, or click to browse"}
              </p>
              <p className="mt-1 text-xs text-[#64748B]">
                Max 5 MB / 10,000 rows · Requires PM2.5, PM10, NO2, SO2, CO, O3,
                temp_c, humidity_pct, wind_speed_kmh, pressure_hpa, precip_mm,
                month, day_of_week, is_weekend, season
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
              <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                <div>
                  <div className="font-semibold">CSV Validation Error</div>
                  <div className="mt-0.5">{batchError}</div>
                </div>
              </div>
            )}
          </SectionCard>

          {batchResult && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-2 text-[#0F766E]">
                    <CheckCircle2 className="h-5 w-5 text-[#0D9488]" />
                    <span className="text-sm font-semibold tabular-nums">
                      Scored {batchResult.row_count.toLocaleString()} rows in{" "}
                      {batchResult.latency_ms} ms
                    </span>
                  </div>
                  {batchResult.evaluation_metrics && (
                    <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums text-[#64748B]">
                      <span className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1">
                        RMSE:{" "}
                        <strong className="text-[#0F172A]">
                          {batchResult.evaluation_metrics.rmse}
                        </strong>
                      </span>
                      <span className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1">
                        MAE:{" "}
                        <strong className="text-[#0F172A]">
                          {batchResult.evaluation_metrics.mae}
                        </strong>
                      </span>
                      <span className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1">
                        MSE:{" "}
                        <strong className="text-[#0F172A]">
                          {batchResult.evaluation_metrics.mse}
                        </strong>
                      </span>
                      <span className="rounded-lg border border-[#99F6E4] bg-[#F0FDFA] px-2.5 py-1 text-[#0F766E]">
                        R²:{" "}
                        <strong>{batchResult.evaluation_metrics.r2}</strong>
                      </span>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleDownloadPredictedCsv}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#0F766E]"
                >
                  <Download className="h-4 w-4" />
                  Download Predicted CSV
                </button>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
                <table className="w-full text-left text-xs tabular-nums">
                  <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]">
                    <tr>
                      {batchResult.preview_rows[0] &&
                        Object.keys(batchResult.preview_rows[0])
                          .filter(
                            (k) =>
                              k !== "predicted_aqi" && k !== "cpcb_category"
                          )
                          .slice(0, 9)
                          .map((col) => (
                            <th key={col} className="px-3 py-2.5 font-semibold">
                              {col}
                            </th>
                          ))}
                      <th className="px-3 py-2.5 font-semibold text-[#0F766E]">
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
                        .slice(0, 9);
                      return (
                        <tr key={idx} className="hover:bg-[#F8FAFC]">
                          {cols.map((col) => (
                            <td key={col} className="px-3 py-2 text-[#0F172A]">
                              {String(row[col] ?? "")}
                            </td>
                          ))}
                          <td className="px-3 py-2 font-mono font-bold text-[#0F172A]">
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
