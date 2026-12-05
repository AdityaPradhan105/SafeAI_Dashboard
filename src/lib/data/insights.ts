import { formatCurrencyUsd, formatInteger, formatPercent } from "@/lib/utils/format";
import type {
  NormalizedDataset,
  NormalizedUsageRecord,
  OperationalInsight,
  PeriodComparisonMeta,
  ServiceAggregate,
  UsageQueryFilters,
} from "@/types/usage";

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return (sorted[mid - 1] + sorted[mid]) / 2;
  }
  return sorted[mid];
}

function detectModifiedZScoreOutliers(
  points: { date: string; value: number }[],
  threshold = 3.5,
): { date: string; value: number; zScore: number; medianValue: number }[] {
  if (points.length < 7) return [];
  const vals = points.map((p) => p.value);
  const med = median(vals);
  const deviations = vals.map((v) => Math.abs(v - med));
  const mad = median(deviations);
  const scaledMad = 1.4826 * mad;
  if (scaledMad === 0) return [];

  return points
    .map((p) => ({
      date: p.date,
      value: p.value,
      zScore: (p.value - med) / scaledMad,
      medianValue: med,
    }))
    .filter((item) => item.zScore >= threshold)
    .sort((a, b) => b.zScore - a.zScore);
}

/**
 * Generates transparent, rule-based operational insights strictly backed by observed dataset metrics.
 */
