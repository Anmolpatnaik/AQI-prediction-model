import React from "react";
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  Info,
  MapPin,
  Radio,
} from "lucide-react";
import type { LocationOverviewResponse } from "../../api/client";
import { getCpcbMeta } from "../AqiBadge";
import { CpcbScaleBar } from "../CpcbScaleBar";

export interface PendingLocationMeta {
  name: string;
  district?: string | null;
  state?: string | null;
  lat: number;
  lon: number;
}

function formatIstTimestamp(iso: string): string {
  try {
    const d = new Date(iso);
    return (
      d.toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }) + " IST"
    );
  } catch {
    return iso;
  }
}

function formatForecastDayParts(isoDate: string): {
  weekday: string;
  shortDate: string;
} {
  try {
    const d = new Date(`${isoDate}T12:00:00Z`);
    const weekday = d
      .toLocaleDateString("en-IN", { weekday: "short", timeZone: "UTC" })
      .toUpperCase();
    const shortDate = d.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      timeZone: "UTC",
    });
    return { weekday, shortDate };
  } catch {
    return { weekday: "DAY", shortDate: isoDate.slice(5) };
  }
}

interface OverviewHeroContentProps {
  headerLocation: PendingLocationMeta;
  selectedLoc: LocationOverviewResponse | null;
  loadingLoc: boolean;
  locError: string | null;
  hasRetry: boolean;
  onRetry: () => void;
  onResetBhubaneswar: () => void;
  onOpenSimulator: () => void;
}

