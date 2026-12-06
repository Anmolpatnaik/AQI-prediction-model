import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  Info,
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
import { CpcbScaleBar } from "../components/CpcbScaleBar";
import { EnvironmentalScene } from "../components/EnvironmentalScene";
import { SectionCard } from "../components/ui/SectionCard";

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

const PARTICULATE_SLIDERS: SliderSpec[] = [
  { key: "pm25", label: "PM2.5 (Fine Particulate)", unit: "µg/m³", min: 0, max: 600, step: 1 },
  { key: "pm10", label: "PM10 (Coarse Particulate)", unit: "µg/m³", min: 0, max: 800, step: 1 },
];

const GASEOUS_SLIDERS: SliderSpec[] = [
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
    label: "Surface Pressure",
    unit: "hPa",
    min: 980,
    max: 1030,
    step: 0.5,
  },
];

const UNIT_BY_FEATURE: Record<string, string> = {
  "PM2.5": "µg/m³",
  PM10: "µg/m³",
  NO2: "µg/m³",
  SO2: "µg/m³",
  CO: "mg/m³",
  O3: "µg/m³",
  temp_c: "°C",
  humidity_pct: "%",
  wind_speed_kmh: "km/h",
  pressure_hpa: "hPa",
  precip_mm: "mm",
};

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
  const [simulating, setSimulating] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const lockNextResultAsBaselineRef = useRef<boolean>(true);
  const hasInitialResultRef = useRef<boolean>(false);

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
        // default fallback remains active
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

  // Immediate initial fetch (0ms) then 150ms debounced /api/simulate with AbortController
  useEffect(() => {
    const delayMs = hasInitialResultRef.current ? 150 : 0;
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
        if (controller.signal.aborted) return;
        hasInitialResultRef.current = true;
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
        if (!controller.signal.aborted) {
          setSimulating(false);
        }
      }
    }, delayMs);

    return () => {
      window.clearTimeout(timer);
    };
  }, [payload]);

  const handleSelectPreset = (preset: SimulatorPreset) => {
    setActivePresetId(preset.id);
    setSourceLabel(preset.label);
    lockNextResultAsBaselineRef.current = true;
    hasInitialResultRef.current = false;
    setSimResult(null);
    setBaselineResult(null);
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
    return simResult.shap_contributions.slice(0, 8).map((item) => {
      const unit = UNIT_BY_FEATURE[item.feature];
      return {
        ...item,
        displayLabel: unit
          ? `${item.label} (${item.value} ${unit})`
          : `${item.label} (${item.value})`,
      };
    });
  }, [simResult]);

  const baselineAqi = baselineResult?.predicted_aqi ?? simResult?.predicted_aqi ?? 0;
  const currentAqi = simResult?.predicted_aqi ?? 0;
  const absDelta = Math.round((currentAqi - baselineAqi) * 10) / 10;
  const pctDelta =
    baselineAqi > 0
      ? Math.round(((currentAqi - baselineAqi) / baselineAqi) * 1000) / 10
      : 0;
  const currentMeta = getCpcbMeta(currentAqi);

  const renderSliderCard = (spec: SliderSpec) => (
    <div
      key={spec.key}
      className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5"
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <label
          htmlFor={`sim-${spec.key}`}
          className="text-xs font-semibold text-[#0F172A]"
        >
          {spec.label}{" "}
          <span className="font-normal text-[#64748B]">({spec.unit})</span>
        </label>
        <input
          type="number"
          aria-label={`${spec.label} value`}
          min={spec.min}
          max={spec.max}
          step={spec.step}
          value={payload[spec.key]}
          onChange={(e) => updateField(spec.key, parseFloat(e.target.value))}
          className="w-20 rounded-lg border border-[#E2E8F0] bg-white px-2 py-1 text-right text-xs font-semibold tabular-nums text-[#0F766E] focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/15"
        />
      </div>
      <input
        id={`sim-${spec.key}`}
        type="range"
        min={spec.min}
        max={spec.max}
        step={spec.step}
        value={payload[spec.key]}
        onChange={(e) => updateField(spec.key, parseFloat(e.target.value))}
        className="w-full cursor-pointer"
      />
      <div className="mt-1 flex justify-between text-[10px] tabular-nums text-[#64748B]">
        <span>{spec.min}</span>
        <span>{spec.max}</span>
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Top Scenario & Experiment Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 inline-flex items-center gap-1.5 text-xs font-semibold text-[#64748B]">
            <SlidersHorizontal className="h-3.5 w-3.5 text-[#0D9488]" />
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
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? "border border-[#99F6E4] bg-[#F0FDFA] text-[#0F766E]"
                    : "border border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] hover:bg-slate-100 hover:text-[#0F172A]"
                }`}
              >
                {preset.label}
              </button>
            );
          })}
          {activePresetId === "custom_handoff" && (
            <span className="rounded-xl border border-[#99F6E4] bg-[#F0FDFA] px-3 py-1.5 text-xs font-semibold text-[#0F766E]">
              {sourceLabel}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleLockBaseline}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:border-[#0D9488] hover:bg-[#F0FDFA] hover:text-[#0F766E]"
          >
            <Lock className="h-3.5 w-3.5 text-[#0D9488]" />
            Lock as Baseline
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-xs font-semibold text-[#64748B] transition-colors hover:bg-slate-100 hover:text-[#0F172A]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
        </div>
      </div>

      {/* Primary Visual Element: Baseline vs. Simulated AQI Comparison */}
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      <SectionCard
        title="Baseline vs. Simulated AQI Experiment"
        subtitle={`Active scenario: ${sourceLabel}`}
        headerRight={
          simulating ? (
            <span className="rounded-full border border-[#99F6E4] bg-[#F0FDFA] px-2.5 py-1 text-[11px] font-medium text-[#0F766E]">
              Recalculating...
            </span>
          ) : (
            <span className="rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-[11px] font-medium text-[#64748B]">
              LightGBM + TreeSHAP · 150 ms Debounce
            </span>
          )
        }
      >
        {!simResult ? (
          <div
            className="grid grid-cols-1 gap-4 lg:grid-cols-12 animate-pulse"
            aria-busy="true"
            aria-label="Loading simulated AQI prediction"
          >
            <div className="min-h-[250px] sm:min-h-[280px] rounded-2xl bg-slate-900/90 p-6 flex flex-col justify-between lg:col-span-7">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-3">
                  <div className="h-5 w-40 rounded-full bg-white/15" />
                  <div className="h-16 w-32 rounded-lg bg-white/20" />
                </div>
                <div className="h-16 w-40 rounded-xl bg-white/10" />
              </div>
              <div className="h-12 w-full rounded-xl bg-white/10" />
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-5 lg:grid-cols-1">
              <div className="h-28 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4" />
              <div className="h-28 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4" />
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Expressive Live Simulated Environmental Scene */}
            <EnvironmentalScene
              aqi={currentAqi}
              category={simResult.cpcb_category}
              humidityPct={payload.humidity_pct}
              windSpeedKmh={payload.wind_speed_kmh}
              precipMm={payload.precip_mm}
              variant="compact"
              className="lg:col-span-7"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-950/45 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-slate-200 backdrop-blur-sm ring-1 ring-white/15">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: currentMeta.color }}
                    />
                    Simulated AQI Response
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-center gap-4">
                    <span className="text-6xl font-extrabold leading-none tabular-nums tracking-tight text-white drop-shadow-md sm:text-7xl">
                      {Math.round(currentAqi)}
                    </span>
                    <span
                      className="inline-flex items-center rounded-full px-3.5 py-1 text-xs font-bold text-slate-950 shadow-sm"
                      style={{ backgroundColor: currentMeta.color }}
                    >
                      {simResult.cpcb_category}
                    </span>
                  </div>
                </div>

                <div className="shrink-0 rounded-xl border border-white/15 bg-slate-950/35 px-3.5 py-2.5 text-xs backdrop-blur-md">
                  <div className="text-[10px] font-medium uppercase tracking-wider text-slate-300">
                    Simulated Weather
                  </div>
                  <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 font-semibold tabular-nums text-white">
                    <span>{payload.temp_c}°C</span>
                    <span>{payload.humidity_pct}% RH</span>
                    <span>{payload.wind_speed_kmh} km/h</span>
                  </div>
                </div>
              </div>

              <div className="mt-4 rounded-xl border border-white/15 bg-slate-950/40 px-3.5 py-2.5 backdrop-blur-sm">
                <CpcbScaleBar aqi={currentAqi} tone="dark" />
              </div>
            </EnvironmentalScene>

            {/* Baseline vs. Delta Readout Stack */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-5 lg:grid-cols-1">
              {/* Baseline AQI */}
              <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-5">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                    Baseline AQI
                  </div>
                  <AqiBadge
                    aqi={baselineAqi}
                    category={baselineResult?.cpcb_category}
                    size="sm"
                  />
                </div>
                <div className="mt-2.5 text-4xl font-extrabold tabular-nums tracking-tight text-[#0F172A]">
                  {Math.round(baselineAqi)}
                </div>
              </div>

              {/* Net Absolute & Percentage Change */}
              <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-5">
                <div className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                  Change vs. Baseline
                </div>
                <div
                  className={`mt-2.5 flex flex-wrap items-baseline gap-2 text-2xl font-extrabold tabular-nums sm:text-3xl ${
                    absDelta < 0
                      ? "text-[#0D9488]"
                      : absDelta > 0
                        ? "text-[#EF4444]"
                        : "text-[#0F172A]"
                  }`}
                >
                  <span className="inline-flex items-center gap-1">
                    {absDelta < 0 ? (
                      <ArrowDownRight className="h-5 w-5" />
                    ) : absDelta > 0 ? (
                      <ArrowUpRight className="h-5 w-5" />
                    ) : null}
                    {absDelta > 0 ? `+${absDelta}` : `${absDelta}`} pts
                  </span>
                  <span className="text-sm font-bold sm:text-base">
                    ({pctDelta > 0 ? `+${pctDelta}%` : `${pctDelta}%`})
                  </span>
                </div>
                <div className="mt-2 text-xs text-[#64748B]">
                  Primary SHAP driver:{" "}
                  <strong className="text-[#0F172A]">
                    {simResult.dominant_driver || "PM2.5"}
                  </strong>
                </div>
              </div>
            </div>
          </div>
        )}

        {simResult && (
          <div
            className="mt-4 rounded-xl border bg-[#F8FAFC] px-4 py-3 text-xs leading-relaxed text-[#0F172A]"
            style={{ borderColor: currentMeta.borderTint }}
          >
            <strong className="mr-1.5" style={{ color: currentMeta.textColor }}>
              CPCB Health Advisory:
            </strong>
            {simResult.advisory}
          </div>
        )}
      </SectionCard>

      {/* Main 2-Column Workspace: Controls (Left) + SHAP Attribution (Right) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left Column: Logical Control Groups */}
        <div className="space-y-5 lg:col-span-6">
          <SectionCard
            title="Particulate Matter Levers"
            subtitle="Primary inhalable particulate concentrations"
          >
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              {PARTICULATE_SLIDERS.map(renderSliderCard)}
            </div>
          </SectionCard>

          <SectionCard
            title="Gaseous Pollutant Levers"
            subtitle="Combustion, industrial & photochemical gases"
          >
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              {GASEOUS_SLIDERS.map(renderSliderCard)}
            </div>
          </SectionCard>

          <SectionCard
            title="Meteorology & Calendar Context"
            subtitle="Atmospheric dispersion conditions & seasonality"
          >
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              {WEATHER_SLIDERS.map(renderSliderCard)}

              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                <span className="mb-2 block text-xs font-semibold text-[#0F172A]">
                  Month &amp; Day Type
                </span>
                <div className="flex items-center gap-2">
                  <select
                    aria-label="Month"
                    value={payload.month}
                    onChange={(e) =>
                      updateField("month", parseInt(e.target.value, 10))
                    }
                    className="flex-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-2 text-xs font-medium text-[#0F172A] focus:border-[#0D9488] focus:outline-none"
                  >
                    {MONTHS.map((m, idx) => (
                      <option key={m} value={idx + 1}>
                        {m}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Day type"
                    value={payload.day_of_week >= 5 ? 6 : 2}
                    onChange={(e) =>
                      updateField("day_of_week", parseInt(e.target.value, 10))
                    }
                    className="flex-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-2 text-xs font-medium text-[#0F172A] focus:border-[#0D9488] focus:outline-none"
                  >
                    <option value={2}>Weekday</option>
                    <option value={6}>Weekend</option>
                  </select>
                </div>
              </div>
            </div>
          </SectionCard>
        </div>

        {/* Right Column: Live SHAP Contribution Waterfall + Scientific Disclaimer */}
        <div className="space-y-5 lg:col-span-6">
          <SectionCard
            title="Live SHAP Feature Contributions"
            subtitle={`Top 8 features pushing AQI up (red) or down (teal) from LightGBM base expectation (${
              simResult?.shap_base_value ?? "—"
            })`}
            headerRight={
              <div className="flex items-center gap-3 text-[11px] font-medium">
                <span className="inline-flex items-center gap-1 text-[#B91C1C]">
                  <span className="h-2.5 w-2.5 rounded-sm bg-[#EF4444]" />
                  Increases AQI
                </span>
                <span className="inline-flex items-center gap-1 text-[#0F766E]">
                  <span className="h-2.5 w-2.5 rounded-sm bg-[#0D9488]" />
                  Reduces AQI
                </span>
              </div>
            }
          >
            <div className="h-[420px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={top8Shap}
                  layout="vertical"
                  margin={{ top: 8, right: 24, left: 16, bottom: 8 }}
                >
                  <CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" />
                  <XAxis
                    type="number"
                    tick={{ fill: "#64748B", fontSize: 11 }}
                    axisLine={{ stroke: "#E2E8F0" }}
                    label={{
                      value: "SHAP Contribution (AQI Points)",
                      position: "insideBottom",
                      offset: -2,
                      fill: "#64748B",
                      fontSize: 11,
                    }}
                  />
                  <YAxis
                    type="category"
                    dataKey="displayLabel"
                    width={175}
                    tick={{ fill: "#0F172A", fontSize: 11 }}
                    axisLine={{ stroke: "#E2E8F0" }}
                  />
                  <ReferenceLine x={0} stroke="#64748B" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#FFFFFF",
                      borderColor: "#E2E8F0",
                      borderRadius: "10px",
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
                        fill={entry.shap_value >= 0 ? "#EF4444" : "#0D9488"}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </SectionCard>

          <div className="flex items-start gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0D9488]" />
            <div className="space-y-1 text-xs leading-relaxed text-[#64748B]">
              <div className="font-semibold text-[#0F172A]">
                Interpretation Note — Model Sensitivity vs. Causal Policy Outcome
              </div>
              <p>
                Simulated AQI values and SHAP attributions reflect the{" "}
                <strong className="text-[#0F172A]">
                  trained LightGBM estimator&apos;s learned statistical response
                </strong>{" "}
                to hypothetical feature inputs, not proven causal outcomes of a
                real-world policy intervention. In atmospheric reality, emissions
                sources co-vary (e.g., traffic reductions simultaneously alter
                PM2.5, PM10, NO₂, and CO) and meteorological dispersion varies
                non-linearly.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
