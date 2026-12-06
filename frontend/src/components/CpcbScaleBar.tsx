import React from "react";
import { CPCB_BANDS, getCpcbBand } from "../theme/tokens";

interface CpcbScaleBarProps {
  aqi: number;
  tone?: "dark" | "light";
  compact?: boolean;
  className?: string;
}

/**
 * Piecewise linear mapping across the 6 equal-width Indian CPCB severity bands:
 * Good (0-50), Satisfactory (51-100), Moderate (101-200),
 * Poor (201-300), Very Poor (301-400), Severe (401-500+).
 */
function getCpcbScalePositionPct(aqi: number): number {
  const safeAqi = Number.isFinite(aqi) ? Math.max(0, aqi) : 0;
  const bandWidth = 100 / 6;

  if (safeAqi <= 50) {
    return (safeAqi / 50) * bandWidth;
  }
  if (safeAqi <= 100) {
    return bandWidth + ((safeAqi - 50) / 50) * bandWidth;
  }
  if (safeAqi <= 200) {
    return bandWidth * 2 + ((safeAqi - 100) / 100) * bandWidth;
  }
  if (safeAqi <= 300) {
    return bandWidth * 3 + ((safeAqi - 200) / 100) * bandWidth;
  }
  if (safeAqi <= 400) {
    return bandWidth * 4 + ((safeAqi - 300) / 100) * bandWidth;
  }
  const severeRatio = Math.min(1, (safeAqi - 400) / 100);
  return Math.min(98.5, bandWidth * 5 + severeRatio * bandWidth);
}

const SCALE_TICKS = ["0", "50", "100", "200", "300", "400", "500+"];

export const CpcbScaleBar: React.FC<CpcbScaleBarProps> = ({
  aqi,
  tone = "dark",
  compact = false,
  className = "",
}) => {
  const band = getCpcbBand(aqi);
  const markerPct = Math.max(1.5, Math.min(98.5, getCpcbScalePositionPct(aqi)));
  const isDark = tone === "dark";

  return (
    <div className={`w-full ${className}`}>
      {!compact && (
        <div
          className={`mb-1.5 hidden grid-cols-6 gap-1 text-center text-[11px] font-medium sm:grid ${
            isDark ? "text-slate-200/90" : "text-[#64748B]"
          }`}
        >
          {CPCB_BANDS.map((item) => {
            const isCurrent = item.category === band.category;
            return (
              <span
                key={item.category}
                className={`px-0.5 leading-tight ${
                  isCurrent
                    ? isDark
                      ? "font-semibold text-white"
                      : "font-semibold text-[#0F172A]"
                    : ""
                }`}
                title={`${item.category} (${item.range})`}
              >
                {item.category}
              </span>
            );
          })}
        </div>
      )}

      {/* Multi-band Track + Dynamic Position Marker */}
      <div className="relative py-1.5">
        <div
          className={`grid h-2.5 w-full grid-cols-6 overflow-hidden rounded-full ${
            isDark ? "ring-1 ring-white/25" : "ring-1 ring-slate-200"
          }`}
        >
          {CPCB_BANDS.map((item) => (
            <div
              key={item.category}
              className="h-full"
              style={{ backgroundColor: item.color }}
              title={`${item.category}: ${item.range}`}
            />
          ))}
        </div>

        {/* Indicator Pin */}
        <div
          className="pointer-events-none absolute top-1/2 -translate-x-1/2 -translate-y-1/2 transition-all duration-500 ease-out"
          style={{ left: `${markerPct}%` }}
        >
          <div
            className={`h-4 w-4 rounded-full border-2 shadow-md ${
              isDark ? "border-white" : "border-[#0F172A]"
            }`}
            style={{ backgroundColor: band.color }}
            aria-label={`Current AQI position ${Math.round(aqi)} (${band.category})`}
          />
        </div>
      </div>

      {/* Exact CPCB Breakpoint Ticks */}
      <div
        className={`mt-1 flex items-center justify-between text-[10px] font-medium tabular-nums ${
          isDark ? "text-slate-300/90" : "text-[#64748B]"
        }`}
      >
        {SCALE_TICKS.map((tick) => (
          <span key={tick}>{tick}</span>
        ))}
      </div>
    </div>
  );
};
