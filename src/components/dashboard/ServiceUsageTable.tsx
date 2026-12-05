"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { Badge, type BadgeVariant } from "@/components/ui/Badge";
import { Card, CardHeader } from "@/components/ui/Card";
import { getServiceColor } from "@/lib/constants/services";
import {
  formatCurrencyUsd,
  formatInteger,
  formatLatencyMs,
  formatPercent,
  formatSignedPercent,
} from "@/lib/utils/format";
import type {
  PeriodComparisonMeta,
  ServiceAggregate,
  ServiceTrend,
} from "@/types/usage";

type SortColumn =
  | "service"
  | "observedDays"
  | "totalRequests"
  | "avgDailyRequests"
  | "errorRate"
  | "avgP95Ms"
  | "totalCostUsd"
  | "requestsChangePct"
  | "trend";

type SortDirection = "asc" | "desc";

interface ServiceUsageTableProps {
  services: ServiceAggregate[];
  comparison: PeriodComparisonMeta | null;
  selectedService: string;
  onSelectService: (service: string) => void;
}

const TREND_BADGE: Record<
  ServiceTrend,
  { label: string; variant: BadgeVariant }
> = {
  degrading: { label: "Degrading", variant: "critical" },
  rising: { label: "Rising", variant: "healthy" },
  declining: { label: "Declining", variant: "warning" },
  stable: { label: "Stable", variant: "neutral" },
  insufficient_data: { label: "Insufficient data", variant: "neutral" },
};

const TREND_ORDER: Record<ServiceTrend, number> = {
  degrading: 5,
  rising: 4,
  declining: 3,
  stable: 2,
  insufficient_data: 1,
};

