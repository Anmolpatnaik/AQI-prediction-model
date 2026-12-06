const API_BASE =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, "") ||
  "http://127.0.0.1:8000";

export interface HealthResponse {
  status: string;
  models_loaded: boolean;
  default_city: string;
  hub_count: number;
}

export interface LocationSearchItem {
  name: string;
  district: string | null;
  state: string | null;
  lat: number;
  lon: number;
  elevation: number | null;
  postcode: string | null;
}

export interface PollutantsSnapshot {
  pm25: number;
  pm10: number;
  no2: number;
  so2: number;
  co: number;
  o3: number;
}

export interface WeatherSnapshot {
  temp_c: number;
  humidity_pct: number;
  wind_speed_kmh: number;
  pressure_hpa: number;
  precip_mm: number;
}

export type DataSourceType = "cams_atmospheric_estimate" | "historical_fallback";

export interface HubSummary {
  city: string;
  lat: number;
  lon: number;
  is_default: boolean;
  is_historical_hub: boolean;
  current_aqi: number;
  cpcb_category: string;
  color: string;
  dominant_pollutant: string;
  pollutants: PollutantsSnapshot;
  weather: WeatherSnapshot;
  data_source: DataSourceType;
  is_live_atmospheric: boolean;
  is_historical_station: boolean;
  provenance_note: string;
  updated_at: string;
}

export interface ForecastDay {
  date: string;
  predicted_aqi: number;
  cpcb_category: string;
  color: string;
  temp_c: number;
  humidity_pct: number;
  wind_speed_kmh: number;
  precip_mm: number;
}

export interface SeasonalMonthPoint {
  month: number;
  avg_aqi: number;
}

export interface LocationOverviewResponse {
  location: {
    name: string;
    district: string | null;
    state: string | null;
    lat: number;
    lon: number;
  };
  coverage_mode: "monitored_hub" | "rural_grid";
  coverage_label: string;
  is_historical_training_hub: boolean;
  nearest_cpcb_city: string;
  distance_km: number;
  data_source: DataSourceType;
  is_live_atmospheric: boolean;
  is_historical_station: boolean;
  provenance_note: string;
  today_estimate_date: string;
  today_daily_estimate_aqi: number;
  lag_seed_provenance: string;
  updated_at: string;
  current: {
    aqi: number;
    cpcb_category: string;
    color: string;
    advisory: string;
    dominant_pollutant: string;
    pollutants: PollutantsSnapshot;
    weather: WeatherSnapshot;
  };
  forecast_5d: ForecastDay[];
  monthly_seasonal_profile: SeasonalMonthPoint[];
}

export interface SimulatePayload {
  pm25: number;
  pm10: number;
  no2: number;
  so2: number;
  co: number;
  o3: number;
  temp_c: number;
  humidity_pct: number;
  wind_speed_kmh: number;
  pressure_hpa: number;
  precip_mm: number;
  month: number;
  day_of_week: number;
}

export interface ShapContribution {
  feature: string;
  label: string;
  value: number;
  shap_value: number;
}

export interface SimulateResponse {
  predicted_aqi: number;
  cpcb_category: string;
  color: string;
  advisory: string;
  dominant_driver: string;
  shap_base_value: number;
  shap_contributions: ShapContribution[];
}

export interface SimulatorPreset {
  id: string;
  label: string;
  city: string;
  is_default: boolean;
  payload: SimulatePayload;
}

export interface PresetsResponse {
  default_city: string;
  historical_training_hub_count?: number;
  hubs: Array<{
    city: string;
    state?: string;
    lat: number;
    lon: number;
    is_default: boolean;
    is_historical_hub: boolean;
  }>;
  simulator_presets: SimulatorPreset[];
}

export interface HygieneSnapshot {
  total_rows: number;
  duplicate_rows: number;
  overall_missing_pct: number;
  missing_pct_by_col: Record<string, number>;
  outlier_count: number;
  spikes_capped?: number;
}

export interface HygieneResponse {
  dataset_coverage?: string;
  columns: string[];
  raw: HygieneSnapshot;
  cleaned: HygieneSnapshot;
  hygiene_impact: {
    raw_rmse: number;
    cleaned_rmse: number;
    rmse_gain: number;
    rmse_gain_pct: number;
    raw_r2: number;
    cleaned_r2: number;
  };
  correlations: {
    features: string[];
    matrix: number[][];
  };
  lockdown_comparison: {
    overall_2019_avg: number;
    overall_2020_avg: number;
    by_city: Array<{
      city: string;
      aqi_2019: number;
      aqi_2020: number;
      drop_pct: number;
    }>;
  };
  city_seasonal_profiles: Record<string, SeasonalMonthPoint[]>;
}

