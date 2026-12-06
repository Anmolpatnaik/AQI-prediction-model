import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  Lock,
  RotateCcw,
  SlidersHorizontal,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  apiClient,
  type SimulatePayload,
  type SimulateResponse,
  type SimulatorPreset,
} from "../api/client";
import { AqiBadge, getCpcbMeta } from "../components/AqiBadge";

const DEFAULT_BHUBANESWAR_PAYLOAD: SimulatePayload = {
  pm25: 42.0,
  pm10: 88.0,
  no2: 26.0,
  so2: 11.0,
  co: 0.78,
  o3: 36.0,
  temp_c: 31.5,
  humidity_pct: 72.0,
  wind_speed_kmh: 11.5,
  pressure_hpa: 1008.0,
  precip_mm: 0.0,
  month: 5,
  day_of_week: 2,
};

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

interface SliderSpec {
  key: keyof SimulatePayload;
  label: string;
  unit: string;
  min: number;
  max: number;
  step: number;
}

const POLLUTANT_SLIDERS: SliderSpec[] = [
  { key: "pm25", label: "PM2.5", unit: "µg/m³", min: 0, max: 600, step: 1 },
  { key: "pm10", label: "PM10", unit: "µg/m³", min: 0, max: 800, step: 1 },
  { key: "no2", label: "NO₂", unit: "µg/m³", min: 0, max: 300, step: 1 },
  { key: "so2", label: "SO₂", unit: "µg/m³", min: 0, max: 150, step: 0.5 },
  { key: "co", label: "CO", unit: "mg/m³", min: 0, max: 20, step: 0.05 },
  { key: "o3", label: "O₃", unit: "µg/m³", min: 0, max: 250, step: 1 },
];

const WEATHER_SLIDERS: SliderSpec[] = [
  { key: "temp_c", label: "Temperature", unit: "°C", min: 5, max: 48, step: 0.5 },
  { key: "humidity_pct", label: "Humidity", unit: "%", min: 10, max: 100, step: 1 },
  {
    key: "wind_speed_kmh",
    label: "Wind Speed",
    unit: "km/h",
    min: 0,
    max: 50,
    step: 0.5,
  },
  { key: "precip_mm", label: "Rainfall", unit: "mm", min: 0, max: 100, step: 0.5 },
  {
    key: "pressure_hpa",
    label: "Pressure",
    unit: "hPa",
    min: 980,
    max: 1030,
    step: 0.5,
  },
];

interface WhatIfSimulatorProps {
  handoffPayload: { label: string; payload: SimulatePayload } | null;
}

