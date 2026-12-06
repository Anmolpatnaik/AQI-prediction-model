import React, { useEffect, useRef } from "react";
import { Compass } from "lucide-react";
import {
  CircleMarker,
  MapContainer,
  TileLayer,
  Tooltip as LeafletTooltip,
  useMap,
  useMapEvents,
} from "react-leaflet";
import type { HubSummary } from "../../api/client";
import { getCpcbMeta } from "../AqiBadge";
import { CpcbLegend } from "../CpcbLegend";

export const BHUBANESWAR = {
  lat: 20.2961,
  lon: 85.8245,
  name: "Bhubaneswar",
  district: "Khordha",
  state: "Odisha",
};

export interface MapViewportTarget {
  lat: number;
  lon: number;
  zoom?: number;
  minZoom?: number;
  seq: number;
}

const MapController: React.FC<{
  target: MapViewportTarget;
  onMapClick: (lat: number, lon: number) => void;
}> = ({ target, onMapClick }) => {
  const map = useMap();
  const lastSeqRef = useRef<number>(target.seq);

  useEffect(() => {
    if (target.seq === 0 || target.seq === lastSeqRef.current) return;
    lastSeqRef.current = target.seq;

    const currentCenter = map.getCenter();
    const currentZoom = map.getZoom();
    const desiredZoom =
      typeof target.zoom === "number"
        ? target.zoom
        : Math.max(currentZoom, target.minZoom ?? 6);

    const latDiff = Math.abs(currentCenter.lat - target.lat);
    const lonDiff = Math.abs(currentCenter.lng - target.lon);
    if (latDiff < 0.01 && lonDiff < 0.01 && currentZoom === desiredZoom) {
      return;
    }

    map.stop();
    map.setView([target.lat, target.lon], desiredZoom, {
      animate: true,
      duration: 0.45,
    });
  }, [target, map]);

  useMapEvents({
    click(e) {
      onMapClick(e.latlng.lat, e.latlng.lng);
    },
  });

  return null;
};

interface IndiaMapSectionProps {
  hubs: HubSummary[];
  loadingHubs: boolean;
  viewportTarget: MapViewportTarget;
  selectedLat: number;
  selectedLon: number;
  selectedName: string;
  selectedAqi: number | null;
  customPin: { lat: number; lon: number } | null;
  onSelectHub: (hub: HubSummary) => void;
  onMapPinClick: (lat: number, lon: number) => void;
}

export const IndiaMapSection: React.FC<IndiaMapSectionProps> = React.memo(
  ({
    hubs,
    loadingHubs,
    viewportTarget,
    selectedLat,
    selectedLon,
    selectedName,
    selectedAqi,
    customPin,
    onSelectHub,
    onMapPinClick,
  }) => {
    return (
      <div className="flex flex-col overflow-hidden rounded-2xl border border-[#2A2F3A] bg-[#1B1E25] lg:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2A2F3A] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Compass className="h-4 w-4 text-[#14B8A6]" />
            <span className="font-display text-[15px] font-semibold text-[#F4F4F5] sm:text-base">
              All-India Atmospheric Monitoring Map
            </span>
          </div>
          <span className="text-xs text-[#9CA3AF]">
            {loadingHubs
              ? "Loading 27 CAMS locations..."
              : "26 Training Hubs + Bhubaneswar · Click anywhere to drop a pin"}
          </span>
        </div>

        <div className="relative z-0 h-[400px] w-full sm:h-[480px] lg:min-h-[480px] lg:flex-1">
          <MapContainer
            center={[viewportTarget.lat, viewportTarget.lon]}
            zoom={viewportTarget.zoom ?? viewportTarget.minZoom ?? 5}
            className="h-full w-full"
            scrollWheelZoom={true}
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
              maxZoom={19}
            />
            <MapController target={viewportTarget} onMapClick={onMapPinClick} />

            {hubs.map((hub) => {
              const isSelected =
                !customPin &&
                Math.abs(selectedLat - hub.lat) < 0.05 &&
                Math.abs(selectedLon - hub.lon) < 0.05;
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
                      onSelectHub(hub);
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
                  fillColor:
                    selectedAqi !== null
                      ? getCpcbMeta(selectedAqi).color
                      : "#0D9488",
                  fillOpacity: 0.92,
                  weight: 3,
                }}
              >
                <LeafletTooltip permanent direction="top" offset={[0, -8]}>
                  <span className="text-xs font-semibold">
                    {selectedName || "Selected Locality"}
                  </span>
                </LeafletTooltip>
              </CircleMarker>
            )}
          </MapContainer>
        </div>

        <div className="border-t border-[#2A2F3A] bg-[#14171D] px-4 py-2.5">
          <CpcbLegend compact theme="dark" />
        </div>
      </div>
    );
  }
);

IndiaMapSection.displayName = "IndiaMapSection";
