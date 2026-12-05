import {
  addDaysIso,
  diffDaysInclusive,
  getDayMetadata,
} from "@/lib/utils/date";
import type {
  MetricDelta,
  NormalizedDataset,
  NormalizedUsageRecord,
  PeriodComparisonMeta,
  ServiceAggregate,
  ServiceTrend,
  TopServiceSummary,
  UsageQueryFilters,
  UsageSummaryMetrics,
  DailyAggregate,
} from "@/types/usage";

export function filterDatasetRecords(
  records: NormalizedUsageRecord[],
  filters: UsageQueryFilters,
): NormalizedUsageRecord[] {
  const serviceSet =
    filters.services.length > 0 ? new Set(filters.services) : null;
  const searchLower = filters.search.trim().toLowerCase();

  return records.filter((record) => {
    if (serviceSet && !serviceSet.has(record.service)) {
      return false;
    }
    if (filters.startDate && record.date < filters.startDate) {
      return false;
    }
    if (filters.endDate && record.date > filters.endDate) {
      return false;
    }
    if (searchLower !== "") {
      const matchesService = record.service.toLowerCase().includes(searchLower);
      const matchesRegion = record.region.toLowerCase().includes(searchLower);
      const matchesDate = record.date.includes(searchLower);
      if (!matchesService && !matchesRegion && !matchesDate) {
        return false;
      }
    }
    return true;
  });
}

export function resolvePeriodComparison(
  datasetBounds: { minDate: string | null; maxDate: string | null },
  filters: UsageQueryFilters,
): PeriodComparisonMeta | null {
  const effectiveStart = filters.startDate ?? datasetBounds.minDate;
  const effectiveEnd = filters.endDate ?? datasetBounds.maxDate;

  if (!effectiveStart || !effectiveEnd || effectiveEnd < effectiveStart) {
    return null;
  }

  const days = diffDaysInclusive(effectiveStart, effectiveEnd);
  const prevEnd = addDaysIso(effectiveStart, -1);
  const prevStart = addDaysIso(effectiveStart, -days);

  if (datasetBounds.minDate && prevStart >= datasetBounds.minDate) {
    return {
      mode: "preceding_period",
      current: { start: effectiveStart, end: effectiveEnd, days },
      baseline: { start: prevStart, end: prevEnd, days },
      label: `vs. prior ${days}d (${prevStart} to ${prevEnd})`,
    };
  }

  if (days >= 6) {
    const half = Math.floor(days / 2);
    const currentStart = addDaysIso(effectiveEnd, -(half - 1));
    const baselineEnd = addDaysIso(currentStart, -1);
    const baselineStart = addDaysIso(baselineEnd, -(half - 1));

    return {
      mode: "intra_period_split",
      current: { start: currentStart, end: effectiveEnd, days: half },
      baseline: { start: baselineStart, end: baselineEnd, days: half },
      label: `Recent ${half}d vs. prior ${half}d (${currentStart}–${effectiveEnd} vs. ${baselineStart}–${baselineEnd})`,
    };
  }

  return {
    mode: "unavailable",
    current: { start: effectiveStart, end: effectiveEnd, days },
    baseline: null,
    label: "Baseline comparison unavailable for this window",
  };
}

export function computeMetricDelta(
  currentValue: number | null,
  baselineValue: number | null,
  baselineAvailable: boolean,
): MetricDelta {
  if (!baselineAvailable || currentValue === null || baselineValue === null) {
    return {
      currentValue,
      baselineValue,
      percentChange: null,
      absoluteChange: null,
      baselineAvailable: false,
      reasonIfUnavailable:
        "No valid baseline period available for comparison.",
    };
  }

  const absoluteChange = currentValue - baselineValue;
  if (baselineValue === 0) {
    return {
      currentValue,
      baselineValue,
      percentChange: null,
      absoluteChange,
      baselineAvailable: true,
      reasonIfUnavailable:
        "Baseline value is zero; percentage change omitted.",
    };
  }

  const percentChange = (absoluteChange / Math.abs(baselineValue)) * 100;
  return {
    currentValue,
    baselineValue,
    percentChange,
    absoluteChange,
    baselineAvailable: true,
    reasonIfUnavailable: null,
  };
}