export function ServiceUsageTable({
  services,
  comparison,
  selectedService,
  onSelectService,
}: ServiceUsageTableProps) {
  const [sortCol, setSortCol] = useState<SortColumn>("totalRequests");
  const [sortDir, setSortDir] = useState<SortDirection>("desc");

  function handleSort(column: SortColumn) {
    if (sortCol === column) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortCol(column);
      setSortDir(column === "service" ? "asc" : "desc");
    }
  }

  const sorted = [...services].sort((a, b) => {
    const dir = sortDir === "asc" ? 1 : -1;
    switch (sortCol) {
      case "service":
        return a.service.localeCompare(b.service) * dir;
      case "observedDays":
        return (a.observedDays - b.observedDays) * dir;
      case "totalRequests":
        return (a.totalRequests - b.totalRequests) * dir;
      case "avgDailyRequests":
        return ((a.avgDailyRequests ?? -1) - (b.avgDailyRequests ?? -1)) * dir;
      case "errorRate":
        return (a.errorRate - b.errorRate) * dir;
      case "avgP95Ms":
        return ((a.avgP95Ms ?? -1) - (b.avgP95Ms ?? -1)) * dir;
      case "totalCostUsd":
        return ((a.totalCostUsd ?? -1) - (b.totalCostUsd ?? -1)) * dir;
      case "requestsChangePct":
        return (
          ((a.requestsChangePct ?? -999999) -
            (b.requestsChangePct ?? -999999)) *
          dir
        );
      case "trend":
        return (TREND_ORDER[a.trend] - TREND_ORDER[b.trend]) * dir;
    }
  });

  function renderSortHeader(
    col: SortColumn,
    label: string,
    alignRight = true,
  ) {
    const isActive = sortCol === col;
    return (
      <th
        scope="col"
        aria-sort={
          isActive
            ? sortDir === "asc"
              ? "ascending"
              : "descending"
            : "none"
        }
        className={`px-3 py-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400 ${
          alignRight ? "text-right" : "text-left"
        }`}
      >
        <button
          type="button"
          onClick={() => handleSort(col)}
          className={`inline-flex items-center gap-1 rounded px-1 py-0.5 transition hover:text-slate-100 focus-visible:outline-2 focus-visible:outline-sky-400 ${
            isActive ? "text-sky-300" : ""
          }`}
        >
          <span>{label}</span>
          {isActive ? (
            sortDir === "asc" ? (
              <ArrowUp className="h-3 w-3" aria-hidden="true" />
            ) : (
              <ArrowDown className="h-3 w-3" aria-hidden="true" />
            )
          ) : (
            <ArrowUpDown className="h-3 w-3 opacity-50" aria-hidden="true" />
          )}
        </button>
      </th>
    );
  }

  return (
    <Card>
      <CardHeader
        title="Service Telemetry Breakdown"
        subtitle={
          comparison
            ? `Comparison window: ${comparison.label}`
            : "Per-service operational summary for the selected filters"
        }
        action={
          selectedService !== "all" ? (
            <button
              type="button"
              onClick={() => onSelectService("all")}
              className="rounded-lg border border-slate-700 bg-slate-800/70 px-2.5 py-1 text-xs font-medium text-sky-300 transition hover:text-sky-200 focus-visible:outline-2 focus-visible:outline-sky-400"
            >
              Clear selection ({selectedService})
            </button>
          ) : null
        }
      />

      <div className="overflow-x-auto">
        <table className="w-full min-w-[820px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-slate-800/80 bg-[#0A111F]/70">
              {renderSortHeader("service", "Service", false)}
              {renderSortHeader("observedDays", "Coverage")}
              {renderSortHeader("totalRequests", "Total Requests")}
              {renderSortHeader("avgDailyRequests", "Avg / Day")}
              {renderSortHeader("errorRate", "Error Rate")}
              {renderSortHeader("avgP95Ms", "Avg p95")}
              {renderSortHeader("totalCostUsd", "Metered Cost")}
              {renderSortHeader("requestsChangePct", "Traffic Δ")}
              {renderSortHeader("trend", "Status", false)}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60">
            {sorted.map((svc, idx) => {
              const isSelected = selectedService === svc.service;
              const badge = TREND_BADGE[svc.trend];
              const isIncomplete = svc.observedDays < svc.expectedDays;
              const color = getServiceColor(svc.service, idx);

              return (
                <tr
                  key={svc.service}
                  onClick={() =>
                    onSelectService(isSelected ? "all" : svc.service)
                  }
                  className={`cursor-pointer transition ${
                    isSelected
                      ? "bg-sky-500/10"
                      : "hover:bg-[#131C31]/80"
                  }`}
                >
                  <td className="px-3 py-3 whitespace-nowrap">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: color }}
                      />
                      <div>
                        <div className="font-semibold text-slate-100">
                          {svc.service}
                        </div>
                        <div className="font-mono-num text-[11px] text-slate-400">
                          {svc.region}
                        </div>
                      </div>
                    </div>
                  </td>

                  <td className="px-3 py-3 text-right font-mono-num whitespace-nowrap">
                    <span
                      className={
                        isIncomplete ? "font-medium text-amber-300" : "text-slate-300"
                      }
                      title={
                        isIncomplete
                          ? `Observed ${svc.observedDays} of ${svc.expectedDays} expected days`
                          : undefined
                      }
                    >
                      {svc.observedDays}/{svc.expectedDays}d
                    </span>
                  </td>

                  <td className="px-3 py-3 text-right font-mono-num whitespace-nowrap">
                    <div className="font-semibold text-slate-100">
                      {formatInteger(svc.totalRequests)}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {svc.requestSharePct.toFixed(1)}% share
                    </div>
                  </td>

                  <td className="px-3 py-3 text-right font-mono-num whitespace-nowrap text-slate-200">
                    {formatInteger(svc.avgDailyRequests)}
                  </td>

                  <td className="px-3 py-3 text-right font-mono-num whitespace-nowrap">
                    <div
                      className={`font-medium ${
                        svc.errorRate >= 0.01
                          ? "text-rose-300"
                          : "text-slate-200"
                      }`}
                    >
                      {formatPercent(svc.errorRate, 2)}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {formatInteger(svc.totalErrors)} errs
                    </div>
                  </td>

                  <td className="px-3 py-3 text-right font-mono-num whitespace-nowrap">
                    <div className="text-slate-200">
                      {formatLatencyMs(svc.avgP95Ms)}
                    </div>
                    {svc.p95ChangePct !== null &&
                    Math.abs(svc.p95ChangePct) >= 15 ? (
                      <div
                        className={`text-[11px] ${
                          svc.p95ChangePct > 0
                            ? "text-rose-300"
                            : "text-emerald-300"
                        }`}
                      >
                        {formatSignedPercent(svc.p95ChangePct)}
                      </div>
                    ) : null}
                  </td>

                  <td className="px-3 py-3 text-right font-mono-num whitespace-nowrap">
                    <div className="text-slate-100">
                      {formatCurrencyUsd(svc.totalCostUsd)}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {svc.costPer1kRequests !== null
                        ? `${formatCurrencyUsd(svc.costPer1kRequests)}/1k`
                        : "—"}
                    </div>
                  </td>

                  <td className="px-3 py-3 text-right font-mono-num whitespace-nowrap">
                    {svc.requestsChangePct !== null ? (
                      <span
                        className={
                          svc.requestsChangePct >= 5
                            ? "text-emerald-300"
                            : svc.requestsChangePct <= -5
                              ? "text-amber-300"
                              : "text-slate-300"
                        }
                      >
                        {formatSignedPercent(svc.requestsChangePct)}
                      </span>
                    ) : (
                      <span className="text-slate-500">N/A</span>
                    )}
                  </td>

                  <td
                    className="px-3 py-3 whitespace-nowrap"
                    title={svc.trendSummary}
                  >
                    <Badge variant={badge.variant}>{badge.label}</Badge>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
