import { getCpcbBand } from "./tokens";

export type SceneTimePeriod = "morning" | "day" | "evening" | "night";

export interface AtmosphericTheme {
  skyTop: string;
  skyMid: string;
  skyHorizon: string;
  topSkyIsDark: boolean;
  celestialCore: string;
  celestialHalo: string;
  celestialY: number;
  ridge1: string;
  ridge1Opacity: number;
  ridge2: string;
  ridge2Opacity: number;
  ridge3: string;
  ridge3Opacity: number;
  ridge4: string;
  ridge5: string;
  foregroundDark: string;
  mistTint: string;
  mistOpacity: number;
  smogColor: string;
  smogOpacity: number;
  cloudHighlight: string;
  cloudShadow: string;
  cloudOpacity: number;
}

export const BASE_PERIOD_THEMES: Record<SceneTimePeriod, AtmosphericTheme> = {
  morning: {
    skyTop: "#F1C4AA",
    skyMid: "#F7D9BC",
    skyHorizon: "#FDECD5",
    topSkyIsDark: false,
    celestialCore: "#FFFBEB",
    celestialHalo: "#FDE68A",
    celestialY: 196,
    ridge1: "#9C929C",
    ridge1Opacity: 0.58,
    ridge2: "#7A7485",
    ridge2Opacity: 0.72,
    ridge3: "#545063",
    ridge3Opacity: 0.86,
    ridge4: "#32303D",
    ridge5: "#1A1922",
    foregroundDark: "#0E0E13",
    mistTint: "#FCE7D2",
    mistOpacity: 0.24,
    smogColor: "#DFB895",
    smogOpacity: 0.08,
    cloudHighlight: "#FFF7ED",
    cloudShadow: "#E7C5B0",
    cloudOpacity: 0.45,
  },
  day: {
    skyTop: "#84B5D4",
    skyMid: "#C3D6DF",
    skyHorizon: "#F3D7C0",
    topSkyIsDark: false,
    celestialCore: "#FFFDF5",
    celestialHalo: "#FDE08D",
    celestialY: 162,
    ridge1: "#7E94A8",
    ridge1Opacity: 0.54,
    ridge2: "#5B6F82",
    ridge2Opacity: 0.72,
    ridge3: "#3F4E5E",
    ridge3Opacity: 0.88,
    ridge4: "#26303B",
    ridge5: "#151A22",
    foregroundDark: "#0D1016",
    mistTint: "#E5EEF4",
    mistOpacity: 0.18,
    smogColor: "#D4C6B4",
    smogOpacity: 0.06,
    cloudHighlight: "#FFFFFF",
    cloudShadow: "#D7E3EC",
    cloudOpacity: 0.62,
  },
  evening: {
    skyTop: "#EEAE95",
    skyMid: "#F5C7AC",
    skyHorizon: "#FBE2C6",
    topSkyIsDark: false,
    celestialCore: "#FFFCE8",
    celestialHalo: "#FDBA74",
    celestialY: 212,
    ridge1: "#95828E",
    ridge1Opacity: 0.58,
    ridge2: "#6F6474",
    ridge2Opacity: 0.74,
    ridge3: "#4E4757",
    ridge3Opacity: 0.88,
    ridge4: "#2B2732",
    ridge5: "#17151C",
    foregroundDark: "#0C0B0F",
    mistTint: "#F9D5BA",
    mistOpacity: 0.26,
    smogColor: "#D99F78",
    smogOpacity: 0.08,
    cloudHighlight: "#FFF1E6",
    cloudShadow: "#DFAC95",
    cloudOpacity: 0.42,
  },
  night: {
    skyTop: "#0B1226",
    skyMid: "#152140",
    skyHorizon: "#293A63",
    topSkyIsDark: true,
    celestialCore: "#F8FAFC",
    celestialHalo: "#93C5FD",
    celestialY: 186,
    ridge1: "#273759",
    ridge1Opacity: 0.65,
    ridge2: "#1D2944",
    ridge2Opacity: 0.8,
    ridge3: "#141D32",
    ridge3Opacity: 0.9,
    ridge4: "#0E1322",
    ridge5: "#090C16",
    foregroundDark: "#06080F",
    mistTint: "#3B4F7A",
    mistOpacity: 0.16,
    smogColor: "#334155",
    smogOpacity: 0.08,
    cloudHighlight: "#64748B",
    cloudShadow: "#334155",
    cloudOpacity: 0.3,
  },
};

