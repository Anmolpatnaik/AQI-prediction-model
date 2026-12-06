import React from "react";

interface StatCardProps {
  label: string;
  value: React.ReactNode;
  subtext?: string;
  tone?: "default" | "accent" | "warning";
  variant?: "light" | "dark";
  className?: string;
}

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  subtext,
  tone = "default",
  variant = "dark",
  className = "",
}) => {
  const isDark = variant === "dark";

  const toneStyles = isDark
    ? "border-[#2A2F3A] bg-[#1B1E25]"
    : tone === "accent"
      ? "border-[#99F6E4] bg-[#F0FDFA]"
      : tone === "warning"
        ? "border-amber-200 bg-amber-50/70"
        : "border-[#E2E8F0] bg-white";

  const labelColor = isDark
    ? tone === "accent"
      ? "text-[#14B8A6]"
      : tone === "warning"
        ? "text-amber-300"
        : "text-[#9CA3AF]"
    : tone === "accent"
      ? "text-[#0F766E]"
      : tone === "warning"
        ? "text-amber-800"
        : "text-[#64748B]";

  return (
    <div
      className={`rounded-2xl border p-4 ${
        isDark ? "" : "shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
      } ${toneStyles} ${className}`}
    >
      <div className={`text-xs font-medium sm:text-sm ${labelColor}`}>{label}</div>
      <div
        className={`ap-stat-lg mt-1.5 tracking-tight ${
          isDark ? "text-[#F4F4F5]" : "text-[#0F172A]"
        }`}
      >
        {value}
      </div>
      {subtext && (
        <div
          className={`mt-1 text-xs leading-snug ${
            isDark ? "text-[#9CA3AF]" : "text-[#64748B]"
          }`}
        >
          {subtext}
        </div>
      )}
    </div>
  );
};