interface CoreMetrics {
  observedDays: number;
  totalRequests: number;
  avgDailyRequests: number | null;
  totalErrors: number;
  overallErrorRate: number | null;
  totalCostUsd: number | null;
  avgDailyCostUsd: number | null;
  costExcludedDays: number;
  costPer1kRequests: number | null;
  weightedAvgP95Ms: number | null;
  p95ExcludedDays: number;
}

function computeCoreMetrics(records: NormalizedUsageRecord[]): CoreMetrics {
  if (records.length === 0) {
    return {
      observedDays: 0,
      totalRequests: 0,
      avgDailyRequests: null,
      totalErrors: 0,
      overallErrorRate: null,
      totalCostUsd: null,
      avgDailyCostUsd: null,
      costExcludedDays: 0,
      costPer1kRequests: null,
      weightedAvgP95Ms: null,
      p95ExcludedDays: 0,
    };
  }

  const distinctDates = new Set<string>();
  const costDates = new Set<string>();
  let totalRequests = 0;
  let totalErrors = 0;
  let totalCost = 0;
  let costObservedCount = 0;
  let costExcludedDays = 0;
  let costMatchedRequests = 0;
  let weightedP95Sum = 0;
  let weightedP95Req = 0;
  let p95ExcludedDays = 0;

  for (const r of records) {
    distinctDates.add(r.date);
    totalRequests += r.requests;
    totalErrors += r.errors;

    if (r.costUsd !== null) {
      totalCost += r.costUsd;
      costObservedCount += 1;
      costDates.add(r.date);
      costMatchedRequests += r.requests;
    } else {
      costExcludedDays += 1;
    }

    if (r.p95Ms !== null) {
      weightedP95Sum += r.p95Ms * r.requests;
      weightedP95Req += r.requests;
    } else {
      p95ExcludedDays += 1;
    }
  }

  const observedDays = distinctDates.size;
  const roundedCost =
    costObservedCount > 0 ? Math.round(totalCost * 100) / 100 : null;

  return {
    observedDays,
    totalRequests,
    avgDailyRequests: observedDays > 0 ? totalRequests / observedDays : null,
    totalErrors,
    overallErrorRate: totalRequests > 0 ? totalErrors / totalRequests : null,
    totalCostUsd: roundedCost,
    avgDailyCostUsd:
      roundedCost !== null && costDates.size > 0
        ? roundedCost / costDates.size
        : null,
    costExcludedDays,
    costPer1kRequests:
      roundedCost !== null && costMatchedRequests > 0
        ? (roundedCost / costMatchedRequests) * 1000
        : null,
    weightedAvgP95Ms:
      weightedP95Req > 0 ? weightedP95Sum / weightedP95Req : null,
    p95ExcludedDays,
  };
}

