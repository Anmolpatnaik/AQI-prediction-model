import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  CloudRain,
  Compass,
  Droplets,
  Gauge,
  Info,
  LocateFixed,
  MapPin,
  Radio,
  RotateCcw,
  Search,
  Thermometer,
  Wind,
} from "lucide-react";
import {
  CircleMarker,
  MapContainer,
  TileLayer,
  Tooltip as LeafletTooltip,
  useMap,
  useMapEvents,
} from "react-leaflet";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  apiClient,
  type HubSummary,
  type LocationOverviewResponse,
  type LocationSearchItem,
  type SimulatePayload,
} from "../api/client";
import { getCpcbMeta } from "../components/AqiBadge";
import { CpcbLegend } from "../components/CpcbLegend";
import { CpcbScaleBar } from "../components/CpcbScaleBar";
import { EnvironmentalScene } from "../components/EnvironmentalScene";
import { SectionCard } from "../components/ui/SectionCard";

const BHUBANESWAR = {
  lat: 20.2961,
  lon: 85.8245,
  name: "Bhubaneswar",
  district: "Khordha",
  state: "Odisha",
};

const MONTH_NAMES = [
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

const CPCB_REF_LINES = [
  { value: 50, label: "Good (50)", color: "#22C55E" },
  { value: 100, label: "Satisfactory (100)", color: "#84CC16" },
  { value: 200, label: "Moderate (200)", color: "#EAB308" },
  { value: 300, label: "Poor (300)", color: "#F97316" },
  { value: 400, label: "Very Poor (400)", color: "#EF4444" },
];

function formatIstTimestamp(iso: string): string {
  try {
    const d = new Date(iso);
    return (
      d.toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }) + " IST"
    );
  } catch {
    return iso;
  }
}

interface PendingLocationMeta {
  name: string;
  district?: string | null;
  state?: string | null;
  lat: number;
  lon: number;
}

interface MapViewportTarget {
  lat: number;
  lon: number;
  zoom?: number;
  minZoom?: number;
  seq: number;
}

interface MapControllerProps {
  target: MapViewportTarget;
  onMapClick: (lat: number, lon: number) => void;
}

const MapController: React.FC<MapControllerProps> = ({ target, onMapClick }) => {
  const map = useMap();
  const lastSeqRef = useRef<number>(target.seq);

  useEffect(() => {
    if (lastSeqRef.current === target.seq) return;
    lastSeqRef.current = target.seq;

    const currentCenter = map.getCenter();
    const currentZoom = map.getZoom();
    const nextZoom =
      target.zoom !== undefined
        ? target.zoom
        : target.minZoom !== undefined
          ? Math.max(currentZoom, target.minZoom)
          : currentZoom;

    const distChanged =
      Math.abs(currentCenter.lat - target.lat) > 0.002 ||
      Math.abs(currentCenter.lng - target.lon) > 0.002;
    const zoomChanged = Math.abs(currentZoom - nextZoom) >= 0.5;

    if (!distChanged && !zoomChanged) return;

    if (!zoomChanged) {
      map.panTo([target.lat, target.lon], { animate: true, duration: 0.45 });
    } else {
      map.flyTo([target.lat, target.lon], nextZoom, {
        duration: 0.55,
        easeLinearity: 0.25,
      });
    }
  }, [target, map]);

  useMapEvents({
    click(e) {
      onMapClick(e.latlng.lat, e.latlng.lng);
    },
  });

  return null;
};

const HeroSkeleton: React.FC = () => (
  <div
    className="min-h-[340px] sm:min-h-[380px] lg:min-h-[410px] animate-pulse rounded-2xl border border-[#E2E8F0] bg-slate-900/90 p-6 flex flex-col justify-between"
    aria-busy="true"
    aria-label="Loading atmospheric AQI hero"
  >
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="space-y-2.5">
        <div className="h-7 w-52 rounded bg-white/15" />
        <div className="h-4 w-72 rounded bg-white/10" />
      </div>
      <div className="h-6 w-44 rounded-full bg-white/10" />
    </div>
    <div className="my-6 flex flex-wrap items-center justify-between gap-6">
      <div className="space-y-3">
        <div className="h-5 w-44 rounded-full bg-white/15" />
        <div className="h-20 w-40 rounded-lg bg-white/20" />
      </div>
      <div className="h-28 w-56 rounded-2xl bg-white/10" />
    </div>
    <div className="h-12 w-full rounded-xl bg-white/10" />
  </div>
);

const SummarySkeleton: React.FC = () => (
  <div className="animate-pulse space-y-4" aria-busy="true" aria-label="Loading location metrics">
    <div className="h-16 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]" />
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
      {Array.from({ length: 6 }).map((_, idx) => (
        <div key={idx} className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
          <div className="h-2.5 w-12 rounded bg-slate-200" />
          <div className="mt-2 h-5 w-16 rounded bg-slate-200" />
        </div>
      ))}
    </div>
    <div className="h-12 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]" />
    <div className="h-11 rounded-xl bg-slate-200" />
  </div>
);

