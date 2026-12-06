import React, { useMemo } from "react";
import { CloudRain, Eye, Moon, Sun, Sunrise, Sunset, Wind } from "lucide-react";
import {
  getSceneAppearanceMeta,
  type SceneTimePeriod,
} from "../theme/sceneThemes";
import { AtmosphericBackdrop } from "./AtmosphericBackdrop";

export { getSceneAppearanceMeta, resolveIstPeriod } from "../theme/sceneThemes";
export type { SceneTimePeriod } from "../theme/sceneThemes";

export interface EnvironmentalSceneProps {
  aqi: number;
  category?: string;
  humidityPct?: number | null;
  windSpeedKmh?: number | null;
  precipMm?: number | null;
  updatedAt?: string;
  timeMode?: "auto" | SceneTimePeriod;
  variant?: "hero" | "compact";
  children: React.ReactNode;
  className?: string;
}

export const EnvironmentalScene: React.FC<EnvironmentalSceneProps> = ({
  aqi,
  category,
  humidityPct = null,
  windSpeedKmh = null,
  precipMm = null,
  updatedAt,
  timeMode = "auto",
  variant = "hero",
  children,
  className = "",
}) => {
  const { period, topSkyIsDark } = useMemo(
    () => getSceneAppearanceMeta(aqi, category, updatedAt, timeMode),
    [aqi, category, updatedAt, timeMode]
  );

  const hasPrecipData =
    precipMm !== null && precipMm !== undefined && Number.isFinite(precipMm);
  const isRaining = hasPrecipData && (precipMm as number) > 0;
  const rainDurationSec = isRaining
    ? Math.max(0.45, Math.min(1.2, 1.05 - (precipMm as number) * 0.08))
    : 1.0;

  const hasWindData =
    windSpeedKmh !== null &&
    windSpeedKmh !== undefined &&
    Number.isFinite(windSpeedKmh);
  const cloudDurationSec = hasWindData
    ? Math.max(18, Math.min(62, 56 - (windSpeedKmh as number) * 1.1))
    : 46;

  const PeriodIcon =
    period === "morning"
      ? Sunrise
      : period === "day"
        ? Sun
        : period === "evening"
          ? Sunset
          : Moon;

  const periodLabel =
    period === "morning"
      ? "Morning Glow (IST)"
      : period === "day"
        ? "Daylight (IST)"
        : period === "evening"
          ? "Sunset Horizon (IST)"
          : "Night Sky (IST)";

  return (
    <div
      className={`relative overflow-x-clip bg-[#0C0B0F] text-white transition-colors duration-700 ${
        variant === "hero"
          ? "w-full min-h-[70vh] lg:min-h-[76vh]"
          : "min-h-[260px] rounded-2xl border border-[#2A2F3A] sm:min-h-[290px]"
      } ${className}`}
      style={
        {
          "--airpulse-cloud-duration": `${cloudDurationSec}s`,
          "--airpulse-rain-duration": `${rainDurationSec}s`,
        } as React.CSSProperties
      }
    >
      <AtmosphericBackdrop
        aqi={aqi}
        category={category}
        humidityPct={humidityPct}
        precipMm={precipMm}
        updatedAt={updatedAt}
        timeMode={timeMode}
        variant={variant}
      />

      <div
        className={`relative z-10 flex h-full min-w-0 flex-col justify-between ${
          variant === "hero"
            ? "mx-auto min-h-[70vh] w-full max-w-[1440px] px-4 py-5 sm:px-6 lg:min-h-[76vh] lg:px-8"
            : "min-h-[260px] w-full p-5 sm:min-h-[290px] sm:p-6"
        }`}
      >
        <div className="flex min-w-0 flex-1 flex-col justify-between">
          {children}
        </div>

        <div
          className={`mt-4 flex flex-wrap items-center justify-between gap-2 border-t pt-2.5 text-[11px] ${
            variant === "hero"
              ? "border-white/10 text-slate-300/85"
              : "border-white/15 text-slate-200/90"
          }`}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/5 px-2.5 py-0.5 font-medium ring-1 ring-white/10">
              <PeriodIcon className="h-3 w-3 text-amber-300" />
              {periodLabel}
            </span>
            {hasWindData && (
              <span className="inline-flex items-center gap-1 rounded-full bg-white/5 px-2.5 py-0.5 tabular-nums ring-1 ring-white/10">
                <Wind className="h-3 w-3 text-teal-300" />
                Wind: {windSpeedKmh} km/h
              </span>
            )}
            {hasPrecipData && (
              <span className="inline-flex items-center gap-1 rounded-full bg-white/5 px-2.5 py-0.5 tabular-nums ring-1 ring-white/10">
                <CloudRain className="h-3 w-3 text-sky-300" />
                {isRaining ? `Rain: ${precipMm} mm (Active)` : "Precip: 0 mm (Dry)"}
              </span>
            )}
            {!topSkyIsDark && (
              <span className="hidden text-slate-400 sm:inline">
                · Atmospheric haze adapts across 6 CPCB AQI tiers
              </span>
            )}
          </div>

          <span className="inline-flex items-center gap-1 text-[10px] text-slate-400 sm:text-[11px]">
            <Eye className="h-3 w-3 shrink-0" />
            Illustrative environmental visualization — not measured local photography or exact visibility
          </span>
        </div>
      </div>
    </div>
  );
};