export const WhatIfSimulator: React.FC<WhatIfSimulatorProps> = ({
  handoffPayload,
}) => {
  const [presets, setPresets] = useState<SimulatorPreset[]>([]);
  const [activePresetId, setActivePresetId] = useState<string>("bhubaneswar_default");
  const [sourceLabel, setSourceLabel] = useState<string>("Bhubaneswar (Typical Humid Day)");

  const [payload, setPayload] = useState<SimulatePayload>(
    handoffPayload?.payload || DEFAULT_BHUBANESWAR_PAYLOAD
  );
  const [resetAnchor, setResetAnchor] = useState<SimulatePayload>(
    handoffPayload?.payload || DEFAULT_BHUBANESWAR_PAYLOAD
  );
  const [baselineResult, setBaselineResult] = useState<SimulateResponse | null>(null);
  const [simResult, setSimResult] = useState<SimulateResponse | null>(null);
  const [simulating, setSimulating] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const lockNextResultAsBaselineRef = useRef<boolean>(true);

  useEffect(() => {
    apiClient
      .getPresets()
      .then((res) => {
        setPresets(res.simulator_presets);
        if (!handoffPayload && res.simulator_presets.length > 0) {
          const def =
            res.simulator_presets.find((p) => p.is_default) ||
            res.simulator_presets[0];
          setActivePresetId(def.id);
          setSourceLabel(def.label);
          lockNextResultAsBaselineRef.current = true;
          setPayload(def.payload);
          setResetAnchor(def.payload);
        }
      })
      .catch(() => {
        // fallback stays active
      });
  }, [handoffPayload]);

  useEffect(() => {
    if (handoffPayload) {
      setActivePresetId("custom_handoff");
      setSourceLabel(`${handoffPayload.label} (Live Handoff)`);
      lockNextResultAsBaselineRef.current = true;
      setPayload(handoffPayload.payload);
      setResetAnchor(handoffPayload.payload);
    }
  }, [handoffPayload]);

  // 150ms debounced /api/simulate with AbortController
  useEffect(() => {
    const timer = window.setTimeout(async () => {
      if (abortRef.current) {
        abortRef.current.abort();
      }
      const controller = new AbortController();
      abortRef.current = controller;
      setSimulating(true);
      setError(null);

      try {
        const res = await apiClient.simulate(payload, controller.signal);
        setSimResult(res);
        if (lockNextResultAsBaselineRef.current) {
          setBaselineResult(res);
          lockNextResultAsBaselineRef.current = false;
        }
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          setError(err instanceof Error ? err.message : "Simulation failed");
        }
      } finally {
        setSimulating(false);
      }
    }, 150);

    return () => {
      window.clearTimeout(timer);
    };
  }, [payload]);

  const handleSelectPreset = (preset: SimulatorPreset) => {
    setActivePresetId(preset.id);
    setSourceLabel(preset.label);
    lockNextResultAsBaselineRef.current = true;
    setPayload(preset.payload);
    setResetAnchor(preset.payload);
  };

  const handleLockBaseline = () => {
    if (simResult) {
      setBaselineResult(simResult);
      setResetAnchor(payload);
    }
  };

  const handleReset = () => {
    setPayload(resetAnchor);
  };

  const updateField = (key: keyof SimulatePayload, value: number) => {
    setPayload((prev) => ({
      ...prev,
      [key]: Number.isFinite(value) ? value : 0,
    }));
  };

  const top8Shap = useMemo(() => {
    if (!simResult) return [];
    return simResult.shap_contributions.slice(0, 8).map((item) => ({
      ...item,
      displayLabel: `${item.label} (${item.value})`,
    }));
  }, [simResult]);

  const baselineAqi = baselineResult?.predicted_aqi ?? simResult?.predicted_aqi ?? 0;
  const currentAqi = simResult?.predicted_aqi ?? 0;
  const delta = Math.round((currentAqi - baselineAqi) * 10) / 10;
  const currentMeta = getCpcbMeta(currentAqi);

  return (
    <div className="space-y-4">
      {/* Top Preset & Baseline Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500">
            <SlidersHorizontal className="h-3.5 w-3.5 text-emerald-600" />
            Scenarios:
          </span>
          {(presets.length > 0
            ? presets
            : [
                {
                  id: "bhubaneswar_default",
                  label: "Bhubaneswar (Typical Humid Day)",
                  city: "Bhubaneswar",
                  is_default: true,
                  payload: DEFAULT_BHUBANESWAR_PAYLOAD,
                },
              ]
          ).map((preset) => {
            const active = activePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleSelectPreset(preset)}
                className={`rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                  active
                    ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-300"
                    : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                {preset.label}
              </button>
            );
          })}
          {activePresetId === "custom_handoff" && (
            <span className="rounded-xl bg-cyan-50 px-3 py-1.5 text-xs font-medium text-cyan-700 ring-1 ring-cyan-200">
              {sourceLabel}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleLockBaseline}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:border-emerald-300 hover:bg-emerald-50/50 hover:text-emerald-700"
          >
            <Lock className="h-3.5 w-3.5 text-emerald-600" />
            Lock as Baseline
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
        </div>
      </div>

      {/* Main 2-Column Simulator */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left Column: Sliders */}
        <div className="space-y-4 lg:col-span-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="mb-3 text-sm font-semibold text-slate-900">
              Pollutant Policy Levers
            </h2>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              {POLLUTANT_SLIDERS.map((spec) => (
                <div
                  key={spec.key}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-3"
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <label className="text-xs font-medium text-slate-700">
                      {spec.label}{" "}
                      <span className="text-[10px] text-slate-500">
                        ({spec.unit})
                      </span>
                    </label>
                    <input
                      type="number"
                      min={spec.min}
                      max={spec.max}
                      step={spec.step}
                      value={payload[spec.key]}
                      onChange={(e) =>
                        updateField(spec.key, parseFloat(e.target.value))
                      }
                      className="w-20 rounded-lg border border-slate-200 bg-white px-2 py-1 text-right text-xs font-semibold text-emerald-700 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                  <input
                    type="range"
                    min={spec.min}
                    max={spec.max}
                    step={spec.step}
                    value={payload[spec.key]}
                    onChange={(e) =>
                      updateField(spec.key, parseFloat(e.target.value))
                    }
                    className="w-full cursor-pointer"
                  />
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="mb-3 text-sm font-semibold text-slate-900">
              Weather &amp; Calendar Levers
            </h2>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              {WEATHER_SLIDERS.map((spec) => (
                <div
                  key={spec.key}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-3"
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <label className="text-xs font-medium text-slate-700">
                      {spec.label}{" "}
                      <span className="text-[10px] text-slate-500">
                        ({spec.unit})
                      </span>
                    </label>
                    <input
                      type="number"
                      min={spec.min}
                      max={spec.max}
                      step={spec.step}
                      value={payload[spec.key]}
                      onChange={(e) =>
                        updateField(spec.key, parseFloat(e.target.value))
                      }
                      className="w-20 rounded-lg border border-slate-200 bg-white px-2 py-1 text-right text-xs font-semibold text-cyan-700 focus:border-cyan-500 focus:outline-none"
                    />
                  </div>
                  <input
                    type="range"
                    min={spec.min}
                    max={spec.max}
                    step={spec.step}
                    value={payload[spec.key]}
                    onChange={(e) =>
                      updateField(spec.key, parseFloat(e.target.value))
                    }
                    className="w-full cursor-pointer"
                  />
                </div>
              ))}

              {/* Month & Day Type */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <label className="mb-2 block text-xs font-medium text-slate-700">
                  Month &amp; Day Type
                </label>
                <div className="flex items-center gap-2">
                  <select
                    value={payload.month}
                    onChange={(e) =>
                      updateField("month", parseInt(e.target.value, 10))
                    }
                    className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-emerald-500 focus:outline-none"
                  >
                    {MONTHS.map((m, idx) => (
                      <option key={m} value={idx + 1}>
                        {m}
                      </option>
                    ))}
                  </select>
                  <select
                    value={payload.day_of_week >= 5 ? 6 : 2}
                    onChange={(e) =>
                      updateField("day_of_week", parseInt(e.target.value, 10))
                    }
                    className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-emerald-500 focus:outline-none"
                  >
                    <option value={2}>Weekday</option>
                    <option value={6}>Weekend</option>
                  </select>
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* Right Column: Live Comparison + SHAP Waterfall */}
        <div className="space-y-4 lg:col-span-6">
          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
              {error}
            </div>
          )}

          {/* Baseline vs Simulated AQI Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <div className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Baseline vs. Simulated AQI
                </div>
                <div className="text-sm font-semibold text-slate-900">
                  {sourceLabel}
                </div>
              </div>
              {simulating && (
                <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700">
                  Recalculating...
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <div className="text-[11px] text-slate-500">Baseline AQI</div>
                <div className="mt-1 text-2xl font-bold text-slate-800">
                  {Math.round(baselineAqi)}
                </div>
                <div className="mt-2">
                  <AqiBadge
                    aqi={baselineAqi}
                    category={baselineResult?.cpcb_category}
                  />
                </div>
              </div>

              <div
                className="rounded-xl border p-3.5"
                style={{
                  borderColor: currentMeta.borderTint,
                  backgroundColor: currentMeta.bgTint,
                }}
              >
                <div className="text-[11px] text-slate-600">Simulated AQI</div>
                <div
                  className="mt-1 text-3xl font-extrabold"
                  style={{ color: currentMeta.textColor }}
                >
                  {Math.round(currentAqi)}
                </div>
                <div className="mt-2">
                  <AqiBadge
                    aqi={currentAqi}
                    category={simResult?.cpcb_category}
                  />
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <div className="text-[11px] text-slate-500">Net Delta</div>
                <div
                  className={`mt-1 flex items-center gap-1 text-2xl font-bold ${
                    delta < 0
                      ? "text-emerald-600"
                      : delta > 0
                        ? "text-red-600"
                        : "text-slate-700"
                  }`}
                >
                  {delta < 0 ? (
                    <ArrowDownRight className="h-5 w-5" />
                  ) : delta > 0 ? (
                    <ArrowUpRight className="h-5 w-5" />
                  ) : null}
                  {delta > 0 ? `+${delta}` : `${delta}`} pts
                </div>
                <div className="mt-2 text-[11px] text-slate-500">
                  Top driver:{" "}
                  <span className="font-semibold text-slate-800">
                    {simResult?.dominant_driver || "PM2.5"}
                  </span>
                </div>
              </div>
            </div>

            {simResult && (
              <div
                className="mt-4 rounded-xl border bg-slate-50 p-3 text-xs leading-relaxed text-slate-700"
                style={{
                  borderColor: currentMeta.borderTint,
                }}
              >
                <span
                  className="mr-2 font-semibold"
                  style={{ color: currentMeta.textColor }}
                >
                  CPCB Health Advisory:
                </span>
                {simResult.advisory}
              </div>
            )}
          </div>

          {/* Live SHAP Factor Breakdown */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Live SHAP Feature Contributions
                </h3>
                <p className="text-xs text-slate-500">
                  Top 8 features pushing AQI up (red) or down (green) from base
                  expectation ({simResult?.shap_base_value ?? "—"})
                </p>
              </div>
            </div>

            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={top8Shap}
                  layout="vertical"
                  margin={{ top: 5, right: 20, left: 20, bottom: 5 }}
                >
                  <CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" />
                  <XAxis
                    type="number"
                    tick={{ fill: "#64748B", fontSize: 11 }}
                  />
                  <YAxis
                    type="category"
                    dataKey="displayLabel"
                    width={145}
                    tick={{ fill: "#334155", fontSize: 11 }}
                  />
                  <ReferenceLine x={0} stroke="#94A3B8" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#FFFFFF",
                      borderColor: "#E2E8F0",
                      color: "#0F172A",
                      fontSize: "12px",
                    }}
                    formatter={(val: number) => [
                      `${val > 0 ? "+" : ""}${val} AQI pts`,
                      "SHAP Impact",
                    ]}
                  />
                  <Bar dataKey="shap_value" radius={[4, 4, 4, 4]}>
                    {top8Shap.map((entry) => (
                      <Cell
                        key={entry.feature}
                        fill={entry.shap_value >= 0 ? "#EF4444" : "#22C55E"}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