const ChartSkeleton: React.FC = () => (
  <div className="animate-pulse space-y-3" aria-busy="true">
    <div className="h-52 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]" />
    <div className="grid grid-cols-5 gap-2">
      {Array.from({ length: 5 }).map((_, idx) => (
        <div key={idx} className="h-14 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]" />
      ))}
    </div>
  </div>
);

interface IndiaOverviewProps {
  onOpenInSimulator: (label: string, payload: SimulatePayload) => void;
}

export const IndiaOverview: React.FC<IndiaOverviewProps> = ({
  onOpenInSimulator,
}) => {
  const [hubs, setHubs] = useState<HubSummary[]>([]);
  const [selectedLoc, setSelectedLoc] = useState<LocationOverviewResponse | null>(
    null
  );
  const [pendingMeta, setPendingMeta] = useState<PendingLocationMeta>({
    name: BHUBANESWAR.name,
    district: BHUBANESWAR.district,
    state: BHUBANESWAR.state,
    lat: BHUBANESWAR.lat,
    lon: BHUBANESWAR.lon,
  });
  const [lastRequestParams, setLastRequestParams] = useState<{
    lat: number;
    lon: number;
    name?: string;
    district?: string | null;
    state?: string | null;
    zoom?: number;
    minZoom?: number;
    isCustomPin?: boolean;
  } | null>(null);

  const [loadingHubs, setLoadingHubs] = useState<boolean>(true);
  const [loadingLoc, setLoadingLoc] = useState<boolean>(true);
  const [locError, setLocError] = useState<string | null>(null);

  const [viewportTarget, setViewportTarget] = useState<MapViewportTarget>({
    lat: BHUBANESWAR.lat,
    lon: BHUBANESWAR.lon,
    zoom: 5,
    seq: 0,
  });
  const [customPin, setCustomPin] = useState<{ lat: number; lon: number } | null>(
    null
  );

  // Search autocomplete state (debounced 300ms + AbortController + keyboard nav)
  const [query, setQuery] = useState<string>("");
  const [searchResults, setSearchResults] = useState<LocationSearchItem[]>([]);
  const [searching, setSearching] = useState<boolean>(false);
  const [dropdownOpen, setDropdownOpen] = useState<boolean>(false);
  const [highlightedIdx, setHighlightedIdx] = useState<number>(-1);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);
  const listRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const locAbortRef = useRef<AbortController | null>(null);
  const locSeqRef = useRef<number>(0);

  useEffect(() => {
    const onDocClick = (event: MouseEvent) => {
      if (
        searchBoxRef.current &&
        !searchBoxRef.current.contains(event.target as Node)
      ) {
        setDropdownOpen(false);
        setHighlightedIdx(-1);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  useEffect(() => {
    if (highlightedIdx >= 0 && listRefs.current[highlightedIdx]) {
      listRefs.current[highlightedIdx]?.scrollIntoView({ block: "nearest" });
    }
  }, [highlightedIdx]);

  const loadLocation = useCallback(
    async (params: {
      lat: number;
      lon: number;
      name?: string;
      district?: string | null;
      state?: string | null;
      zoom?: number;
      minZoom?: number;
      isCustomPin?: boolean;
      skipMapMove?: boolean;
    }) => {
      if (locAbortRef.current) {
        locAbortRef.current.abort();
      }
      const controller = new AbortController();
      locAbortRef.current = controller;
      const requestSeq = ++locSeqRef.current;

      const immediateName =
        (params.name || "").trim() ||
        `Pin (${params.lat.toFixed(2)}°N, ${params.lon.toFixed(2)}°E)`;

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
    },
    []
  );

  // Initial load: hubs + Bhubaneswar default (no initial flyTo bounce)
  useEffect(() => {
    let active = true;
    apiClient
      .getLiveHubs()
      .then((data) => {
        if (active) setHubs(data);
      })
      .catch(() => {
        // Hub markers stay empty on failure; drawer handles error messaging
      })
      .finally(() => {
        if (active) setLoadingHubs(false);
      });

    loadLocation({
      lat: BHUBANESWAR.lat,
      lon: BHUBANESWAR.lon,
      name: BHUBANESWAR.name,
      district: BHUBANESWAR.district,
      state: BHUBANESWAR.state,
      skipMapMove: true,
    });

    return () => {
      active = false;
      if (locAbortRef.current) {
        locAbortRef.current.abort();
      }
    };
  }, [loadLocation]);

  // 300ms debounced universal Indian locality search with AbortController
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setSearchResults([]);
      setSearching(false);
      setDropdownOpen(false);
      setHighlightedIdx(-1);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const results = await apiClient.searchLocations(trimmed, controller.signal);
        if (controller.signal.aborted) return;
        setSearchResults(results);
        setHighlightedIdx(results.length > 0 ? 0 : -1);
        setDropdownOpen(true);
      } catch (err) {
        if ((err as Error).name === "AbortError" || controller.signal.aborted) {
          return;
        }
        setSearchResults([]);
        setHighlightedIdx(-1);
      } finally {
        if (!controller.signal.aborted) {
          setSearching(false);
        }
      }
    }, 300);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const handleSelectSearchResult = (item: LocationSearchItem) => {
    setDropdownOpen(false);
    setHighlightedIdx(-1);
    setQuery(
      [item.name, item.district, item.state].filter(Boolean).join(", ")
    );
    loadLocation({
      lat: item.lat,
      lon: item.lon,
      name: item.name,
      district: item.district,
      state: item.state,
      minZoom: 8,
      isCustomPin: true,
    });
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      setDropdownOpen(false);
      setHighlightedIdx(-1);
      return;
    }
    if (!dropdownOpen || searchResults.length === 0) {
      if (e.key === "ArrowDown" && searchResults.length > 0) {
        setDropdownOpen(true);
        setHighlightedIdx(0);
      }
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightedIdx((prev) => (prev + 1) % searchResults.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightedIdx((prev) =>
        prev <= 0 ? searchResults.length - 1 : prev - 1
      );
    } else if (e.key === "Enter") {
      e.preventDefault();
      const chosen =
        highlightedIdx >= 0 && highlightedIdx < searchResults.length
          ? searchResults[highlightedIdx]
          : searchResults[0];
      if (chosen) {
        handleSelectSearchResult(chosen);
      }
    }
  };

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setLocError("Geolocation is not supported by your browser.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        loadLocation({
          lat: latitude,
          lon: longitude,
          name: "My Current Location",
          minZoom: 8,
          isCustomPin: true,
        });
      },
      () => {
        setLocError("Unable to retrieve your location. Check browser permissions.");
      }
    );
  };

  const handleResetBhubaneswar = () => {
    setQuery("");
    setSearchResults([]);
    setDropdownOpen(false);
    setHighlightedIdx(-1);
    loadLocation({
      lat: BHUBANESWAR.lat,
      lon: BHUBANESWAR.lon,
      name: BHUBANESWAR.name,
      district: BHUBANESWAR.district,
      state: BHUBANESWAR.state,
      zoom: 6,
    });
  };

  const handleOpenSimulator = () => {
    if (!selectedLoc) return;
    const now = new Date();
    const jsDay = now.getDay();
    const pyDayOfWeek = jsDay === 0 ? 6 : jsDay - 1;
    onOpenInSimulator(selectedLoc.location.name, {
      pm25: selectedLoc.current.pollutants.pm25,
      pm10: selectedLoc.current.pollutants.pm10,
      no2: selectedLoc.current.pollutants.no2,
      so2: selectedLoc.current.pollutants.so2,
      co: selectedLoc.current.pollutants.co,
      o3: selectedLoc.current.pollutants.o3,
      temp_c: selectedLoc.current.weather.temp_c,
      humidity_pct: selectedLoc.current.weather.humidity_pct,
      wind_speed_kmh: selectedLoc.current.weather.wind_speed_kmh,
      pressure_hpa: selectedLoc.current.weather.pressure_hpa,
      precip_mm: selectedLoc.current.weather.precip_mm,
      month: now.getMonth() + 1,
      day_of_week: pyDayOfWeek,
    });
  };

  const seasonalChartData =
    selectedLoc?.monthly_seasonal_profile.map((pt) => ({
      name: MONTH_NAMES[pt.month - 1] || `M${pt.month}`,
      avg_aqi: pt.avg_aqi,
    })) || [];

  const forecastChartData = useMemo(
    () =>
      selectedLoc?.forecast_5d.map((d) => ({
        date: d.date.slice(5),
        fullDate: d.date,
        predicted_aqi: d.predicted_aqi,
        cpcb_category: d.cpcb_category,
        color: d.color,
        temp_c: d.temp_c,
      })) || [],
    [selectedLoc]
  );

  const forecastDomain = useMemo<[number, number]>(() => {
    if (forecastChartData.length === 0) return [0, 300];
    const vals = forecastChartData.map((d) => d.predicted_aqi);
    const minVal = Math.min(...vals);
    const maxVal = Math.max(...vals);
    const low = Math.max(0, Math.floor((minVal - 20) / 10) * 10);
    const high = Math.max(low + 30, Math.ceil((maxVal + 20) / 10) * 10);
    return [low, high];
  }, [forecastChartData]);

  const visibleRefLines = useMemo(
    () =>
      CPCB_REF_LINES.filter(
        (r) => r.value > forecastDomain[0] && r.value < forecastDomain[1]
      ),
    [forecastDomain]
  );

  const currentMeta = selectedLoc
    ? getCpcbMeta(selectedLoc.current.aqi)
    : null;

  const headerLocation = selectedLoc ? selectedLoc.location : pendingMeta;

  return (
    <div className="space-y-6">
      {/* Top Location Search & Quick Actions Bar — z-[1100] above Leaflet panes */}
      <div className="relative z-[1100] flex flex-col gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:flex-row sm:items-center">
        <div ref={searchBoxRef} className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
          <input
            type="text"
            value={query}
            role="combobox"
            aria-label="Search Indian city, district, village, or 6-digit PIN code"
            aria-expanded={dropdownOpen && searchResults.length > 0}
            aria-controls="india-location-listbox"
            aria-activedescendant={
              highlightedIdx >= 0 ? `loc-opt-${highlightedIdx}` : undefined
            }
            onFocus={() => {
              if (searchResults.length > 0) setDropdownOpen(true);
            }}
            onKeyDown={handleSearchKeyDown}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search any Indian city, district, village, or 6-digit PIN code (e.g., Bhubaneswar, Baripada, 757001, 110001)..."
            className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] py-2.5 pl-10 pr-24 text-sm text-[#0F172A] placeholder-[#64748B]/70 transition-colors focus:border-[#0D9488] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0D9488]/15"
          />
          {searching && (
            <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-medium text-[#0D9488]">
              Searching...
            </span>
          )}
          {dropdownOpen && searchResults.length > 0 && (
            <div
              id="india-location-listbox"
              role="listbox"
              className="absolute left-0 right-0 top-full z-[1150] mt-1.5 max-h-72 overflow-y-auto rounded-xl border border-[#E2E8F0] bg-white shadow-xl"
            >
              {searchResults.map((item, idx) => {
                const isActive = idx === highlightedIdx;
                const fullSubtitle = [
                  item.district,
                  item.state,
                  item.postcode ? `PIN ${item.postcode}` : null,
                ]
                  .filter(Boolean)
                  .join(" · ");
                return (
                  <button
                    id={`loc-opt-${idx}`}
                    ref={(el) => {
                      listRefs.current[idx] = el;
                    }}
                    key={`${item.name}-${item.lat}-${item.lon}-${idx}`}
                    type="button"
                    role="option"
                    aria-selected={isActive}
                    onMouseEnter={() => setHighlightedIdx(idx)}
                    onClick={() => handleSelectSearchResult(item)}
                    className={`flex w-full items-center justify-between gap-3 border-b border-slate-100 px-4 py-2.5 text-left text-sm transition-colors last:border-none ${
                      isActive ? "bg-[#F0FDFA]" : "hover:bg-[#F8FAFC]"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="break-words font-semibold text-[#0F172A]">
                        {item.name}
                      </div>
                      <div className="break-words text-xs text-[#64748B]">
                        {fullSubtitle || "India"}
                      </div>
                    </div>
                    <span className="shrink-0 font-mono text-[11px] tabular-nums text-[#64748B]">
                      {item.lat.toFixed(2)}, {item.lon.toFixed(2)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
          {dropdownOpen &&
            !searching &&
            query.trim().length >= 2 &&
            searchResults.length === 0 && (
              <div className="absolute left-0 right-0 top-full z-[1150] mt-1.5 rounded-xl border border-[#E2E8F0] bg-white px-4 py-3 text-xs text-[#64748B] shadow-xl">
                No matching Indian city, district, or PIN code found for &ldquo;
                {query.trim()}&rdquo;.
              </div>
            )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleUseMyLocation}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-xs font-semibold text-[#0F172A] transition-colors hover:border-[#0D9488] hover:bg-[#F0FDFA] hover:text-[#0F766E]"
          >
            <LocateFixed className="h-4 w-4 text-[#0D9488]" />
            Use My Location
          </button>
          <button
            type="button"
            onClick={handleResetBhubaneswar}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#99F6E4] bg-[#F0FDFA] px-3.5 py-2.5 text-xs font-semibold text-[#0F766E] transition-colors hover:bg-[#CCFBF1]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset to Bhubaneswar
          </button>
        </div>
      </div>

      {/* Hero Row: Full-Width Expressive Cinematic Environmental Banner */}
      {loadingLoc ? (
        <HeroSkeleton />
      ) : locError ? (
        <div className="space-y-3 rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-800 shadow-sm">
          <div className="font-semibold">
            Unable to load AQI estimate for {headerLocation.name}
          </div>
          <p className="text-xs leading-relaxed text-red-700">{locError}</p>
          <div className="flex flex-wrap gap-2">
            {lastRequestParams && (
              <button
                type="button"
                onClick={() => loadLocation(lastRequestParams)}
                className="rounded-lg bg-red-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-red-700"
              >
                Retry
              </button>
            )}
            <button
              type="button"
              onClick={handleResetBhubaneswar}
              className="rounded-lg border border-red-200 bg-white px-3.5 py-2 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100"
            >
              Reset to Bhubaneswar
            </button>
          </div>
        </div>
      ) : selectedLoc && currentMeta ? (
        <EnvironmentalScene
          aqi={selectedLoc.current.aqi}
          category={selectedLoc.current.cpcb_category}
          humidityPct={selectedLoc.current.weather.humidity_pct}
          windSpeedKmh={selectedLoc.current.weather.wind_speed_kmh}
          precipMm={selectedLoc.current.weather.precip_mm}
          updatedAt={selectedLoc.updated_at}
          variant="hero"
        >
          {/* Top Bar inside Hero: Location Identity & Data Provenance */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-950/45 px-2.5 py-1 text-[11px] font-medium text-teal-200 backdrop-blur-sm ring-1 ring-white/15">
                  <MapPin className="h-3.5 w-3.5 text-teal-300" />
                  India Overview · {selectedLoc.today_estimate_date}
                </span>
                {selectedLoc.is_live_atmospheric ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-950/45 px-2.5 py-1 text-[11px] font-medium text-slate-100 backdrop-blur-sm ring-1 ring-white/15">
                    <Radio className="h-3 w-3 text-teal-300" />
                    CAMS Atmospheric Estimate
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-950/70 px-2.5 py-1 text-[11px] font-semibold text-amber-200 backdrop-blur-sm ring-1 ring-amber-400/40">
                    <AlertTriangle className="h-3 w-3 text-amber-300" />
                    Historical Seasonal Fallback
                  </span>
                )}
              </div>

              <h1 className="mt-2.5 truncate text-2xl font-bold tracking-tight text-white drop-shadow-sm sm:text-3xl">
                {headerLocation.name}
              </h1>
              <p className="mt-0.5 text-xs text-slate-200/90">
                {[headerLocation.district, headerLocation.state]
                  .filter(Boolean)
                  .join(", ") || "India"}{" "}
                ·{" "}
                <span className="font-mono tabular-nums">
                  {headerLocation.lat.toFixed(2)}°N, {headerLocation.lon.toFixed(2)}°E
                </span>
              </p>
            </div>

            <div className="flex flex-col items-start gap-1.5 sm:items-end">
              <div className="group relative inline-flex items-center">
                {selectedLoc.is_historical_training_hub ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-950/55 px-3 py-1 text-[11px] font-medium text-emerald-200 backdrop-blur-sm ring-1 ring-emerald-400/30">
                    Historical Training Hub · {selectedLoc.nearest_cpcb_city}
                    <Info className="h-3 w-3 opacity-85" />
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-950/55 px-3 py-1 text-[11px] font-medium text-teal-200 backdrop-blur-sm ring-1 ring-teal-400/30">
                    Atmospheric Grid Estimate — Unseen Training Location (
                    {selectedLoc.distance_km} km from {selectedLoc.nearest_cpcb_city})
                    <Info className="h-3 w-3 opacity-85" />
                  </span>
                )}
                <div className="pointer-events-none absolute right-0 top-full z-30 mt-1.5 hidden w-72 rounded-xl border border-[#E2E8F0] bg-white p-3 text-[11px] leading-relaxed text-[#64748B] shadow-xl group-hover:block">
                  {selectedLoc.is_historical_training_hub
                    ? "Included in the 2015–Jul 2020 Kaggle CPCB training dataset. Current AQI is modeled from Copernicus CAMS atmospheric grids + LightGBM (not a physical station feed)."
                    : "Not part of the 26-city 2015–Jul 2020 Kaggle training dataset (absence from training data does not prove absence of physical monitors). Predictions use CAMS atmospheric grids + 3-nearest-training-hub IDW seasonal baselines."}
                </div>
              </div>

              <div className="inline-flex items-center gap-1.5 text-[11px] text-slate-200/90">
                <Clock className="h-3 w-3 shrink-0" />
                <span>
                  Updated {formatIstTimestamp(selectedLoc.updated_at)} ·{" "}
                  {selectedLoc.is_historical_station
                    ? "CPCB Ground Station"
                    : "Modeled estimate (non-station)"}
                </span>
              </div>
            </div>
          </div>

          {/* Main Visual Stage: Large AQI Readout + Floating Weather Capsule */}
          <div className="my-5 flex flex-col gap-5 sm:my-6 md:flex-row md:items-end md:justify-between">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-widest text-slate-200/90">
                Current-Hour Estimated AQI
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-4 sm:gap-5">
                <span className="text-6xl font-extrabold leading-none tabular-nums tracking-tight text-white drop-shadow-md sm:text-7xl lg:text-[88px]">
                  {Math.round(selectedLoc.current.aqi)}
                </span>

                <div className="space-y-2">
                  <span
                    className="inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-sm font-bold text-slate-950 shadow-sm"
                    style={{ backgroundColor: currentMeta.color }}
                  >
                    {selectedLoc.current.cpcb_category}
                  </span>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-100 sm:text-sm">
                    <span>
                      Dominant:{" "}
                      <strong className="font-semibold text-white">
                        {selectedLoc.current.dominant_pollutant}
                      </strong>
                    </span>
                    <span className="tabular-nums text-slate-200">
                      PM2.5{" "}
                      <strong className="font-semibold text-white">
                        {selectedLoc.current.pollutants.pm25}
                      </strong>{" "}
                      µg/m³
                    </span>
                    <span className="tabular-nums text-slate-200">
                      PM10{" "}
                      <strong className="font-semibold text-white">
                        {selectedLoc.current.pollutants.pm10}
                      </strong>{" "}
                      µg/m³
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Clean Frosted Atmospheric Weather Capsule */}
            <div className="shrink-0 rounded-2xl border border-white/15 bg-slate-950/35 px-4 py-3.5 backdrop-blur-md sm:min-w-[250px]">
              <div className="flex items-center justify-between gap-4">
                <div className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-200">
                  <Thermometer className="h-4 w-4 text-teal-300" />
                  Temperature
                </div>
                <span className="text-3xl font-bold tabular-nums tracking-tight text-white">
                  {selectedLoc.current.weather.temp_c}°C
                </span>
              </div>
              <div className="mt-2.5 grid grid-cols-3 gap-3 border-t border-white/15 pt-2.5 text-[11px]">
                <div>
                  <span className="block text-slate-300">Humidity</span>
                  <span className="font-semibold tabular-nums text-white">
                    {selectedLoc.current.weather.humidity_pct}%
                  </span>
                </div>
                <div>
                  <span className="block text-slate-300">Wind</span>
                  <span className="font-semibold tabular-nums text-white">
                    {selectedLoc.current.weather.wind_speed_kmh} km/h
                  </span>
                </div>
                <div>
                  <span className="block text-slate-300">Pressure</span>
                  <span className="font-semibold tabular-nums text-white">
                    {Math.round(selectedLoc.current.weather.pressure_hpa)} hPa
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Dynamic Indian CPCB Severity Scale Indicator */}
          <div className="rounded-xl border border-white/15 bg-slate-950/40 px-4 py-2.5 backdrop-blur-sm">
            <CpcbScaleBar aqi={selectedLoc.current.aqi} tone="dark" />
          </div>
        </EnvironmentalScene>
      ) : null}

      {/* Row 2: Interactive India Map + Pollutants, Weather & Action Card */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="flex flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] px-5 py-3.5">
            <div className="flex items-center gap-2">
              <Compass className="h-4 w-4 text-[#0D9488]" />
              <span className="text-[15px] font-semibold text-[#0F172A]">
                All-India Atmospheric Monitoring Map
              </span>
            </div>
            <span className="text-xs text-[#64748B]">
              {loadingHubs
                ? "Loading 27 CAMS locations..."
                : "26 Training Hubs + Bhubaneswar · Click anywhere to drop a pin"}
            </span>
          </div>

          <div className="relative z-0 h-[400px] w-full sm:h-[480px] lg:flex-1 lg:min-h-[480px]">
            <MapContainer
              center={[BHUBANESWAR.lat, BHUBANESWAR.lon]}
              zoom={5}
              className="h-full w-full"
              scrollWheelZoom={true}
            >
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
                maxZoom={19}
              />
              <MapController
                target={viewportTarget}
                onMapClick={(lat, lon) =>
                  loadLocation({
                    lat,
                    lon,
                    minZoom: 6,
                    isCustomPin: true,
                  })
                }
              />

              {hubs.map((hub) => {
                const isSelected =
                  !customPin &&
                  Math.abs(headerLocation.lat - hub.lat) < 0.05 &&
                  Math.abs(headerLocation.lon - hub.lon) < 0.05;
                return (
                  <CircleMarker
                    key={hub.city}
                    center={[hub.lat, hub.lon]}
                    radius={hub.is_default || isSelected ? 10 : 7}
                    pathOptions={{
                      color: isSelected
                        ? "#0F172A"
                        : hub.is_historical_hub
                          ? "#FFFFFF"
                          : "#0D9488",
                      fillColor: hub.color,
                      fillOpacity: 0.92,
                      weight: isSelected ? 2.5 : 1.8,
                    }}
                    eventHandlers={{
                      click: (e) => {
                        e.originalEvent.stopPropagation();
                        loadLocation({
                          lat: hub.lat,
                          lon: hub.lon,
                          name: hub.city,
                          minZoom: 6,
                        });
                      },
                    }}
                  >
                    <LeafletTooltip direction="top" offset={[0, -6]}>
                      <div className="text-xs font-semibold">
                        {hub.city}{" "}
                        {hub.is_default
                          ? "(Default Reference)"
                          : hub.is_historical_hub
                            ? "(Training Hub)"
                            : ""}
                      </div>
                      <div className="text-[11px] tabular-nums">
                        Est. AQI {Math.round(hub.current_aqi)} · {hub.cpcb_category}
                      </div>
                      <div className="text-[10px] text-[#64748B]">
                        {hub.is_live_atmospheric
                          ? "CAMS atmospheric estimate"
                          : "Historical seasonal fallback"}
                      </div>
                    </LeafletTooltip>
                  </CircleMarker>
                );
              })}

              {customPin && (
                <CircleMarker
                  center={[customPin.lat, customPin.lon]}
                  radius={11}
                  pathOptions={{
                    color: "#0D9488",
                    fillColor: selectedLoc
                      ? getCpcbMeta(selectedLoc.current.aqi).color
                      : "#0D9488",
                    fillOpacity: 0.92,
                    weight: 3,
                  }}
                >
                  <LeafletTooltip permanent direction="top" offset={[0, -8]}>
                    <span className="text-xs font-semibold">
                      {headerLocation.name || "Selected Locality"}
                    </span>
                  </LeafletTooltip>
                </CircleMarker>
              )}
            </MapContainer>
          </div>

          <div className="border-t border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5">
            <CpcbLegend compact />
          </div>
        </div>

        {/* Right Panel: CPCB Guidance + Pollutants + Weather + Simulator CTA */}
        <aside className="flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] lg:col-span-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
              <div className="min-w-0">
                <h2 className="truncate text-[15px] font-semibold tracking-tight text-[#0F172A]">
                  Atmospheric Breakdown · {headerLocation.name}
                </h2>
                <p className="mt-0.5 text-xs text-[#64748B]">
                  Modeled surface pollutants, health guidance &amp; meteorology
                </p>
              </div>
              {loadingLoc && (
                <span className="shrink-0 rounded-full border border-[#99F6E4] bg-[#F0FDFA] px-2.5 py-0.5 text-[11px] font-medium text-[#0F766E]">
                  Fetching...
                </span>
              )}
            </div>

            {loadingLoc ? (
              <SummarySkeleton />
            ) : locError ? (
              <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-700">
                Atmospheric pollutant breakdown is unavailable until the location estimate succeeds.
              </div>
            ) : selectedLoc && currentMeta ? (
              <>
                {/* CPCB Health Advisory Callout */}
                <div
                  className="rounded-xl border p-3.5 text-xs leading-relaxed text-[#0F172A]"
                  style={{
                    borderColor: currentMeta.borderTint,
                    backgroundColor: currentMeta.bgTint,
                  }}
                >
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <span
                      className="text-[11px] font-bold uppercase tracking-wider"
                      style={{ color: currentMeta.textColor }}
                    >
                      CPCB Health Advisory · {selectedLoc.current.cpcb_category}
                    </span>
                    <span className="text-[11px] font-medium tabular-nums text-[#64748B]">
                      24h Daily Seed: {Math.round(selectedLoc.today_daily_estimate_aqi)}
                    </span>
                  </div>
                  <p className="text-[#0F172A]/90">{selectedLoc.current.advisory}</p>
                </div>

                {/* 6 Pollutant Metric Cards */}
                <div>
                  <div className="mb-2 text-xs font-semibold text-[#0F172A]">
                    Modeled Atmospheric Pollutants
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    {[
                      {
                        label: "PM2.5",
                        val: selectedLoc.current.pollutants.pm25,
                        unit: "µg/m³",
                      },
                      {
                        label: "PM10",
                        val: selectedLoc.current.pollutants.pm10,
                        unit: "µg/m³",
                      },
                      {
                        label: "NO₂",
                        val: selectedLoc.current.pollutants.no2,
                        unit: "µg/m³",
                      },
                      {
                        label: "SO₂",
                        val: selectedLoc.current.pollutants.so2,
                        unit: "µg/m³",
                      },
                      {
                        label: "CO",
                        val: selectedLoc.current.pollutants.co,
                        unit: "mg/m³",
                      },
                      {
                        label: "O₃",
                        val: selectedLoc.current.pollutants.o3,
                        unit: "µg/m³",
                      },
                    ].map((item) => (
                      <div
                        key={item.label}
                        className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3"
                      >
                        <div className="flex items-center justify-between text-[11px] font-medium text-[#64748B]">
                          <span>{item.label}</span>
                          <span className="text-[10px]">{item.unit}</span>
                        </div>
                        <div className="mt-1 text-base font-bold tabular-nums text-[#0F172A]">
                          {item.val}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Weather Strip */}
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                  {[
                    {
                      icon: Thermometer,
                      label: "Temp",
                      val: `${selectedLoc.current.weather.temp_c}°C`,
                    },
                    {
                      icon: Droplets,
                      label: "Humidity",
                      val: `${selectedLoc.current.weather.humidity_pct}%`,
                    },
                    {
                      icon: Wind,
                      label: "Wind",
                      val: `${selectedLoc.current.weather.wind_speed_kmh} km/h`,
                    },
                    {
                      icon: Gauge,
                      label: "Pressure",
                      val: `${Math.round(selectedLoc.current.weather.pressure_hpa)} hPa`,
                    },
                    {
                      icon: CloudRain,
                      label: "Rain",
                      val: `${selectedLoc.current.weather.precip_mm} mm`,
                    },
                  ].map((w) => {
                    const WIcon = w.icon;
                    return (
                      <div
                        key={w.label}
                        className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-2 text-center"
                      >
                        <div className="inline-flex items-center gap-1 text-[10px] text-[#64748B]">
                          <WIcon className="h-3 w-3 text-[#0D9488]" />
                          {w.label}
                        </div>
                        <div className="mt-0.5 text-xs font-semibold tabular-nums text-[#0F172A]">
                          {w.val}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Handoff CTA */}
                <button
                  type="button"
                  onClick={handleOpenSimulator}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0D9488] px-4 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#0F766E]"
                >
                  Open in What-If Simulator
                  <ArrowRight className="h-4 w-4" />
                </button>
              </>
            ) : null}
          </div>
        </aside>
      </div>

      {/* Row 2: Spacious 5-Day Forecast & 12-Month Seasonal Trends */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <SectionCard
          title="Next 5-Day Forecast (Tomorrow → +5d)"
          subtitle={
            selectedLoc
              ? `Today 24h forecast-assisted daily seed: ${Math.round(
                  selectedLoc.today_daily_estimate_aqi
                )} AQI · Prior lags from completed daily averages (< ${
                  selectedLoc.today_estimate_date
                })`
              : "Daily recursive XGBoost forecast (Asia/Kolkata)"
          }
          headerRight={
            <span className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-[11px] font-medium text-[#64748B]">
              Recursive XGBoost · IST
            </span>
          }
        >
          {loadingLoc ? (
            <ChartSkeleton />
          ) : selectedLoc ? (
            <div className="space-y-4">
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={forecastChartData}
                    margin={{ top: 10, right: 14, left: 6, bottom: 4 }}
                  >
                    <defs>
                      <linearGradient id="aqiForecastTeal" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#0D9488" stopOpacity={0.22} />
                        <stop offset="95%" stopColor="#0D9488" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" />
                    <XAxis
                      dataKey="date"
                      tick={{ fill: "#64748B", fontSize: 11 }}
                      axisLine={{ stroke: "#E2E8F0" }}
                    />
                    <YAxis
                      domain={forecastDomain}
                      tick={{ fill: "#64748B", fontSize: 11 }}
                      axisLine={{ stroke: "#E2E8F0" }}
                      width={44}
                      label={{
                        value: "AQI",
                        angle: -90,
                        position: "insideLeft",
                        fill: "#64748B",
                        fontSize: 11,
                      }}
                    />
                    {visibleRefLines.map((rl) => (
                      <ReferenceLine
                        key={rl.value}
                        y={rl.value}
                        stroke={rl.color}
                        strokeDasharray="4 4"
                      />
                    ))}
                    <RechartsTooltip
                      contentStyle={{
                        backgroundColor: "#FFFFFF",
                        borderColor: "#E2E8F0",
                        borderRadius: "10px",
                        color: "#0F172A",
                        fontSize: "12px",
                      }}
                      formatter={(val, _name, item) => [
                        `${val} (${(item?.payload as { cpcb_category?: string })?.cpcb_category || ""})`,
                        "Predicted AQI",
                      ]}
                      labelFormatter={(label, items) =>
                        String(
                          (items?.[0]?.payload as { fullDate?: string })?.fullDate ||
                            label
                        )
                      }
                    />
                    <Area
                      type="monotone"
                      dataKey="predicted_aqi"
                      name="Forecast AQI"
                      stroke="#0D9488"
                      strokeWidth={2.25}
                      dot={{
                        r: 4,
                        fill: "#0D9488",
                        stroke: "#FFFFFF",
                        strokeWidth: 1.5,
                      }}
                      fill="url(#aqiForecastTeal)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              <div className="grid grid-cols-5 gap-2">
                {forecastChartData.map((d) => {
                  const meta = getCpcbMeta(d.predicted_aqi);
                  return (
                    <div
                      key={d.fullDate}
                      className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-2 text-center"
                    >
                      <div className="text-[11px] font-medium text-[#64748B]">
                        {d.date}
                      </div>
                      <div
                        className="mt-0.5 text-sm font-bold tabular-nums"
                        style={{ color: meta.textColor }}
                      >
                        {Math.round(d.predicted_aqi)}
                      </div>
                      <div className="mt-0.5 truncate text-[10px] font-medium text-[#64748B]">
                        {d.cpcb_category}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}
        </SectionCard>

        <SectionCard
          title="12-Month Seasonal Pattern & Coverage Limitations"
          subtitle={
            selectedLoc
              ? selectedLoc.is_historical_training_hub
                ? `Historical Hub Profile (${selectedLoc.nearest_cpcb_city}, 2015–Jul 2020)`
                : "IDW Regional Seasonal Estimate (3 Nearest Historical Training Hubs)"
              : "Historical baseline profile"
          }
          headerRight={
            <span className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-[11px] font-medium text-[#64748B]">
              2015–Jul 2020 Baseline
            </span>
          }
        >
          {loadingLoc ? (
            <ChartSkeleton />
          ) : selectedLoc ? (
            <div className="space-y-4">
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={seasonalChartData}
                    margin={{ top: 10, right: 14, left: 6, bottom: 4 }}
                  >
                    <defs>
                      <linearGradient id="seasonalSlate" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#0284C7" stopOpacity={0.18} />
                        <stop offset="95%" stopColor="#0284C7" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" />
                    <XAxis
                      dataKey="name"
                      tick={{ fill: "#64748B", fontSize: 11 }}
                      axisLine={{ stroke: "#E2E8F0" }}
                    />
                    <YAxis
                      domain={[0, "dataMax + 30"]}
                      tick={{ fill: "#64748B", fontSize: 11 }}
                      axisLine={{ stroke: "#E2E8F0" }}
                      width={44}
                      label={{
                        value: "Avg AQI",
                        angle: -90,
                        position: "insideLeft",
                        fill: "#64748B",
                        fontSize: 11,
                      }}
                    />
                    <RechartsTooltip
                      contentStyle={{
                        backgroundColor: "#FFFFFF",
                        borderColor: "#E2E8F0",
                        borderRadius: "10px",
                        color: "#0F172A",
                        fontSize: "12px",
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="avg_aqi"
                      name="Monthly Avg AQI"
                      stroke="#0284C7"
                      strokeWidth={2}
                      fill="url(#seasonalSlate)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs leading-relaxed text-[#64748B]">
                <strong className="text-[#0F172A]">Provenance &amp; Limitations:</strong>{" "}
                {selectedLoc.provenance_note}{" "}
                {!selectedLoc.is_historical_training_hub &&
                  "Absence from the 2015–Jul 2020 training dataset does not prove absence of physical monitoring stations; coarse ~40 km CAMS atmospheric grids may smooth local roadside peaks."}
              </div>
            </div>
          ) : null}
        </SectionCard>
      </div>
    </div>
  );
};
