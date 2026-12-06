import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  Lock,
  MapPin,
  RotateCcw,
  SlidersHorizontal,
} from "lucide-react";
import {
  apiClient,
  type SimulatePayload,
  type SimulatorPreset,
} from "../api/client";
import { AqiBadge, getCpcbMeta } from "../components/AqiBadge";
import { CpcbScaleBar } from "../components/CpcbScaleBar";
import { EnvironmentalScene } from "../components/EnvironmentalScene";
import {
  ShapAttributionCard,
  type ShapChartItem,
} from "../components/simulator/ShapAttributionCard";
import {
  DEFAULT_BHUBANESWAR_PAYLOAD,
  GASEOUS_SLIDERS,
  MONTHS,
  PARTICULATE_SLIDERS,
  UNIT_BY_FEATURE,
  WEATHER_SLIDERS,
  type SliderSpec,
} from "../components/simulator/simulatorConfig";
import { SectionCard } from "../components/ui/SectionCard";
import {
  locationToSimulatePayload,
  useLocationContext,
} from "../context/LocationContext";

export const WhatIfSimulator: React.FC = () => {
  const {
    selectedLoc,
    headerLocation,
    loadingLoc,
    locationVersion,
    simulatorState,
    setSimulatorState,
  } = useLocationContext();

  const [presets, setPresets] = useState<SimulatorPreset[]>([]);
  const [simulating, setSimulating] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const simSeqRef = useRef<number>(0);
  const lockNextResultAsBaselineRef = useRef<boolean>(false);

  useEffect(() => {
    let active = true;
    apiClient
      .getPresets()
      .then((res) => {
        if (active) setPresets(res.simulator_presets);
      })
      .catch(() => {
        // fallback preset list remains usable
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (
      simulatorState &&
      simulatorState.forLocationVersion === locationVersion
    ) {
      return;
    }

    if (selectedLoc) {
      const livePayload = locationToSimulatePayload(selectedLoc);
      lockNextResultAsBaselineRef.current = true;
      setSimulatorState({
        mode: "live_location",
        presetId: null,
        sourceLabel: selectedLoc.location.name,
        payload: livePayload,
        resetAnchor: livePayload,
        baselineResult: null,
        simResult: null,
        forLocationVersion: locationVersion,
      });
      return;
    }

    if (!loadingLoc) {
      const fallbackPreset =
        presets.find((p) => p.is_default) || presets[0] || null;
      const fallbackPayload =
        fallbackPreset?.payload || DEFAULT_BHUBANESWAR_PAYLOAD;
      lockNextResultAsBaselineRef.current = true;
      setSimulatorState({
        mode: "preset",
        presetId: fallbackPreset?.id || "bhubaneswar_default",
        sourceLabel:
          fallbackPreset?.label || "Bhubaneswar (Typical Humid Day)",
        payload: fallbackPayload,
        resetAnchor: fallbackPayload,
        baselineResult: null,
        simResult: null,
        forLocationVersion: locationVersion,
      });
    }
  }, [
    selectedLoc,
    loadingLoc,
    locationVersion,
    simulatorState,
    presets,
    setSimulatorState,
  ]);

  const activePayload = simulatorState?.payload ?? null;
  const simResult = simulatorState?.simResult ?? null;
  const baselineResult = simulatorState?.baselineResult ?? null;
  const hasSimResult = Boolean(simResult);

  useEffect(() => {
    if (!activePayload) return;

    const delayMs = hasSimResult ? 150 : 0;
    const timer = window.setTimeout(async () => {
      if (abortRef.current) {
        abortRef.current.abort();
      }
      const controller = new AbortController();
      abortRef.current = controller;
      const reqSeq = ++simSeqRef.current;

      setSimulating(true);
      setError(null);

      try {
        const res = await apiClient.simulate(activePayload, controller.signal);
        if (controller.signal.aborted || simSeqRef.current !== reqSeq) return;
        const shouldLockBaseline = lockNextResultAsBaselineRef.current;
        lockNextResultAsBaselineRef.current = false;

        setSimulatorState((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            simResult: res,
            baselineResult:
              shouldLockBaseline || !prev.baselineResult
                ? res
                : prev.baselineResult,
          };
        });
      } catch (err) {
        if (
          (err as Error).name !== "AbortError" &&
          simSeqRef.current === reqSeq
        ) {
          setError(err instanceof Error ? err.message : "Simulation failed");
        }
      } finally {
        if (!controller.signal.aborted && simSeqRef.current === reqSeq) {
          setSimulating(false);
        }
      }
    }, delayMs);

    return () => {
      window.clearTimeout(timer);
    };
  }, [activePayload, hasSimResult, setSimulatorState]);

  const handleSelectPreset = (preset: SimulatorPreset) => {
    lockNextResultAsBaselineRef.current = true;
    setSimulatorState({
      mode: "preset",
      presetId: preset.id,
      sourceLabel: preset.label,
      payload: preset.payload,
      resetAnchor: preset.payload,
      baselineResult: null,
      simResult: null,
      forLocationVersion: locationVersion,
    });
  };

  const handleUseLiveLocation = () => {
    if (!selectedLoc) return;
    const livePayload = locationToSimulatePayload(selectedLoc);
    lockNextResultAsBaselineRef.current = true;
    setSimulatorState({
      mode: "live_location",
      presetId: null,
      sourceLabel: selectedLoc.location.name,
      payload: livePayload,
      resetAnchor: livePayload,
      baselineResult: null,
      simResult: null,
      forLocationVersion: locationVersion,
    });
  };

  const handleLockBaseline = () => {
    if (!simResult || !activePayload) return;
    setSimulatorState((prev) =>
      prev
        ? {
            ...prev,
            baselineResult: simResult,
            resetAnchor: activePayload,
          }
        : prev
    );
  };

  const handleReset = () => {
    setSimulatorState((prev) =>
      prev
        ? {
            ...prev,
            payload: prev.resetAnchor,
          }
        : prev
    );
  };

  const updateField = (key: keyof SimulatePayload, value: number) => {
    const cleanVal = Number.isFinite(value) ? value : 0;
    setSimulatorState((prev) =>
      prev
        ? {
            ...prev,
            payload: {
              ...prev.payload,
              [key]: cleanVal,
            },
          }
        : prev
    );
  };

  const top8Shap: ShapChartItem[] = useMemo(() => {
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

  const baselineAqi =
    baselineResult?.predicted_aqi ?? simResult?.predicted_aqi ?? 0;
  const currentAqi = simResult?.predicted_aqi ?? 0;
  const absDelta = Math.round((currentAqi - baselineAqi) * 10) / 10;
  const pctDelta =
    baselineAqi > 0
      ? Math.round(((currentAqi - baselineAqi) / baselineAqi) * 1000) / 10
      : 0;
  const currentMeta = getCpcbMeta(currentAqi);

  const displayPayload = activePayload || DEFAULT_BHUBANESWAR_PAYLOAD;
  const isPresetMode = simulatorState?.mode === "preset";
  const activePresetId = isPresetMode ? simulatorState?.presetId : null;

  const renderSliderControl = (spec: SliderSpec) => (
    <div
      key={spec.key}
      className="rounded-xl bg-[#14171D] px-4 py-3 transition-colors hover:bg-[#161A22]"
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <label
          htmlFor={`sim-${spec.key}`}
          className="text-xs font-medium text-[#E4E4E7] sm:text-sm"
        >
          {spec.label}{" "}
          <span className="text-xs text-[#9CA3AF]">({spec.unit})</span>
        </label>
        <input
          type="number"
          aria-label={`${spec.label} value`}
          min={spec.min}
          max={spec.max}
          step={spec.step}
          value={displayPayload[spec.key]}
          onChange={(e) => updateField(spec.key, parseFloat(e.target.value))}
          disabled={!activePayload}
          className="w-20 rounded-lg border border-[#2A2F3A] bg-[#111318] px-2.5 py-1 text-right text-xs font-semibold tabular-nums text-[#F4F4F5] transition-colors focus:border-[#14B8A6] focus:outline-none disabled:opacity-50"
        />
      </div>
      <input
        id={`sim-${spec.key}`}
        type="range"
        min={spec.min}
        max={spec.max}
        step={spec.step}
        value={displayPayload[spec.key]}
        onChange={(e) => updateField(spec.key, parseFloat(e.target.value))}
        disabled={!activePayload}
        className="w-full cursor-pointer accent-[#14B8A6] disabled:opacity-50"
      />
      <div className="mt-1 flex justify-between text-[11px] tabular-nums text-[#71717A]">
        <span>{spec.min}</span>
        <span>{spec.max}</span>
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 rounded-2xl border border-[#2A2F3A] bg-[#1B1E25] p-3.5 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {selectedLoc && (
            <button
              type="button"
              onClick={handleUseLiveLocation}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                !isPresetMode
                  ? "border-[#52525B] bg-[#262A34] text-[#F4F4F5]"
                  : "border-[#2A2F3A] bg-[#14171D] text-[#9CA3AF] hover:border-[#3F4654] hover:text-[#F4F4F5]"
              }`}
            >
              <MapPin
                className={`h-3.5 w-3.5 ${
                  !isPresetMode ? "text-[#14B8A6]" : "text-[#9CA3AF]"
                }`}
              />
              Live Location: {selectedLoc.location.name}
            </button>
          )}

          <span className="ml-1 inline-flex items-center gap-1.5 text-xs font-medium text-[#9CA3AF]">
            <SlidersHorizontal className="h-3.5 w-3.5 text-[#14B8A6]" />
            Presets:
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
                className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? "border-[#52525B] bg-[#262A34] text-[#F4F4F5]"
                    : "border-[#2A2F3A] bg-[#14171D] text-[#9CA3AF] hover:border-[#3F4654] hover:text-[#F4F4F5]"
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleLockBaseline}
            disabled={!simResult}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#2A2F3A] bg-[#14171D] px-3.5 py-2 text-xs font-semibold text-[#F4F4F5] transition-colors hover:border-[#3F4654] hover:bg-[#232730] disabled:opacity-45"
          >
            <Lock className="h-3.5 w-3.5 text-[#14B8A6]" />
            Lock Baseline
          </button>
          <button
            type="button"
            onClick={handleReset}
            disabled={!activePayload}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#2A2F3A] bg-[#14171D] px-3.5 py-2 text-xs font-semibold text-[#9CA3AF] transition-colors hover:border-[#3F4654] hover:text-[#F4F4F5] disabled:opacity-45"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/35 bg-red-950/40 p-3.5 text-sm text-red-200">
          {error}
        </div>
      )}

      <SectionCard
        variant="dark"
        title="Baseline vs. Simulated AQI Experiment"
        subtitle={
          simulatorState?.mode === "preset"
            ? `Explicit Preset Scenario: ${simulatorState.sourceLabel} · Selected overview location remains ${headerLocation.name}`
            : `Live Location Scenario: ${
                selectedLoc?.location.name || headerLocation.name
              } (${
                selectedLoc?.is_live_atmospheric
                  ? "CAMS Atmospheric Estimate"
                  : "Loading environmental inputs..."
              })`
        }
        headerRight={
          simulating || !simResult ? (
            <span className="rounded-full border border-[#2A2F3A] bg-[#14171D] px-3 py-1 text-xs font-medium text-[#14B8A6]">
              {loadingLoc && !selectedLoc
                ? `Loading ${headerLocation.name}...`
                : "Recalculating..."}
            </span>
          ) : (
            <span className="rounded-full border border-[#2A2F3A] bg-[#14171D] px-3 py-1 text-xs font-medium text-[#9CA3AF]">
              LightGBM + TreeSHAP · 150 ms Debounce
            </span>
          )
        }
      >
        {!simResult ? (
          <div
            className="grid animate-pulse grid-cols-1 gap-5 lg:grid-cols-12"
            aria-busy="true"
            aria-label="Loading simulated AQI prediction"
          >
            <div className="flex min-h-[260px] flex-col justify-between rounded-2xl bg-[#14171D] p-6 sm:min-h-[290px] lg:col-span-7">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-3">
                  <div className="h-5 w-44 rounded-full bg-[#2A2F3A]" />
                  <div className="h-16 w-32 rounded-lg bg-[#2A2F3A]" />
                </div>
                <div className="h-16 w-40 rounded-xl bg-[#2A2F3A]" />
              </div>
              <div className="h-12 w-full rounded-xl bg-[#2A2F3A]" />
            </div>
            <div className="rounded-2xl border border-[#2A2F3A] bg-[#14171D] p-5 lg:col-span-5">
              <div className="h-24 rounded-xl bg-[#2A2F3A]/60" />
              <div className="mt-4 h-24 rounded-xl bg-[#2A2F3A]/60" />
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <EnvironmentalScene
              aqi={currentAqi}
              category={simResult.cpcb_category}
              humidityPct={displayPayload.humidity_pct}
              windSpeedKmh={displayPayload.wind_speed_kmh}
              precipMm={displayPayload.precip_mm}
              variant="compact"
              className="border-[#2A2F3A] lg:col-span-7"
            >
              <div className="mt-auto flex flex-col gap-4 pt-6">
                <div className="flex flex-col gap-3 rounded-2xl bg-[#111318]/80 p-4 backdrop-blur-sm ring-1 ring-white/10 sm:flex-row sm:items-end sm:justify-between">
                  <div className="min-w-0">
                    <div className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-0.5 text-xs font-medium text-[#E4E4E7] ring-1 ring-white/15">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: currentMeta.color }}
                      />
                      <span className="[overflow-wrap:break-word]">
                        {isPresetMode
                          ? "Preset AQI Simulation"
                          : `${simulatorState?.sourceLabel || headerLocation.name} · Simulated`}
                      </span>
                    </div>
                    <div className="mt-2.5 flex flex-wrap items-center gap-4">
                      <span className="ap-sim-aqi text-white">
                        {Math.round(currentAqi)}
                      </span>
                      <span
                        className="inline-flex items-center whitespace-nowrap rounded-full px-3.5 py-1 text-sm font-semibold text-[#111318]"
                        style={{ backgroundColor: currentMeta.color }}
                      >
                        {simResult.cpcb_category}
                      </span>
                    </div>
                  </div>

                  <div className="shrink-0 rounded-xl border border-white/15 bg-[#111318]/75 px-3.5 py-2.5 text-sm">
                    <div className="text-xs font-medium text-[#9CA3AF]">
                      Simulated Weather
                    </div>
                    <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 font-semibold tabular-nums text-[#F4F4F5]">
                      <span className="whitespace-nowrap">{displayPayload.temp_c} °C</span>
                      <span className="whitespace-nowrap">{displayPayload.humidity_pct}% RH</span>
                      <span className="whitespace-nowrap">{displayPayload.wind_speed_kmh} km/h</span>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl bg-[#111318]/70 px-3.5 py-2 ring-1 ring-white/10">
                  <CpcbScaleBar aqi={currentAqi} tone="dark" />
                </div>
              </div>
            </EnvironmentalScene>

            <div className="flex flex-col justify-between divide-y divide-[#2A2F3A] rounded-2xl border border-[#2A2F3A] bg-[#14171D] lg:col-span-5">
              <div className="p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#9CA3AF] sm:text-sm">
                    Baseline AQI ({isPresetMode ? "Preset" : headerLocation.name})
                  </span>
                  <AqiBadge
                    aqi={baselineAqi}
                    category={baselineResult?.cpcb_category}
                    size="sm"
                    tone="dark"
                  />
                </div>
                <div className="font-display-num mt-2 text-5xl font-bold leading-none tracking-tight text-[#F4F4F5]">
                  {Math.round(baselineAqi)}
                </div>
              </div>

              <div className="p-5 sm:p-6">
                <div className="text-xs font-medium text-[#9CA3AF] sm:text-sm">
                  Net Change vs. Baseline
                </div>
                <div
                  className={`font-display-num mt-2 flex flex-wrap items-baseline gap-2.5 text-3xl font-bold leading-tight sm:text-4xl ${
                    absDelta < 0
                      ? "text-[#14B8A6]"
                      : absDelta > 0
                        ? "text-[#F87171]"
                        : "text-[#F4F4F5]"
                  }`}
                >
                  <span className="inline-flex items-center gap-1 whitespace-nowrap">
                    {absDelta < 0 ? (
                      <ArrowDownRight className="h-6 w-6" />
                    ) : absDelta > 0 ? (
                      <ArrowUpRight className="h-6 w-6" />
                    ) : null}
                    {absDelta > 0 ? `+${absDelta}` : `${absDelta}`} pts
                  </span>
                  <span className="whitespace-nowrap text-base font-semibold text-[#9CA3AF] sm:text-lg">
                    ({pctDelta > 0 ? `+${pctDelta}%` : `${pctDelta}%`})
                  </span>
                </div>
                <div className="mt-2.5 text-sm text-[#9CA3AF]">
                  Primary SHAP driver:{" "}
                  <strong className="font-semibold text-[#F4F4F5]">
                    {simResult.dominant_driver || "PM2.5"}
                  </strong>
                </div>
              </div>
            </div>
          </div>
        )}

        {simResult && (
          <div
            className="mt-4 rounded-xl border-l-2 bg-[#14171D] px-4 py-3 text-sm leading-relaxed text-[#D4D4D8]"
            style={{ borderLeftColor: currentMeta.color }}
          >
            <strong className="mr-1.5 font-semibold text-[#F4F4F5]">
              CPCB Health Advisory:
            </strong>
            {simResult.advisory}
          </div>
        )}
      </SectionCard>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-6">
          <SectionCard
            variant="dark"
            title="Particulate Matter Levers"
            subtitle="Primary inhalable particulate concentrations"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {PARTICULATE_SLIDERS.map(renderSliderControl)}
            </div>
          </SectionCard>

          <SectionCard
            variant="dark"
            title="Gaseous Pollutant Levers"
            subtitle="Combustion, industrial & photochemical gases"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {GASEOUS_SLIDERS.map(renderSliderControl)}
            </div>
          </SectionCard>

          <SectionCard
            variant="dark"
            title="Meteorology & Calendar Context"
            subtitle="Atmospheric dispersion conditions & seasonality"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {WEATHER_SLIDERS.map(renderSliderControl)}

              <div className="rounded-xl bg-[#14171D] px-4 py-3">
                <span className="mb-2 block text-xs font-medium text-[#E4E4E7] sm:text-sm">
                  Month &amp; Day Type
                </span>
                <div className="flex items-center gap-2">
                  <select
                    aria-label="Month"
                    value={displayPayload.month}
                    onChange={(e) =>
                      updateField("month", parseInt(e.target.value, 10))
                    }
                    disabled={!activePayload}
                    className="flex-1 rounded-lg border border-[#2A2F3A] bg-[#111318] px-2.5 py-2 text-xs font-medium text-[#F4F4F5] focus:border-[#14B8A6] focus:outline-none disabled:opacity-50"
                  >
                    {MONTHS.map((m, idx) => (
                      <option key={m} value={idx + 1}>
                        {m}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Day type"
                    value={displayPayload.day_of_week >= 5 ? 6 : 2}
                    onChange={(e) =>
                      updateField("day_of_week", parseInt(e.target.value, 10))
                    }
                    disabled={!activePayload}
                    className="flex-1 rounded-lg border border-[#2A2F3A] bg-[#111318] px-2.5 py-2 text-xs font-medium text-[#F4F4F5] focus:border-[#14B8A6] focus:outline-none disabled:opacity-50"
                  >
                    <option value={2}>Weekday</option>
                    <option value={6}>Weekend</option>
                  </select>
                </div>
              </div>
            </div>
          </SectionCard>
        </div>

        <ShapAttributionCard
          shapBaseValue={simResult?.shap_base_value}
          data={top8Shap}
        />
      </div>
    </div>
  );
};

export default WhatIfSimulator;
