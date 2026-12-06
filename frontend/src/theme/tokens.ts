/** Centralized AirPulse India Phase 3 design tokens and CPCB AQI severity bands. */

export const DESIGN_TOKENS = {
  colors: {
    canvas: "#F8FAFC",
    card: "#FFFFFF",
    primaryText: "#0F172A",
    secondaryText: "#64748B",
    accent: "#0D9488",
    accentHover: "#0F766E",
    accentTint: "#F0FDFA",
    accentBorder: "#99F6E4",
    border: "#E2E8F0",
    gridLine: "#E2E8F0",
    positive: "#0D9488",
    negative: "#EF4444",
  },
} as const;

export interface CpcbBandSpec {
  range: string;
  category: string;
  color: string;
  textColor: string;
  bgTint: string;
  borderTint: string;
}

export const CPCB_BANDS: CpcbBandSpec[] = [
  {
    range: "0–50",
    category: "Good",
    color: "#22C55E",
    textColor: "#15803D",
    bgTint: "#F0FDF4",
    borderTint: "#BBF7D0",
  },
  {
    range: "51–100",
    category: "Satisfactory",
    color: "#84CC16",
    textColor: "#4D7C0F",
    bgTint: "#F7FEE7",
    borderTint: "#D9F99D",
  },
  {
    range: "101–200",
    category: "Moderate",
    color: "#EAB308",
    textColor: "#A16207",
    bgTint: "#FEFCE8",
    borderTint: "#FEF08A",
  },
  {
    range: "201–300",
    category: "Poor",
    color: "#F97316",
    textColor: "#C2410C",
    bgTint: "#FFF7ED",
    borderTint: "#FED7AA",
  },
  {
    range: "301–400",
    category: "Very Poor",
    color: "#EF4444",
    textColor: "#B91C1C",
    bgTint: "#FEF2F2",
    borderTint: "#FECACA",
  },
  {
    range: "401+",
    category: "Severe",
    color: "#991B1B",
    textColor: "#7F1D1D",
    bgTint: "#FEF2F2",
    borderTint: "#FCA5A5",
  },
];

export function getCpcbBand(aqi: number): CpcbBandSpec {
  const val = Math.round(aqi);
  if (val <= 50) return CPCB_BANDS[0];
  if (val <= 100) return CPCB_BANDS[1];
  if (val <= 200) return CPCB_BANDS[2];
  if (val <= 300) return CPCB_BANDS[3];
  if (val <= 400) return CPCB_BANDS[4];
  return CPCB_BANDS[5];
}
