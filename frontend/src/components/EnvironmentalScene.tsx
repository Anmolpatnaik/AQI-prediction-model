import React, { useId, useMemo } from "react";
import { CloudRain, Eye, Moon, Sun, Wind } from "lucide-react";
import { getCpcbBand } from "../theme/tokens";

interface ScenePalette {
  skyTop: string;
  skyMid: string;
  skyHorizon: string;
  celestialCore: string;
  celestialHalo: string;
  rayOpacity: number;
  cloudHighlight: string;
  cloudBody: string;
  cloudOpacity: number;
  farRidge: string;
  farRidgeOpacity: number;
  midRidge: string;
  midRidgeOpacity: number;
  skylineFill: string;
  foregroundFill: string;
  hazeColor: string;
  hazeOpacity: number;
  smogBandColor: string;
  smogBandOpacity: number;
  windowGlow: string;
}

interface BandSceneThemes {
  day: ScenePalette;
  night: ScenePalette;
}

const SCENE_THEMES: Record<string, BandSceneThemes> = {
  Good: {
    day: {
      skyTop: "#0B3A63",
      skyMid: "#1B6B9E",
      skyHorizon: "#97D6EE",
      celestialCore: "#FEFCE8",
      celestialHalo: "#FDE047",
      rayOpacity: 0.24,
      cloudHighlight: "#FFFFFF",
      cloudBody: "#E0F2FE",
      cloudOpacity: 0.72,
      farRidge: "#2D6485",
      farRidgeOpacity: 0.72,
      midRidge: "#1A445E",
      midRidgeOpacity: 0.88,
      skylineFill: "#0D293B",
      foregroundFill: "#071824",
      hazeColor: "#BAE6FD",
      hazeOpacity: 0.08,
      smogBandColor: "#E0F2FE",
      smogBandOpacity: 0.05,
      windowGlow: "#E0F2FE",
    },
    night: {
      skyTop: "#050E22",
      skyMid: "#0D2142",
      skyHorizon: "#1D446E",
      celestialCore: "#F8FAFC",
      celestialHalo: "#7DD3FC",
      rayOpacity: 0.14,
      cloudHighlight: "#94A3B8",
      cloudBody: "#334155",
      cloudOpacity: 0.36,
      farRidge: "#132B47",
      farRidgeOpacity: 0.8,
      midRidge: "#0B1D33",
      midRidgeOpacity: 0.9,
      skylineFill: "#071323",
      foregroundFill: "#030912",
      hazeColor: "#1E3A5F",
      hazeOpacity: 0.1,
      smogBandColor: "#334155",
      smogBandOpacity: 0.07,
      windowGlow: "#FDE68A",
    },
  },
  Satisfactory: {
    day: {
      skyTop: "#104556",
      skyMid: "#367A89",
      skyHorizon: "#C4E2DA",
      celestialCore: "#FEF9C3",
      celestialHalo: "#FCD34D",
      rayOpacity: 0.2,
      cloudHighlight: "#F8FAFC",
      cloudBody: "#D9ECE7",
      cloudOpacity: 0.65,
      farRidge: "#35656F",
      farRidgeOpacity: 0.66,
      midRidge: "#1D464E",
      midRidgeOpacity: 0.84,
      skylineFill: "#102A31",
      foregroundFill: "#08171C",
      hazeColor: "#D1FAE5",
      hazeOpacity: 0.18,
      smogBandColor: "#E2E8F0",
      smogBandOpacity: 0.15,
      windowGlow: "#FDE68A",
    },
    night: {
      skyTop: "#081624",
      skyMid: "#132E3E",
      skyHorizon: "#27505E",
      celestialCore: "#F1F5F9",
      celestialHalo: "#5EEAD4",
      rayOpacity: 0.12,
      cloudHighlight: "#64748B",
      cloudBody: "#334155",
      cloudOpacity: 0.36,
      farRidge: "#16303D",
      farRidgeOpacity: 0.74,
      midRidge: "#0E212B",
      midRidgeOpacity: 0.88,
      skylineFill: "#09161E",
      foregroundFill: "#040A0E",
      hazeColor: "#1E3A46",
      hazeOpacity: 0.18,
      smogBandColor: "#334155",
      smogBandOpacity: 0.14,
      windowGlow: "#FDE68A",
    },
  },
  Moderate: {
    day: {
      skyTop: "#493F2E",
      skyMid: "#947548",
      skyHorizon: "#E5C690",
      celestialCore: "#FEF08A",
      celestialHalo: "#F59E0B",
      rayOpacity: 0.14,
      cloudHighlight: "#F6EBD8",
      cloudBody: "#D6BE99",
      cloudOpacity: 0.56,
      farRidge: "#6B573D",
      farRidgeOpacity: 0.52,
      midRidge: "#433625",
      midRidgeOpacity: 0.76,
      skylineFill: "#241C13",
      foregroundFill: "#110D09",
      hazeColor: "#FDE68A",
      hazeOpacity: 0.3,
      smogBandColor: "#DFC08F",
      smogBandOpacity: 0.34,
      windowGlow: "#FBBF24",
    },
    night: {
      skyTop: "#17130F",
      skyMid: "#33291E",
      skyHorizon: "#614D34",
      celestialCore: "#FEF3C7",
      celestialHalo: "#D97706",
      rayOpacity: 0.08,
      cloudHighlight: "#786754",
      cloudBody: "#443A2F",
      cloudOpacity: 0.4,
      farRidge: "#33281E",
      farRidgeOpacity: 0.58,
      midRidge: "#211A13",
      midRidgeOpacity: 0.8,
      skylineFill: "#14100C",
      foregroundFill: "#090705",
      hazeColor: "#85663E",
      hazeOpacity: 0.28,
      smogBandColor: "#634E36",
      smogBandOpacity: 0.32,
      windowGlow: "#F59E0B",
    },
  },
  Poor: {
    day: {
      skyTop: "#522E1E",
      skyMid: "#A25835",
      skyHorizon: "#E49C69",
      celestialCore: "#FED7AA",
      celestialHalo: "#EA580C",
      rayOpacity: 0.1,
      cloudHighlight: "#ECC3A4",
      cloudBody: "#BE8968",
      cloudOpacity: 0.5,
      farRidge: "#6E432F",
      farRidgeOpacity: 0.38,
      midRidge: "#462A1E",
      midRidgeOpacity: 0.68,
      skylineFill: "#261610",
      foregroundFill: "#120A07",
      hazeColor: "#FDBA74",
      hazeOpacity: 0.4,
      smogBandColor: "#CE8457",
      smogBandOpacity: 0.48,
      windowGlow: "#FB923C",
    },
    night: {
      skyTop: "#1B0F0D",
      skyMid: "#3E2019",
      skyHorizon: "#6E3829",
      celestialCore: "#FED7AA",
      celestialHalo: "#C2410C",
      rayOpacity: 0.06,
      cloudHighlight: "#7C4D3E",
      cloudBody: "#4A2C24",
      cloudOpacity: 0.44,
      farRidge: "#381F18",
      farRidgeOpacity: 0.44,
      midRidge: "#24130F",
      midRidgeOpacity: 0.72,
      skylineFill: "#150B09",
      foregroundFill: "#090504",
      hazeColor: "#8C452E",
      hazeOpacity: 0.38,
      smogBandColor: "#633223",
      smogBandOpacity: 0.45,
      windowGlow: "#FB923C",
    },
  },
  "Very Poor": {
    day: {
      skyTop: "#421B1D",
      skyMid: "#863635",
      skyHorizon: "#C46A5E",
      celestialCore: "#FECACA",
      celestialHalo: "#DC2626",
      rayOpacity: 0.05,
      cloudHighlight: "#D29B94",
      cloudBody: "#9B625D",
      cloudOpacity: 0.46,
      farRidge: "#5E2B2C",
      farRidgeOpacity: 0.25,
      midRidge: "#3B1B1C",
      midRidgeOpacity: 0.58,
      skylineFill: "#210E0F",
      foregroundFill: "#100607",
      hazeColor: "#FCA5A5",
      hazeOpacity: 0.46,
      smogBandColor: "#AE534E",
      smogBandOpacity: 0.62,
      windowGlow: "#F87171",
    },
    night: {
      skyTop: "#17090C",
      skyMid: "#36141B",
      skyHorizon: "#5D2229",
      celestialCore: "#FECACA",
      celestialHalo: "#B91C1C",
      rayOpacity: 0.04,
      cloudHighlight: "#69353B",
      cloudBody: "#3E1D22",
      cloudOpacity: 0.44,
      farRidge: "#301418",
      farRidgeOpacity: 0.28,
      midRidge: "#1F0C10",
      midRidgeOpacity: 0.62,
      skylineFill: "#12070A",
      foregroundFill: "#080304",
      hazeColor: "#75252D",
      hazeOpacity: 0.46,
      smogBandColor: "#541D24",
      smogBandOpacity: 0.58,
      windowGlow: "#F87171",
    },
  },
  Severe: {
    day: {
      skyTop: "#270F14",
      skyMid: "#571E24",
      skyHorizon: "#91383D",
      celestialCore: "#FCA5A5",
      celestialHalo: "#991B1B",
      rayOpacity: 0.02,
      cloudHighlight: "#AD6A6E",
      cloudBody: "#753A3E",
      cloudOpacity: 0.42,
      farRidge: "#451B20",
      farRidgeOpacity: 0.16,
      midRidge: "#291013",
      midRidgeOpacity: 0.46,
      skylineFill: "#18080A",
      foregroundFill: "#0B0304",
      hazeColor: "#EF4444",
      hazeOpacity: 0.44,
      smogBandColor: "#782A2F",
      smogBandOpacity: 0.74,
      windowGlow: "#EF4444",
    },
    night: {
      skyTop: "#0F0507",
      skyMid: "#260C11",
      skyHorizon: "#44151C",
      celestialCore: "#FCA5A5",
      celestialHalo: "#7F1D1D",
      rayOpacity: 0.02,
      cloudHighlight: "#522128",
      cloudBody: "#2E1216",
      cloudOpacity: 0.42,
      farRidge: "#240C10",
      farRidgeOpacity: 0.18,
      midRidge: "#16070A",
      midRidgeOpacity: 0.48,
      skylineFill: "#0E0406",
      foregroundFill: "#060203",
      hazeColor: "#541720",
      hazeOpacity: 0.48,
      smogBandColor: "#3D1219",
      smogBandOpacity: 0.7,
      windowGlow: "#EF4444",
    },
  },
};

