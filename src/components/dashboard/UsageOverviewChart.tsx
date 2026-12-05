"use client";

import { useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardHeader } from "@/components/ui/Card";
import { getServiceColor } from "@/lib/constants/services";
import { formatShortDate } from "@/lib/utils/date";
import {
  formatCompactNumber,
  formatCurrencyUsd,
  formatInteger,
  formatLatencyMs,
  formatPercent,
} from "@/lib/utils/format";
import type { DailyAggregate } from "@/types/usage";

export type ChartMetric = "requests" | "errorRate" | "p95Ms" | "costUsd";
type ViewMode = "aggregate" | "byService";

interface UsageOverviewChartProps {
  dailySeries: DailyAggregate[];
  activeServices: string[];
  metric: ChartMetric;
  onMetricChange: (metric: ChartMetric) => void;
}

const METRIC_OPTIONS: {
  id: ChartMetric;
  label: string;
  subtitle: string;
}[] = [
  {
    id: "requests",
    label: "Requests",
    subtitle: "Daily request volume across active services",
  },
  {
    id: "errorRate",
    label: "Error Rate",
    subtitle: "Daily error percentage (errors / requests)",
  },
  {
    id: "p95Ms",
    label: "p95 Latency",
    subtitle: "95th-percentile latency in ms (null days omitted)",
  },
  {
    id: "costUsd",
    label: "Cost (USD)",
    subtitle: "Daily metered spend in USD (negative outlier excluded)",
  },
];

function formatYAxisTick(metric: ChartMetric, value: number): string {
  switch (metric) {
    case "requests":
      return formatCompactNumber(value);
    case "errorRate":
      return `${(value * 100).toFixed(1)}%`;
    case "p95Ms":
      return `${Math.round(value)}ms`;
    case "costUsd":
      return `$${Math.round(value)}`;
  }
}

function formatMetricValue(
  metric: ChartMetric,
  value: number | null | undefined,
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "Excluded / N/A";
  }
  switch (metric) {
    case "requests":
      return `${formatInteger(value)} req`;
    case "errorRate":
      return formatPercent(value, 2);
    case "p95Ms":
      return formatLatencyMs(value);
    case "costUsd":
      return formatCurrencyUsd(value);
  }
}

interface ChartPoint extends Record<string, string | number | boolean | null | undefined> {
  date: string;
  dayOfWeek: string;
  isWeekend: boolean;
  requests: number;
  errors: number;
  errorRate: number;
  p95Ms: number | null;
  costUsd: number | null;
  observedServices: number;
  missingCostCount: number;
  missingP95Count: number;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    name?: string;
    value?: number | null;
    color?: string;
    dataKey?: string;
    payload?: ChartPoint;
  }>;
  metric: ChartMetric;
  viewMode: ViewMode;
}

