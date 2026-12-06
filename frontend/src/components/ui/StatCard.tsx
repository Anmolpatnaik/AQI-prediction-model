import React from "react";

interface StatCardProps {
  label: string;
  value: React.ReactNode;
  subtext?: string;
  tone?: "default" | "accent" | "warning";
  className?: string;
}

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  subtext,
  tone = "default",
  className = "",
}) => {
  const toneStyles =
    tone === "accent"
      ? "border-[#99F6E4] bg-[#F0FDFA]"
      : tone === "warning"
        ? "border-amber-200 bg-amber-50/70"
        : "border-[#E2E8F0] bg-white";

  const labelColor =
    tone === "accent"
      ? "text-[#0F766E]"
      : tone === "warning"
        ? "text-amber-800"
        : "text-[#64748B]";

  return (
    <div
      className={`rounded-2xl border p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ${toneStyles} ${className}`}
    >
      <div className={`text-xs font-medium ${labelColor}`}>{label}</div>
      <div className="mt-1.5 text-2xl font-bold tabular-nums tracking-tight text-[#0F172A]">
        {value}
      </div>
      {subtext && (
        <div className="mt-1 text-[11px] leading-snug text-[#64748B]">
          {subtext}
        </div>
      )}
    </div>
  );
};