function resolveIstHour(updatedAt?: string): number {
  try {
    const date = updatedAt ? new Date(updatedAt) : new Date();
    if (Number.isNaN(date.getTime())) {
      return 12;
    }
    const hourStr = new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      hour: "numeric",
      hour12: false,
    }).format(date);
    const parsed = parseInt(hourStr, 10);
    return Number.isFinite(parsed) ? parsed % 24 : 12;
  } catch {
    return 12;
  }
}

export interface EnvironmentalSceneProps {
  aqi: number;
  category?: string;
  humidityPct?: number | null;
  windSpeedKmh?: number | null;
  precipMm?: number | null;
  updatedAt?: string;
  timeMode?: "auto" | "day" | "night";
  variant?: "hero" | "compact";
  children: React.ReactNode;
  className?: string;
}

const RAIN_DROPS = [
  { x: 45, y: 18, len: 26, opacity: 0.48 },
  { x: 115, y: 84, len: 22, opacity: 0.36 },
  { x: 185, y: 36, len: 28, opacity: 0.52 },
  { x: 260, y: 120, len: 24, opacity: 0.4 },
  { x: 335, y: 24, len: 30, opacity: 0.48 },
  { x: 410, y: 92, len: 20, opacity: 0.35 },
  { x: 495, y: 42, len: 27, opacity: 0.5 },
  { x: 575, y: 132, len: 22, opacity: 0.38 },
  { x: 650, y: 28, len: 28, opacity: 0.46 },
  { x: 730, y: 88, len: 25, opacity: 0.42 },
  { x: 810, y: 48, len: 29, opacity: 0.5 },
  { x: 890, y: 114, len: 23, opacity: 0.36 },
  { x: 965, y: 22, len: 27, opacity: 0.45 },
  { x: 1045, y: 78, len: 25, opacity: 0.42 },
  { x: 1125, y: 34, len: 28, opacity: 0.46 },
];

