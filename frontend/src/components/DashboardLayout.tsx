import React, { useCallback, useEffect, useRef, useState } from "react";
import { Activity, LocateFixed, RotateCcw, Search } from "lucide-react";
import {
  apiClient,
  type HealthResponse,
  type LocationSearchItem,
} from "../api/client";
import { BHUBANESWAR } from "./overview/IndiaMapSection";
import { useLocationContext } from "../context/LocationContext";
import { Footer } from "./Footer";

export type WorkspaceTab = "overview" | "simulator" | "lab";

interface DashboardLayoutProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  health: HealthResponse | null;
  healthError: boolean;
  children: React.ReactNode;
}

const WORKSPACE_TABS: Array<{ id: WorkspaceTab; label: string }> = [
  { id: "overview", label: "India Overview" },
  { id: "simulator", label: "What-If Simulator" },
  { id: "lab", label: "ML Intelligence Lab" },
];

export const DashboardLayout: React.FC<DashboardLayoutProps> = ({
  activeTab,
  onSelectTab,
  health,
  healthError,
  children,
}) => {
  const { loadLocation, resetToBhubaneswar } = useLocationContext();

  const [query, setQuery] = useState<string>("");
  const [searchResults, setSearchResults] = useState<LocationSearchItem[]>([]);
  const [searching, setSearching] = useState<boolean>(false);
  const [dropdownOpen, setDropdownOpen] = useState<boolean>(false);
  const [highlightedIdx, setHighlightedIdx] = useState<number>(-1);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);
  const listRefs = useRef<Array<HTMLButtonElement | null>>([]);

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
        const results = await apiClient.searchLocations(
          trimmed,
          controller.signal
        );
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

  const handleSelectLocation = useCallback(
    (item: LocationSearchItem) => {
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
    },
    [loadLocation]
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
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
        handleSelectLocation(chosen);
      }
    }
  };

  const handleUseMyLocation = useCallback(() => {
    if (!navigator.geolocation) {
      return;
    }
    navigator.geolocation.getCurrentPosition((pos) => {
      loadLocation({
        lat: pos.coords.latitude,
        lon: pos.coords.longitude,
        name: "My Current Location",
        minZoom: 8,
        isCustomPin: true,
      });
    });
  }, [loadLocation]);

  const handleReset = useCallback(() => {
    setQuery("");
    setSearchResults([]);
    setDropdownOpen(false);
    setHighlightedIdx(-1);
    resetToBhubaneswar();
  }, [resetToBhubaneswar]);

  return (
    <div className="flex min-h-screen flex-col bg-[#111318] text-[#F4F4F5]">
      {/* Permanent Global Header — Remains identical and mounted across all 3 workspaces */}
      <header className="sticky top-0 z-[1200] border-b border-[#2A2F3A] bg-[#111318]">
        <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-3 px-4 py-3 sm:px-6 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex min-w-0 flex-wrap items-center gap-2.5 sm:gap-3">
            <div className="flex shrink-0 items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#2A2F3A] bg-[#1B1E25] text-[#14B8A6]">
                <Activity className="h-4.5 w-4.5" />
              </div>
              <div>
                <div className="font-display text-sm font-bold tracking-tight text-[#F4F4F5] sm:text-base">
                  AirPulse India
                </div>
                <div className="text-[11px] font-medium leading-tight text-[#9CA3AF]">
                  Atmospheric Intelligence
                </div>
              </div>
            </div>

            <div
              ref={searchBoxRef}
              className="relative min-w-0 w-full flex-1 sm:w-72 xl:w-72 xl:flex-none 2xl:w-80"
            >
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]" />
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
                onKeyDown={handleKeyDown}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search Indian city or PIN..."
                className={`w-full rounded-xl border border-[#2A2F3A] bg-[#14171D] py-2 pl-9 text-sm text-[#F4F4F5] placeholder-[#9CA3AF] transition-colors focus:border-[#14B8A6] focus:outline-none ${
                  searching ? "pr-24" : "pr-3.5"
                }`}
              />
              {searching && (
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-medium text-[#14B8A6]">
                  Searching...
                </span>
              )}
              {dropdownOpen && searchResults.length > 0 && (
                <div
                  id="india-location-listbox"
                  role="listbox"
                  className="absolute left-0 right-0 top-full z-[1250] mt-1.5 max-h-72 overflow-y-auto rounded-xl border border-[#2A2F3A] bg-[#1B1E25] text-[#F4F4F5] shadow-2xl"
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
                        onClick={() => handleSelectLocation(item)}
                        className={`flex w-full items-center justify-between gap-3 border-b border-[#2A2F3A] px-4 py-2.5 text-left text-sm transition-colors last:border-none ${
                          isActive ? "bg-[#242832]" : "hover:bg-[#14171D]"
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="font-semibold leading-snug text-[#F4F4F5] [overflow-wrap:break-word]">
                            {item.name}
                          </div>
                          <div className="text-xs leading-snug text-[#9CA3AF] [overflow-wrap:break-word]">
                            {fullSubtitle || "India"}
                          </div>
                        </div>
                        <span className="shrink-0 font-mono text-[11px] tabular-nums text-[#9CA3AF]">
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
                  <div className="absolute left-0 right-0 top-full z-[1250] mt-1.5 rounded-xl border border-[#2A2F3A] bg-[#1B1E25] px-4 py-3 text-xs text-[#9CA3AF] shadow-2xl">
                    No matching Indian city, district, or PIN code found for &ldquo;
                    {query.trim()}&rdquo;.
                  </div>
                )}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleUseMyLocation}
                title="Use browser geolocation"
                className="inline-flex items-center gap-1 rounded-xl border border-[#2A2F3A] bg-[#1B1E25] px-2.5 py-2 text-xs font-semibold text-[#F4F4F5] transition-colors hover:border-[#3F4654] hover:bg-[#242832]"
              >
                <LocateFixed className="h-3.5 w-3.5 text-[#14B8A6]" />
                <span className="hidden sm:inline">Locate</span>
              </button>
              <button
                type="button"
                onClick={handleReset}
                title={`Reset to ${BHUBANESWAR.name} default`}
                className="inline-flex items-center gap-1 rounded-xl border border-[#2A2F3A] bg-[#1B1E25] px-2.5 py-2 text-xs font-semibold text-[#F4F4F5] transition-colors hover:border-[#3F4654] hover:bg-[#242832]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Reset</span>
              </button>
            </div>
          </div>

          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2.5">
            <nav
              aria-label="Primary workspaces"
              className="flex min-w-0 flex-wrap items-center gap-1 rounded-xl border border-[#2A2F3A] bg-[#14171D] p-1"
            >
              {WORKSPACE_TABS.map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => onSelectTab(tab.id)}
                    className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors sm:text-sm ${
                      active
                        ? "border border-[#3F4654] bg-[#242832] text-[#F4F4F5]"
                        : "border border-transparent text-[#9CA3AF] hover:bg-[#1B1E25] hover:text-[#F4F4F5]"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </nav>

            <div className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#2A2F3A] bg-[#1B1E25] px-3 py-1.5 text-xs font-medium text-[#F4F4F5]">
              <span
                className={`h-2 w-2 rounded-full ${
                  health?.models_loaded
                    ? "bg-[#22C55E]"
                    : healthError
                      ? "bg-[#EF4444]"
                      : "animate-pulse bg-[#EAB308]"
                }`}
              />
              <span className="tabular-nums">
                {health?.models_loaded
                  ? `${health.hub_count} Hubs Ready`
                  : healthError
                    ? "API Offline"
                    : "Connecting"}
              </span>
            </div>
          </div>
        </div>
      </header>

      <main className="w-full flex-1 overflow-x-clip">{children}</main>

      <Footer theme="dark" />
    </div>
  );
};
