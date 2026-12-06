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
    subtitle: "Live CAMS + 5-Day Forecast",
    icon: Globe2,
  },
  {
    id: "simulator",
    label: "What-If Simulator",
    subtitle: "Policy Levers & Live SHAP",
    icon: SlidersHorizontal,
  },
  {
    id: "lab",
    label: "ML & Data Hygiene Lab",
    subtitle: "4-Model Arena & CSV Batch",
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
    <header className="sticky top-0 z-[1200] border-b border-slate-200 bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-600">
            <Activity className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-bold tracking-tight text-slate-900 sm:text-lg">
                AirPulse India
              </h1>
              <span className="rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-700">
                CPCB Intelligence
              </span>
            </div>
            <p className="text-xs text-slate-500">
              All-India City, District &amp; Rural Air Quality Command Center
            </p>
          </div>
        </div>

        <nav className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                className={`flex items-center gap-2 rounded-lg px-3 py-2 text-left transition-all ${
                  active
                    ? "bg-white text-emerald-700 shadow-sm ring-1 ring-slate-200"
                    : "text-slate-600 hover:bg-white/60 hover:text-slate-900"
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    active ? "text-emerald-600" : "text-slate-500"
                  }`}
                />
                <div>
                  <div className="text-xs font-semibold leading-tight sm:text-sm">
                    {tab.label}
                  </div>
                  <div className="hidden text-[10px] text-slate-500 xl:block">
                    {tab.subtitle}
                  </div>
                </div>
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs">
          <span
            className={`h-2 w-2 rounded-full ${
              health?.models_loaded
                ? "bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.5)]"
                : healthError
                  ? "bg-red-500"
                  : "animate-pulse bg-amber-500"
            }`}
          />
          <span className="font-medium text-slate-700">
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
