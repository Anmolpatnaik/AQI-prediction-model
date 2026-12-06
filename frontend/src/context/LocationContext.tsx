import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  apiClient,
  type HubSummary,
  type LocationOverviewResponse,
  type SimulatePayload,
  type SimulateResponse,
} from "../api/client";
import {
  BHUBANESWAR,
  type MapViewportTarget,
} from "../components/overview/IndiaMapSection";
import type { PendingLocationMeta } from "../components/overview/OverviewHeroContent";

const STORAGE_KEY = "airpulse.selectedLocation.v1";

export interface StoredLocationParams {
  lat: number;
  lon: number;
  name?: string;
  district?: string | null;
  state?: string | null;
  isCustomPin?: boolean;
}

export interface LoadLocationParams extends StoredLocationParams {
  zoom?: number;
  minZoom?: number;
  skipMapMove?: boolean;
}

function readStoredLocation(): StoredLocationParams | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredLocationParams>;
    if (
      typeof parsed.lat !== "number" ||
      !Number.isFinite(parsed.lat) ||
      typeof parsed.lon !== "number" ||
      !Number.isFinite(parsed.lon)
    ) {
      return null;
    }
    if (parsed.lat < 5 || parsed.lat > 38 || parsed.lon < 67 || parsed.lon > 98) {
      return null;
    }
    return {
      lat: parsed.lat,
      lon: parsed.lon,
      name: typeof parsed.name === "string" ? parsed.name : undefined,
      district: parsed.district ?? null,
      state: parsed.state ?? null,
      isCustomPin: Boolean(parsed.isCustomPin),
    };
  } catch {
    return null;
  }
}

function writeStoredLocation(params: StoredLocationParams | null): void {
  try {
    if (!params) {
      window.localStorage.removeItem(STORAGE_KEY);
      return;
    }
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        lat: params.lat,
        lon: params.lon,
        name: params.name,
        district: params.district ?? null,
        state: params.state ?? null,
        isCustomPin: Boolean(params.isCustomPin),
      })
    );
  } catch {
    // Ignore storage quota or private-mode restrictions cleanly
  }
}

export function locationToSimulatePayload(
  loc: LocationOverviewResponse
): SimulatePayload {
  const now = new Date();
  let month = now.getMonth() + 1;
  let pyDayOfWeek = now.getDay() === 0 ? 6 : now.getDay() - 1;
  try {
    const istParts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Kolkata",
      month: "numeric",
      weekday: "short",
    }).formatToParts(now);
    const monthPart = istParts.find((p) => p.type === "month")?.value;
    const wdPart = istParts.find((p) => p.type === "weekday")?.value;
    if (monthPart) {
      const m = parseInt(monthPart, 10);
      if (Number.isFinite(m) && m >= 1 && m <= 12) month = m;
    }
    const wdMap: Record<string, number> = {
      Mon: 0,
      Tue: 1,
      Wed: 2,
      Thu: 3,
      Fri: 4,
      Sat: 5,
      Sun: 6,
    };
    if (wdPart && wdPart in wdMap) {
      pyDayOfWeek = wdMap[wdPart];
    }
  } catch {
    // Fallback to browser local date parts
  }

  return {
    pm25: loc.current.pollutants.pm25,
    pm10: loc.current.pollutants.pm10,
    no2: loc.current.pollutants.no2,
    so2: loc.current.pollutants.so2,
    co: loc.current.pollutants.co,
    o3: loc.current.pollutants.o3,
    temp_c: loc.current.weather.temp_c,
    humidity_pct: loc.current.weather.humidity_pct,
    wind_speed_kmh: loc.current.weather.wind_speed_kmh,
    pressure_hpa: loc.current.weather.pressure_hpa,
    precip_mm: loc.current.weather.precip_mm,
    month,
    day_of_week: pyDayOfWeek,
  };
}

export interface SimulatorStateSnapshot {
  mode: "live_location" | "preset";
  presetId: string | null;
  sourceLabel: string;
  payload: SimulatePayload;
  resetAnchor: SimulatePayload;
  baselineResult: SimulateResponse | null;
  simResult: SimulateResponse | null;
  forLocationVersion: number;
}

interface LocationContextValue {
  hubs: HubSummary[];
  loadingHubs: boolean;
  selectedLoc: LocationOverviewResponse | null;
  pendingMeta: PendingLocationMeta;
  headerLocation: PendingLocationMeta;
  loadingLoc: boolean;
  locError: string | null;
  viewportTarget: MapViewportTarget;
  customPin: { lat: number; lon: number } | null;
  lastRequestParams: LoadLocationParams | null;
  locationVersion: number;
  simulatorState: SimulatorStateSnapshot | null;
  setSimulatorState: React.Dispatch<
    React.SetStateAction<SimulatorStateSnapshot | null>
  >;
  loadLocation: (params: LoadLocationParams) => Promise<void>;
  resetToBhubaneswar: () => void;
  retryLoad: () => void;
}

const LocationContext = createContext<LocationContextValue | null>(null);

