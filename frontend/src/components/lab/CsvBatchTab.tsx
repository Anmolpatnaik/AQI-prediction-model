import React, { useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Download, UploadCloud } from "lucide-react";
import { apiClient, type BatchPredictResponse } from "../../api/client";
import { AqiBadge } from "../AqiBadge";
import { SectionCard } from "../ui/SectionCard";

export const CsvBatchTab: React.FC = React.memo(() => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState<boolean>(false);
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [batchLoading, setBatchLoading] = useState<boolean>(false);
  const [batchError, setBatchError] = useState<string | null>(null);
  const [batchResult, setBatchResult] = useState<BatchPredictResponse | null>(
    null
  );

  const handleBatchFile = async (file: File) => {
    if (!file.name.toLowerCase().endsWith(".csv") && file.type !== "text/csv") {
      setBatchError("Unsupported file type. Please upload a valid .csv file.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setBatchError("File exceeds the 5 MB upload limit.");
      return;
    }

    setSelectedFileName(file.name);
    setBatchLoading(true);
    setBatchError(null);
    try {
      const res = await apiClient.batchPredict(file);
      setBatchResult(res);
    } catch (err) {
      setBatchResult(null);
      setBatchError(
        err instanceof Error ? err.message : "Batch prediction failed"
      );
    } finally {
      setBatchLoading(false);
    }
  };

  const handleDownloadPredictedCsv = () => {
    if (!batchResult) return;
    const raw = atob(batchResult.csv_base64);
    const blob = new Blob([raw], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "airpulse_predicted_aqi.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <SectionCard
        variant="dark"
        title="Vectorized CSV Batch Evaluator"
        subtitle="Upload any CSV containing the 15 estimator features (up to 5 MB / 10,000 rows). Include an AQI column to compute live MAE, MSE, RMSE & R²."
        headerRight={
          <a
            href={apiClient.sampleCsvUrl()}
            download="sample_test.csv"
            className="inline-flex items-center gap-2 rounded-xl border border-[#2A2F3A] bg-[#14171D] px-4 py-2 text-xs font-semibold text-[#F4F4F5] transition-colors hover:border-[#3F4654] hover:text-[#14B8A6]"
          >
            <Download className="h-4 w-4 text-[#14B8A6]" />
            Download Sample Test CSV
          </a>
        }
      >
        <div
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const file = e.dataTransfer.files?.[0];
            if (file) handleBatchFile(file);
          }}
          onClick={() => fileInputRef.current?.click()}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-colors ${
            dragging
              ? "border-[#14B8A6] bg-[#14171D]"
              : "border-[#2A2F3A] bg-[#14171D]/70 hover:border-[#3F4654]"
          }`}
        >
          <UploadCloud className="mb-2.5 h-9 w-9 text-[#14B8A6]" />
          <p className="text-sm font-semibold text-[#F4F4F5]">
            {batchLoading
              ? `Scoring ${selectedFileName || "CSV"} with LightGBM...`
              : selectedFileName
                ? `Selected: ${selectedFileName} — click or drop another CSV to re-run`
                : "Drag & drop a CSV file here, or click to browse"}
          </p>
          <p className="mt-1.5 text-xs text-[#9CA3AF]">
            Max 5 MB / 10,000 rows · Requires PM2.5, PM10, NO2, SO2, CO, O3,
            temp_c, humidity_pct, wind_speed_kmh, pressure_hpa, precip_mm,
            month, day_of_week, is_weekend, season
          </p>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleBatchFile(file);
            }}
          />
        </div>

        {batchError && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-red-500/35 bg-red-950/40 p-3.5 text-xs text-red-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
            <div>
              <div className="font-semibold text-red-100">
                CSV Validation Error
              </div>
              <div className="mt-0.5">{batchError}</div>
            </div>
          </div>
        )}
      </SectionCard>

      {batchResult && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#2A2F3A] bg-[#1B1E25] p-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2 text-[#14B8A6]">
                <CheckCircle2 className="h-5 w-5" />
                <span className="text-sm font-semibold tabular-nums text-[#F4F4F5]">
                  Scored {batchResult.row_count.toLocaleString()} rows in{" "}
                  {batchResult.latency_ms} ms
                </span>
              </div>
              {batchResult.evaluation_metrics && (
                <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums text-[#9CA3AF]">
                  <span className="rounded-lg border border-[#2A2F3A] bg-[#14171D] px-2.5 py-1">
                    RMSE:{" "}
                    <strong className="text-[#F4F4F5]">
                      {batchResult.evaluation_metrics.rmse}
                    </strong>
                  </span>
                  <span className="rounded-lg border border-[#2A2F3A] bg-[#14171D] px-2.5 py-1">
                    MAE:{" "}
                    <strong className="text-[#F4F4F5]">
                      {batchResult.evaluation_metrics.mae}
                    </strong>
                  </span>
                  <span className="rounded-lg border border-[#2A2F3A] bg-[#14171D] px-2.5 py-1">
                    MSE:{" "}
                    <strong className="text-[#F4F4F5]">
                      {batchResult.evaluation_metrics.mse}
                    </strong>
                  </span>
                  <span className="rounded-lg border border-[#2A2F3A] bg-[#14171D] px-2.5 py-1 text-[#14B8A6]">
                    R²: <strong>{batchResult.evaluation_metrics.r2}</strong>
                  </span>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleDownloadPredictedCsv}
              className="inline-flex items-center gap-2 rounded-xl bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0F766E]"
            >
              <Download className="h-4 w-4" />
              Download Predicted CSV
            </button>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-[#2A2F3A] bg-[#1B1E25]">
            <table className="w-full text-left text-xs tabular-nums">
              <thead className="border-b border-[#2A2F3A] bg-[#14171D] text-[#9CA3AF]">
                <tr>
                  {batchResult.preview_rows[0] &&
                    Object.keys(batchResult.preview_rows[0])
                      .filter(
                        (k) => k !== "predicted_aqi" && k !== "cpcb_category"
                      )
                      .slice(0, 9)
                      .map((col) => (
                        <th key={col} className="px-3 py-2.5 font-semibold">
                          {col}
                        </th>
                      ))}
                  <th className="px-3 py-2.5 font-semibold text-[#14B8A6]">
                    predicted_aqi
                  </th>
                  <th className="px-3 py-2.5 font-semibold">cpcb_category</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2A2F3A]">
                {batchResult.preview_rows.map((row, idx) => {
                  const pred = Number(row["predicted_aqi"] ?? 0);
                  const cat = String(row["cpcb_category"] ?? "");
                  const cols = Object.keys(row)
                    .filter(
                      (k) => k !== "predicted_aqi" && k !== "cpcb_category"
                    )
                    .slice(0, 9);
                  return (
                    <tr
                      key={idx}
                      className="transition-colors hover:bg-[#14171D]"
                    >
                      {cols.map((col) => (
                        <td key={col} className="px-3 py-2 text-[#D4D4D8]">
                          {String(row[col] ?? "")}
                        </td>
                      ))}
                      <td className="px-3 py-2 font-mono font-bold text-[#F4F4F5]">
                        {pred}
                      </td>
                      <td className="px-3 py-2">
                        <AqiBadge aqi={pred} category={cat} tone="dark" />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
});

CsvBatchTab.displayName = "CsvBatchTab";
export default CsvBatchTab;
