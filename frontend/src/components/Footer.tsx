import React from "react";

const CPCB_BANDS = [
  { label: "0–50 Good", color: "#22C55E" },
  { label: "51–100 Satisfactory", color: "#84CC16" },
  { label: "101–200 Moderate", color: "#EAB308" },
  { label: "201–300 Poor", color: "#F97316" },
  { label: "301–400 Very Poor", color: "#EF4444" },
  { label: "401+ Severe", color: "#991B1B" },
];

export const Footer: React.FC = () => {
  return (
    <footer className="border-t border-slate-200 bg-white px-4 py-4 text-xs text-slate-600 sm:px-6">
      <div className="mx-auto flex max-w-[1600px] flex-col items-start justify-between gap-3 lg:flex-row lg:items-center">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          <span className="font-semibold text-slate-800">CPCB AQI Scale:</span>
          {CPCB_BANDS.map((band) => (
            <span key={band.label} className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: band.color }}
              />
              <span>{band.label}</span>
            </span>
          ))}
        </div>
        <div className="text-slate-500">
          Atmospheric &amp; weather data powered by{" "}
          <a
            href="https://open-meteo.com/"
            target="_blank"
            rel="noreferrer"
            className="font-medium text-emerald-700 underline decoration-emerald-500/40 hover:text-emerald-600"
          >
            Open-Meteo
          </a>{" "}
          &amp;{" "}
          <a
            href="https://atmosphere.copernicus.eu/"
            target="_blank"
            rel="noreferrer"
            className="font-medium text-emerald-700 underline decoration-emerald-500/40 hover:text-emerald-600"
          >
            Copernicus CAMS
          </a>{" "}
          (CC BY 4.0) · Historical baseline: CPCB India.
        </div>
      </div>
    </footer>
  );
};
