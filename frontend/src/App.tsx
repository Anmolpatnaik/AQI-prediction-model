import React, { Suspense, lazy, useCallback, useEffect, useState } from "react";
import { apiClient, type HealthResponse } from "./api/client";
import { DashboardLayout, type WorkspaceTab } from "./components/DashboardLayout";
import { LocationProvider } from "./context/LocationContext";
import { IndiaOverview } from "./pages/IndiaOverview";

const WhatIfSimulator = lazy(() => import("./pages/WhatIfSimulator"));
const MlHygieneLab = lazy(() => import("./pages/MlHygieneLab"));

const WorkspaceFallback: React.FC = () => (
  <div className="mx-auto w-full max-w-[1440px] animate-pulse space-y-5 px-4 py-6 sm:px-6">
    <div className="h-14 rounded-2xl border border-[#2A2F3A] bg-[#1B1E25]" />
    <div className="h-72 rounded-2xl border border-[#2A2F3A] bg-[#1B1E25]" />
  </div>
);

const AppShell: React.FC = () => {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("overview");
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthError, setHealthError] = useState<boolean>(false);

  useEffect(() => {
    apiClient
      .getHealth()
      .then((data) => {
        setHealth(data);
        setHealthError(false);
      })
      .catch(() => {
        setHealthError(true);
      });
  }, []);

  const handleOpenInSimulator = useCallback(() => {
    setActiveTab("simulator");
  }, []);

  return (
    <DashboardLayout
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      health={health}
      healthError={healthError}
    >
      {activeTab === "overview" && (
        <IndiaOverview onOpenInSimulator={handleOpenInSimulator} />
      )}

      {activeTab !== "overview" && (
        <div className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6">
          <Suspense fallback={<WorkspaceFallback />}>
            {activeTab === "simulator" && <WhatIfSimulator />}
            {activeTab === "lab" && <MlHygieneLab />}
          </Suspense>
        </div>
      )}
    </DashboardLayout>
  );
};

export const App: React.FC = () => (
  <LocationProvider>
    <AppShell />
  </LocationProvider>
);

export default App;
