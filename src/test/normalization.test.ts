import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadNormalizedDataset } from "@/lib/data/loader";
import { normalizeDataset } from "@/lib/data/normalize";
import { DatasetValidationError } from "@/lib/data/validation";

describe("Dataset Normalization & Validation", () => {
  it("normalizes the real service-usage.json dataset and documents all discovered anomalies", () => {
    const filePath = path.join(process.cwd(), "data", "service-usage.json");
    const raw = JSON.parse(fs.readFileSync(filePath, "utf8")) as unknown[];
    const dataset = loadNormalizedDataset({ filePath, forceRefresh: true });

    expect(raw).toHaveLength(241);
    expect(dataset.quality.totalRecordsInspected).toBe(241);
    expect(dataset.quality.validRecords).toBe(239);
    expect(dataset.quality.excludedRecords).toBe(2);
    expect(dataset.quality.exactDuplicatesRemoved).toBe(1);
    expect(dataset.quality.conflictingCollisionsQuarantined).toBe(1);
    expect(dataset.quality.invalidRecordsDropped).toBe(0);
    expect(dataset.quality.nullLatencyCount).toBe(2);
    expect(dataset.quality.negativeCostExcludedCount).toBe(1);
    expect(dataset.quality.outOfOrderReorderedCount).toBe(1);

    expect(dataset.minDate).toBe("2026-10-01");
    expect(dataset.maxDate).toBe("2026-10-30");
    expect(dataset.totalCalendarDays).toBe(30);
    expect(dataset.services).toEqual([
      "auth-api",
      "ledger",
      "media-resize",
      "notifications",
      "payments-api",
      "reports",
      "search",
      "web-gateway",
    ]);

    // Missing p95_ms must remain null (never coerced to 0)
    const mediaOct5 = dataset.records.find(
      (r) => r.date === "2026-10-05" && r.service === "media-resize",
    );
    expect(mediaOct5?.p95Ms).toBeNull();
    expect(mediaOct5?.flags).toContain("missing_p95_ms");

    const authOct15 = dataset.records.find(
      (r) => r.date === "2026-10-15" && r.service === "auth-api",
    );
    expect(authOct15?.p95Ms).toBeNull();
    expect(authOct15?.flags).toContain("missing_p95_ms");

    // Negative cost_usd on 2026-10-09 search excluded from costUsd while keeping requests/errors/p95Ms
    const searchOct9 = dataset.records.find(
      (r) => r.date === "2026-10-09" && r.service === "search",
    );
    expect(searchOct9?.requests).toBe(273809);
    expect(searchOct9?.errors).toBe(1695);
    expect(searchOct9?.p95Ms).toBe(248);
    expect(searchOct9?.costUsd).toBeNull();
    expect(searchOct9?.rawCostUsd).toBe(-130.28);
    expect(searchOct9?.flags).toContain("negative_cost_excluded");

    // Exact duplicate on 2026-10-12 payments-api appears only once
    const paymentsOct12 = dataset.records.filter(
      (r) => r.date === "2026-10-12" && r.service === "payments-api",
    );
    expect(paymentsOct12).toHaveLength(1);
    expect(paymentsOct12[0].requests).toBe(92895);

    // Conflicting Payments-API on 2026-10-19 is quarantined rather than corrupting payments-api
    const paymentsOct19 = dataset.records.filter(
      (r) => r.date === "2026-10-19" && r.service === "payments-api",
    );
    expect(paymentsOct19).toHaveLength(1);
    expect(paymentsOct19[0].requests).toBe(95398);

    // Missing web-gateway on 2026-10-19 is explicitly documented
    expect(dataset.quality.missingServiceDates).toEqual([
      { date: "2026-10-19", missingServices: ["web-gateway"] },
    ]);

    // Deterministic chronological sort
    for (let i = 1; i < dataset.records.length; i += 1) {
      const prev = dataset.records[i - 1];
      const curr = dataset.records[i];
      const cmp =
        prev.date.localeCompare(curr.date) ||
        prev.service.localeCompare(curr.service);
      expect(cmp).toBeLessThan(0);
    }
  });

  it("handles empty datasets cleanly without crashing", () => {
    const dataset = normalizeDataset([], "2026-10-31T00:00:00.000Z");
    expect(dataset.records).toEqual([]);
    expect(dataset.services).toEqual([]);
    expect(dataset.minDate).toBeNull();
    expect(dataset.maxDate).toBeNull();
    expect(dataset.quality.totalRecordsInspected).toBe(0);
    expect(dataset.quality.validRecords).toBe(0);
    expect(dataset.quality.excludedRecords).toBe(0);
  });

  it("rejects non-array root JSON structures with a typed error", () => {
    expect(() => normalizeDataset({ records: [] })).toThrow(
      DatasetValidationError,
    );
    expect(() => normalizeDataset(null)).toThrow(DatasetValidationError);
  });

  it("excludes invalid dates, negative counts, missing fields, and parses valid numeric strings", () => {
    const fixture = [
      "not-an-object",
      {
        date: "2026-02-30", // invalid calendar date
        service: "auth-api",
        region: "ap-south-1",
        requests: 100,
        errors: 1,
        p95_ms: 50,
        cost_usd: 1.5,
      },
      {
        date: "2026-10-01",
        service: "   ",
        region: "ap-south-1",
        requests: 100,
        errors: 1,
        p95_ms: 50,
        cost_usd: 1.5,
      },
      {
        date: "2026-10-01",
        service: "auth-api",
        region: "ap-south-1",
        requests: -10,
        errors: 1,
        p95_ms: 50,
        cost_usd: 1.5,
      },
      {
        date: "2026-10-01",
        service: " Auth-API ",
        region: "AP-SOUTH-1",
        requests: "1500",
        errors: "3",
        p95_ms: "88.5",
        cost_usd: "12.456",
      },
    ];

    const dataset = normalizeDataset(fixture, "2026-10-31T00:00:00.000Z");
    expect(dataset.quality.totalRecordsInspected).toBe(5);
    expect(dataset.quality.validRecords).toBe(1);
    expect(dataset.quality.invalidRecordsDropped).toBe(4);
    expect(dataset.quality.caseNormalizedCount).toBe(1);

    const record = dataset.records[0];
    expect(record.service).toBe("auth-api");
    expect(record.region).toBe("ap-south-1");
    expect(record.requests).toBe(1500);
    expect(record.errors).toBe(3);
    expect(record.p95Ms).toBe(88.5);
    expect(record.costUsd).toBe(12.46);
    expect(record.flags).toContain("service_case_normalized");
  });

  it("does not expose server filesystem paths when a dataset file cannot be found", () => {
    const secretPath = "/internal/secret/path/missing.json";
    try {
      loadNormalizedDataset({ filePath: secretPath, forceRefresh: true });
      expect.unreachable("Expected DatasetValidationError");
    } catch (err) {
      expect(err).toBeInstanceOf(DatasetValidationError);
      expect((err as Error).message).not.toContain(secretPath);
    }
  });
});
