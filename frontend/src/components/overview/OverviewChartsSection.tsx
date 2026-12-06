import React, { useMemo } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { LocationOverviewResponse } from "../../api/client";
import { getCpcbMeta } from "../AqiBadge";
import { SectionCard } from "../ui/SectionCard";

const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const CPCB_REF_LINES = [
  { value: 50, label: "Good (50)", color: "#22C55E" },
  { value: 100, label: "Satisfactory (100)", color: "#84CC16" },
  { value: 200, label: "Moderate (200)", color: "#EAB308" },
  { value: 300, label: "Poor (300)", color: "#F97316" },
  { value: 400, label: "Very Poor (400)", color: "#EF4444" },
];

const ChartSkeleton: React.FC = () => (
  <div className="animate-pulse space-y-3" aria-busy="true">
    <div className="h-52 rounded-xl border border-[#2A2F3A] bg-[#14171D]" />
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
      {Array.from({ length: 5 }).map((_, idx) => (
        <div
          key={idx}
          className="h-14 rounded-xl border border-[#2A2F3A] bg-[#14171D]"
        />
      ))}
    </div>
  </div>
);

const CHART_TOOLTIP_STYLE = {
  backgroundColor: "#111318",
  borderColor: "#2A2F3A",
  borderRadius: "10px",
  color: "#F4F4F5",
  fontSize: "12px",
};

interface OverviewChartsSectionProps {
  selectedLoc: LocationOverviewResponse | null;
  loadingLoc: boolean;
}