export const LocationProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const initialStoredRef = useRef<StoredLocationParams | null>(
    readStoredLocation()
  );
  const initialLoc = initialStoredRef.current ?? {
    lat: BHUBANESWAR.lat,
    lon: BHUBANESWAR.lon,
    name: BHUBANESWAR.name,
    district: BHUBANESWAR.district,
    state: BHUBANESWAR.state,
    isCustomPin: false,
  };

  const [hubs, setHubs] = useState<HubSummary[]>([]);
  const [loadingHubs, setLoadingHubs] = useState<boolean>(true);
  const [selectedLoc, setSelectedLoc] =
    useState<LocationOverviewResponse | null>(null);
  const [pendingMeta, setPendingMeta] = useState<PendingLocationMeta>({
    name:
      (initialLoc.name || "").trim() ||
      `Pin (${initialLoc.lat.toFixed(2)}°N, ${initialLoc.lon.toFixed(2)}°E)`,
    district: initialLoc.district,
    state: initialLoc.state,
    lat: initialLoc.lat,
    lon: initialLoc.lon,
  });
  const [lastRequestParams, setLastRequestParams] =
    useState<LoadLocationParams | null>(null);
  const [loadingLoc, setLoadingLoc] = useState<boolean>(true);
  const [locError, setLocError] = useState<string | null>(null);
  const [viewportTarget, setViewportTarget] = useState<MapViewportTarget>({
    lat: initialLoc.lat,
    lon: initialLoc.lon,
    zoom: initialStoredRef.current ? (initialLoc.isCustomPin ? 8 : 6) : 5,
    seq: initialStoredRef.current ? 1 : 0,
  });
  const [customPin, setCustomPin] = useState<{ lat: number; lon: number } | null>(
    initialLoc.isCustomPin ? { lat: initialLoc.lat, lon: initialLoc.lon } : null
  );
  const [locationVersion, setLocationVersion] = useState<number>(1);
  const [simulatorState, setSimulatorState] =
    useState<SimulatorStateSnapshot | null>(null);

  const locAbortRef = useRef<AbortController | null>(null);
  const locSeqRef = useRef<number>(0);

  const loadLocation = useCallback(async (params: LoadLocationParams) => {
    if (locAbortRef.current) {
      locAbortRef.current.abort();
    }
    const controller = new AbortController();
    locAbortRef.current = controller;
    const requestSeq = ++locSeqRef.current;

    const immediateName =
      (params.name || "").trim() ||
      `Pin (${params.lat.toFixed(2)}°N, ${params.lon.toFixed(2)}°E)`;

    writeStoredLocation({
      lat: params.lat,
      lon: params.lon,
      name: params.name,
      district: params.district,
      state: params.state,
      isCustomPin: params.isCustomPin,
    });

    setPendingMeta({
      name: immediateName,
      district: params.district,
      state: params.state,
      lat: params.lat,
      lon: params.lon,
    });
    setLastRequestParams(params);
    setSelectedLoc(null);
    setLoadingLoc(true);
    setLocError(null);
    setLocationVersion((v) => v + 1);
    setSimulatorState(null);

    if (!params.skipMapMove) {
      setViewportTarget((prev) => ({
        lat: params.lat,
        lon: params.lon,
        zoom: params.zoom,
        minZoom: params.minZoom,
        seq: prev.seq + 1,
      }));
    }

    if (params.isCustomPin) {
      setCustomPin({ lat: params.lat, lon: params.lon });
    } else {
      setCustomPin(null);
    }

    try {
      const data = await apiClient.getLocationOverview(
        {
          lat: params.lat,
          lon: params.lon,
          name: params.name,
          district: params.district,
          state: params.state,
        },
        controller.signal
      );
      if (controller.signal.aborted || locSeqRef.current !== requestSeq) {
        return;
      }
      setSelectedLoc(data);
      setLoadingLoc(false);
    } catch (err) {
      if (
        (err as Error).name === "AbortError" ||
        controller.signal.aborted ||
        locSeqRef.current !== requestSeq
      ) {
        return;
      }
      setLocError(
        err instanceof Error ? err.message : "Failed to load location data"
      );
      setLoadingLoc(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    apiClient
      .getLiveHubs()
      .then((data) => {
        if (active) setHubs(data);
      })
      .catch(() => {
        // Hub markers stay empty if /api/overview/live fails
      })
      .finally(() => {
        if (active) setLoadingHubs(false);
      });

    const bootTarget = initialStoredRef.current ?? {
      lat: BHUBANESWAR.lat,
      lon: BHUBANESWAR.lon,
      name: BHUBANESWAR.name,
      district: BHUBANESWAR.district,
      state: BHUBANESWAR.state,
      isCustomPin: false,
    };

    loadLocation({
      ...bootTarget,
      zoom: initialStoredRef.current ? (bootTarget.isCustomPin ? 8 : 6) : undefined,
      skipMapMove: !initialStoredRef.current,
    });

    return () => {
      active = false;
      if (locAbortRef.current) {
        locAbortRef.current.abort();
      }
    };
  }, [loadLocation]);

  const resetToBhubaneswar = useCallback(() => {
    writeStoredLocation(null);
    loadLocation({
      lat: BHUBANESWAR.lat,
      lon: BHUBANESWAR.lon,
      name: BHUBANESWAR.name,
      district: BHUBANESWAR.district,
      state: BHUBANESWAR.state,
      zoom: 6,
      isCustomPin: false,
    });
  }, [loadLocation]);

  const retryLoad = useCallback(() => {
    if (lastRequestParams) {
      loadLocation(lastRequestParams);
    }
  }, [lastRequestParams, loadLocation]);

  const headerLocation = selectedLoc ? selectedLoc.location : pendingMeta;

  return (
    <LocationContext.Provider
      value={{
        hubs,
        loadingHubs,
        selectedLoc,
        pendingMeta,
        headerLocation,
        loadingLoc,
        locError,
        viewportTarget,
        customPin,
        lastRequestParams,
        locationVersion,
        simulatorState,
        setSimulatorState,
        loadLocation,
        resetToBhubaneswar,
        retryLoad,
      }}
    >
      {children}
    </LocationContext.Provider>
  );
};

export function useLocationContext(): LocationContextValue {
  const ctx = useContext(LocationContext);
  if (!ctx) {
    throw new Error("useLocationContext must be used inside LocationProvider");
  }
  return ctx;
}