export const OverviewHeroContent: React.FC<OverviewHeroContentProps> =
  React.memo(
    ({
      headerLocation,
      selectedLoc,
      loadingLoc,
      locError,
      hasRetry,
      onRetry,
      onResetBhubaneswar,
      onOpenSimulator,
    }) => {
      const currentMeta = selectedLoc
        ? getCpcbMeta(selectedLoc.current.aqi)
        : null;

      return (
        <>
          <div className="mt-auto min-w-0 pb-5 pt-8 sm:pt-12">
            {loadingLoc ? (
              <div
                className="animate-pulse space-y-6"
                aria-busy="true"
                aria-label="Loading atmospheric AQI overview"
              >
                <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
                  <div className="space-y-3">
                    <div className="h-5 w-64 rounded bg-white/15" />
                    <div className="h-24 w-48 rounded-xl bg-white/20" />
                    <div className="h-4 w-72 rounded bg-white/10" />
                  </div>
                  <div className="h-28 w-full rounded-2xl bg-white/10 lg:w-96" />
                </div>
              </div>
            ) : locError ? (
              <div className="max-w-xl space-y-3 rounded-2xl border border-red-400/35 bg-red-950/75 p-5 text-sm text-red-100 backdrop-blur-md">
                <div className="font-semibold">
                  Unable to load AQI estimate for {headerLocation.name}
                </div>
                <p className="text-xs leading-relaxed text-red-200">{locError}</p>
                <div className="flex flex-wrap gap-2">
                  {hasRetry && (
                    <button
                      type="button"
                      onClick={onRetry}
                      className="rounded-lg bg-red-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-red-500"
                    >
                      Retry
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onResetBhubaneswar}
                    className="rounded-lg border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/20"
                  >
                    Reset to Bhubaneswar
                  </button>
                </div>
              </div>
            ) : selectedLoc && currentMeta ? (
              <div className="grid grid-cols-1 items-end gap-6 lg:grid-cols-12">
                <div className="min-w-0 rounded-2xl bg-gradient-to-br from-[#09080C]/80 via-[#0C0B0F]/68 to-[#0C0B0F]/45 p-5 backdrop-blur-sm ring-1 ring-white/15 sm:p-6 lg:col-span-7">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <MapPin className="h-5 w-5 shrink-0 text-amber-300" />
                      <h1 className="ap-location-heading text-white [overflow-wrap:break-word]">
                        {headerLocation.name}
                      </h1>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-slate-200">
                      {(headerLocation.district || headerLocation.state) && (
                        <span>
                          {[headerLocation.district, headerLocation.state]
                            .filter(Boolean)
                            .join(", ")}
                        </span>
                      )}
                      {(headerLocation.district || headerLocation.state) && (
                        <span className="text-slate-400">·</span>
                      )}
                      <span className="whitespace-nowrap font-mono text-xs tabular-nums text-slate-300 sm:text-sm">
                        {headerLocation.lat.toFixed(2)}°N,{" "}
                        {headerLocation.lon.toFixed(2)}°E
                      </span>
                    </div>
                  </div>

                  <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-4">
                    <div className="ap-hero-aqi text-white drop-shadow-sm">
                      {Math.round(selectedLoc.current.aqi)}
                    </div>

                    <div className="min-w-0 space-y-2.5">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span
                          className="inline-flex items-center whitespace-nowrap rounded-full px-3.5 py-1 text-sm font-semibold text-slate-950 shadow-sm"
                          style={{ backgroundColor: currentMeta.color }}
                        >
                          {selectedLoc.current.cpcb_category}
                        </span>
                        <span className="whitespace-nowrap text-sm font-medium text-slate-200">
                          Current-Hour AQI · {selectedLoc.today_estimate_date}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2 text-sm text-slate-200">
                        <div className="flex items-baseline gap-1.5 whitespace-nowrap">
                          <span className="text-slate-300">PM2.5</span>
                          <span className="ap-stat-lg text-white">
                            {selectedLoc.current.pollutants.pm25}
                          </span>
                          <span className="text-xs text-slate-300">µg/m³</span>
                        </div>
                        <div className="flex items-baseline gap-1.5 whitespace-nowrap">
                          <span className="text-slate-300">PM10</span>
                          <span className="ap-stat-lg text-white">
                            {selectedLoc.current.pollutants.pm10}
                          </span>
                          <span className="text-xs text-slate-300">µg/m³</span>
                        </div>
                        <div className="whitespace-nowrap">
                          <span className="text-slate-300">Dominant: </span>
                          <strong className="font-semibold text-white">
                            {selectedLoc.current.dominant_pollutant}
                          </strong>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="mt-5 max-w-xl">
                    <CpcbScaleBar aqi={selectedLoc.current.aqi} tone="dark" />
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs leading-relaxed text-slate-200">
                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                      {selectedLoc.is_live_atmospheric ? (
                        <Radio className="h-3.5 w-3.5 text-teal-300" />
                      ) : (
                        <AlertTriangle className="h-3.5 w-3.5 text-amber-300" />
                      )}
                      {selectedLoc.is_live_atmospheric
                        ? "CAMS Atmospheric Estimate"
                        : "Historical Seasonal Fallback (Not Live)"}
                    </span>
                    <span className="hidden text-slate-500 sm:inline">|</span>
                    <div className="group relative inline-flex min-w-0 items-center gap-1">
                      <span className="cursor-help underline decoration-white/30 decoration-dotted underline-offset-4">
                        {selectedLoc.is_historical_training_hub
                          ? `Historical Training Hub · ${selectedLoc.nearest_cpcb_city}`
                          : `Atmospheric Grid Estimate — Unseen Training Location (${selectedLoc.distance_km} km from ${selectedLoc.nearest_cpcb_city})`}
                      </span>
                      <Info className="h-3.5 w-3.5 shrink-0 text-slate-300" />
                      <div className="pointer-events-none absolute bottom-full left-0 z-30 mb-2 hidden w-72 rounded-xl border border-[#E2E8F0] bg-white p-3 text-xs leading-relaxed text-[#64748B] shadow-xl group-hover:block">
                        {selectedLoc.is_historical_training_hub
                          ? "Included in the 2015–Jul 2020 Kaggle CPCB training dataset. Current AQI is modeled from Copernicus CAMS atmospheric grids + LightGBM (not a physical station feed)."
                          : "Not part of the 26-city 2015–Jul 2020 Kaggle training dataset (absence from training data does not prove absence of physical monitors). Predictions use CAMS atmospheric grids + 3-nearest-training-hub IDW seasonal baselines."}
                      </div>
                    </div>
                    <span className="hidden text-slate-500 sm:inline">|</span>
                    <span className="inline-flex items-center gap-1 whitespace-nowrap tabular-nums">
                      <Clock className="h-3.5 w-3.5 text-slate-300" />
                      Updated {formatIstTimestamp(selectedLoc.updated_at)}
                    </span>
                  </div>
                </div>

                <div className="min-w-0 lg:col-span-5">
                  <div className="rounded-2xl border border-white/15 bg-[#09080C]/70 p-5 backdrop-blur-md">
                    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
                      <div>
                        <div className="text-sm font-medium text-slate-300">
                          Surface Temperature
                        </div>
                        <div className="ap-stat-lg mt-1 whitespace-nowrap text-white">
                          {selectedLoc.current.weather.temp_c} °C
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={onOpenSimulator}
                        className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-teal-500/20 px-4 py-2 text-sm font-semibold text-teal-200 ring-1 ring-teal-400/35 transition-colors hover:bg-teal-500/30"
                      >
                        Simulate Scenario
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-x-5 gap-y-3 text-sm sm:grid-cols-4 lg:grid-cols-2">
                      <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2 lg:border-b-0 lg:pb-0">
                        <span className="text-slate-300">Humidity</span>
                        <span className="whitespace-nowrap font-semibold tabular-nums text-white">
                          {selectedLoc.current.weather.humidity_pct}%
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2 lg:border-b-0 lg:pb-0">
                        <span className="text-slate-300">Wind Speed</span>
                        <span className="whitespace-nowrap font-semibold tabular-nums text-white">
                          {selectedLoc.current.weather.wind_speed_kmh} km/h
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-300">Pressure</span>
                        <span className="whitespace-nowrap font-semibold tabular-nums text-white">
                          {Math.round(selectedLoc.current.weather.pressure_hpa)} hPa
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-300">Precipitation</span>
                        <span className="whitespace-nowrap font-semibold tabular-nums text-white">
                          {selectedLoc.current.weather.precip_mm} mm
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ) : null}
          </div>

          <div className="border-t border-white/15 pt-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-slate-300">
              <span>5-Day Atmospheric Forecast (Tomorrow → +5d · IST)</span>
              {selectedLoc && (
                <span className="whitespace-nowrap tabular-nums text-slate-300/90">
                  Today 24h daily seed: {Math.round(selectedLoc.today_daily_estimate_aqi)} AQI
                </span>
              )}
            </div>

            {loadingLoc ? (
              <div className="grid animate-pulse grid-cols-2 gap-3 sm:grid-cols-5">
                {Array.from({ length: 5 }).map((_, idx) => (
                  <div key={idx} className="h-16 rounded-lg bg-white/5" />
                ))}
              </div>
            ) : selectedLoc ? (
              <div className="grid grid-cols-2 divide-y divide-white/10 sm:grid-cols-5 sm:divide-x sm:divide-y-0">
                {selectedLoc.forecast_5d.map((day, idx) => {
                  const { weekday, shortDate } = formatForecastDayParts(day.date);
                  const dayMeta = getCpcbMeta(day.predicted_aqi);
                  return (
                    <div
                      key={day.date}
                      className={`min-w-0 py-2.5 sm:py-1 ${
                        idx === 0 ? "sm:pr-4" : idx === 4 ? "sm:pl-4" : "sm:px-4"
                      } ${idx % 2 === 1 ? "pl-3 sm:pl-4" : "pr-3 sm:pr-4"}`}
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-[11px] font-semibold tracking-wide text-slate-200">
                          {weekday}
                        </span>
                        <span className="whitespace-nowrap text-[11px] text-slate-400">
                          {shortDate}
                        </span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-baseline gap-2">
                        <span className="font-display-num text-2xl font-bold text-white">
                          {Math.round(day.predicted_aqi)}
                        </span>
                        <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium text-slate-200">
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: dayMeta.color }}
                          />
                          {day.cpcb_category}
                        </span>
                      </div>
                      <div className="mt-1 whitespace-nowrap text-[11px] tabular-nums text-slate-400">
                        {day.temp_c}°C · {day.humidity_pct}% RH
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : null}
          </div>
        </>
      );
    }
  );

OverviewHeroContent.displayName = "OverviewHeroContent";
