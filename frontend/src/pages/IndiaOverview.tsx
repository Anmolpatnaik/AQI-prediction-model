import React, { useCallback } from "react";
import type { HubSummary } from "../api/client";
import { EnvironmentalScene } from "../components/EnvironmentalScene";
import { IndiaMapSection } from "../components/overview/IndiaMapSection";
import { OverviewChartsSection } from "../components/overview/OverviewChartsSection";
import { OverviewHeroContent } from "../components/overview/OverviewHeroContent";
import { PollutantBreakdownPanel } from "../components/overview/PollutantBreakdownPanel";
import { useLocationContext } from "../context/LocationContext";

interface IndiaOverviewProps {
  onOpenInSimulator: () => void;
}

export const IndiaOverview: React.FC<IndiaOverviewProps> = ({
  onOpenInSimulator,
}) => {
  const {
    hubs,
    loadingHubs,
    selectedLoc,
    headerLocation,
    loadingLoc,
    locError,
    viewportTarget,
    customPin,
    lastRequestParams,
    loadLocation,
    resetToBhubaneswar,
    retryLoad,
  } = useLocationContext();

  const handleSelectHub = useCallback(
    (hub: HubSummary) => {
      loadLocation({
        lat: hub.lat,
        lon: hub.lon,
        name: hub.city,
        minZoom: 6,
        isCustomPin: false,
      });
    },
    [loadLocation]
  );

  const handleMapPinClick = useCallback(
    (lat: number, lon: number) => {
      loadLocation({
        lat,
        lon,
        minZoom: 6,
        isCustomPin: true,
      });
    },
    [loadLocation]
  );

  const heroAqiForTheme = selectedLoc ? selectedLoc.current.aqi : 110;

  return (
    <div className="w-full">
      <EnvironmentalScene
        aqi={heroAqiForTheme}
        category={selectedLoc?.current.cpcb_category}
        humidityPct={selectedLoc?.current.weather.humidity_pct ?? null}
        windSpeedKmh={selectedLoc?.current.weather.wind_speed_kmh ?? null}
        precipMm={selectedLoc?.current.weather.precip_mm ?? null}
        updatedAt={selectedLoc?.updated_at}
        variant="hero"
      >
        <OverviewHeroContent
          headerLocation={headerLocation}
          selectedLoc={selectedLoc}
          loadingLoc={loadingLoc}
          locError={locError}
          hasRetry={Boolean(lastRequestParams)}
          onRetry={retryLoad}
          onResetBhubaneswar={resetToBhubaneswar}
          onOpenSimulator={onOpenInSimulator}
        />
      </EnvironmentalScene>

      <div className="mx-auto w-full max-w-[1440px] space-y-6 px-4 py-7 sm:px-6">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <IndiaMapSection
            hubs={hubs}
            loadingHubs={loadingHubs}
            viewportTarget={viewportTarget}
            selectedLat={headerLocation.lat}
            selectedLon={headerLocation.lon}
            selectedName={headerLocation.name}
            selectedAqi={selectedLoc ? selectedLoc.current.aqi : null}
            customPin={customPin}
            onSelectHub={handleSelectHub}
            onMapPinClick={handleMapPinClick}
          />

          <PollutantBreakdownPanel
            locationName={headerLocation.name}
            selectedLoc={selectedLoc}
            loadingLoc={loadingLoc}
            locError={locError}
            onOpenSimulator={onOpenInSimulator}
          />
        </div>

        <OverviewChartsSection
          selectedLoc={selectedLoc}
          loadingLoc={loadingLoc}
        />
      </div>
    </div>
  );
};

export default IndiaOverview;