export function generateOperationalInsights(params: {
  dataset: NormalizedDataset;
  filteredRecords: NormalizedUsageRecord[];
  serviceAggregates: ServiceAggregate[];
  filters: UsageQueryFilters;
  comparison: PeriodComparisonMeta | null;
}): OperationalInsight[] {
  const { dataset, filteredRecords, serviceAggregates, filters, comparison } =
    params;

  if (filteredRecords.length === 0 || serviceAggregates.length === 0) {
    return [];
  }

  const insights: OperationalInsight[] = [];
  const distinctDates = Array.from(
    new Set(filteredRecords.map((r) => r.date)),
  ).sort((a, b) => a.localeCompare(b));

  const recordsByService = new Map<string, NormalizedUsageRecord[]>();
  for (const r of filteredRecords) {
    const arr = recordsByService.get(r.service);
    if (arr) arr.push(r);
    else recordsByService.set(r.service, [r]);
  }

  const totalPlatformErrors = filteredRecords.reduce(
    (sum, r) => sum + r.errors,
    0,
  );
  const totalPlatformRequests = filteredRecords.reduce(
    (sum, r) => sum + r.requests,
    0,
  );

  // Rule 0: Insufficient observation window check
  if (distinctDates.length < 4) {
    insights.push({
      id: "insufficient-window",
      severity: "info",
      category: "coverage",
      title: `Limited comparison window (${distinctDates.length} day${distinctDates.length === 1 ? "" : "s"})`,
      affectedService: null,
      observation: `Only ${distinctDates.length} observed calendar day${distinctDates.length === 1 ? "" : "s"} fall within the active filters.`,
      evidence: `${filteredRecords.length} normalized records covering ${distinctDates[0]} to ${distinctDates[distinctDates.length - 1]}.`,
      whyInvestigate:
        "Trend comparisons and statistical outlier thresholds require at least 4–7 days of baseline observations to separate real regressions from daily noise.",
      recommendation:
        "Expand the date range to 7 days or more to evaluate period-over-period shifts and anomaly scores.",
      priorityScore: 25,
    });
  }

  const flaggedServicesForDegradation = new Set<string>();

  // Rule 1: Sustained Reliability & Latency Degradation (period comparison + MAD peak evidence)
  for (const svc of serviceAggregates) {
    const rows = recordsByService.get(svc.service) ?? [];
    const errorChange = svc.errorRateChangePct;
    const p95Change = svc.p95ChangePct;
    const recentErr = svc.recentErrorRate;
    const baseErr = svc.baselineErrorRate;
    const recentP95 = svc.recentAvgP95Ms;
    const baseP95 = svc.baselineAvgP95Ms;

    const hasSubstantialErrIncrease =
      errorChange !== null &&
      errorChange >= 50 &&
      recentErr !== null &&
      recentErr >= 0.01 &&
      svc.totalRequests >= 1000;

    const p95DiffMs =
      recentP95 !== null && baseP95 !== null ? recentP95 - baseP95 : 0;
    const hasSubstantialP95Increase =
      p95Change !== null && p95Change >= 50 && p95DiffMs >= 50;

    const errOutliers = detectModifiedZScoreOutliers(
      rows.map((r) => ({ date: r.date, value: r.errorRate })),
      3.5,
    );
    const p95Outliers = detectModifiedZScoreOutliers(
      rows
        .filter((r) => r.p95Ms !== null)
        .map((r) => ({ date: r.date, value: r.p95Ms as number })),
      3.5,
    );

    if (hasSubstantialErrIncrease || hasSubstantialP95Increase) {
      flaggedServicesForDegradation.add(svc.service);
      const peakErrRow = rows.reduce((best, cur) =>
        cur.errorRate > best.errorRate ? cur : best,
      );
      const p95Rows = rows.filter((r) => r.p95Ms !== null);
      const peakP95Row =
        p95Rows.length > 0
          ? p95Rows.reduce((best, cur) =>
              (cur.p95Ms ?? 0) > (best.p95Ms ?? 0) ? cur : best,
            )
          : null;

      const errorSharePct =
        totalPlatformErrors > 0
          ? (svc.totalErrors / totalPlatformErrors) * 100
          : 0;

      const reqDeltaNote =
        svc.requestsChangePct !== null
          ? `Request volume changed ${svc.requestsChangePct >= 0 ? "+" : ""}${svc.requestsChangePct.toFixed(1)}% over the same period.`
          : "Request volume comparison unavailable.";

      insights.push({
        id: `degradation-${svc.service}`,
        severity:
          hasSubstantialErrIncrease && hasSubstantialP95Increase
            ? "critical"
            : "warning",
        category: hasSubstantialErrIncrease ? "reliability" : "latency",
        title: `${svc.service}: ${hasSubstantialErrIncrease && hasSubstantialP95Increase ? "Sharp error-rate and p95 latency degradation" : hasSubstantialErrIncrease ? "Elevated error rate" : "Elevated p95 latency"}`,
        affectedService: svc.service,
        observation: `${svc.service} (${svc.region}) experienced concurrent degradation in the recent window${comparison ? ` (${comparison.current.start} to ${comparison.current.end})` : ""}. ${reqDeltaNote}`,
        evidence: [
          recentErr !== null && baseErr !== null && errorChange !== null
            ? `Error rate rose from ${formatPercent(baseErr)} to ${formatPercent(recentErr)} (+${errorChange.toFixed(1)}%), peaking at ${formatPercent(peakErrRow.errorRate)} (${formatInteger(peakErrRow.errors)} errors) on ${peakErrRow.date}.`
            : null,
          recentP95 !== null && baseP95 !== null && p95Change !== null
            ? `Avg p95 latency climbed from ${Math.round(baseP95)} ms to ${Math.round(recentP95)} ms (+${p95Change.toFixed(1)}%)${peakP95Row ? `, peaking at ${Math.round(peakP95Row.p95Ms ?? 0)} ms on ${peakP95Row.date}` : ""}.`
            : null,
          totalPlatformErrors > 0
            ? `Contributes ${errorSharePct.toFixed(1)}% of all errors in the active view (${formatInteger(svc.totalErrors)} of ${formatInteger(totalPlatformErrors)}).`
            : null,
        ]
          .filter(Boolean)
          .join(" "),
        whyInvestigate:
          svc.requestsChangePct !== null && svc.requestsChangePct <= 5
            ? "Degradation occurred without a corresponding request volume surge, suggesting an internal service regression, resource saturation, or downstream dependency issue rather than organic traffic growth."
            : "Sustained error and latency increases directly affect user experience and upstream services.",
        recommendation: `Inspect ${svc.service} (${svc.region}) error logs, recent deployments, and downstream index/database saturation starting around ${errOutliers[errOutliers.length - 1]?.date ?? p95Outliers[p95Outliers.length - 1]?.date ?? peakErrRow.date}.`,
        priorityScore:
          hasSubstantialErrIncrease && hasSubstantialP95Increase ? 100 : 85,
      });
    } else if (errOutliers.length > 0 || p95Outliers.length > 0) {
      // Single-day or isolated statistical spike without full-period shift
      const topErrOutlier = errOutliers[0];
      const topP95Outlier = p95Outliers[0];
      const useErr =
        topErrOutlier &&
        (!topP95Outlier || topErrOutlier.zScore >= topP95Outlier.zScore);

      if (useErr && topErrOutlier && topErrOutlier.value >= 0.01) {
        insights.push({
          id: `spike-err-${svc.service}`,
          severity: "warning",
          category: "reliability",
          title: `${svc.service}: Single-day error-rate outlier on ${topErrOutlier.date}`,
          affectedService: svc.service,
          observation: `${svc.service} recorded an unusually high error rate on ${topErrOutlier.date} relative to its period median.`,
          evidence: `Error rate reached ${formatPercent(topErrOutlier.value)} vs. median ${formatPercent(topErrOutlier.medianValue)} (modified Z-score ${topErrOutlier.zScore.toFixed(1)}).`,
          whyInvestigate:
            "Isolated error spikes can indicate transient dependency timeouts or partial deployment rollouts.",
          recommendation: `Review ${svc.service} logs and deploy history for ${topErrOutlier.date}.`,
          priorityScore: 70,
        });
      } else if (
        topP95Outlier &&
        topP95Outlier.value - topP95Outlier.medianValue >= 75
      ) {
        insights.push({
          id: `spike-p95-${svc.service}`,
          severity: "warning",
          category: "latency",
          title: `${svc.service}: Latency outlier on ${topP95Outlier.date}`,
          affectedService: svc.service,
          observation: `${svc.service} logged a p95 latency spike on ${topP95Outlier.date} above its typical distribution.`,
          evidence: `p95 latency reached ${Math.round(topP95Outlier.value)} ms vs. median ${Math.round(topP95Outlier.medianValue)} ms (modified Z-score ${topP95Outlier.zScore.toFixed(1)}).`,
          whyInvestigate:
            "Tail-latency outliers degrade downstream SLAs even when request counts remain normal.",
          recommendation: `Check queue depths and cache hit rates for ${svc.service} on ${topP95Outlier.date}.`,
          priorityScore: 68,
        });
      }
    }
  }

  // Rule 2: Significant Volume Growth or Decline (>= 12% daily average change with >= 3 days per window)
  for (const svc of serviceAggregates) {
    if (
      svc.trend === "insufficient_data" ||
      svc.requestsChangePct === null ||
      svc.baselineAvgDailyRequests === null ||
      svc.baselineAvgDailyRequests < 100
    ) {
      continue;
    }

    if (Math.abs(svc.requestsChangePct) >= 12) {
      const isRising = svc.requestsChangePct > 0;
      insights.push({
        id: `volume-${svc.service}`,
        severity: isRising ? "info" : "warning",
        category: "volume",
        title: `${svc.service}: Daily traffic ${isRising ? "increased" : "declined"} ${Math.abs(svc.requestsChangePct).toFixed(1)}%`,
        affectedService: svc.service,
        observation: `${svc.service} averaged ${formatInteger(svc.recentAvgDailyRequests)} requests/day recently compared to ${formatInteger(svc.baselineAvgDailyRequests)} requests/day in the baseline window.`,
        evidence: `${isRising ? "+" : ""}${svc.requestsChangePct.toFixed(1)}% shift in observed-day average requests (${comparison?.label ?? "comparison window"}).`,
        whyInvestigate: isRising
          ? "Sustained traffic growth impacts capacity headroom and metered spend."
          : "Unexpected traffic drops can reflect upstream routing changes, client retries failing, or reduced demand.",
        recommendation: isRising
          ? `Verify autoscaling headroom and cost budget for ${svc.service}.`
          : `Confirm whether reduced ${svc.service} volume aligns with expected client traffic or upstream changes.`,
        priorityScore: 60,
      });
    }
  }

  // Rule 3: Resource Concentration & High Unit-Cost Outliers (only when >= 2 services are visible)
  if (serviceAggregates.length >= 2 && totalPlatformRequests > 0) {
    const byRequests = [...serviceAggregates].sort(
      (a, b) => b.totalRequests - a.totalRequests,
    );
    const leader = byRequests[0];
    const topTwoShare =
      byRequests
        .slice(0, 2)
        .reduce((acc, s) => acc + s.totalRequests, 0) / totalPlatformRequests;

    if (leader.requestSharePct >= 30) {
      insights.push({
        id: `concentration-${leader.service}`,
        severity: "info",
        category: "concentration",
        title: `${leader.service} drives ${leader.requestSharePct.toFixed(1)}% of total requests`,
        affectedService: leader.service,
        observation: `${leader.service} (${leader.region}) is the highest-volume consumer, and the top two services (${byRequests[0].service} and ${byRequests[1].service}) account for ${(topTwoShare * 100).toFixed(1)}% of platform requests.`,
        evidence: `${formatInteger(leader.totalRequests)} requests across ${leader.observedDays} observed days${leader.totalCostUsd !== null ? ` (${formatCurrencyUsd(leader.totalCostUsd)} metered cost, ${leader.costSharePct?.toFixed(1) ?? "—"}% of spend)` : ""}, with ${formatPercent(leader.errorRate)} error rate.`,
        whyInvestigate:
          "High traffic concentration means small latency or reliability regressions in the top consumer disproportionately affect overall platform availability and spend.",
        recommendation: `Track ${leader.service} SLOs closely and monitor missing-day telemetry gaps (${leader.observedDays}/${leader.expectedDays} days observed).`,
        priorityScore: 55,
      });
    }

    // Unit-cost outlier (cost per 1k requests >= 3x platform median across services)
    const servicesWithUnitCost = serviceAggregates.filter(
      (s) => s.costPer1kRequests !== null && s.totalCostUsd !== null,
    );
    if (servicesWithUnitCost.length >= 3) {
      const medianUnitCost = median(
        servicesWithUnitCost.map((s) => s.costPer1kRequests as number),
      );
      const costOutlier = [...servicesWithUnitCost]
        .filter(
          (s) =>
            medianUnitCost > 0 &&
            (s.costPer1kRequests as number) >= medianUnitCost * 3,
        )
        .sort(
          (a, b) =>
            (b.costPer1kRequests ?? 0) - (a.costPer1kRequests ?? 0),
        )[0];

      if (costOutlier && costOutlier.costPer1kRequests !== null) {
        const multiple = costOutlier.costPer1kRequests / medianUnitCost;
        insights.push({
          id: `unit-cost-${costOutlier.service}`,
          severity: "info",
          category: "cost_efficiency",
          title: `${costOutlier.service} has ${multiple.toFixed(1)}x median cost per 1k requests`,
          affectedService: costOutlier.service,
          observation: `${costOutlier.service} (${costOutlier.region}) handles only ${costOutlier.requestSharePct.toFixed(1)}% of total requests yet accounts for ${costOutlier.costSharePct?.toFixed(1) ?? "—"}% of metered cost.`,
          evidence: `Unit cost is ${formatCurrencyUsd(costOutlier.costPer1kRequests)} per 1k requests vs. service median ${formatCurrencyUsd(medianUnitCost)}/1k (${formatCurrencyUsd(costOutlier.totalCostUsd)} total cost; ${costOutlier.avgP95Ms !== null ? `${Math.round(costOutlier.avgP95Ms)} ms avg p95` : "latency N/A"}).`,
          whyInvestigate:
            "High cost per request paired with long execution latency often indicates heavy compute/query workloads that benefit from caching, batching, or async scheduling.",
          recommendation: `Audit ${costOutlier.service} query complexity and caching efficiency if cost optimization is an operational priority.`,
          priorityScore: 45,
        });
      }
    }
  }

  // Rule 4: Data Coverage & Integrity Notice scoped to the active filter range
  const activeStart = filters.startDate ?? dataset.minDate;
  const activeEnd = filters.endDate ?? dataset.maxDate;
  const incompleteServices = serviceAggregates.filter(
    (s) => s.observedDays < s.expectedDays,
  );
  const flaggedNegativeCostInScope = filteredRecords.filter((r) =>
    r.flags.includes("negative_cost_excluded"),
  );
  const flaggedNullP95InScope = filteredRecords.filter((r) =>
    r.flags.includes("missing_p95_ms"),
  );
  const collisionsInScope = dataset.quality.excludedDetails.filter(
    (e) =>
      e.reason === "service_date_collision" &&
      (!activeStart || (e.date !== null && e.date >= activeStart)) &&
      (!activeEnd || (e.date !== null && e.date <= activeEnd)),
  );

  if (
    incompleteServices.length > 0 ||
    flaggedNegativeCostInScope.length > 0 ||
    flaggedNullP95InScope.length > 0 ||
    collisionsInScope.length > 0
  ) {
    const parts: string[] = [];
    if (incompleteServices.length > 0) {
      parts.push(
        `${incompleteServices.map((s) => `${s.service} (${s.observedDays}/${s.expectedDays}d)`).join(", ")} has incomplete daily coverage`,
      );
    }
    if (collisionsInScope.length > 0) {
      parts.push(
        `${collisionsInScope.length} conflicting service-identifier record quarantined (${collisionsInScope.map((c) => `${c.rawService} on ${c.date}`).join(", ")})`,
      );
    }
    if (flaggedNegativeCostInScope.length > 0) {
      parts.push(
        `${flaggedNegativeCostInScope.length} negative cost_usd entry excluded from spend totals (${flaggedNegativeCostInScope.map((r) => `${r.service} ${r.date}`).join(", ")})`,
      );
    }
    if (flaggedNullP95InScope.length > 0) {
      parts.push(
        `${flaggedNullP95InScope.length} null p95_ms record excluded from latency averages (${flaggedNullP95InScope.map((r) => `${r.service} ${r.date}`).join(", ")})`,
      );
    }

    insights.push({
      id: "data-integrity-notice",
      severity: "info",
      category: "data_quality",
      title: "Data-quality exclusions apply to this view",
      affectedService:
        incompleteServices.length === 1 &&
        serviceAggregates.length === 1
          ? incompleteServices[0].service
          : null,
      observation:
        "One or more normalization safeguards modified or excluded flawed raw entries within the active date window.",
      evidence: `${parts.join("; ")}.`,
      whyInvestigate:
        "Understanding excluded telemetry prevents mistaking missing ingestion days or quarantined duplicates for real usage drops.",
      recommendation:
        "Review the Data Quality panel below for exact record-level normalization decisions and raw values.",
      priorityScore: 30,
    });
  }

  return insights.sort((a, b) => b.priorityScore - a.priorityScore);
}
