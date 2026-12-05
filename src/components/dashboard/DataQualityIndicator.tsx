"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp, ShieldAlert, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import type { DataQualitySummary } from "@/types/usage";

interface DataQualityIndicatorProps {
  quality: DataQualitySummary;
}

export function DataQualityIndicator({ quality }: DataQualityIndicatorProps) {
  const [expanded, setExpanded] = useState(false);

  const hasIssues =
    quality.excludedRecords > 0 ||
    quality.nullLatencyCount > 0 ||
    quality.negativeCostExcludedCount > 0 ||
    quality.outOfOrderReorderedCount > 0;

  return (
    <Card id="data-quality" className="overflow-hidden">
      <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div
            className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
              hasIssues
                ? "border-amber-500/35 bg-amber-500/10 text-amber-300"
                : "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
            }`}
          >
            {hasIssues ? (
              <ShieldAlert className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            )}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold text-slate-100">
                Data Quality & Normalization Audit
              </h2>
              <Badge variant="healthy" className="font-mono-num">
                {quality.validRecords}/{quality.totalRecordsInspected} valid
              </Badge>
              {quality.exactDuplicatesRemoved > 0 ? (
                <Badge variant="warning" className="font-mono-num">
                  {quality.exactDuplicatesRemoved} duplicate removed
                </Badge>
              ) : null}
              {quality.conflictingCollisionsQuarantined > 0 ? (
                <Badge variant="critical" className="font-mono-num">
                  {quality.conflictingCollisionsQuarantined} conflict quarantined
                </Badge>
              ) : null}
              {quality.negativeCostExcludedCount > 0 ? (
                <Badge variant="warning" className="font-mono-num">
                  {quality.negativeCostExcludedCount} negative cost excluded
                </Badge>
              ) : null}
              {quality.nullLatencyCount > 0 ? (
                <Badge variant="neutral" className="font-mono-num">
                  {quality.nullLatencyCount} null p95 preserved
                </Badge>
              ) : null}
            </div>
            <p className="mt-1 text-xs text-slate-400">
              All metrics are computed strictly from validated records. No missing telemetry is fabricated as zero.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-lg border border-slate-700/80 bg-[#0A111F] px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-600 hover:text-white focus-visible:outline-2 focus-visible:outline-sky-400 sm:self-center"
        >
          <span>{expanded ? "Hide audit details" : "Inspect audit log"}</span>
          {expanded ? (
            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </button>
      </div>

      {expanded ? (
        <div className="space-y-4 border-t border-slate-800/80 bg-[#0A111F]/60 px-5 py-4 text-xs">
          {/* Summary Counters */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {[
              { label: "Inspected", value: quality.totalRecordsInspected },
              { label: "Valid records", value: quality.validRecords },
              { label: "Excluded records", value: quality.excludedRecords },
              {
                label: "Exact duplicates",
                value: quality.exactDuplicatesRemoved,
              },
              {
                label: "Conflicts quarantined",
                value: quality.conflictingCollisionsQuarantined,
              },
              {
                label: "Reordered rows",
                value: quality.outOfOrderReorderedCount,
              },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-lg border border-slate-800 bg-[#0E1626] px-3 py-2"
              >
                <div className="text-[11px] text-slate-400">{stat.label}</div>
                <div className="mt-0.5 font-mono-num text-base font-semibold text-slate-100">
                  {stat.value}
                </div>
              </div>
            ))}
          </div>

          {/* Normalization Decisions */}
          {quality.decisions.length > 0 ? (
            <div>
              <h3 className="mb-2 font-semibold text-slate-200">
                Normalization Decisions
              </h3>
              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                {quality.decisions.map((decision) => (
                  <div
                    key={decision.id}
                    className="rounded-lg border border-slate-800/80 bg-[#0E1626] p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-100">
                        {decision.issue}
                      </span>
                      <span className="font-mono-num rounded bg-slate-800 px-1.5 py-0.5 text-[11px] text-sky-300">
                        {decision.affectedCount} affected
                      </span>
                    </div>
                    <p className="mt-1 text-slate-300">{decision.rule}</p>
                    <p className="mt-1 text-[11px] text-slate-400">
                      Impact: {decision.impact}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {/* Excluded Records */}
          {quality.excludedDetails.length > 0 ? (
            <div>
              <h3 className="mb-2 font-semibold text-slate-200">
                Excluded & Quarantined Records
              </h3>
              <div className="space-y-2">
                {quality.excludedDetails.map((ex) => (
                  <div
                    key={`${ex.index}-${ex.reason}`}
                    className="rounded-lg border border-rose-500/25 bg-rose-500/[0.04] p-3"
                  >
                    <div className="flex flex-wrap items-center gap-2 font-mono-num">
                      <Badge variant="critical">
                        {ex.reason.replaceAll("_", " ")}
                      </Badge>
                      <span className="text-slate-200">
                        Raw index #{ex.index} · {ex.date ?? "unknown date"} ·{" "}
                        {ex.rawService ?? "unknown service"}
                      </span>
                    </div>
                    <p className="mt-1.5 text-slate-300">{ex.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {/* Field-Level Anomalies */}
          {quality.fieldAnomalies.length > 0 ? (
            <div>
              <h3 className="mb-2 font-semibold text-slate-200">
                Field-Level Adjustments & Missing Values
              </h3>
              <div className="overflow-x-auto rounded-lg border border-slate-800/80">
                <table className="w-full min-w-[600px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 bg-[#0E1626] text-[11px] uppercase tracking-wider text-slate-400">
                      <th className="px-3 py-2">Date</th>
                      <th className="px-3 py-2">Service</th>
                      <th className="px-3 py-2">Field</th>
                      <th className="px-3 py-2">Raw Value</th>
                      <th className="px-3 py-2">Action Taken</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 bg-[#0E1626]/60">
                    {quality.fieldAnomalies.map((anom) => (
                      <tr key={`${anom.index}-${anom.field}`}>
                        <td className="px-3 py-2 font-mono-num text-slate-300">
                          {anom.date}
                        </td>
                        <td className="px-3 py-2 font-medium text-slate-200">
                          {anom.service}
                        </td>
                        <td className="px-3 py-2 font-mono-num text-sky-300">
                          {anom.field}
                        </td>
                        <td className="px-3 py-2 font-mono-num text-amber-300">
                          {String(anom.rawValue)}
                        </td>
                        <td className="px-3 py-2 text-slate-300">
                          {anom.action}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}