function ChartTooltip({ active, payload, metric, viewMode }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }

  const point = payload[0]?.payload;
  if (!point) return null;

  const sortedEntries = [...payload].sort(
    (a, b) => (Number(b.value) || 0) - (Number(a.value) || 0),
  );

  return (
    <div className="min-w-[210px] rounded-xl border border-slate-700/90 bg-[#0A111F]/95 p-3 text-xs shadow-xl shadow-black/50 backdrop-blur-sm">
      <div className="flex items-center justify-between gap-3 border-b border-slate-800 pb-2">
        <span className="font-semibold text-slate-100">
          {point.dayOfWeek}, {formatShortDate(point.date, true)}
        </span>
        <span className="font-mono-num text-[11px] text-slate-400">
          {point.observedServices} svc
        </span>
      </div>

      <div className="mt-2 space-y-1.5">
        {viewMode === "aggregate" ? (
          <>
            <div className="flex items-center justify-between gap-4">
              <span className="text-slate-400">Requests</span>
              <span className="font-mono-num font-medium text-slate-100">
                {formatInteger(point.requests)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-slate-400">Errors</span>
              <span className="font-mono-num font-medium text-slate-100">
                {formatInteger(point.errors)} ({formatPercent(point.errorRate, 2)})
              </span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-slate-400">Weighted p95</span>
              <span className="font-mono-num font-medium text-slate-100">
                {formatLatencyMs(point.p95Ms)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-slate-400">Metered Cost</span>
              <span className="font-mono-num font-medium text-slate-100">
                {formatCurrencyUsd(point.costUsd)}
              </span>
            </div>
          </>
        ) : (
          sortedEntries.map((entry) => (
            <div
              key={String(entry.dataKey)}
              className="flex items-center justify-between gap-4"
            >
              <span className="flex items-center gap-1.5 text-slate-300">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: entry.color ?? "#38BDF8" }}
                />
                <span>{entry.name}</span>
              </span>
              <span className="font-mono-num font-medium text-slate-100">
                {formatMetricValue(
                  metric,
                  typeof entry.value === "number" ? entry.value : null,
                )}
              </span>
            </div>
          ))
        )}
      </div>

      {point.missingCostCount > 0 || point.missingP95Count > 0 ? (
        <div className="mt-2 border-t border-slate-800 pt-1.5 text-[11px] text-amber-300/90">
          {point.missingCostCount > 0
            ? `${point.missingCostCount} excluded cost entry`
            : ""}
          {point.missingCostCount > 0 && point.missingP95Count > 0 ? " · " : ""}
          {point.missingP95Count > 0
            ? `${point.missingP95Count} null p95 omitted`
            : ""}
        </div>
      ) : null}
    </div>
  );
}