function getComparisonRecordWindows(
  dataset: NormalizedDataset,
  filteredRecords: NormalizedUsageRecord[],
  filters: UsageQueryFilters,
  comparison: PeriodComparisonMeta | null,
): {
  currentWindowRecords: NormalizedUsageRecord[];
  baselineWindowRecords: NormalizedUsageRecord[];
  baselineAvailable: boolean;
} {
  if (!comparison || comparison.mode === "unavailable" || !comparison.baseline) {
    return {
      currentWindowRecords: [],
      baselineWindowRecords: [],
      baselineAvailable: false,
    };
  }

  const currentRange = comparison.current;
  const baselineRange = comparison.baseline;

  if (comparison.mode === "preceding_period") {
    const baselineRecords = filterDatasetRecords(dataset.records, {
      ...filters,
      startDate: baselineRange.start,
      endDate: baselineRange.end,
    });
    return {
      currentWindowRecords: filteredRecords,
      baselineWindowRecords: baselineRecords,
      baselineAvailable: baselineRecords.length > 0 && filteredRecords.length > 0,
    };
  }

  const currentWindowRecords = filteredRecords.filter(
    (r) => r.date >= currentRange.start && r.date <= currentRange.end,
  );
  const baselineWindowRecords = filteredRecords.filter(
    (r) => r.date >= baselineRange.start && r.date <= baselineRange.end,
  );

  return {
    currentWindowRecords,
    baselineWindowRecords,
    baselineAvailable:
      currentWindowRecords.length > 0 && baselineWindowRecords.length > 0,
  };
}

export function buildDailySeries(
  records: NormalizedUsageRecord[],
): DailyAggregate[] {
  const byDate = new Map<string, NormalizedUsageRecord[]>();
  for (const record of records) {
    const bucket = byDate.get(record.date);
    if (bucket) {
      bucket.push(record);
    } else {
      byDate.set(record.date, [record]);
    }
  }

  const dates = Array.from(byDate.keys()).sort((a, b) => a.localeCompare(b));
  return dates.map((date) => {
    const dayRecords = byDate.get(date) ?? [];
    const { dayOfWeek, isWeekend } = getDayMetadata(date);

    let requests = 0;
    let errors = 0;
    let costSum = 0;
    let costCount = 0;
    let missingCostCount = 0;
    let p95WeightedSum = 0;
    let p95WeightedReq = 0;
    let missingP95Count = 0;

    const byService: DailyAggregate["byService"] = {};

    for (const r of dayRecords) {
      requests += r.requests;
      errors += r.errors;

      if (r.costUsd !== null) {
        costSum += r.costUsd;
        costCount += 1;
      } else {
        missingCostCount += 1;
      }

      if (r.p95Ms !== null) {
        p95WeightedSum += r.p95Ms * r.requests;
        p95WeightedReq += r.requests;
      } else {
        missingP95Count += 1;
      }

      byService[r.service] = {
        service: r.service,
        requests: r.requests,
        errors: r.errors,
        errorRate: r.errorRate,
        p95Ms: r.p95Ms,
        costUsd: r.costUsd,
      };
    }

    return {
      date,
      dayOfWeek,
      isWeekend,
      requests,
      errors,
      errorRate: requests > 0 ? errors / requests : 0,
      costUsd: costCount > 0 ? Math.round(costSum * 100) / 100 : null,
      weightedP95Ms:
        p95WeightedReq > 0 ? Math.round(p95WeightedSum / p95WeightedReq) : null,
      observedServices: dayRecords.length,
      missingCostCount,
      missingP95Count,
      byService,
    };
  });
}

