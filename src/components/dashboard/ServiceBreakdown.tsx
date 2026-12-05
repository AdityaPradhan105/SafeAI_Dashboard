"use client";

import { useState } from "react";
import { Card, CardHeader } from "@/components/ui/Card";
import { getServiceColor } from "@/lib/constants/services";
import {
  formatCompactNumber,
  formatCurrencyUsd,
  formatPercent,
} from "@/lib/utils/format";
import type { ServiceAggregate } from "@/types/usage";

type BreakdownMetric = "requests" | "costUsd" | "errors";

interface ServiceBreakdownProps {
  services: ServiceAggregate[];
  selectedService: string;
  onSelectService: (service: string) => void;
}

export function ServiceBreakdown({
  services,
  selectedService,
  onSelectService,
}: ServiceBreakdownProps) {
  const [mode, setMode] = useState<BreakdownMetric>("requests");

  const sorted = [...services].sort((a, b) => {
    if (mode === "costUsd") {
      return (b.totalCostUsd ?? 0) - (a.totalCostUsd ?? 0);
    }
    if (mode === "errors") {
      return b.totalErrors - a.totalErrors;
    }
    return b.totalRequests - a.totalRequests;
  });

  const maxVal = sorted.reduce((max, item) => {
    const val =
      mode === "costUsd"
        ? (item.totalCostUsd ?? 0)
        : mode === "errors"
          ? item.totalErrors
          : item.totalRequests;
    return Math.max(max, val);
  }, 0);

  const totalErrorsAll = sorted.reduce((acc, s) => acc + s.totalErrors, 0);

  return (
    <Card className="flex flex-col">
      <CardHeader
        title="Service Distribution"
        subtitle="Click a service to isolate its telemetry"
        action={
          <div
            className="inline-flex rounded-lg border border-slate-800 bg-[#080D1A] p-0.5"
            role="group"
            aria-label="Breakdown ranking metric"
          >
            {(
              [
                { id: "requests", label: "Requests" },
                { id: "costUsd", label: "Cost" },
                { id: "errors", label: "Errors" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMode(opt.id)}
                aria-pressed={mode === opt.id}
                className={`rounded-md px-2 py-1 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-sky-400 ${
                  mode === opt.id
                    ? "bg-sky-500/20 text-sky-300"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        }
      />

      <div className="flex-1 space-y-2 p-4">
        {sorted.map((svc, idx) => {
          const val =
            mode === "costUsd"
              ? (svc.totalCostUsd ?? 0)
              : mode === "errors"
                ? svc.totalErrors
                : svc.totalRequests;
          const barPct = maxVal > 0 ? Math.max(2, (val / maxVal) * 100) : 0;

          const sharePct =
            mode === "costUsd"
              ? (svc.costSharePct ?? 0)
              : mode === "errors"
                ? totalErrorsAll > 0
                  ? (svc.totalErrors / totalErrorsAll) * 100
                  : 0
                : svc.requestSharePct;

          const formattedVal =
            mode === "costUsd"
              ? formatCurrencyUsd(svc.totalCostUsd)
              : mode === "errors"
                ? `${formatCompactNumber(svc.totalErrors)} (${formatPercent(svc.errorRate, 2)})`
                : formatCompactNumber(svc.totalRequests);

          const isSelected = selectedService === svc.service;
          const color = getServiceColor(svc.service, idx);

          return (
            <button
              key={svc.service}
              type="button"
              onClick={() =>
                onSelectService(isSelected ? "all" : svc.service)
              }
              aria-pressed={isSelected}
              className={`group w-full rounded-lg border px-3 py-2 text-left transition focus-visible:outline-2 focus-visible:outline-sky-400 ${
                isSelected
                  ? "border-sky-500/50 bg-sky-500/10"
                  : "border-transparent bg-[#0A111F]/70 hover:border-slate-700/80 hover:bg-[#131C31]"
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: color }}
                  />
                  <span className="truncate font-medium text-slate-100">
                    {svc.service}
                  </span>
                  {svc.trend === "degrading" ? (
                    <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-rose-300">
                      Alert
                    </span>
                  ) : null}
                </div>
                <div className="flex shrink-0 items-center gap-2 font-mono-num">
                  <span className="font-semibold text-slate-100">
                    {formattedVal}
                  </span>
                  <span className="w-11 text-right text-[11px] text-slate-400">
                    {sharePct.toFixed(1)}%
                  </span>
                </div>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800/90">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${barPct}%`,
                    backgroundColor: color,
                  }}
                />
              </div>
            </button>
          );
        })}
      </div>
    </Card>
  );
}