export const OverviewChartsSection: React.FC<OverviewChartsSectionProps> =
  React.memo(({ selectedLoc, loadingLoc }) => {
    const seasonalChartData = useMemo(
      () =>
        selectedLoc?.monthly_seasonal_profile.map((pt) => ({
          name: MONTH_NAMES[pt.month - 1] || `M${pt.month}`,
          avg_aqi: pt.avg_aqi,
        })) || [],
      [selectedLoc]
    );

    const forecastChartData = useMemo(
      () =>
        selectedLoc?.forecast_5d.map((d) => ({
          date: d.date.slice(5),
          fullDate: d.date,
          predicted_aqi: d.predicted_aqi,
          cpcb_category: d.cpcb_category,
          color: d.color,
          temp_c: d.temp_c,
        })) || [],
      [selectedLoc]
    );

    const forecastDomain = useMemo<[number, number]>(() => {
      if (forecastChartData.length === 0) return [0, 300];
      const vals = forecastChartData.map((d) => d.predicted_aqi);
      const minVal = Math.min(...vals);
      const maxVal = Math.max(...vals);
      const low = Math.max(0, Math.floor((minVal - 20) / 10) * 10);
      const high = Math.max(low + 30, Math.ceil((maxVal + 20) / 10) * 10);
      return [low, high];
    }, [forecastChartData]);

    const visibleRefLines = useMemo(
      () =>
        CPCB_REF_LINES.filter(
          (r) => r.value > forecastDomain[0] && r.value < forecastDomain[1]
        ),
      [forecastDomain]
    );

    return (
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <SectionCard
          variant="dark"
          title="Next 5-Day Forecast (Tomorrow → +5d)"
          subtitle={
            selectedLoc
              ? `Today 24h forecast-assisted daily seed: ${Math.round(
                  selectedLoc.today_daily_estimate_aqi
                )} AQI · Prior lags from completed daily averages (< ${
                  selectedLoc.today_estimate_date
                })`
              : "Daily recursive XGBoost forecast (Asia/Kolkata)"
          }
          headerRight={
            <span className="rounded-lg border border-[#2A2F3A] bg-[#14171D] px-2.5 py-1 text-[11px] font-medium text-[#9CA3AF]">
              Recursive XGBoost · IST
            </span>
          }
        >
          {loadingLoc ? (
            <ChartSkeleton />
          ) : selectedLoc ? (
            <div className="space-y-4">
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={forecastChartData}
                    margin={{ top: 10, right: 14, left: 6, bottom: 4 }}
                  >
                    <defs>
                      <linearGradient id="aqiForecastTeal" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#14B8A6" stopOpacity={0.2} />
                        <stop offset="95%" stopColor="#14B8A6" stopOpacity={0.01} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke="#2A2F3A" strokeDasharray="3 3" />
                    <XAxis
                      dataKey="date"
                      tick={{ fill: "#9CA3AF", fontSize: 11 }}
                      axisLine={{ stroke: "#2A2F3A" }}
                    />
                    <YAxis
                      domain={forecastDomain}
                      tick={{ fill: "#9CA3AF", fontSize: 11 }}
                      axisLine={{ stroke: "#2A2F3A" }}
                      width={44}
                      label={{
                        value: "AQI",
                        angle: -90,
                        position: "insideLeft",
                        fill: "#9CA3AF",
                        fontSize: 11,
                      }}
                    />
                    {visibleRefLines.map((rl) => (
                      <ReferenceLine
                        key={rl.value}
                        y={rl.value}
                        stroke={rl.color}
                        strokeOpacity={0.55}
                        strokeDasharray="4 4"
                      />
                    ))}
                    <RechartsTooltip
                      contentStyle={CHART_TOOLTIP_STYLE}
                      itemStyle={{ color: "#F4F4F5" }}
                      labelStyle={{ color: "#9CA3AF" }}
                      formatter={(val, _name, item) => [
                        `${val} (${(item?.payload as { cpcb_category?: string })?.cpcb_category || ""})`,
                        "Predicted AQI",
                      ]}
                      labelFormatter={(label, items) =>
                        String(
                          (items?.[0]?.payload as { fullDate?: string })?.fullDate ||
                            label
                        )
                      }
                    />
                    <Area
                      type="monotone"
                      dataKey="predicted_aqi"
                      name="Forecast AQI"
                      stroke="#14B8A6"
                      strokeWidth={2.25}
                      dot={{
                        r: 4,
                        fill: "#14B8A6",
                        stroke: "#111318",
                        strokeWidth: 1.5,
                      }}
                      fill="url(#aqiForecastTeal)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                {forecastChartData.map((d) => {
                  const meta = getCpcbMeta(d.predicted_aqi);
                  return (
                    <div
                      key={d.fullDate}
                      className="rounded-xl border border-[#2A2F3A] bg-[#14171D] px-2.5 py-2 text-center"
                    >
                      <div className="whitespace-nowrap text-[11px] font-medium text-[#9CA3AF]">
                        {d.date}
                      </div>
                      <div className="font-display-num mt-0.5 text-sm font-bold text-[#F4F4F5]">
                        {Math.round(d.predicted_aqi)}
                      </div>
                      <div className="mt-0.5 inline-flex items-center justify-center gap-1 text-[11px] font-medium leading-tight text-[#D4D4D8]">
                        <span
                          className="h-1.5 w-1.5 shrink-0 rounded-full"
                          style={{ backgroundColor: meta.color }}
                        />
                        {d.cpcb_category}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}
        </SectionCard>

        <SectionCard
          variant="dark"
          title="12-Month Seasonal Pattern & Coverage Limitations"
          subtitle={
            selectedLoc
              ? selectedLoc.is_historical_training_hub
                ? `Historical Hub Profile (${selectedLoc.nearest_cpcb_city}, 2015–Jul 2020)`
                : "IDW Regional Seasonal Estimate (3 Nearest Historical Training Hubs)"
              : "Historical baseline profile"
          }
          headerRight={
            <span className="rounded-lg border border-[#2A2F3A] bg-[#14171D] px-2.5 py-1 text-[11px] font-medium text-[#9CA3AF]">
              2015–Jul 2020 Baseline
            </span>
          }
        >
          {loadingLoc ? (
            <ChartSkeleton />
          ) : selectedLoc ? (
            <div className="space-y-4">
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={seasonalChartData}
                    margin={{ top: 10, right: 14, left: 6, bottom: 4 }}
                  >
                    <defs>
                      <linearGradient id="seasonalNeutral" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#9CA3AF" stopOpacity={0.2} />
                        <stop offset="95%" stopColor="#9CA3AF" stopOpacity={0.01} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke="#2A2F3A" strokeDasharray="3 3" />
                    <XAxis
                      dataKey="name"
                      tick={{ fill: "#9CA3AF", fontSize: 11 }}
                      axisLine={{ stroke: "#2A2F3A" }}
                    />
                    <YAxis
                      domain={[0, "dataMax + 30"]}
                      tick={{ fill: "#9CA3AF", fontSize: 11 }}
                      axisLine={{ stroke: "#2A2F3A" }}
                      width={44}
                      label={{
                        value: "Avg AQI",
                        angle: -90,
                        position: "insideLeft",
                        fill: "#9CA3AF",
                        fontSize: 11,
                      }}
                    />
                    <RechartsTooltip
                      contentStyle={CHART_TOOLTIP_STYLE}
                      itemStyle={{ color: "#F4F4F5" }}
                      labelStyle={{ color: "#9CA3AF" }}
                    />
                    <Area
                      type="monotone"
                      dataKey="avg_aqi"
                      name="Monthly Avg AQI"
                      stroke="#D4D4D8"
                      strokeWidth={2}
                      fill="url(#seasonalNeutral)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              <div className="rounded-xl border border-[#2A2F3A] bg-[#14171D] p-3.5 text-xs leading-relaxed text-[#9CA3AF]">
                <strong className="text-[#F4F4F5]">
                  Provenance &amp; Limitations:
                </strong>{" "}
                {selectedLoc.provenance_note}{" "}
                {!selectedLoc.is_historical_training_hub &&
                  "Absence from the 2015–Jul 2020 training dataset does not prove absence of physical monitoring stations; coarse ~40 km CAMS atmospheric grids may smooth local roadside peaks."}
              </div>
            </div>
          ) : null}
        </SectionCard>
      </div>
    );
  });

OverviewChartsSection.displayName = "OverviewChartsSection";
