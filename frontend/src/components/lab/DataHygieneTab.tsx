import React, { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { HygieneResponse } from "../../api/client";
import { SectionCard } from "../ui/SectionCard";
import { StatCard } from "../ui/StatCard";

interface DataHygieneTabProps {
  hygiene: HygieneResponse;
}

const DARK_TOOLTIP = {
  backgroundColor: "#111318",
  borderColor: "#2A2F3A",
  borderRadius: "10px",
  color: "#F4F4F5",
  fontSize: "12px",
};

export const DataHygieneTab: React.FC<DataHygieneTabProps> = React.memo(
  ({ hygiene }) => {
    const [hygieneMode, setHygieneMode] = useState<"raw" | "cleaned">("cleaned");

    const activeSnapshot =
      hygieneMode === "raw" ? hygiene.raw : hygiene.cleaned;

    const missingBarData = useMemo(
      () =>
        hygiene.columns.map((col) => ({
          column: col,
          raw: hygiene.raw.missing_pct_by_col[col] ?? 0,
          cleaned: hygiene.cleaned.missing_pct_by_col[col] ?? 0,
        })),
      [hygiene]
    );

    const rmseComparisonData = useMemo(
      () => [
        {
          stage: "Raw (dropna only)",
          rmse: hygiene.hygiene_impact.raw_rmse,
          r2: hygiene.hygiene_impact.raw_r2,
          fill: "#71717A",
        },
        {
          stage: "Cleaned (Causal Hygiene)",
          rmse: hygiene.hygiene_impact.cleaned_rmse,
          r2: hygiene.hygiene_impact.cleaned_r2,
          fill: "#14B8A6",
        },
      ],
      [hygiene]
    );

    return (
      <div className="space-y-5">
        <SectionCard
          variant="dark"
          title="Raw vs. Cleaned Dataset State Comparison"
          subtitle={
            hygiene.dataset_coverage ||
            "Kaggle India CPCB dataset (2015–Jul 2020) enriched with Open-Meteo ERA5 weather; leakage-free causal forward-fill & train-only imputation."
          }
          headerRight={
            <div className="inline-flex rounded-xl border border-[#2A2F3A] bg-[#14171D] p-1">
              <button
                type="button"
                onClick={() => setHygieneMode("raw")}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  hygieneMode === "raw"
                    ? "bg-[#262A34] text-[#F4F4F5]"
                    : "text-[#9CA3AF] hover:text-[#F4F4F5]"
                }`}
              >
                Raw Kaggle Data
              </button>
              <button
                type="button"
                onClick={() => setHygieneMode("cleaned")}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  hygieneMode === "cleaned"
                    ? "bg-[#262A34] text-[#14B8A6]"
                    : "text-[#9CA3AF] hover:text-[#F4F4F5]"
                }`}
              >
                Cleaned &amp; Weather-Enriched
              </button>
            </div>
          }
        >
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <StatCard
              variant="dark"
              label="Total Rows"
              value={activeSnapshot.total_rows.toLocaleString()}
              subtext={
                hygieneMode === "raw"
                  ? "Raw enriched records"
                  : "Valid observed AQI rows"
              }
            />
            <StatCard
              variant="dark"
              label="Duplicates Removed"
              value={hygiene.raw.duplicate_rows}
              subtext="Checked on (City, Date)"
            />
            <StatCard
              variant="dark"
              label="Overall Missing %"
              value={`${activeSnapshot.overall_missing_pct}%`}
              subtext="Across 12 core columns"
              tone={activeSnapshot.overall_missing_pct === 0 ? "accent" : "warning"}
            />
            <StatCard
              variant="dark"
              label={
                hygieneMode === "raw"
                  ? "Statistical Outliers"
                  : "Outlier Spikes Capped"
              }
              value={
                hygieneMode === "raw"
                  ? hygiene.raw.outlier_count.toLocaleString()
                  : (hygiene.cleaned.spikes_capped ?? 0).toLocaleString()
              }
              subtext="Train-fitted q99.9 / physical caps"
            />
            <StatCard
              variant="dark"
              label="Model RMSE Gain"
              value={`${hygiene.hygiene_impact.raw_rmse} → ${hygiene.hygiene_impact.cleaned_rmse}`}
              subtext={`R² ${hygiene.hygiene_impact.raw_r2} → ${hygiene.hygiene_impact.cleaned_r2}`}
              tone="accent"
            />
          </div>
        </SectionCard>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <SectionCard
            variant="dark"
            className="lg:col-span-7"
            title="Missing-Value Treatment by Feature"
            subtitle="Per-column missingness before vs. after causal 7-day forward-fill and train-only medians"
          >
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={missingBarData}>
                  <CartesianGrid stroke="#2A2F3A" strokeDasharray="3 3" />
                  <XAxis
                    dataKey="column"
                    tick={{ fill: "#9CA3AF", fontSize: 11 }}
                    axisLine={{ stroke: "#2A2F3A" }}
                    angle={-25}
                    textAnchor="end"
                    height={56}
                  />
                  <YAxis
                    tick={{ fill: "#9CA3AF", fontSize: 11 }}
                    axisLine={{ stroke: "#2A2F3A" }}
                    unit="%"
                  />
                  <Tooltip
                    cursor={{ fill: "rgba(161, 161, 170, 0.08)" }}
                    contentStyle={DARK_TOOLTIP}
                    itemStyle={{ color: "#F4F4F5" }}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px", color: "#9CA3AF" }} />
                  <Bar
                    dataKey="raw"
                    name="Raw Kaggle %"
                    fill="#71717A"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="cleaned"
                    name="Cleaned %"
                    fill="#14B8A6"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </SectionCard>

          <SectionCard
            variant="dark"
            className="lg:col-span-5"
            title="Data Hygiene Accuracy Impact (RMSE)"
            subtitle="Apples-to-apples LightGBM evaluation on identical chronological test split"
          >
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={rmseComparisonData} barSize={56}>
                  <CartesianGrid stroke="#2A2F3A" strokeDasharray="3 3" />
                  <XAxis
                    dataKey="stage"
                    tick={{ fill: "#E4E4E7", fontSize: 11 }}
                    axisLine={{ stroke: "#2A2F3A" }}
                  />
                  <YAxis
                    tick={{ fill: "#9CA3AF", fontSize: 11 }}
                    axisLine={{ stroke: "#2A2F3A" }}
                    label={{
                      value: "Test RMSE (lower is better)",
                      angle: -90,
                      position: "insideLeft",
                      fill: "#9CA3AF",
                      fontSize: 11,
                    }}
                  />
                  <Tooltip
                    cursor={{ fill: "rgba(161, 161, 170, 0.08)" }}
                    contentStyle={DARK_TOOLTIP}
                    itemStyle={{ color: "#F4F4F5" }}
                  />
                  <Bar dataKey="rmse" name="Test RMSE" radius={[6, 6, 0, 0]}>
                    {rmseComparisonData.map((entry) => (
                      <Cell key={entry.stage} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </SectionCard>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <SectionCard
            variant="dark"
            className="lg:col-span-5"
            title="COVID-19 Lockdown Seasonal Drop (Mar–May)"
            subtitle="2019 baseline vs. 2020 nationwide lockdown across top polluted hubs"
            headerRight={
              <span className="rounded-full border border-[#2A2F3A] bg-[#14171D] px-2.5 py-0.5 text-xs font-semibold tabular-nums text-[#14B8A6]">
                {hygiene.lockdown_comparison.overall_2019_avg} →{" "}
                {hygiene.lockdown_comparison.overall_2020_avg} AQI
              </span>
            }
          >
            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={hygiene.lockdown_comparison.by_city}>
                  <CartesianGrid stroke="#2A2F3A" strokeDasharray="3 3" />
                  <XAxis
                    dataKey="city"
                    tick={{ fill: "#9CA3AF", fontSize: 11 }}
                    axisLine={{ stroke: "#2A2F3A" }}
                    angle={-25}
                    textAnchor="end"
                    height={56}
                  />
                  <YAxis
                    tick={{ fill: "#9CA3AF", fontSize: 11 }}
                    axisLine={{ stroke: "#2A2F3A" }}
                  />
                  <Tooltip
                    cursor={{ fill: "rgba(161, 161, 170, 0.08)" }}
                    contentStyle={DARK_TOOLTIP}
                    itemStyle={{ color: "#F4F4F5" }}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px", color: "#9CA3AF" }} />
                  <Bar
                    dataKey="aqi_2019"
                    name="2019 Pre-Lockdown"
                    fill="#71717A"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="aqi_2020"
                    name="2020 Lockdown"
                    fill="#14B8A6"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </SectionCard>

          <SectionCard
            variant="dark"
            className="lg:col-span-7"
            title="Pollutant, AQI & ERA5 Weather Correlation Matrix"
            subtitle="Pearson correlation across cleaned 2015–Jul 2020 observations"
            headerRight={
              <div className="flex items-center gap-3 text-xs text-[#9CA3AF]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-[#14B8A6]/60" />
                  Positive
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-[#EF4444]/60" />
                  Negative
                </span>
              </div>
            }
          >
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs tabular-nums">
                <thead>
                  <tr>
                    <th className="p-1.5 text-left font-semibold text-[#9CA3AF]">
                      Feature
                    </th>
                    {hygiene.correlations.features.map((f) => (
                      <th
                        key={f}
                        className="p-1.5 text-center font-semibold text-[#E4E4E7]"
                      >
                        {f}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {hygiene.correlations.features.map((rowFeat, rIdx) => (
                    <tr key={rowFeat}>
                      <td className="p-1.5 font-semibold text-[#E4E4E7]">
                        {rowFeat}
                      </td>
                      {hygiene.correlations.matrix[rIdx].map((val, cIdx) => {
                        const abs = Math.min(Math.abs(val), 1);
                        const bg =
                          val >= 0
                            ? `rgba(20, 184, 166, ${0.04 + abs * 0.24})`
                            : `rgba(239, 68, 68, ${0.04 + abs * 0.24})`;
                        return (
                          <td
                            key={`${rowFeat}-${cIdx}`}
                            className="border border-[#2A2F3A] p-1.5 text-center font-mono text-[11px] text-[#F4F4F5]"
                            style={{ backgroundColor: bg }}
                          >
                            {val.toFixed(2)}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionCard>
        </div>
      </div>
    );
  }
);

DataHygieneTab.displayName = "DataHygieneTab";
export default DataHygieneTab;
