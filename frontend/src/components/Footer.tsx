import React from "react";
import { CpcbLegend } from "./CpcbLegend";

export const Footer: React.FC = () => {
  return (
    <footer className="border-t border-[#E2E8F0] bg-white px-4 py-4 text-xs text-[#64748B] sm:px-6">
      <div className="mx-auto flex max-w-[1440px] flex-col items-start justify-between gap-3 lg:flex-row lg:items-center">
        <CpcbLegend />
        <div className="text-[#64748B]">
          Atmospheric &amp; weather feeds powered by{" "}
          <a
            href="https://open-meteo.com/"
            target="_blank"
            rel="noreferrer"
            className="font-medium text-[#0D9488] underline decoration-[#0D9488]/40 hover:text-[#0F766E]"
          >
            Open-Meteo
          </a>{" "}
          &amp;{" "}
          <a
            href="https://atmosphere.copernicus.eu/"
            target="_blank"
            rel="noreferrer"
            className="font-medium text-[#0D9488] underline decoration-[#0D9488]/40 hover:text-[#0F766E]"
          >
            Copernicus CAMS
          </a>{" "}
          (CC BY 4.0) · Maps &copy;{" "}
          <a
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noreferrer"
            className="font-medium text-[#0D9488] underline decoration-[#0D9488]/40 hover:text-[#0F766E]"
          >
            OpenStreetMap contributors
          </a>{" "}
          · Historical baseline: CPCB India (2015–Jul 2020).
        </div>
      </div>
    </footer>
  );
};
