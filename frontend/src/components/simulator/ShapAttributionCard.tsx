import React from "react";
import { Info } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ShapContribution } from "../../api/client";
import { SectionCard } from "../ui/SectionCard";

export interface ShapChartItem extends ShapContribution {
  displayLabel: string;
}

interface ShapAttributionCardProps {
  shapBaseValue?: number;
  data: ShapChartItem[];
}

export const ShapAttributionCard: React.FC<ShapAttributionCardProps> = React.memo(
  ({ shapBaseValue, data }) => {
    return (
      <div className="space-y-5 lg:col-span-6">
        <SectionCard
          variant="dark"
          title="Live SHAP Feature Contributions"
          subtitle={`Top 8 features shifting AQI relative to LightGBM base expectation (${
            shapBaseValue ?? "—"
          })`}
          headerRight={
            <div className="flex items-center gap-4 text-xs font-medium">
              <span className="inline-flex items-center gap-1.5 text-[#D4D4D8]">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#EF4444]" />
                Increases AQI
              </span>
              <span className="inline-flex items-center gap-1.5 text-[#D4D4D8]">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#14B8A6]" />
                Reduces AQI
              </span>
            </div>
          }
        >
          <div className="h-[430px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data}
                layout="vertical"
                margin={{ top: 8, right: 24, left: 16, bottom: 12 }}
              >
                <CartesianGrid stroke="#2A2F3A" strokeDasharray="3 3" />
                <XAxis
                  type="number"
                  tick={{ fill: "#9CA3AF", fontSize: 11 }}
                  axisLine={{ stroke: "#2A2F3A" }}
                  tickLine={{ stroke: "#2A2F3A" }}
                  label={{
                    value: "SHAP Contribution (AQI Points)",
                    position: "insideBottom",
                    offset: -4,
                    fill: "#9CA3AF",
                    fontSize: 11,
                  }}
                />
                <YAxis
                  type="category"
                  dataKey="displayLabel"
                  width={180}
                  tick={{ fill: "#E4E4E7", fontSize: 12 }}
                  axisLine={{ stroke: "#2A2F3A" }}
                  tickLine={{ stroke: "#2A2F3A" }}
                />
                <ReferenceLine x={0} stroke="#52525B" />
                <Tooltip
                  cursor={{ fill: "rgba(161, 161, 170, 0.08)" }}
                  contentStyle={{
                    backgroundColor: "#111318",
                    borderColor: "#2A2F3A",
                    borderRadius: "10px",
                    color: "#F4F4F5",
                    fontSize: "12px",
                  }}
                  itemStyle={{ color: "#F4F4F5" }}
                  labelStyle={{ color: "#9CA3AF", marginBottom: "2px" }}
                  formatter={(val: number) => [
                    `${val > 0 ? "+" : ""}${val} AQI pts`,
                    "SHAP Impact",
                  ]}
                />
                <Bar dataKey="shap_value" radius={[4, 4, 4, 4]}>
                  {data.map((entry) => (
                    <Cell
                      key={entry.feature}
                      fill={entry.shap_value >= 0 ? "#EF4444" : "#14B8A6"}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>

        <div className="flex items-start gap-3 rounded-2xl border border-[#2A2F3A] bg-[#1B1E25] p-4">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#14B8A6]" />
          <div className="space-y-1 text-sm leading-relaxed text-[#9CA3AF]">
            <div className="font-semibold text-[#F4F4F5]">
              Interpretation Note — Model Sensitivity vs. Causal Policy Outcome
            </div>
            <p className="text-xs leading-relaxed sm:text-sm">
              Simulated AQI values and SHAP attributions reflect the{" "}
              <strong className="font-semibold text-[#F4F4F5]">
                trained LightGBM estimator&apos;s learned statistical response
              </strong>{" "}
              to hypothetical feature inputs, not proven causal outcomes of a
              real-world policy intervention. In atmospheric reality, emissions
              sources co-vary (e.g., traffic reductions simultaneously alter
              PM2.5, PM10, NO₂, and CO) and meteorological dispersion varies
              non-linearly.
            </p>
          </div>
        </div>
      </div>
    );
  }
);

ShapAttributionCard.displayName = "ShapAttributionCard";
