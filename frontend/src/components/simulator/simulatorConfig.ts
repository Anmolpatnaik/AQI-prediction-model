import type { SimulatePayload } from "../../api/client";

export const DEFAULT_BHUBANESWAR_PAYLOAD: SimulatePayload = {
  pm25: 42.0,
  pm10: 88.0,
  no2: 26.0,
  so2: 11.0,
  co: 0.78,
  o3: 36.0,
  temp_c: 31.5,
  humidity_pct: 72.0,
  wind_speed_kmh: 11.5,
  pressure_hpa: 1008.0,
  precip_mm: 0.0,
  month: 5,
  day_of_week: 2,
};

export const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

export interface SliderSpec {
  key: keyof SimulatePayload;
  label: string;
  unit: string;
  min: number;
  max: number;
  step: number;
}

export const PARTICULATE_SLIDERS: SliderSpec[] = [
  { key: "pm25", label: "PM2.5 (Fine Particulate)", unit: "µg/m³", min: 0, max: 600, step: 1 },
  { key: "pm10", label: "PM10 (Coarse Particulate)", unit: "µg/m³", min: 0, max: 800, step: 1 },
];

export const GASEOUS_SLIDERS: SliderSpec[] = [
  { key: "no2", label: "NO₂", unit: "µg/m³", min: 0, max: 300, step: 1 },
  { key: "so2", label: "SO₂", unit: "µg/m³", min: 0, max: 150, step: 0.5 },
  { key: "co", label: "CO", unit: "mg/m³", min: 0, max: 20, step: 0.05 },
  { key: "o3", label: "O₃", unit: "µg/m³", min: 0, max: 250, step: 1 },
];

export const WEATHER_SLIDERS: SliderSpec[] = [
  { key: "temp_c", label: "Temperature", unit: "°C", min: 5, max: 48, step: 0.5 },
  { key: "humidity_pct", label: "Humidity", unit: "%", min: 10, max: 100, step: 1 },
  {
    key: "wind_speed_kmh",
    label: "Wind Speed",
    unit: "km/h",
    min: 0,
    max: 50,
    step: 0.5,
  },
  { key: "precip_mm", label: "Rainfall", unit: "mm", min: 0, max: 100, step: 0.5 },
  {
    key: "pressure_hpa",
    label: "Surface Pressure",
    unit: "hPa",
    min: 980,
    max: 1030,
    step: 0.5,
  },
];

export const UNIT_BY_FEATURE: Record<string, string> = {
  "PM2.5": "µg/m³",
  PM10: "µg/m³",
  NO2: "µg/m³",
  SO2: "µg/m³",
  CO: "mg/m³",
  O3: "µg/m³",
  temp_c: "°C",
  humidity_pct: "%",
  wind_speed_kmh: "km/h",
  pressure_hpa: "hPa",
  precip_mm: "mm",
};
