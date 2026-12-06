import React from "react";
import {
  ArrowRight,
  CloudRain,
  Droplets,
  Gauge,
  Thermometer,
  Wind,
} from "lucide-react";
import type { LocationOverviewResponse } from "../../api/client";
import { getCpcbMeta } from "../AqiBadge";

const SummarySkeleton: React.FC = () => (
  <div
    className="animate-pulse space-y-4"
    aria-busy="true"
    aria-label="Loading location metrics"
  >
    <div className="h-16 rounded-xl border border-[#2A2F3A] bg-[#14171D]" />
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
      {Array.from({ length: 6 }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-xl border border-[#2A2F3A] bg-[#14171D] p-3"
        >
          <div className="h-2.5 w-12 rounded bg-[#2A2F3A]" />
          <div className="mt-2 h-5 w-16 rounded bg-[#2A2F3A]" />
        </div>
      ))}
    </div>
    <div className="h-12 rounded-xl border border-[#2A2F3A] bg-[#14171D]" />
    <div className="h-11 rounded-xl bg-[#2A2F3A]" />
  </div>
);

interface PollutantBreakdownPanelProps {
  locationName: string;
  selectedLoc: LocationOverviewResponse | null;
  loadingLoc: boolean;
  locError: string | null;
  onOpenSimulator: () => void;
}

export const PollutantBreakdownPanel: React.FC<PollutantBreakdownPanelProps> =
  React.memo(
    ({ locationName, selectedLoc, loadingLoc, locError, onOpenSimulator }) => {
      const currentMeta = selectedLoc
        ? getCpcbMeta(selectedLoc.current.aqi)
        : null;

      return (
        <aside className="flex flex-col justify-between rounded-2xl border border-[#2A2F3A] bg-[#1B1E25] p-5 text-[#F4F4F5] lg:col-span-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-[#2A2F3A] pb-3">
              <div className="min-w-0">
                <h2 className="font-display text-[15px] font-semibold leading-snug tracking-tight text-[#F4F4F5] [overflow-wrap:break-word]">
                  Atmospheric Breakdown · {locationName}
                </h2>
                <p className="mt-0.5 text-xs text-[#9CA3AF]">
                  Modeled surface pollutants, health guidance &amp; meteorology
                </p>
              </div>
              {loadingLoc && (
                <span className="shrink-0 rounded-full border border-[#2A2F3A] bg-[#14171D] px-2.5 py-0.5 text-[11px] font-medium text-[#14B8A6]">
                  Fetching...
                </span>
              )}
            </div>

            {loadingLoc ? (
              <SummarySkeleton />
            ) : locError ? (
              <div className="rounded-xl border border-red-500/35 bg-red-950/40 p-4 text-xs text-red-200">
                Atmospheric pollutant breakdown is unavailable until the location
                estimate succeeds.
              </div>
            ) : selectedLoc && currentMeta ? (
              <>
                <div
                  className="rounded-xl border-l-2 bg-[#14171D] p-4 text-sm leading-relaxed text-[#D4D4D8]"
                  style={{ borderLeftColor: currentMeta.color }}
                >
                  <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F4F4F5]">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: currentMeta.color }}
                      />
                      CPCB Health Advisory · {selectedLoc.current.cpcb_category}
                    </span>
                    <span className="whitespace-nowrap text-[11px] font-medium tabular-nums text-[#9CA3AF]">
                      24h Daily Seed:{" "}
                      {Math.round(selectedLoc.today_daily_estimate_aqi)}
                    </span>
                  </div>
                  <p className="text-[#D4D4D8]">{selectedLoc.current.advisory}</p>
                </div>

                <div>
                  <div className="mb-2.5 text-sm font-semibold text-[#F4F4F5]">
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
                        className="rounded-xl border border-[#2A2F3A] bg-[#14171D] p-3"
                      >
                        <div className="flex items-center justify-between text-[11px] font-medium text-[#9CA3AF]">
                          <span>{item.label}</span>
                          <span className="text-[10px]">{item.unit}</span>
                        </div>
                        <div className="ap-stat-lg mt-1 whitespace-nowrap text-[#F4F4F5]">
                          {item.val}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-5">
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
                        className="rounded-xl border border-[#2A2F3A] bg-[#14171D] px-2.5 py-2 text-center"
                      >
                        <div className="inline-flex items-center gap-1 text-[10px] text-[#9CA3AF]">
                          <WIcon className="h-3 w-3 text-[#14B8A6]" />
                          {w.label}
                        </div>
                        <div className="mt-0.5 whitespace-nowrap text-xs font-semibold tabular-nums text-[#F4F4F5]">
                          {w.val}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={onOpenSimulator}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0D9488] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#0F766E]"
                >
                  Open in What-If Simulator
                  <ArrowRight className="h-4 w-4" />
                </button>
              </>
            ) : null}
          </div>
        </aside>
      );
    }
  );

PollutantBreakdownPanel.displayName = "PollutantBreakdownPanel";
