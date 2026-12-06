import React, { useEffect, useState } from "react";
import { apiClient, type HealthResponse, type SimulatePayload } from "./api/client";
import { Footer } from "./components/Footer";
import { Navbar, type WorkspaceTab } from "./components/Navbar";
import { IndiaOverview } from "./pages/IndiaOverview";
import { MlHygieneLab } from "./pages/MlHygieneLab";
import { WhatIfSimulator } from "./pages/WhatIfSimulator";

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("overview");
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthError, setHealthError] = useState<boolean>(false);
  const [handoffPayload, setHandoffPayload] = useState<{
    label: string;
    payload: SimulatePayload;
  } | null>(null);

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

  const handleOpenInSimulator = (label: string, payload: SimulatePayload) => {
    setHandoffPayload({ label, payload });
    setActiveTab("simulator");
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F8FAFC] text-[#0F172A]">
      <Navbar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        health={health}
        healthError={healthError}
      />

      <main className="mx-auto w-full max-w-[1440px] flex-1 overflow-x-hidden px-4 py-5 sm:px-6">
        {activeTab === "overview" && (
          <IndiaOverview onOpenInSimulator={handleOpenInSimulator} />
        )}
        {activeTab === "simulator" && (
          <WhatIfSimulator handoffPayload={handoffPayload} />
        )}
        {activeTab === "lab" && <MlHygieneLab />}
      </main>

      <Footer />
    </div>
  );
};

export default App;