export interface ModelMetricCard {
  key: string;
  name: string;
  mae: number;
  mse: number;
  rmse: number;
  r2: number;
  is_best: boolean;
  is_production?: boolean;
  scatter_points: Array<{
    actual: number;
    predicted: number;
    residual: number;
    city: string;
    date: string;
  }>;
  residual_histogram: Array<{
    bin_label: string;
    bin_start: number;
    bin_end: number;
    count: number;
  }>;
  feature_importances: Array<{
    feature: string;
    label: string;
    importance: number;
  }>;
}

export interface ModelsResponse {
  best_model: string;
  production_model?: string;
  production_selection?: {
    benchmark_best: string;
    production_model: string;
    latency_comparison: Record<
      string,
      {
        single_predict_ms: number;
        batch_1000_predict_ms: number;
        single_shap_ms: number;
        artifact_size_mb: number;
      }
    >;
    rationale: string;
  };
  train_rows: number;
  test_rows: number;
  features: string[];
  models: ModelMetricCard[];
  forecaster: {
    name: string;
    features: string[];
    train_rows: number;
    test_rows: number;
    mae: number;
    mse: number;
    rmse: number;
    r2: number;
    persistence_baseline?: {
      mae: number;
      mse: number;
      rmse: number;
      r2: number;
    };
  };
  forecaster_horizon_eval?: {
    note: string;
    horizons: Array<{
      horizon_day: number;
      samples: number;
      forecaster: { mae: number; mse: number; rmse: number; r2: number };
      persistence: { mae: number; mse: number; rmse: number; r2: number };
      rmse_improvement_vs_persistence: number;
    }>;
  };
  unseen_city_validation?: {
    model: string;
    city_count: number;
    overall_pooled: { mae: number; mse: number; rmse: number; r2: number };
    mean_city_rmse: number;
    median_city_rmse: number;
    mean_city_r2: number;
    per_city: Array<{
      city: string;
      rows: number;
      mae: number;
      mse: number;
      rmse: number;
      r2: number;
    }>;
  };
}

export interface BatchPredictResponse {
  row_count: number;
  latency_ms: number;
  evaluation_metrics: {
    mae: number;
    mse: number;
    rmse: number;
    r2: number;
  } | null;
  preview_rows: Array<Record<string, unknown>>;
  csv_base64: string;
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${url}`, init);
  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const err = await res.json();
      detail = err.detail || detail;
    } catch {
      // ignore non-json
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export const apiClient = {
  getHealth: () => fetchJson<HealthResponse>("/api/health"),
  searchLocations: (q: string, signal?: AbortSignal) =>
    fetchJson<LocationSearchItem[]>(
      `/api/locations/search?q=${encodeURIComponent(q)}`,
      { signal }
    ),
  getLiveHubs: () => fetchJson<HubSummary[]>("/api/overview/live"),
  getLocationOverview: (
    params: {
      lat: number;
      lon: number;
      name?: string;
      district?: string | null;
      state?: string | null;
    },
    signal?: AbortSignal
  ) => {
    const qs = new URLSearchParams({
      lat: params.lat.toString(),
      lon: params.lon.toString(),
    });
    if (params.name) qs.set("name", params.name);
    if (params.district) qs.set("district", params.district);
    if (params.state) qs.set("state", params.state);
    return fetchJson<LocationOverviewResponse>(
      `/api/overview/location?${qs.toString()}`,
      { signal }
    );
  },
  simulate: (payload: SimulatePayload, signal?: AbortSignal) =>
    fetchJson<SimulateResponse>("/api/simulate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal,
    }),
  getPresets: () => fetchJson<PresetsResponse>("/api/lab/presets"),
  getHygiene: () => fetchJson<HygieneResponse>("/api/lab/hygiene"),
  getModels: () => fetchJson<ModelsResponse>("/api/lab/models"),
  sampleCsvUrl: () => `${API_BASE}/api/lab/sample-csv`,
  batchPredict: async (file: File): Promise<BatchPredictResponse> => {
    const form = new FormData();
    form.append("file", file);
    return fetchJson<BatchPredictResponse>("/api/lab/batch-predict", {
      method: "POST",
      body: form,
    });
  },
};
