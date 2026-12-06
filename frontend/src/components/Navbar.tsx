import React from "react";
import { Activity, FlaskConical, Globe2, SlidersHorizontal } from "lucide-react";
import type { HealthResponse } from "../api/client";

export type WorkspaceTab = "overview" | "simulator" | "lab";

interface NavbarProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  health: HealthResponse | null;
  healthError: boolean;
}

const TABS: Array<{
  id: WorkspaceTab;
  label: string;
  subtitle: string;
  icon: React.FC<{ className?: string }>;
}> = [
  {
    id: "overview",
    label: "India Overview",
    subtitle: "CAMS Grid & 5-Day Forecast",
    icon: Globe2,
  },
  {
    id: "simulator",
    label: "What-If Simulator",
    subtitle: "Sensitivity & SHAP Drivers",
    icon: SlidersHorizontal,
  },
  {
    id: "lab",
    label: "ML Intelligence Lab",
    subtitle: "Hygiene, Arena & CSV Batch",
    icon: FlaskConical,
  },
];

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  onSelectTab,
  health,
  healthError,
}) => {
  return (
    <header className="sticky top-0 z-[1200] border-b border-[#E2E8F0] bg-white">
      <div className="mx-auto flex max-w-[1440px] flex-col gap-3 px-4 py-3 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#99F6E4] bg-[#F0FDFA] text-[#0D9488]">
              <Activity className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base font-bold tracking-tight text-[#0F172A] sm:text-lg">
                  AirPulse India
                </h1>
                <span className="rounded-md border border-[#99F6E4] bg-[#F0FDFA] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#0F766E]">
                  Environmental Intelligence
                </span>
              </div>
              <p className="text-xs text-[#64748B]">
                All-India Atmospheric Estimates, Sensitivity Simulator &amp; ML Diagnostics
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs lg:hidden">
            <span
              className={`h-2 w-2 rounded-full ${
                health?.models_loaded
                  ? "bg-[#22C55E]"
                  : healthError
                    ? "bg-[#EF4444]"
                    : "animate-pulse bg-[#EAB308]"
              }`}
            />
            <span className="font-medium text-[#0F172A]">
              {health?.models_loaded ? "Online" : healthError ? "Offline" : "..."}
            </span>
          </div>
        </div>

        <nav
          aria-label="Primary workspaces"
          className="grid grid-cols-3 gap-1 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-1 lg:flex lg:items-center"
        >
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                className={`flex items-center justify-center gap-2 rounded-lg px-2.5 py-2 text-left transition-colors sm:px-3.5 lg:justify-start ${
                  active
                    ? "bg-white text-[#0D9488] shadow-[0_1px_2px_rgba(15,23,42,0.06)] ring-1 ring-[#E2E8F0]"
                    : "text-[#64748B] hover:bg-white/70 hover:text-[#0F172A]"
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    active ? "text-[#0D9488]" : "text-[#64748B]"
                  }`}
                />
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold leading-tight sm:text-sm">
                    {tab.label}
                  </div>
                  <div className="hidden text-[10px] text-[#64748B] xl:block">
                    {tab.subtitle}
                  </div>
                </div>
              </button>
            );
          })}
        </nav>

        <div className="hidden items-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs lg:flex">
          <span
            className={`h-2 w-2 rounded-full ${
              health?.models_loaded
                ? "bg-[#22C55E]"
                : healthError
                  ? "bg-[#EF4444]"
                  : "animate-pulse bg-[#EAB308]"
            }`}
          />
          <span className="font-medium tabular-nums text-[#0F172A]">
            {health?.models_loaded
              ? `API Ready · ${health.hub_count} Hubs`
              : healthError
                ? "API Offline"
                : "Connecting..."}
          </span>
        </div>
      </div>
    </header>
  );
};