function classifyServiceTrend(params: {
  recentObservedDays: number;
  baselineObservedDays: number;
  requestsChangePct: number | null;
  errorRateChangePct: number | null;
  recentErrorRate: number | null;
  p95ChangePct: number | null;
  recentAvgP95Ms: number | null;
  baselineAvgP95Ms: number | null;
}): { trend: ServiceTrend; summary: string } {
  if (params.recentObservedDays < 3 || params.baselineObservedDays < 3) {
    return {
      trend: "insufficient_data",
      summary: "Too few observed days for a reliable period comparison.",
    };
  }

  const p95DeltaMs =
    params.recentAvgP95Ms !== null && params.baselineAvgP95Ms !== null
      ? params.recentAvgP95Ms - params.baselineAvgP95Ms
      : 0;

  const hasErrorDegradation =
    params.errorRateChangePct !== null &&
    params.errorRateChangePct >= 50 &&
    (params.recentErrorRate ?? 0) >= 0.01;
  const hasLatencyDegradation =
    params.p95ChangePct !== null &&
    params.p95ChangePct >= 50 &&
    p95DeltaMs >= 50;

  if (hasErrorDegradation || hasLatencyDegradation) {
    return {
      trend: "degrading",
      summary:
        hasErrorDegradation && hasLatencyDegradation
          ? "Error rate and p95 latency degraded sharply in the recent window."
          : hasErrorDegradation
            ? "Error rate rose sharply in the recent window."
            : "p95 latency elevated significantly in the recent window.",
    };
  }

  if (params.requestsChangePct !== null && params.requestsChangePct >= 8) {
    return {
      trend: "rising",
      summary: `Daily request volume increased ${params.requestsChangePct.toFixed(1)}% vs. baseline.`,
    };
  }

  if (params.requestsChangePct !== null && params.requestsChangePct <= -8) {
    return {
      trend: "declining",
      summary: `Daily request volume declined ${Math.abs(params.requestsChangePct).toFixed(1)}% vs. baseline.`,
    };
  }

  return {
    trend: "stable",
    summary: "Volume, error rate, and latency remained within baseline range.",
  };
}

