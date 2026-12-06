import React from "react";
import { getCpcbBand, type CpcbBandSpec } from "../theme/tokens";

export type CpcbMeta = CpcbBandSpec;

export function getCpcbMeta(aqi: number): CpcbMeta {
  return getCpcbBand(aqi);
}

interface AqiBadgeProps {
  aqi: number;
  category?: string;
  showValue?: boolean;
  size?: "sm" | "md";
  tone?: "light" | "dark";
}

export const AqiBadge: React.FC<AqiBadgeProps> = ({
  aqi,
  category,
  showValue = false,
  size = "sm",
  tone = "dark",
}) => {
  const meta = getCpcbBand(aqi);
  const label = category || meta.category;
  const pad = size === "md" ? "px-3 py-1 text-xs" : "px-2.5 py-0.5 text-[11px]";
  const isDark = tone === "dark";

  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full font-semibold tabular-nums tracking-wide ${pad}`}
      style={
        isDark
          ? {
              color: "#F4F4F5",
              backgroundColor: "#14171D",
              border: "1px solid #2A2F3A",
            }
          : {
              color: meta.textColor,
              backgroundColor: meta.bgTint,
              border: `1px solid ${meta.borderTint}`,
            }
      }
    >
      <span
        className="h-2 w-2 shrink-0 rounded-full"
        style={{ backgroundColor: meta.color }}
      />
      {showValue ? `${Math.round(aqi)} · ${label}` : label}
    </span>
  );
};
