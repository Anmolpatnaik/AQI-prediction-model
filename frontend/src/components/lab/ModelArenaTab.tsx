import React, { useMemo, useState } from "react";
import { Award, Info } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ModelsResponse } from "../../api/client";
import { SectionCard } from "../ui/SectionCard";

const METRIC_DEFINITIONS = [
  {
    name: "MAE (Mean Absolute Error)",
    desc: "Average absolute error in AQI points; treats all errors linearly.",
  },
  {
    name: "MSE (Mean Squared Error)",
    desc: "Average squared error; heavily penalizes large outlier errors.",
  },
  {
    name: "RMSE (Root Mean Squared Error)",
    desc: "Square root of MSE in AQI units; primary benchmark for extreme spikes.",
  },
  {
    name: "R² (Coefficient of Determination)",
    desc: "Share of AQI variance explained (1.00 = perfect fit, 0 = mean baseline).",
  },
];

const DARK_TOOLTIP = {
  backgroundColor: "#111318",
  borderColor: "#2A2F3A",
  borderRadius: "10px",
  color: "#F4F4F5",
  fontSize: "12px",
};

interface ModelArenaTabProps {
  models: ModelsResponse;
}

export const ModelArenaTab: React.FC<ModelArenaTabProps> = React.memo(
  ({ models }) => {
    const [selectedModelKey, setSelectedModelKey] = useState<string>(
      models.production_model || models.best_model || "lightgbm"
    );

    const activeModel = useMemo(
      () =>
        models.models.find((m) => m.key === selectedModelKey) || models.models[0],
      [models, selectedModelKey]
    );

    const yEqualsXLine = useMemo(() => {
      if (!activeModel || activeModel.scatter_points.length === 0) return [];
      const maxVal = Math.max(
        ...activeModel.scatter_points.map((p) =>
          Math.max(p.actual, p.predicted)
        ),
        100
      );
      return [
        { actual: 0, predicted: 0 },
        { actual: maxVal, predicted: maxVal },
      ];
    }, [activeModel]);

    if (!activeModel) return null;

    return (
      <div className="space-y-5">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="flex items-start gap-3 rounded-2xl border border-[#2A2F3A] bg-[#1B1E25] p-4 lg:col-span-5">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#14B8A6]" />
            <div className="space-y-1 text-xs leading-relaxed text-[#9CA3AF] sm:text-sm">
              <div className="font-semibold text-[#F4F4F5]">
                AQI Estimation vs. Next-Day Forecasting
              </div>
              <p className="text-xs leading-relaxed">
                <strong className="text-[#F4F4F5]">Estimators</strong> (4 cards
                below) map 15 same-day pollutant, weather &amp; calendar inputs
                to AQI (used for live CAMS estimates &amp; What-If simulations).{" "}
                <strong className="text-[#F4F4F5]">Next-Day Forecaster</strong>{" "}
                predicts future daily AQI from 14 calendar-day lag &amp; weather
                inputs with <em>zero same-day pollutant leakage</em>.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:col-span-7 xl:grid-cols-4">
            {METRIC_DEFINITIONS.map((m) => (
              <div
                key={m.name}
                className="rounded-2xl border border-[#2A2F3A] bg-[#1B1E25] p-3.5"
              >
                <div className="text-xs font-semibold text-[#F4F4F5]">
                  {m.name}
                </div>
                <p className="mt-1 text-[11px] leading-snug text-[#9CA3AF]">
                  {m.desc}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
          {models.models.map((m) => {
            const selected = m.key === activeModel.key;
            return (
              <button
                key={m.key}
                type="button"
                onClick={() => setSelectedModelKey(m.key)}
                className={`rounded-2xl border p-4 text-left transition-colors ${
                  selected
                    ? "border-[#52525B] bg-[#242832]"
                    : "border-[#2A2F3A] bg-[#1B1E25] hover:border-[#3F4654]"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="font-display text-sm font-bold text-[#F4F4F5]">
                    {m.name}
                  </span>
                  <div className="flex items-center gap-1">
                    {m.is_best && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#2A2F3A] bg-[#14171D] px-2 py-0.5 text-[10px] font-semibold text-[#14B8A6]">
                        <Award className="h-3 w-3" /> Best
                      </span>
                    )}
                    {m.is_production && (
                      <span className="rounded-full border border-[#2A2F3A] bg-[#14171D] px-2 py-0.5 text-[10px] font-semibold text-[#E4E4E7]">
                        Production
                      </span>
                    )}
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-y-1.5 text-xs tabular-nums">
                  <span className="text-[#9CA3AF]">RMSE</span>
                  <span className="text-right font-mono font-bold text-[#F4F4F5]">
                    {m.rmse}
                  </span>
                  <span className="text-[#9CA3AF]">MAE</span>
                  <span className="text-right font-mono text-[#E4E4E7]">
                    {m.mae}
                  </span>
                  <span className="text-[#9CA3AF]">MSE</span>
                  <span className="text-right font-mono text-[#9CA3AF]">
                    {m.mse}
                  </span>
                  <span className="text-[#9CA3AF]">R²</span>
                  <span className="text-right font-mono font-bold text-[#14B8A6]">
                    {m.r2}
                  </span>
                </div>
              </button>
            );
          })}

          <div className="rounded-2xl border border-[#2A2F3A] bg-[#1B1E25] p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="font-display text-sm font-bold text-[#F4F4F5]">
                Next-Day Forecaster
              </span>
              <span className="rounded-full border border-[#2A2F3A] bg-[#14171D] px-2 py-0.5 text-[10px] font-semibold text-[#D4D4D8]">
                XGBoost
              </span>
            </div>
            <p className="mt-1 text-[11px] text-[#9CA3AF]">
              14 calendar-day lag + weather features · zero same-day pollutants
            </p>
            <div className="mt-2.5 grid grid-cols-2 gap-y-1 text-xs tabular-nums">
              <span className="text-[#9CA3AF]">RMSE (Day+1)</span>
              <span className="text-right font-mono font-bold text-[#F4F4F5]">
                {models.forecaster.rmse}
              </span>
              {models.forecaster.persistence_baseline && (
                <>
                  <span className="text-[#9CA3AF]">Persistence RMSE</span>
                  <span className="text-right font-mono text-[#9CA3AF]">
                    {models.forecaster.persistence_baseline.rmse}
                  </span>
                </>
              )}
              <span className="text-[#9CA3AF]">MAE</span>
              <span className="text-right font-mono text-[#E4E4E7]">
                {models.forecaster.mae}
              </span>
              <span className="text-[#9CA3AF]">R²</span>
              <span className="text-right font-mono font-bold text-[#14B8A6]">
                {models.forecaster.r2}
              </span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <SectionCard
            variant="dark"
            title={`Actual vs. Predicted (${activeModel.name})`}
            subtitle="300 chronological held-out test samples (dashed: y = x)"
          >
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart>
                  <CartesianGrid stroke="#2A2F3A" strokeDasharray="3 3" />
                  <XAxis
                    type="number"
                    dataKey="actual"
                    name="Actual AQI"
                    tick={{ fill: "#9CA3AF", fontSize: 11 }}
                    axisLine={{ stroke: "#2A2F3A" }}
                  />
                  <YAxis
                    type="number"
                    dataKey="predicted"
                    name="Predicted AQI"
                    tick={{ fill: "#9CA3AF", fontSize: 11 }}
                    axisLine={{ stroke: "#2A2F3A" }}
                    width={40}
                  />
                  <Tooltip
                    cursor={{ strokeDasharray: "3 3", stroke: "#52525B" }}
                    contentStyle={DARK_TOOLTIP}
                    itemStyle={{ color: "#F4F4F5" }}
                  />
                  <Scatter
                    name="Test Samples"
                    data={activeModel.scatter_points}
                    fill="#14B8A6"
                    fillOpacity={0.65}
                  />
                  <Scatter
                    name="y = x"
                    data={yEqualsXLine}
                    line={{
                      stroke: "#A1A1AA",
                      strokeDasharray: "4 4",
                      strokeWidth: 1.75,
                    }}
                    shape={() => <g />}
                  />
                </ScatterChart>
              </ResponsiveContainer>
            </div>
          </SectionCard>

          <SectionCard
            variant="dark"
            title="Error Residual Distribution"
            subtitle="Actual minus Predicted AQI centered around 0"
          >
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={activeModel.residual_histogram}>
                  <CartesianGrid stroke="#2A2F3A" strokeDasharray="3 3" />
                  <XAxis
                    dataKey="bin_label"
                    tick={{ fill: "#9CA3AF", fontSize: 10 }}
                    axisLine={{ stroke: "#2A2F3A" }}
                    interval={2}
                  />
                  <YAxis
                    tick={{ fill: "#9CA3AF", fontSize: 11 }}
                    axisLine={{ stroke: "#2A2F3A" }}
                    width={40}
                  />
                  <ReferenceLine x="0..0" stroke="#71717A" />
                  <Tooltip
                    cursor={{ fill: "rgba(161, 161, 170, 0.08)" }}
                    contentStyle={DARK_TOOLTIP}
                    itemStyle={{ color: "#F4F4F5" }}
                  />
                  <Bar
                    dataKey="count"
                    name="Test Rows"
                    fill="#A1A1AA"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </SectionCard>

          <SectionCard
            variant="dark"
            title="Global Feature Importance"
            subtitle="Normalized weights across 15 city-agnostic features"
          >
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={activeModel.feature_importances.slice(0, 10)}
                  layout="vertical"
                  margin={{ left: 10, right: 16 }}
                >
                  <CartesianGrid stroke="#2A2F3A" strokeDasharray="3 3" />
                  <XAxis
                    type="number"
                    tick={{ fill: "#9CA3AF", fontSize: 11 }}
                    axisLine={{ stroke: "#2A2F3A" }}
                  />
                  <YAxis
                    type="category"
                    dataKey="label"
                    width={125}
                    tick={{ fill: "#E4E4E7", fontSize: 11 }}
                    axisLine={{ stroke: "#2A2F3A" }}
                  />
                  <Tooltip
                    cursor={{ fill: "rgba(161, 161, 170, 0.08)" }}
                    contentStyle={DARK_TOOLTIP}
                    itemStyle={{ color: "#F4F4F5" }}
                  />
                  <Bar
                    dataKey="importance"
                    name="Importance"
                    fill="#14B8A6"
                    radius={[0, 4, 4, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </SectionCard>
        </div>

        {(models.forecaster_horizon_eval || models.unseen_city_validation) && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {models.forecaster_horizon_eval && (
              <SectionCard
                variant="dark"
                title="Day 1–5 Recursive Forecaster vs. Persistence Baseline"
                subtitle={models.forecaster_horizon_eval.note}
              >
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs tabular-nums">
                    <thead className="border-b border-[#2A2F3A] text-[#9CA3AF]">
                      <tr>
                        <th className="py-2.5">Horizon</th>
                        <th className="py-2.5 text-right">Windows</th>
                        <th className="py-2.5 text-right">XGB RMSE</th>
                        <th className="py-2.5 text-right">Persist RMSE</th>
                        <th className="py-2.5 text-right">XGB R²</th>
                        <th className="py-2.5 text-right">Gain</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#2A2F3A]">
                      {models.forecaster_horizon_eval.horizons.map((h) => (
                        <tr
                          key={h.horizon_day}
                          className="transition-colors hover:bg-[#14171D]"
                        >
                          <td className="py-2.5 font-semibold text-[#F4F4F5]">
                            Day +{h.horizon_day}
                          </td>
                          <td className="py-2.5 text-right font-mono text-[#9CA3AF]">
                            {h.samples.toLocaleString()}
                          </td>
                          <td className="py-2.5 text-right font-mono font-bold text-[#F4F4F5]">
                            {h.forecaster.rmse}
                          </td>
                          <td className="py-2.5 text-right font-mono text-[#9CA3AF]">
                            {h.persistence.rmse}
                          </td>
                          <td className="py-2.5 text-right font-mono text-[#E4E4E7]">
                            {h.forecaster.r2}
                          </td>
                          <td
                            className={`py-2.5 text-right font-mono font-semibold ${
                              h.rmse_improvement_vs_persistence >= 0
                                ? "text-[#14B8A6]"
                                : "text-amber-300"
                            }`}
                          >
                            {h.rmse_improvement_vs_persistence >= 0 ? "+" : ""}
                            {h.rmse_improvement_vs_persistence}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {models.production_selection && (
                  <div className="mt-4 rounded-xl border border-[#2A2F3A] bg-[#14171D] p-3.5 text-xs leading-relaxed text-[#9CA3AF]">
                    <strong className="text-[#F4F4F5]">
                      Production Selection (
                      {models.production_selection.production_model}):
                    </strong>{" "}
                    {models.production_selection.rationale}
                  </div>
                )}
              </SectionCard>
            )}

            {models.unseen_city_validation && (
              <SectionCard
                variant="dark"
                title="Leave-One-City-Out (LOCO) Unseen-City Validation"
                subtitle={`Zero-shot ${models.unseen_city_validation.model} generalization across all ${models.unseen_city_validation.city_count} CPCB training cities`}
              >
                <div className="grid grid-cols-3 gap-2.5 text-xs">
                  <div className="rounded-xl border border-[#2A2F3A] bg-[#14171D] p-3">
                    <div className="text-[#9CA3AF]">Pooled RMSE</div>
                    <div className="ap-stat-lg mt-0.5 text-[#F4F4F5]">
                      {models.unseen_city_validation.overall_pooled.rmse}
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#2A2F3A] bg-[#14171D] p-3">
                    <div className="text-[#14B8A6]">Median City RMSE</div>
                    <div className="ap-stat-lg mt-0.5 text-[#F4F4F5]">
                      {models.unseen_city_validation.median_city_rmse}
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#2A2F3A] bg-[#14171D] p-3">
                    <div className="text-[#9CA3AF]">Mean City R²</div>
                    <div className="ap-stat-lg mt-0.5 text-[#F4F4F5]">
                      {models.unseen_city_validation.mean_city_r2}
                    </div>
                  </div>
                </div>

                <div className="mt-3 max-h-56 overflow-y-auto rounded-xl border border-[#2A2F3A] bg-[#14171D]">
                  <table className="w-full text-left text-xs tabular-nums">
                    <thead className="sticky top-0 border-b border-[#2A2F3A] bg-[#14171D] text-[#9CA3AF]">
                      <tr>
                        <th className="px-3 py-2.5">Held-Out City</th>
                        <th className="px-3 py-2.5 text-right">Rows</th>
                        <th className="px-3 py-2.5 text-right">MAE</th>
                        <th className="px-3 py-2.5 text-right">RMSE</th>
                        <th className="px-3 py-2.5 text-right">R²</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#2A2F3A]">
                      {models.unseen_city_validation.per_city.map((c) => (
                        <tr
                          key={c.city}
                          className="transition-colors hover:bg-[#1B1E25]"
                        >
                          <td className="px-3 py-2 font-medium text-[#F4F4F5]">
                            {c.city}
                          </td>
                          <td className="px-3 py-2 text-right font-mono text-[#9CA3AF]">
                            {c.rows}
                          </td>
                          <td className="px-3 py-2 text-right font-mono text-[#D4D4D8]">
                            {c.mae}
                          </td>
                          <td className="px-3 py-2 text-right font-mono font-semibold text-[#F4F4F5]">
                            {c.rmse}
                          </td>
                          <td className="px-3 py-2 text-right font-mono text-[#14B8A6]">
                            {c.r2}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </SectionCard>
            )}
          </div>
        )}
      </div>
    );
  }
);

ModelArenaTab.displayName = "ModelArenaTab";
export default ModelArenaTab;
