import React from "react";
import { CpcbLegend } from "./CpcbLegend";

interface FooterProps {
  theme?: "light" | "dark";
}

export const Footer: React.FC<FooterProps> = ({ theme = "dark" }) => {
  const isDark = theme === "dark";
  const linkClass = isDark
    ? "font-medium text-[#D4D4D8] underline decoration-[#52525B] hover:text-[#14B8A6]"
    : "font-medium text-[#0D9488] underline decoration-[#0D9488]/40 hover:text-[#0F766E]";

  return (
    <footer
      className={`border-t px-4 py-4 text-xs sm:px-6 ${
        isDark
          ? "border-[#2A2F3A] bg-[#111318] text-[#9CA3AF]"
          : "border-[#E2E8F0] bg-white text-[#64748B]"
      }`}
    >
      <div className="mx-auto flex max-w-[1440px] flex-col items-start justify-between gap-3 lg:flex-row lg:items-center">
        <CpcbLegend theme={theme} />
        <div>
          Atmospheric &amp; weather feeds powered by{" "}
          <a
            href="https://open-meteo.com/"
            target="_blank"
            rel="noreferrer"
            className={linkClass}
          >
            Open-Meteo
          </a>{" "}
          &amp;{" "}
          <a
            href="https://atmosphere.copernicus.eu/"
            target="_blank"
            rel="noreferrer"
            className={linkClass}
          >
            Copernicus CAMS
          </a>{" "}
          (CC BY 4.0) · Maps &copy;{" "}
          <a
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noreferrer"
            className={linkClass}
          >
            OpenStreetMap contributors
          </a>{" "}
          · Historical baseline: CPCB India (2015–Jul 2020).
        </div>
      </div>
    </footer>
  );
};
