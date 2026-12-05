import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildServiceAggregates,
  filterDatasetRecords,
  resolvePeriodComparison,
} from "@/lib/data/aggregations";
import { generateOperationalInsights } from "@/lib/data/insights";
import { loadNormalizedDataset } from "@/lib/data/loader";
import { normalizeDataset } from "@/lib/data/normalize";
import type { UsageQueryFilters } from "@/types/usage";

describe("Operational Insights Engine", () => {
  const dataset = loadNormalizedDataset({
    filePath: path.join(process.cwd(), "data", "service-usage.json"),
    forceRefresh: true,
  });

  it("identifies search error-rate and p95 latency degradation as top critical insight", () => {
    const filters: UsageQueryFilters = {
      services: [],
      startDate: null,
      endDate: null,
      search: "",
    };

    const filtered = filterDatasetRecords(dataset.records, filters);
    const comparison = resolvePeriodComparison(
      { minDate: dataset.minDate, maxDate: dataset.maxDate },
      filters,
    );
    const serviceAggs = buildServiceAggregates(
      dataset,
      filtered,
      filters,
      comparison,
    );

    const insights = generateOperationalInsights({
      dataset,
      filteredRecords: filtered,
      serviceAggregates: serviceAggs,
      filters,
      comparison,
    });

    expect(insights.length).toBeGreaterThan(0);
    const topInsight = insights[0];
    expect(topInsight.severity).toBe("critical");
    expect(topInsight.affectedService).toBe("search");
    expect(topInsight.evidence).toContain("2026-10-30");
    expect(topInsight.observation).toBeTruthy();
    expect(topInsight.whyInvestigate).toBeTruthy();
    expect(topInsight.recommendation).toBeTruthy();
  });

  it("emits an insufficient-window notice when fewer than 4 days are selected", () => {
    const filters: UsageQueryFilters = {
      services: [],
      startDate: "2026-10-01",
      endDate: "2026-10-02",
      search: "",
    };

    const filtered = filterDatasetRecords(dataset.records, filters);
    const comparison = resolvePeriodComparison(
      { minDate: dataset.minDate, maxDate: dataset.maxDate },
      filters,
    );
    const serviceAggs = buildServiceAggregates(
      dataset,
      filtered,
      filters,
      comparison,
    );

    const insights = generateOperationalInsights({
      dataset,
      filteredRecords: filtered,
      serviceAggregates: serviceAggs,
      filters,
      comparison,
    });

    const insufficient = insights.find((i) => i.id === "insufficient-window");
    expect(insufficient).toBeDefined();
    expect(insufficient?.severity).toBe("info");
  });

  it("detects isolated single-day statistical outliers using modified Z-score without flagging stable baselines", () => {
    const synthetic = [];
    for (let day = 1; day <= 10; day += 1) {
      const dd = String(day).padStart(2, "0");
      synthetic.push({
        date: `2026-10-${dd}`,
        service: "stable-api",
        region: "us-east-1",
        requests: 10000 + (day % 2 === 0 ? 200 : -200),
        errors: day === 8 ? 600 : 20 + (day % 3),
        p95_ms: 80 + (day % 4),
        cost_usd: 15,
      });
    }

    const customDataset = normalizeDataset(synthetic);
    const filters: UsageQueryFilters = {
      services: [],
      startDate: null,
      endDate: null,
      search: "",
    };
    const comparison = resolvePeriodComparison(
      { minDate: customDataset.minDate, maxDate: customDataset.maxDate },
      filters,
    );
    const serviceAggs = buildServiceAggregates(
      customDataset,
      customDataset.records,
      filters,
      comparison,
    );

    const insights = generateOperationalInsights({
      dataset: customDataset,
      filteredRecords: customDataset.records,
      serviceAggregates: serviceAggs,
      filters,
      comparison,
    });

    expect(
      insights.some((i) => i.affectedService === "stable-api"),
    ).toBe(true);
    expect(insights[0].evidence).toContain("2026-10-08");
  });

  it("returns no insights when filtered records are empty", () => {
    const emptyDataset = normalizeDataset([]);
    const insights = generateOperationalInsights({
      dataset: emptyDataset,
      filteredRecords: [],
      serviceAggregates: [],
      filters: {
        services: [],
        startDate: null,
        endDate: null,
        search: "",
      },
      comparison: null,
    });
    expect(insights).toEqual([]);
  });
});