export function buildServiceAggregates(
  dataset: NormalizedDataset,
  filteredRecords: NormalizedUsageRecord[],
  filters: UsageQueryFilters,
  comparison: PeriodComparisonMeta | null,
): ServiceAggregate[] {
  if (filteredRecords.length === 0) {
    return [];
  }

  const effectiveStart = filters.startDate ?? dataset.minDate;
  const effectiveEnd = filters.endDate ?? dataset.maxDate;
  const expectedDays =
    effectiveStart && effectiveEnd && effectiveEnd >= effectiveStart
      ? diffDaysInclusive(effectiveStart, effectiveEnd)
      : new Set(filteredRecords.map((r) => r.date)).size;

  const { currentWindowRecords, baselineWindowRecords, baselineAvailable } =
    getComparisonRecordWindows(dataset, filteredRecords, filters, comparison);

  const byService = new Map<string, NormalizedUsageRecord[]>();
  const recentByService = new Map<string, NormalizedUsageRecord[]>();
  const baselineByService = new Map<string, NormalizedUsageRecord[]>();

  let platformTotalRequests = 0;
  let platformTotalCost = 0;
  let platformHasCost = false;

  for (const r of filteredRecords) {
    platformTotalRequests += r.requests;
    if (r.costUsd !== null) {
      platformTotalCost += r.costUsd;
      platformHasCost = true;
    }
    const list = byService.get(r.service);
    if (list) list.push(r);
    else byService.set(r.service, [r]);
  }

  for (const r of currentWindowRecords) {
    const list = recentByService.get(r.service);
    if (list) list.push(r);
    else recentByService.set(r.service, [r]);
  }

  for (const r of baselineWindowRecords) {
    const list = baselineByService.get(r.service);
    if (list) list.push(r);
    else baselineByService.set(r.service, [r]);
  }

  const results: ServiceAggregate[] = [];

  for (const [service, rows] of byService.entries()) {
    const region = rows[0]?.region ?? dataset.regions[service] ?? "unknown";
    const observedDays = rows.length;

    let totalRequests = 0;
    let totalErrors = 0;
    let p95Sum = 0;
    let p95Count = 0;
    let maxP95Ms: number | null = null;
    let costSum = 0;
    let costCount = 0;
    let costMatchedRequests = 0;

    for (const r of rows) {
      totalRequests += r.requests;
      totalErrors += r.errors;
      if (r.p95Ms !== null) {
        p95Sum += r.p95Ms;
        p95Count += 1;
        maxP95Ms = maxP95Ms === null ? r.p95Ms : Math.max(maxP95Ms, r.p95Ms);
      }
      if (r.costUsd !== null) {
        costSum += r.costUsd;
        costCount += 1;
        costMatchedRequests += r.requests;
      }
    }

    const totalCostUsd =
      costCount > 0 ? Math.round(costSum * 100) / 100 : null;
    const avgDailyRequests =
      observedDays > 0 ? totalRequests / observedDays : null;
    const errorRate = totalRequests > 0 ? totalErrors / totalRequests : 0;
    const avgP95Ms = p95Count > 0 ? p95Sum / p95Count : null;
    const costPer1kRequests =
      totalCostUsd !== null && costMatchedRequests > 0
        ? (totalCostUsd / costMatchedRequests) * 1000
        : null;

    const recentRows = recentByService.get(service) ?? [];
    const baseRows = baselineByService.get(service) ?? [];
    const recentCore = computeCoreMetrics(recentRows);
    const baseCore = computeCoreMetrics(baseRows);

    const hasComparableServiceWindows =
      baselineAvailable &&
      recentRows.length >= 2 &&
      baseRows.length >= 2;

    const recentP95Rows = recentRows.filter((r) => r.p95Ms !== null);
    const baseP95Rows = baseRows.filter((r) => r.p95Ms !== null);
    const recentAvgP95Ms =
      recentP95Rows.length > 0
        ? recentP95Rows.reduce((acc, r) => acc + (r.p95Ms ?? 0), 0) /
          recentP95Rows.length
        : null;
    const baselineAvgP95Ms =
      baseP95Rows.length > 0
        ? baseP95Rows.reduce((acc, r) => acc + (r.p95Ms ?? 0), 0) /
          baseP95Rows.length
        : null;

    const reqDelta = computeMetricDelta(
      recentCore.avgDailyRequests,
      baseCore.avgDailyRequests,
      hasComparableServiceWindows,
    );
    const errDelta = computeMetricDelta(
      recentCore.overallErrorRate,
      baseCore.overallErrorRate,
      hasComparableServiceWindows,
    );
    const p95Delta = computeMetricDelta(
      recentAvgP95Ms,
      baselineAvgP95Ms,
      hasComparableServiceWindows &&
        recentAvgP95Ms !== null &&
        baselineAvgP95Ms !== null,
    );
    const costDelta = computeMetricDelta(
      recentCore.avgDailyCostUsd,
      baseCore.avgDailyCostUsd,
      hasComparableServiceWindows &&
        recentCore.avgDailyCostUsd !== null &&
        baseCore.avgDailyCostUsd !== null,
    );

    const trendInfo = classifyServiceTrend({
      recentObservedDays: recentRows.length,
      baselineObservedDays: baseRows.length,
      requestsChangePct: reqDelta.percentChange,
      errorRateChangePct: errDelta.percentChange,
      recentErrorRate: recentCore.overallErrorRate,
      p95ChangePct: p95Delta.percentChange,
      recentAvgP95Ms,
      baselineAvgP95Ms,
    });

    results.push({
      service,
      region,
      observedDays,
      expectedDays,
      totalRequests,
      requestSharePct:
        platformTotalRequests > 0
          ? (totalRequests / platformTotalRequests) * 100
          : 0,
      avgDailyRequests,
      totalErrors,
      errorRate,
      avgP95Ms,
      maxP95Ms,
      p95ObservedDays: p95Count,
      totalCostUsd,
      costSharePct:
        totalCostUsd !== null && platformHasCost && platformTotalCost > 0
          ? (totalCostUsd / platformTotalCost) * 100
          : null,
      costObservedDays: costCount,
      costPer1kRequests,
      recentAvgDailyRequests: recentCore.avgDailyRequests,
      baselineAvgDailyRequests: baseCore.avgDailyRequests,
      requestsChangePct: reqDelta.percentChange,
      recentErrorRate: recentCore.overallErrorRate,
      baselineErrorRate: baseCore.overallErrorRate,
      errorRateChangePct: errDelta.percentChange,
      recentAvgP95Ms,
      baselineAvgP95Ms,
      p95ChangePct: p95Delta.percentChange,
      recentAvgDailyCostUsd: recentCore.avgDailyCostUsd,
      baselineAvgDailyCostUsd: baseCore.avgDailyCostUsd,
      costChangePct: costDelta.percentChange,
      trend: trendInfo.trend,
      trendSummary: trendInfo.summary,
    });
  }

  return results.sort((a, b) => b.totalRequests - a.totalRequests);
}

