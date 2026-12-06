import React from "react";

export interface CpcbMeta {
  category: string;
  color: string;
  textColor: string;
  bgTint: string;
  borderTint: string;
}

export function getCpcbMeta(aqi: number): CpcbMeta {
  const val = Math.round(aqi);
  if (val <= 50) {
    return {
      category: "Good",
      color: "#22C55E",
      textColor: "#15803D",
      bgTint: "#F0FDF4",
      borderTint: "#BBF7D0",
    };
  }
  if (val <= 100) {
    return {
      category: "Satisfactory",
      color: "#84CC16",
      textColor: "#4D7C0F",
      bgTint: "#F7FEE7",
      borderTint: "#D9F99D",
    };
  }
  if (val <= 200) {
    return {
      category: "Moderate",
      color: "#EAB308",
      textColor: "#A16207",
      bgTint: "#FEFCE8",
      borderTint: "#FEF08A",
    };
  }
  if (val <= 300) {
    return {
      category: "Poor",
      color: "#F97316",
      textColor: "#C2410C",
      bgTint: "#FFF7ED",
      borderTint: "#FED7AA",
    };
  }
  if (val <= 400) {
    return {
      category: "Very Poor",
      color: "#EF4444",
      textColor: "#B91C1C",
      bgTint: "#FEF2F2",
      borderTint: "#FECACA",
    };
  }
  return {
    category: "Severe",
    color: "#991B1B",
    textColor: "#7F1D1D",
    bgTint: "#FEF2F2",
    borderTint: "#FCA5A5",
  };
}

interface AqiBadgeProps {
  aqi: number;
  category?: string;
  showValue?: boolean;
  size?: "sm" | "md";
}

export const AqiBadge: React.FC<AqiBadgeProps> = ({
  aqi,
  category,
  showValue = false,
  size = "sm",
}) => {
  const meta = getCpcbMeta(aqi);
  const label = category || meta.category;
  const pad = size === "md" ? "px-3 py-1 text-xs" : "px-2.5 py-0.5 text-[11px]";

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full font-semibold tracking-wide ${pad}`}
      style={{
        color: meta.textColor,
        backgroundColor: meta.bgTint,
        border: `1px solid ${meta.borderTint}`,
      }}
    >
      <span
        className="h-2 w-2 rounded-full"
        style={{ backgroundColor: meta.color }}
      />
      {showValue ? `${Math.round(aqi)} · ${label}` : label}
    </span>
  );
};