const STARS = [
  { cx: 120, cy: 42, r: 1.2, o: 0.8 },
  { cx: 245, cy: 66, r: 0.9, o: 0.6 },
  { cx: 360, cy: 30, r: 1.4, o: 0.85 },
  { cx: 480, cy: 74, r: 1.0, o: 0.55 },
  { cx: 615, cy: 38, r: 1.2, o: 0.75 },
  { cx: 735, cy: 62, r: 1.1, o: 0.7 },
  { cx: 865, cy: 26, r: 0.95, o: 0.65 },
  { cx: 990, cy: 52, r: 1.3, o: 0.8 },
  { cx: 1110, cy: 36, r: 1.0, o: 0.6 },
];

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
  const uid = useId().replace(/:/g, "");
  const band = useMemo(() => getCpcbBand(aqi), [aqi]);
  const bandName = category && SCENE_THEMES[category] ? category : band.category;

  const istHour = useMemo(() => resolveIstHour(updatedAt), [updatedAt]);
  const isNight =
    timeMode === "night"
      ? true
      : timeMode === "day"
        ? false
        : istHour < 6 || istHour >= 18;

  const palette = useMemo(() => {
    const themeSet = SCENE_THEMES[bandName] ?? SCENE_THEMES.Moderate;
    return isNight ? themeSet.night : themeSet.day;
  }, [bandName, isNight]);

  const hasPrecipData = precipMm !== null && precipMm !== undefined && Number.isFinite(precipMm);
  const isRaining = hasPrecipData && (precipMm as number) > 0;
  const rainDurationSec = isRaining
    ? Math.max(0.45, Math.min(1.2, 1.05 - (precipMm as number) * 0.08))
    : 1.0;

  const hasWindData =
    windSpeedKmh !== null && windSpeedKmh !== undefined && Number.isFinite(windSpeedKmh);
  const cloudDurationSec = hasWindData
    ? Math.max(16, Math.min(58, 54 - (windSpeedKmh as number) * 1.1))
    : 42;

  const hasHumidityData =
    humidityPct !== null && humidityPct !== undefined && Number.isFinite(humidityPct);
  const humidityMistOpacity =
    hasHumidityData && (humidityPct as number) >= 68
      ? Math.min(0.48, (((humidityPct as number) - 68) / 32) * 0.48)
      : 0;

  const smogNormalized = Math.max(0, Math.min(1, aqi / 450));
  const celestialBlur = Math.round(1 + smogNormalized * 5);

  const heightClasses =
    variant === "hero"
      ? "min-h-[340px] sm:min-h-[380px] lg:min-h-[410px]"
      : "min-h-[250px] sm:min-h-[280px]";

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border border-slate-800/40 bg-slate-950 text-white shadow-sm transition-colors duration-700 ${heightClasses} ${className}`}
      style={
        {
          "--airpulse-cloud-duration": `${cloudDurationSec}s`,
          "--airpulse-rain-duration": `${rainDurationSec}s`,
        } as React.CSSProperties
      }
    >
      {/* Full-Canvas Atmospheric Landscape (Illustrative SVG Backdrop) */}
      <svg
        aria-hidden="true"
        viewBox="0 0 1200 440"
        preserveAspectRatio="xMidYMid slice"
        className="pointer-events-none absolute inset-0 h-full w-full select-none"
      >
        <defs>
          <linearGradient id={`sky-${uid}`} x1="0%" y1="0%" x2="10%" y2="100%">
            <stop offset="0%" stopColor={palette.skyTop} />
            <stop offset="52%" stopColor={palette.skyMid} />
            <stop offset="100%" stopColor={palette.skyHorizon} />
          </linearGradient>

          <radialGradient id={`sun-${uid}`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={palette.celestialCore} stopOpacity="0.96" />
            <stop offset="28%" stopColor={palette.celestialHalo} stopOpacity="0.58" />
            <stop offset="68%" stopColor={palette.celestialHalo} stopOpacity="0.16" />
            <stop offset="100%" stopColor={palette.celestialHalo} stopOpacity="0" />
          </radialGradient>

          <linearGradient id={`ray-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={palette.celestialCore} stopOpacity="0.45" />
            <stop offset="100%" stopColor={palette.celestialHalo} stopOpacity="0" />
          </linearGradient>

          <linearGradient id={`smog-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={palette.smogBandColor} stopOpacity="0" />
            <stop offset="48%" stopColor={palette.smogBandColor} stopOpacity={palette.smogBandOpacity} />
            <stop offset="100%" stopColor={palette.foregroundFill} stopOpacity="0.88" />
          </linearGradient>

          <linearGradient id={`hum-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#E2E8F0" stopOpacity="0" />
            <stop offset="100%" stopColor="#CBD5E1" stopOpacity={humidityMistOpacity} />
          </linearGradient>

          <filter id={`soft-blur-${uid}`} x="-15%" y="-15%" width="130%" height="130%">
            <feGaussianBlur stdDeviation="9" />
          </filter>

          <filter id={`cloud-blur-${uid}`} x="-15%" y="-15%" width="130%" height="130%">
            <feGaussianBlur stdDeviation="4.5" />
          </filter>

          <filter id={`celestial-blur-${uid}`} x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation={celestialBlur} />
          </filter>
        </defs>

        {/* 1. Sky Atmosphere */}
        <rect x="0" y="0" width="1200" height="440" fill={`url(#sky-${uid})`} />

        {/* Night Stars on Clearer AQI Nights */}
        {isNight && smogNormalized < 0.72 && (
          <g opacity={Math.max(0.2, 1 - smogNormalized * 1.1)}>
            {STARS.map((s, idx) => (
              <circle key={idx} cx={s.cx} cy={s.cy} r={s.r} fill="#F8FAFC" opacity={s.o} />
            ))}
          </g>
        )}

        {/* 2. Celestial Glow & Crepuscular Light Shafts */}
        <g
          transform={variant === "hero" ? "translate(685, 165)" : "translate(860, 145)"}
        >
          <circle r="195" fill={`url(#sun-${uid})`} />
          {palette.rayOpacity > 0.03 && (
            <g opacity={palette.rayOpacity} filter={`url(#soft-blur-${uid})`}>
              <polygon points="-10,0 -220,250 -120,250" fill={`url(#ray-${uid})`} />
              <polygon points="8,0 130,250 230,250" fill={`url(#ray-${uid})`} />
            </g>
          )}
          {isNight ? (
            <g filter={`url(#celestial-blur-${uid})`} opacity={Math.max(0.4, 1 - smogNormalized * 0.45)}>
              <circle r="24" fill={palette.celestialCore} />
              <circle cx="10" cy="-6" r="21" fill={palette.skyTop} />
            </g>
          ) : (
            <circle
              r="28"
              fill={palette.celestialCore}
              filter={`url(#celestial-blur-${uid})`}
              opacity={Math.max(0.45, 0.96 - smogNormalized * 0.42)}
            />
          )}
        </g>

        {/* High-Altitude Cirrus Streaks */}
        <path
          d="M 40 82 Q 360 48 640 88 T 1160 66"
          fill="none"
          stroke={palette.cloudHighlight}
          strokeWidth="6"
          strokeLinecap="round"
          opacity={palette.cloudOpacity * 0.3}
          filter={`url(#soft-blur-${uid})`}
        />

        {/* 3. Volumetric Layered Clouds (Wind-speed driven) */}
        <g
          className="airpulse-anim-cloud"
          opacity={palette.cloudOpacity}
          filter={`url(#cloud-blur-${uid})`}
        >
          {/* Left cloud cluster */}
          <ellipse cx="240" cy="110" rx="130" ry="26" fill={palette.cloudBody} />
          <ellipse cx="295" cy="96" rx="85" ry="24" fill={palette.cloudHighlight} />
          <ellipse cx="195" cy="104" rx="70" ry="20" fill={palette.cloudHighlight} />
          {/* Right cloud cluster */}
          <ellipse cx="890" cy="128" rx="160" ry="30" fill={palette.cloudBody} />
          <ellipse cx="825" cy="114" rx="95" ry="24" fill={palette.cloudHighlight} />
          <ellipse cx="955" cy="120" rx="90" ry="22" fill={palette.cloudHighlight} />
        </g>

        {/* 4. Far Atmospheric Mountain Plane */}
        <path
          d="M0 302 Q155 246 310 278 T620 256 T940 276 T1200 248 L1200 440 L0 440 Z"
          fill={palette.farRidge}
          opacity={palette.farRidgeOpacity}
        />

        {/* Distant Scattering Mist between Mountain Planes */}
        <rect
          x="0"
          y="220"
          width="1200"
          height="135"
          fill={palette.hazeColor}
          opacity={palette.hazeOpacity}
          filter={`url(#soft-blur-${uid})`}
        />

        {/* 5. Midground Foothills */}
        <path
          d="M0 338 Q210 300 420 326 T830 310 T1200 324 L1200 440 L0 440 Z"
          fill={palette.midRidge}
          opacity={palette.midRidgeOpacity}
        />

        {/* 6. Detailed Indian Urban Skyline + Natural Canopy Silhouette */}
        <g>
          {/* Left Urban Skyline Silhouette */}
          <g fill={palette.skylineFill}>
            <rect x="28" y="294" width="26" height="90" rx="1" />
            <rect x="60" y="274" width="32" height="110" rx="1" />
            <rect x="72" y="258" width="4" height="16" />
            <rect x="100" y="286" width="24" height="98" rx="1" />
            {/* Heritage civic dome & archway silhouette */}
            <path d="M132 384 V308 Q152 288 172 308 V384 Z" />
            <circle cx="152" cy="292" r="12" />
            <rect x="150" y="273" width="4" height="10" />
            <rect x="182" y="296" width="28" height="88" rx="1" />
            <rect x="218" y="312" width="34" height="72" rx="1" />
          </g>

          {/* Right Coastal / Urban Skyline Flank */}
          <g fill={palette.skylineFill}>
            <rect x="980" y="302" width="28" height="82" rx="1" />
            <rect x="1016" y="278" width="36" height="106" rx="1" />
            <rect x="1032" y="260" width="3" height="18" />
            <path d="M1060 384 V302 Q1080 282 1100 302 V384 Z" />
            <rect x="1108" y="290" width="34" height="94" rx="1" />
            <rect x="1150" y="308" width="28" height="76" rx="1" />
          </g>

          {/* Focal Organic Banyan/Neem Tree Framing (Reference 1 Natural Horizon) */}
          <g fill={palette.skylineFill}>
            <path d="M770 384 L775 276 L787 276 L794 384 Z" />
            <path d="M778 302 L742 264 L748 259 L782 292 Z" />
            <path d="M783 295 L822 258 L828 263 L787 302 Z" />
            <circle cx="782" cy="236" r="54" opacity="0.96" />
            <circle cx="736" cy="256" r="38" opacity="0.94" />
            <circle cx="828" cy="254" r="40" opacity="0.94" />
            <circle cx="758" cy="204" r="34" opacity="0.92" />
            <circle cx="806" cy="208" r="32" opacity="0.92" />
            {/* Secondary flanking grove silhouettes */}
            <circle cx="672" cy="322" r="24" opacity="0.88" />
            <circle cx="696" cy="328" r="19" opacity="0.86" />
            <circle cx="888" cy="320" r="26" opacity="0.88" />
            <circle cx="914" cy="328" r="20" opacity="0.86" />
          </g>

          {/* Night Skyline Window Pinpoints */}
          {isNight && (
            <g fill={palette.windowGlow} opacity="0.62">
              <rect x="68" y="286" width="3" height="5" rx="0.5" />
              <rect x="78" y="286" width="3" height="5" rx="0.5" />
              <rect x="73" y="300" width="3" height="5" rx="0.5" />
              <rect x="108" y="298" width="3" height="5" rx="0.5" />
              <rect x="1024" y="290" width="3" height="5" rx="0.5" />
              <rect x="1036" y="298" width="3" height="5" rx="0.5" />
              <rect x="1118" y="304" width="3" height="5" rx="0.5" />
              <rect x="1128" y="316" width="3" height="5" rx="0.5" />
            </g>
          )}
        </g>

        {/* 7. Visible Illustrative Smog & Humidity Mist Planes */}
        <g className="airpulse-anim-mist">
          <rect x="0" y="195" width="1200" height="245" fill={`url(#smog-${uid})`} />
        </g>

        {humidityMistOpacity > 0.02 && (
          <rect x="0" y="280" width="1200" height="160" fill={`url(#hum-${uid})`} />
        )}

        {/* Foreground Earth Contour */}
        <path
          d="M0 374 Q320 352 640 368 T1200 358 L1200 440 L0 440 Z"
          fill={palette.foregroundFill}
        />

        {/* 8. Precipitation Layer — Drawn ONLY when precipMm > 0 */}
        {isRaining && (
          <g className="airpulse-anim-rain" stroke="#E0F2FE" strokeLinecap="round" strokeWidth="1.5">
            {RAIN_DROPS.map((drop, idx) => (
              <line
                key={idx}
                x1={drop.x}
                y1={drop.y * 2}
                x2={drop.x - 11}
                y2={drop.y * 2 + drop.len}
                opacity={drop.opacity}
              />
            ))}
          </g>
        )}
      </svg>

      {/* Localized Contrast Readability Vignette (Preserves Bright Atmospheric Vista!) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse at 20% 42%, rgba(2,6,23,0.44) 0%, rgba(2,6,23,0.12) 55%, rgba(2,6,23,0.04) 100%)",
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-slate-950/75 via-slate-950/25 to-transparent"
      />

      {/* Foreground Hero Content + Telemetry Footer */}
      <div
        className={`relative z-10 flex h-full flex-col justify-between p-5 sm:p-6 lg:p-7 ${heightClasses}`}
      >
        <div className="flex-1 flex flex-col justify-between">{children}</div>

        {/* Scene Telemetry & Illustrative Disclosure Strip */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/15 pt-2.5 text-[11px] text-slate-100/90">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-950/45 px-2.5 py-0.5 font-medium backdrop-blur-sm ring-1 ring-white/15">
              {isNight ? (
                <Moon className="h-3 w-3 text-sky-300" />
              ) : (
                <Sun className="h-3 w-3 text-amber-300" />
              )}
              {isNight ? "Night Lighting (IST)" : "Daylight (IST)"}
            </span>
            {hasWindData && (
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-950/45 px-2.5 py-0.5 tabular-nums backdrop-blur-sm ring-1 ring-white/15">
                <Wind className="h-3 w-3 text-teal-300" />
                Wind: {windSpeedKmh} km/h
              </span>
            )}
            {hasPrecipData && (
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-950/45 px-2.5 py-0.5 tabular-nums backdrop-blur-sm ring-1 ring-white/15">
                <CloudRain className="h-3 w-3 text-sky-300" />
                {isRaining ? `Rain: ${precipMm} mm (Active)` : "Precip: 0 mm (Dry)"}
              </span>
            )}
          </div>

          <span className="inline-flex items-center gap-1 text-[10px] text-slate-200/90 sm:text-[11px]">
            <Eye className="h-3 w-3 shrink-0 text-slate-200" />
            Illustrative visualization (AQI palette + available weather) — not measured visibility or local photography
          </span>
        </div>
      </div>
    </div>
  );
};