export function buildUsageSummary(
  dataset: NormalizedDataset,
  filteredRecords: NormalizedUsageRecord[],
  serviceAggregates: ServiceAggregate[],
  filters: UsageQueryFilters,
  comparison: PeriodComparisonMeta | null,
): UsageSummaryMetrics {
  const core = computeCoreMetrics(filteredRecords);
  const { currentWindowRecords, baselineWindowRecords, baselineAvailable } =
    getComparisonRecordWindows(dataset, filteredRecords, filters, comparison);

  const currentCore = computeCoreMetrics(currentWindowRecords);
  const baselineCore = computeCoreMetrics(baselineWindowRecords);

  const effectiveStart = filters.startDate ?? dataset.minDate;
  const effectiveEnd = filters.endDate ?? dataset.maxDate;
  const calendarDays =
    filteredRecords.length > 0 &&
    effectiveStart &&
    effectiveEnd &&
    effectiveEnd >= effectiveStart
      ? diffDaysInclusive(effectiveStart, effectiveEnd)
      : 0;

  let topServiceByRequests: TopServiceSummary | null = null;
  if (serviceAggregates.length > 0) {
    const topReq = [...serviceAggregates].sort(
      (a, b) => b.totalRequests - a.totalRequests,
    )[0];
    topServiceByRequests = {
      service: topReq.service,
      region: topReq.region,
      value: topReq.totalRequests,
      sharePct: topReq.requestSharePct,
      observedDays: topReq.observedDays,
    };
  }

  let topServiceByCost: TopServiceSummary | null = null;
  const withCost = serviceAggregates.filter((s) => s.totalCostUsd !== null);
  if (withCost.length > 0) {
    const topCost = [...withCost].sort(
      (a, b) => (b.totalCostUsd ?? 0) - (a.totalCostUsd ?? 0),
    )[0];
    topServiceByCost = {
      service: topCost.service,
      region: topCost.region,
      value: topCost.totalCostUsd ?? 0,
      sharePct: topCost.costSharePct ?? 0,
      observedDays: topCost.costObservedDays,
    };
  }

  return {
    recordCount: filteredRecords.length,
    calendarDays,
    observedServiceDays: core.observedDays,
    totalRequests: core.totalRequests,
    avgDailyRequests: core.avgDailyRequests,
    totalErrors: core.totalErrors,
    overallErrorRate: core.overallErrorRate,
    totalCostUsd: core.totalCostUsd,
    costExcludedDays: core.costExcludedDays,
    costPer1kRequests: core.costPer1kRequests,
    weightedAvgP95Ms: core.weightedAvgP95Ms,
    p95ExcludedDays: core.p95ExcludedDays,
    topServiceByRequests,
    topServiceByCost,
    comparison,
    deltas: {
      avgDailyRequests: computeMetricDelta(
        currentCore.avgDailyRequests,
        baselineCore.avgDailyRequests,
        baselineAvailable,
      ),
      errorRate: computeMetricDelta(
        currentCore.overallErrorRate,
        baselineCore.overallErrorRate,
        baselineAvailable,
      ),
      avgDailyCostUsd: computeMetricDelta(
        currentCore.avgDailyCostUsd,
        baselineCore.avgDailyCostUsd,
        baselineAvailable,
      ),
      weightedAvgP95Ms: computeMetricDelta(
        currentCore.weightedAvgP95Ms,
        baselineCore.weightedAvgP95Ms,
        baselineAvailable,
      ),
    },
  };
}
