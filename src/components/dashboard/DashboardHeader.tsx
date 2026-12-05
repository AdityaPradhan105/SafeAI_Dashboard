"use client";

import { Activity, Calendar, Database, RefreshCw, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { formatDateRange } from "@/lib/utils/date";
import { formatTimestampUtc } from "@/lib/utils/format";
import type { DataQualitySummary } from "@/types/usage";

interface DashboardHeaderProps {
  activeStartDate: string | null;
  activeEndDate: string | null;
  activeDays: number;
  datasetLoadedAt: string | null;
  quality: DataQualitySummary | null;
  isRefreshing: boolean;
  onRefresh: () => void;
}

export function DashboardHeader({
  activeStartDate,
  activeEndDate,
  activeDays,
  datasetLoadedAt,
  quality,
  isRefreshing,
  onRefresh,
}: DashboardHeaderProps) {
  const periodLabel =
    activeStartDate && activeEndDate
      ? `${formatDateRange(activeStartDate, activeEndDate)} · ${activeDays}d`
      : "No reporting window";

  const hasExclusionsOrFlags =
    quality !== null &&
    (quality.excludedRecords > 0 ||
      quality.nullLatencyCount > 0 ||
      quality.negativeCostExcludedCount > 0);

  const fieldFlagsCount = quality
    ? quality.nullLatencyCount + quality.negativeCostExcludedCount
    : 0;

  return (
    <header className="border-b border-slate-800/80 bg-[#0A111F]/90 backdrop-blur-sm">
      <div className="mx-auto flex max-w-[1440px] flex-col gap-4 px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
        <div className="flex items-start gap-3.5 sm:items-center">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-sky-400/25 bg-sky-500/10 text-sky-400">
            <Activity className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-lg font-semibold tracking-tight text-slate-50 sm:text-xl">
                ServicePulse
              </h1>
              <span className="hidden text-slate-600 sm:inline">/</span>
              <span className="text-sm font-medium text-sky-300/90">
                Operations Overview
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-400">
              Operational clarity. Actionable insights.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <Badge variant="neutral" className="py-1 font-mono-num">
            <Calendar className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
            <span>{periodLabel}</span>
          </Badge>

          {quality ? (
            <a
              href="#data-quality"
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-700/80 bg-slate-800/70 px-2.5 py-1 text-xs font-medium text-slate-300 transition hover:border-slate-600 hover:text-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
              title="Jump to data quality audit summary"
            >
              {hasExclusionsOrFlags ? (
                <Database
                  className="h-3.5 w-3.5 text-amber-400"
                  aria-hidden="true"
                />
              ) : (
                <ShieldCheck
                  className="h-3.5 w-3.5 text-emerald-400"
                  aria-hidden="true"
                />
              )}
              <span className="tabular-nums">
                {quality.validRecords}/{quality.totalRecordsInspected} valid
                {quality.excludedRecords > 0
                  ? ` · ${quality.excludedRecords} excluded`
                  : ""}
                {fieldFlagsCount > 0 ? ` · ${fieldFlagsCount} field flags` : ""}
              </span>
            </a>
          ) : null}

          {datasetLoadedAt ? (
            <span
              className="hidden items-center gap-1.5 rounded-full border border-slate-800 bg-slate-900/80 px-2.5 py-1 text-slate-400 xl:inline-flex"
              title={`Server dataset loaded at ${datasetLoadedAt}`}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              <span>Loaded {formatTimestampUtc(datasetLoadedAt)}</span>
            </span>
          ) : null}

          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            aria-label="Refresh usage dataset from server"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-sky-500/40 hover:bg-slate-800 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 text-sky-400 ${isRefreshing ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            <span>{isRefreshing ? "Refreshing" : "Refresh"}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
