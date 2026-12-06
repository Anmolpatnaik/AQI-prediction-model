import React from "react";

interface SectionCardProps {
  title?: string;
  subtitle?: string;
  headerRight?: React.ReactNode;
  children: React.ReactNode;
  variant?: "light" | "dark";
  className?: string;
  bodyClassName?: string;
}

export const SectionCard: React.FC<SectionCardProps> = ({
  title,
  subtitle,
  headerRight,
  children,
  variant = "dark",
  className = "",
  bodyClassName = "p-5",
}) => {
  const isDark = variant === "dark";

  return (
    <section
      className={`rounded-2xl border ${
        isDark
          ? "border-[#2A2F3A] bg-[#1B1E25] text-[#F4F4F5]"
          : "border-[#E2E8F0] bg-white text-[#0F172A] shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
      } ${className}`}
    >
      {(title || subtitle || headerRight) && (
        <div
          className={`flex flex-wrap items-start justify-between gap-2 border-b px-5 py-4 ${
            isDark ? "border-[#2A2F3A]" : "border-[#E2E8F0]"
          }`}
        >
          <div className="min-w-0">
            {title && (
              <h2
                className={`font-display text-[15px] font-semibold tracking-tight sm:text-base ${
                  isDark ? "text-[#F4F4F5]" : "text-[#0F172A]"
                }`}
              >
                {title}
              </h2>
            )}
            {subtitle && (
              <p
                className={`mt-0.5 text-xs leading-relaxed ${
                  isDark ? "text-[#9CA3AF]" : "text-[#64748B]"
                }`}
              >
                {subtitle}
              </p>
            )}
          </div>
          {headerRight && <div className="shrink-0">{headerRight}</div>}
        </div>
      )}
      <div className={bodyClassName}>{children}</div>
    </section>
  );
};