export function UsageOverviewChart({
  dailySeries,
  activeServices,
  metric,
  onMetricChange,
}: UsageOverviewChartProps) {
  const canSplitByService = activeServices.length > 1;
  const [viewMode, setViewMode] = useState<ViewMode>("aggregate");
  const effectiveViewMode: ViewMode = canSplitByService ? viewMode : "aggregate";

  const chartData: ChartPoint[] = dailySeries.map((day) => {
    const point: ChartPoint = {
      date: day.date,
      dayOfWeek: day.dayOfWeek,
      isWeekend: day.isWeekend,
      requests: day.requests,
      errors: day.errors,
      errorRate: day.errorRate,
      p95Ms: day.weightedP95Ms,
      costUsd: day.costUsd,
      observedServices: day.observedServices,
      missingCostCount: day.missingCostCount,
      missingP95Count: day.missingP95Count,
    };

    for (const svc of activeServices) {
      const svcData = day.byService[svc];
      if (!svcData) {
        point[svc] = null;
      } else if (metric === "requests") {
        point[svc] = svcData.requests;
      } else if (metric === "errorRate") {
        point[svc] = svcData.errorRate;
      } else if (metric === "p95Ms") {
        point[svc] = svcData.p95Ms;
      } else {
        point[svc] = svcData.costUsd;
      }
    }
    return point;
  });

  const activeOption =
    METRIC_OPTIONS.find((m) => m.id === metric) ?? METRIC_OPTIONS[0];
  const hasAnyMetricPoint = chartData.some(
    (pt) => pt[metric] !== null && pt[metric] !== undefined,
  );

  const aggregateColor =
    metric === "errorRate"
      ? "#F43F5E"
      : metric === "p95Ms"
        ? "#F59E0B"
        : metric === "costUsd"
          ? "#10B981"
          : "#38BDF8";

  return (
    <Card className="flex flex-col">
      <CardHeader
        title="Usage & Reliability Trend"
        subtitle={activeOption.subtitle}
        action={
          <div className="flex flex-wrap items-center gap-2">
            {canSplitByService ? (
              <div
                className="inline-flex rounded-lg border border-slate-800 bg-[#080D1A] p-0.5"
                role="group"
                aria-label="Chart series mode"
              >
                <button
                  type="button"
                  onClick={() => setViewMode("aggregate")}
                  aria-pressed={effectiveViewMode === "aggregate"}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-sky-400 ${
                    effectiveViewMode === "aggregate"
                      ? "bg-slate-800 text-slate-100"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  Total
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("byService")}
                  aria-pressed={effectiveViewMode === "byService"}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-sky-400 ${
                    effectiveViewMode === "byService"
                      ? "bg-slate-800 text-slate-100"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  By service
                </button>
              </div>
            ) : null}

            <div
              className="inline-flex flex-wrap rounded-lg border border-slate-800 bg-[#080D1A] p-0.5"
              role="tablist"
              aria-label="Chart metric"
            >
              {METRIC_OPTIONS.map((opt) => {
                const selected = metric === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => onMetricChange(opt.id)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-sky-400 ${
                      selected
                        ? "bg-sky-500/20 text-sky-300"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        }
      />

      <div className="px-3 pt-4 pb-3 sm:px-5">
        <div className="h-[320px] w-full">
          {!hasAnyMetricPoint ? (
            <div className="flex h-full items-center justify-center rounded-lg border border-dashed border-slate-800 bg-[#080D1A]/60 px-6 text-center text-xs text-slate-400">
              No valid {activeOption.label} observations in the selected window —
              excluded due to missing or invalid source telemetry.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            {effectiveViewMode === "aggregate" ? (
              <AreaChart
                data={chartData}
                margin={{ top: 10, right: 12, left: 0, bottom: 4 }}
              >
                <defs>
                  <linearGradient id="servicePulseArea" x1="0" y1="0" x2="0" y2="1">
                    <stop
                      offset="0%"
                      stopColor={aggregateColor}
                      stopOpacity={0.28}
                    />
                    <stop
                      offset="95%"
                      stopColor={aggregateColor}
                      stopOpacity={0.02}
                    />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  stroke="#1E293B"
                  strokeDasharray="3 3"
                  vertical={false}
                />
                <XAxis
                  dataKey="date"
                  tickFormatter={(d) => formatShortDate(String(d))}
                  tick={{ fill: "#94A3B8", fontSize: 11 }}
                  axisLine={{ stroke: "#1E293B" }}
                  tickLine={false}
                  minTickGap={24}
                />
                <YAxis
                  tickFormatter={(v) => formatYAxisTick(metric, Number(v))}
                  tick={{ fill: "#94A3B8", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={56}
                />
                <Tooltip
                  content={
                    <ChartTooltip metric={metric} viewMode="aggregate" />
                  }
                />
                <Area
                  type="monotone"
                  dataKey={metric}
                  name={activeOption.label}
                  stroke={aggregateColor}
                  strokeWidth={2.2}
                  fill="url(#servicePulseArea)"
                  connectNulls={false}
                  dot={chartData.length <= 7 ? { r: 3.5, fill: aggregateColor } : false}
                  activeDot={{ r: 5, strokeWidth: 0, fill: aggregateColor }}
                />
              </AreaChart>
            ) : (
              <LineChart
                data={chartData}
                margin={{ top: 10, right: 12, left: 0, bottom: 4 }}
              >
                <CartesianGrid
                  stroke="#1E293B"
                  strokeDasharray="3 3"
                  vertical={false}
                />
                <XAxis
                  dataKey="date"
                  tickFormatter={(d) => formatShortDate(String(d))}
                  tick={{ fill: "#94A3B8", fontSize: 11 }}
                  axisLine={{ stroke: "#1E293B" }}
                  tickLine={false}
                  minTickGap={24}
                />
                <YAxis
                  tickFormatter={(v) => formatYAxisTick(metric, Number(v))}
                  tick={{ fill: "#94A3B8", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={56}
                />
                <Tooltip
                  content={
                    <ChartTooltip metric={metric} viewMode="byService" />
                  }
                />
                <Legend
                  wrapperStyle={{ fontSize: "11px", paddingTop: "8px" }}
                />
                {activeServices.map((svc, idx) => (
                  <Line
                    key={svc}
                    type="monotone"
                    dataKey={svc}
                    name={svc}
                    stroke={getServiceColor(svc, idx)}
                    strokeWidth={2}
                    dot={false}
                    connectNulls={false}
                    activeDot={{ r: 4.5, strokeWidth: 0 }}
                  />
                ))}
              </LineChart>
            )}
            </ResponsiveContainer>
          )}
        </div>
      </div>
    </Card>
  );
}
