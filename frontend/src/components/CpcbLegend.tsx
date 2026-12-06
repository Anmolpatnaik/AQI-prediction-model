import React from "react";
import { CPCB_BANDS } from "../theme/tokens";

interface CpcbLegendProps {
  compact?: boolean;
  theme?: "light" | "dark";
  className?: string;
}

export const CpcbLegend: React.FC<CpcbLegendProps> = ({
  compact = false,
  theme = "dark",
  className = "",
}) => {
  const isDark = theme === "dark";
  return (
    <div
      className={`flex flex-wrap items-center gap-x-4 gap-y-1.5 ${
        compact ? "text-[11px]" : "text-xs"
      } ${isDark ? "text-[#9CA3AF]" : "text-[#64748B]"} ${className}`}
    >
      <span className={`font-semibold ${isDark ? "text-[#F4F4F5]" : "text-[#0F172A]"}`}>
        CPCB AQI Scale:
      </span>
      {CPCB_BANDS.map((band) => (
        <span key={band.category} className="inline-flex items-center gap-1.5">
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-full"
            style={{ backgroundColor: band.color }}
          />
          <span className="whitespace-nowrap">
            <strong
              className={`font-medium ${isDark ? "text-[#F4F4F5]" : "text-[#0F172A]"}`}
            >
              {band.range}
            </strong>{" "}
            {band.category}
          </span>
        </span>
      ))}
    </div>
  );
};