export interface AqiSeverityAdjustment {
  ridge1Mult: number;
  ridge2Mult: number;
  smogColorDay: string;
  smogColorNight: string;
  smogOpacityAdd: number;
  skyTopOverrideDay?: string;
  skyMidOverrideDay?: string;
  skyHorizonOverrideDay?: string;
  forceDarkTop?: boolean;
}

export const AQI_SEVERITY_MODIFIERS: Record<string, AqiSeverityAdjustment> = {
  Good: {
    ridge1Mult: 1.0,
    ridge2Mult: 1.0,
    smogColorDay: "#FBE9D7",
    smogColorNight: "#334155",
    smogOpacityAdd: 0.02,
  },
  Satisfactory: {
    ridge1Mult: 0.9,
    ridge2Mult: 0.94,
    smogColorDay: "#EAD2B8",
    smogColorNight: "#3B4254",
    smogOpacityAdd: 0.1,
  },
  Moderate: {
    ridge1Mult: 0.72,
    ridge2Mult: 0.82,
    smogColorDay: "#D8AE82",
    smogColorNight: "#544538",
    smogOpacityAdd: 0.24,
  },
  Poor: {
    ridge1Mult: 0.52,
    ridge2Mult: 0.68,
    smogColorDay: "#C47D54",
    smogColorNight: "#5B3126",
    smogOpacityAdd: 0.4,
    skyTopOverrideDay: "#B87A60",
    skyMidOverrideDay: "#D79A74",
    skyHorizonOverrideDay: "#EBC09A",
  },
  "Very Poor": {
    ridge1Mult: 0.34,
    ridge2Mult: 0.5,
    smogColorDay: "#9D4A44",
    smogColorNight: "#4A1E24",
    smogOpacityAdd: 0.56,
    skyTopOverrideDay: "#6C3233",
    skyMidOverrideDay: "#9E514A",
    skyHorizonOverrideDay: "#CB8574",
    forceDarkTop: true,
  },
  Severe: {
    ridge1Mult: 0.22,
    ridge2Mult: 0.36,
    smogColorDay: "#6B272B",
    smogColorNight: "#351117",
    smogOpacityAdd: 0.72,
    skyTopOverrideDay: "#3B181D",
    skyMidOverrideDay: "#68292E",
    skyHorizonOverrideDay: "#9A4A4B",
    forceDarkTop: true,
  },
};

export function resolveIstPeriod(updatedAt?: string): {
  hour: number;
  period: SceneTimePeriod;
} {
  let hour = 17;
  try {
    const date = updatedAt ? new Date(updatedAt) : new Date();
    if (!Number.isNaN(date.getTime())) {
      const hourStr = new Intl.DateTimeFormat("en-IN", {
        timeZone: "Asia/Kolkata",
        hour: "numeric",
        hour12: false,
      }).format(date);
      const parsed = parseInt(hourStr, 10);
      if (Number.isFinite(parsed)) {
        hour = parsed % 24;
      }
    }
  } catch {
    hour = 17;
  }

  if (hour >= 6 && hour < 11) return { hour, period: "morning" };
  if (hour >= 11 && hour < 17) return { hour, period: "day" };
  if (hour >= 17 && hour < 20) return { hour, period: "evening" };
  return { hour, period: "night" };
}

export function getSceneAppearanceMeta(
  aqi: number,
  category?: string,
  updatedAt?: string,
  timeMode: "auto" | SceneTimePeriod = "auto"
) {
  const band = getCpcbBand(aqi);
  const bandName =
    category && AQI_SEVERITY_MODIFIERS[category] ? category : band.category;
  const resolved = resolveIstPeriod(updatedAt);
  const period: SceneTimePeriod = timeMode === "auto" ? resolved.period : timeMode;
  const base = BASE_PERIOD_THEMES[period];
  const mod = AQI_SEVERITY_MODIFIERS[bandName] ?? AQI_SEVERITY_MODIFIERS.Moderate;

  const isNight = period === "night";
  const topSkyIsDark = isNight ? true : Boolean(mod.forceDarkTop);

  return { period, bandName, topSkyIsDark, base, mod };
}
