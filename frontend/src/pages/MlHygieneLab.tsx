import React, { Suspense, lazy, useEffect, useState } from "react";
import { BarChart3, Database, FileSpreadsheet, Sparkles } from "lucide-react";
import {
  apiClient,
  type HygieneResponse,
  type ModelsResponse,
} from "../api/client";

const DataHygieneTab = lazy(() => import("../components/lab/DataHygieneTab"));
const ModelArenaTab = lazy(() => import("../components/lab/ModelArenaTab"));
const CsvBatchTab = lazy(() => import("../components/lab/CsvBatchTab"));

type LabSubTab = "hygiene" | "arena" | "batch";

const TabSkeleton: React.FC = () => (
  <div className="animate-pulse space-y-4">
    <div className="h-32 rounded-2xl border border-[#2A2F3A] bg-[#1B1E25]" />
    <div className="h-72 rounded-2xl border border-[#2A2F3A] bg-[#1B1E25]" />
  </div>
);

export const MlHygieneLab: React.FC = () => {
  const [subTab, setSubTab] = useState<LabSubTab>("hygiene");
  const [hygiene, setHygiene] = useState<HygieneResponse | null>(null);
  const [models, setModels] = useState<ModelsResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([apiClient.getHygiene(), apiClient.getModels()])
      .then(([hData, mData]) => {
        if (!active) return;
        setHygiene(hData);
        setModels(mData);
      })
      .catch((err) => {
        if (active) {
          setLoadError(
            err instanceof Error ? err.message : "Failed to load ML artifacts"
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="animate-pulse space-y-4">
        <div className="h-14 rounded-2xl border border-[#2A2F3A] bg-[#1B1E25]" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div
              key={idx}
              className="h-24 rounded-2xl border border-[#2A2F3A] bg-[#1B1E25]"
            />
          ))}
        </div>
        <div className="h-80 rounded-2xl border border-[#2A2F3A] bg-[#1B1E25]" />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="rounded-2xl border border-red-500/35 bg-red-950/40 p-6 text-sm text-red-200">
        {loadError}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#2A2F3A] bg-[#1B1E25] p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: "hygiene" as const, label: "Data Hygiene Lab", icon: Database },
            {
              id: "arena" as const,
              label: "Model Arena & Diagnostics",
              icon: BarChart3,
            },
            {
              id: "batch" as const,
              label: "CSV Batch Tester",
              icon: FileSpreadsheet,
            },
          ].map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-semibold transition-colors sm:text-sm ${
                  active
                    ? "border-[#52525B] bg-[#262A34] text-[#F4F4F5]"
                    : "border-[#2A2F3A] bg-[#14171D] text-[#9CA3AF] hover:border-[#3F4654] hover:text-[#F4F4F5]"
                }`}
              >
                <Icon
                  className={`h-4 w-4 ${active ? "text-[#14B8A6]" : "text-[#9CA3AF]"}`}
                />
                {t.label}
              </button>
            );
          })}
        </div>

        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#9CA3AF]">
          <Sparkles className="h-3.5 w-3.5 text-[#14B8A6]" />
          Chronological Evaluation · No Target Leakage
        </span>
      </div>

      <Suspense fallback={<TabSkeleton />}>
        {subTab === "hygiene" && hygiene && <DataHygieneTab hygiene={hygiene} />}
        {subTab === "arena" && models && <ModelArenaTab models={models} />}
        {subTab === "batch" && <CsvBatchTab />}
      </Suspense>
    </div>
  );
};

export default MlHygieneLab;
