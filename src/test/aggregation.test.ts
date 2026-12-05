import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildDailySeries,
  buildServiceAggregates,
  buildUsageSummary,
  computeMetricDelta,
  filterDatasetRecords,
  resolvePeriodComparison,
} from "@/lib/data/aggregations";
import { loadNormalizedDataset } from "@/lib/data/loader";
import { normalizeDataset } from "@/lib/data/normalize";
import type { UsageQueryFilters } from "@/types/usage";

const DEFAULT_FILTERS: UsageQueryFilters = {
  services: [],
  startDate: null,
  endDate: null,
  search: "",
};

describe("Aggregations & Period Comparisons", () => {
  const dataset = loadNormalizedDataset({
    filePath: path.join(process.cwd(), "data", "service-usage.json"),
    forceRefresh: true,
  });

  it("matches exact independently calculated KPI totals across all 239 valid records", () => {
    const filtered = filterDatasetRecords(dataset.records, DEFAULT_FILTERS);
    const comparison = resolvePeriodComparison(
      { minDate: dataset.minDate, maxDate: dataset.maxDate },
      DEFAULT_FILTERS,
    );
    const serviceAggs = buildServiceAggregates(
      dataset,
      filtered,
      DEFAULT_FILTERS,
      comparison,
    );
    const summary = buildUsageSummary(
      dataset,
      filtered,
      serviceAggs,
      DEFAULT_FILTERS,
      comparison,
    );

    expect(summary.recordCount).toBe(239);
    expect(summary.calendarDays).toBe(30);
    expect(summary.totalRequests).toBe(44229319);
    expect(summary.totalErrors).toBe(167518);
    expect(summary.totalCostUsd).toBe(16713.25);
    expect(summary.costExcludedDays).toBe(1);
    expect(summary.p95ExcludedDays).toBe(2);
    expect(summary.topServiceByRequests?.service).toBe("web-gateway");
    expect(summary.topServiceByRequests?.value).toBe(15859181);
    expect(summary.topServiceByRequests?.observedDays).toBe(29);

    // Full 30-day window falls back to equal 15d vs 15d split (Oct 16-30 vs Oct 1-15)
    expect(comparison?.mode).toBe("intra_period_split");
    expect(comparison?.current).toEqual({
      start: "2026-10-16",
      end: "2026-10-30",
      days: 15,
    });
    expect(comparison?.baseline).toEqual({
      start: "2026-10-01",
      end: "2026-10-15",
      days: 15,
    });
  });

  it("computes web-gateway averages over 29 observed days and matched-denominator cost per 1k for search", () => {
    const filtered = filterDatasetRecords(dataset.records, DEFAULT_FILTERS);
    const comparison = resolvePeriodComparison(
      { minDate: dataset.minDate, maxDate: dataset.maxDate },
      DEFAULT_FILTERS,
    );
    const serviceAggs = buildServiceAggregates(
      dataset,
      filtered,
      DEFAULT_FILTERS,
      comparison,
    );

    const webGateway = serviceAggs.find((s) => s.service === "web-gateway");
    expect(webGateway).toBeDefined();
    expect(webGateway?.observedDays).toBe(29);
    expect(webGateway?.expectedDays).toBe(30);
    expect(webGateway?.avgDailyRequests).toBeCloseTo(15859181 / 29, 2);

    const searchSvc = serviceAggs.find((s) => s.service === "search");
    expect(searchSvc).toBeDefined();
    expect(searchSvc?.costObservedDays).toBe(29);
    expect(searchSvc?.totalCostUsd).toBe(3314.21);
    // Matched requests exclude 2026-10-09 (273,809 req) where cost_usd was negative/excluded
    expect(searchSvc?.costPer1kRequests).toBeCloseTo(
      (3314.21 / (6930654 - 273809)) * 1000,
      4,
    );
    expect(searchSvc?.trend).toBe("degrading");
  });

  it("filters by date range and uses preceding_period comparison when prior window exists", () => {
    const filters: UsageQueryFilters = {
      services: ["search"],
      startDate: "2026-10-24",
      endDate: "2026-10-30",
      search: "",
    };

    const filtered = filterDatasetRecords(dataset.records, filters);
    expect(filtered).toHaveLength(7);
    expect(filtered.every((r) => r.service === "search")).toBe(true);

    const comparison = resolvePeriodComparison(
      { minDate: dataset.minDate, maxDate: dataset.maxDate },
      filters,
    );
    expect(comparison?.mode).toBe("preceding_period");
    expect(comparison?.baseline).toEqual({
      start: "2026-10-17",
      end: "2026-10-23",
      days: 7,
    });

    const serviceAggs = buildServiceAggregates(
      dataset,
      filtered,
      filters,
      comparison,
    );
    expect(serviceAggs).toHaveLength(1);
    expect(serviceAggs[0].errorRateChangePct).toBeGreaterThan(100);
    expect(serviceAggs[0].p95ChangePct).toBeGreaterThan(100);
  });

  it("filters by region or substring search and produces sorted daily series", () => {
    const filters: UsageQueryFilters = {
      services: [],
      startDate: "2026-10-01",
      endDate: "2026-10-05",
      search: "eu-west-1",
    };

    const filtered = filterDatasetRecords(dataset.records, filters);
    expect(filtered).toHaveLength(5);
    expect(filtered.every((r) => r.service === "reports")).toBe(true);

    const daily = buildDailySeries(filtered);
    expect(daily.map((d) => d.date)).toEqual([
      "2026-10-01",
      "2026-10-02",
      "2026-10-03",
      "2026-10-04",
      "2026-10-05",
    ]);
  });

  it("never produces Infinity or fake percentage change when baseline is zero or unavailable", () => {
    const zeroBaseline = computeMetricDelta(500, 0, true);
    expect(zeroBaseline.percentChange).toBeNull();
    expect(zeroBaseline.absoluteChange).toBe(500);
    expect(zeroBaseline.baselineAvailable).toBe(true);
    expect(zeroBaseline.reasonIfUnavailable).toContain("zero");

    const missingBaseline = computeMetricDelta(500, null, false);
    expect(missingBaseline.percentChange).toBeNull();
    expect(missingBaseline.baselineAvailable).toBe(false);
  });

  it("handles empty datasets and empty filter matches cleanly", () => {
    const emptyDataset = normalizeDataset([]);
    const summary = buildUsageSummary(
      emptyDataset,
      [],
      [],
      DEFAULT_FILTERS,
      null,
    );
    expect(summary.totalRequests).toBe(0);
    expect(summary.avgDailyRequests).toBeNull();
    expect(summary.overallErrorRate).toBeNull();
    expect(summary.totalCostUsd).toBeNull();
    expect(summary.topServiceByRequests).toBeNull();
  });
});
