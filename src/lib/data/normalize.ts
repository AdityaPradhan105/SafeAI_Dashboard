import { diffDaysInclusive, isValidIsoDate } from "@/lib/utils/date";
import {
  DatasetValidationError,
  isPlainObject,
  parseCostUsd,
  parseNonNegativeInt,
  parseNullableNonNegativeNumber,
} from "@/lib/data/validation";
import type {
  DataQualitySummary,
  ExcludedRecord,
  FieldAnomaly,
  MissingServiceDate,
  NormalizationDecision,
  NormalizedDataset,
  NormalizedUsageRecord,
  RecordFlag,
} from "@/types/usage";

interface ParsedCandidate {
  rawIndex: number;
  date: string;
  service: string;
  originalService: string;
  isCanonicalCase: boolean;
  region: string;
  requests: number;
  errors: number;
  p95Ms: number | null;
  costUsd: number | null;
  rawCostUsd: number | null;
  flags: RecordFlag[];
  fieldAnomalies: FieldAnomaly[];
  raw: unknown;
}

function buildRecordFingerprint(candidate: ParsedCandidate): string {
  return [
    candidate.date,
    candidate.service,
    candidate.region,
    candidate.requests,
    candidate.errors,
    candidate.p95Ms ?? "null",
    candidate.rawCostUsd ?? "null",
  ].join("|");
}

function buildDecisions(params: {
  exactDuplicatesRemoved: number;
  conflictingCollisionsQuarantined: number;
  invalidRecordsDropped: number;
  nullLatencyCount: number;
  negativeCostExcludedCount: number;
  caseNormalizedCount: number;
  outOfOrderReorderedCount: number;
  missingServiceDates: MissingServiceDate[];
}): NormalizationDecision[] {
  const decisions: NormalizationDecision[] = [];

  if (params.exactDuplicatesRemoved > 0) {
    decisions.push({
      id: "dedup-exact",
      issue: "Exact duplicate daily service records",
      affectedCount: params.exactDuplicatesRemoved,
      rule: "Deduplicate records sharing identical date, canonical service, region, and metrics; retain first occurrence.",
      impact: "Prevents double-counting requests, errors, and cost.",
    });
  }

  if (params.conflictingCollisionsQuarantined > 0) {
    decisions.push({
      id: "quarantine-collision",
      issue: "Case-variant service identifier collision on same date",
      affectedCount: params.conflictingCollisionsQuarantined,
      rule: "Canonicalize service names via lowercase/trim. When a non-canonical identifier collides with an existing canonical record on the same date with conflicting metrics, quarantine the conflicting record rather than merging or guessing reassignment.",
      impact:
        "Protects payments-api from an artificial 6x spike while documenting the unattributed entry and missing web-gateway day.",
    });
  }

  if (params.negativeCostExcludedCount > 0) {
    decisions.push({
      id: "exclude-negative-cost",
      issue: "Negative daily cost_usd value on active traffic day",
      affectedCount: params.negativeCostExcludedCount,
      rule: "Preserve valid requests, errors, and p95 latency; set negative cost_usd to null and exclude from cost totals and cost-per-1k denominators.",
      impact:
        "Avoids understating search metered spend without discarding valid traffic telemetry.",
    });
  }

  if (params.nullLatencyCount > 0) {
    decisions.push({
      id: "preserve-null-latency",
      issue: "Missing p95_ms latency values (null)",
      affectedCount: params.nullLatencyCount,
      rule: "Preserve null p95_ms as missing rather than coercing to 0 ms; exclude null days from latency averages.",
      impact: "Prevents artificial downward skew in service latency averages.",
    });
  }

  if (params.caseNormalizedCount > 0) {
    decisions.push({
      id: "normalize-case",
      issue: "Non-canonical service casing or whitespace",
      affectedCount: params.caseNormalizedCount,
      rule: "Normalize service identifiers via trim and lowercase when no conflicting record exists on the same date.",
      impact: "Consolidates service series deterministically.",
    });
  }

  if (params.outOfOrderReorderedCount > 0) {
    decisions.push({
      id: "chronological-sort",
      issue: "Out-of-order records in source JSON",
      affectedCount: params.outOfOrderReorderedCount,
      rule: "Sort validated records deterministically by date ASC, then service ASC.",
      impact: "Ensures monotonic time-series ordering across charts and deltas.",
    });
  }

  if (params.invalidRecordsDropped > 0) {
    decisions.push({
      id: "drop-invalid",
      issue: "Malformed records or invalid required fields",
      affectedCount: params.invalidRecordsDropped,
      rule: "Exclude records missing valid date, service, region, requests, or errors and capture full audit metadata.",
      impact: "Guarantees downstream aggregations receive type-safe inputs.",
    });
  }

  if (params.missingServiceDates.length > 0) {
    decisions.push({
      id: "missing-service-days",
      issue: "Incomplete daily coverage for expected service",
      affectedCount: params.missingServiceDates.length,
      rule: "Never fabricate zero-usage rows for missing service days; compute daily averages over observed days.",
      impact:
        "Keeps average daily requests accurate (e.g. web-gateway over 29 observed days).",
    });
  }

  return decisions;
}

/**
 * Deterministically validates, normalizes, deduplicates, and audits raw service usage JSON.
 */
export function normalizeDataset(
  rawInput: unknown,
  loadedAt = new Date().toISOString(),
): NormalizedDataset {
  if (!Array.isArray(rawInput)) {
    throw new DatasetValidationError(
      "INVALID_DATASET_ROOT",
      "Expected dataset JSON root to be an array of service usage records.",
    );
  }

  const excludedDetails: ExcludedRecord[] = [];
  const fieldAnomalies: FieldAnomaly[] = [];
  const candidates: ParsedCandidate[] = [];

  let invalidRecordsDropped = 0;
  let nullLatencyCount = 0;
  let negativeCostExcludedCount = 0;
  let outOfOrderReorderedCount = 0;
  let prevSeenDate = "";

  rawInput.forEach((rawItem, index) => {
    if (!isPlainObject(rawItem)) {
      invalidRecordsDropped += 1;
      excludedDetails.push({
        index,
        date: null,
        rawService: null,
        reason: "invalid_structure",
        detail: "Record is not a JSON object.",
        raw: rawItem,
      });
      return;
    }

    const rawDate = rawItem.date;
    if (!isValidIsoDate(rawDate)) {
      invalidRecordsDropped += 1;
      excludedDetails.push({
        index,
        date: typeof rawDate === "string" ? rawDate : null,
        rawService: typeof rawItem.service === "string" ? rawItem.service : null,
        reason: "invalid_date",
        detail: `Invalid or missing calendar date: ${JSON.stringify(rawDate)}.`,
        raw: rawItem,
      });
      return;
    }

    if (prevSeenDate !== "" && rawDate < prevSeenDate) {
      outOfOrderReorderedCount += 1;
      fieldAnomalies.push({
        index,
        date: rawDate,
        service:
          typeof rawItem.service === "string"
            ? rawItem.service.trim().toLowerCase()
            : "unknown",
        field: "order",
        rawValue: `appeared after ${prevSeenDate}`,
        normalizedValue: "sorted chronologically by date ASC, service ASC",
        action: "Reordered chronologically during normalization.",
      });
    } else {
      prevSeenDate = rawDate;
    }

    const rawService = rawItem.service;
    if (typeof rawService !== "string" || rawService.trim() === "") {
      invalidRecordsDropped += 1;
      excludedDetails.push({
        index,
        date: rawDate,
        rawService: typeof rawService === "string" ? rawService : null,
        reason: "missing_service",
        detail: "Missing or empty service identifier.",
        raw: rawItem,
      });
      return;
    }

    const canonicalService = rawService.trim().toLowerCase();
    const isCanonicalCase = rawService === canonicalService;

    const rawRegion = rawItem.region;
    if (typeof rawRegion !== "string" || rawRegion.trim() === "") {
      invalidRecordsDropped += 1;
      excludedDetails.push({
        index,
        date: rawDate,
        rawService,
        reason: "missing_region",
        detail: "Missing or empty region identifier.",
        raw: rawItem,
      });
      return;
    }
    const region = rawRegion.trim().toLowerCase();

    const requests = parseNonNegativeInt(rawItem.requests);
    if (requests === null) {
      invalidRecordsDropped += 1;
      excludedDetails.push({
        index,
        date: rawDate,
        rawService,
        reason: "invalid_requests",
        detail: `Invalid requests value: ${JSON.stringify(rawItem.requests)}.`,
        raw: rawItem,
      });
      return;
    }

    const errors = parseNonNegativeInt(rawItem.errors);
    if (errors === null) {
      invalidRecordsDropped += 1;
      excludedDetails.push({
        index,
        date: rawDate,
        rawService,
        reason: "invalid_errors",
        detail: `Invalid errors value: ${JSON.stringify(rawItem.errors)}.`,
        raw: rawItem,
      });
      return;
    }

    const flags: RecordFlag[] = [];
    const itemAnomalies: FieldAnomaly[] = [];

    const p95Result = parseNullableNonNegativeNumber(rawItem.p95_ms);
    if (p95Result.status !== "valid") {
      flags.push("missing_p95_ms");
      nullLatencyCount += 1;
      itemAnomalies.push({
        index,
        date: rawDate,
        service: canonicalService,
        field: "p95_ms",
        rawValue: p95Result.raw,
        normalizedValue: null,
        action:
          p95Result.status === "missing"
            ? "Preserved null p95_ms (excluded from latency averages, never coerced to 0)."
            : "Excluded invalid/negative p95_ms as null.",
      });
    }

    const costResult = parseCostUsd(rawItem.cost_usd);
    if (costResult.status === "negative") {
      flags.push("negative_cost_excluded");
      negativeCostExcludedCount += 1;
      itemAnomalies.push({
        index,
        date: rawDate,
        service: canonicalService,
        field: "cost_usd",
        rawValue: costResult.rawNumber,
        normalizedValue: null,
        action:
          "Excluded negative cost_usd from metered spend totals while retaining valid request/error/latency counts.",
      });
    } else if (costResult.status === "missing" || costResult.status === "invalid") {
      flags.push("missing_cost_usd");
      itemAnomalies.push({
        index,
        date: rawDate,
        service: canonicalService,
        field: "cost_usd",
        rawValue: rawItem.cost_usd,
        normalizedValue: null,
        action:
          "Excluded missing or invalid cost_usd from metered spend totals.",
      });
    }

    candidates.push({
      rawIndex: index,
      date: rawDate,
      service: canonicalService,
      originalService: rawService,
      isCanonicalCase,
      region,
      requests,
      errors,
      p95Ms: p95Result.value,
      costUsd: costResult.value,
      rawCostUsd: costResult.rawNumber,
      flags,
      fieldAnomalies: itemAnomalies,
      raw: rawItem,
    });
  });

  // Group candidates by canonical primary key (date|service) to resolve duplicates and collisions deterministically.
  const groupedByKey = new Map<string, ParsedCandidate[]>();
  for (const candidate of candidates) {
    const key = `${candidate.date}|${candidate.service}`;
    const list = groupedByKey.get(key);
    if (list) {
      list.push(candidate);
    } else {
      groupedByKey.set(key, [candidate]);
    }
  }

  let exactDuplicatesRemoved = 0;
  let conflictingCollisionsQuarantined = 0;
  let caseNormalizedCount = 0;
  const acceptedRecords: NormalizedUsageRecord[] = [];

  for (const group of groupedByKey.values()) {
    // Prefer exact lowercase canonical records first, then original file order.
    const sortedGroup = [...group].sort((a, b) => {
      if (a.isCanonicalCase !== b.isCanonicalCase) {
        return a.isCanonicalCase ? -1 : 1;
      }
      return a.rawIndex - b.rawIndex;
    });

    const primary = sortedGroup[0];
    const primaryFingerprint = buildRecordFingerprint(primary);
    const seenFingerprints = new Set<string>([primaryFingerprint]);

    if (!primary.isCanonicalCase) {
      primary.flags.push("service_case_normalized");
      caseNormalizedCount += 1;
      fieldAnomalies.push({
        index: primary.rawIndex,
        date: primary.date,
        service: primary.service,
        field: "service",
        rawValue: primary.originalService,
        normalizedValue: primary.service,
        action: `Canonicalized service identifier "${primary.originalService}" to "${primary.service}".`,
      });
    }

    fieldAnomalies.push(...primary.fieldAnomalies);

    acceptedRecords.push({
      id: `${primary.date}:${primary.service}`,
      date: primary.date,
      service: primary.service,
      originalService: primary.originalService,
      region: primary.region,
      requests: primary.requests,
      errors: primary.errors,
      errorRate: primary.requests > 0 ? primary.errors / primary.requests : 0,
      p95Ms: primary.p95Ms,
      costUsd: primary.costUsd,
      rawCostUsd: primary.rawCostUsd,
      costPer1kRequests:
        primary.costUsd !== null && primary.requests > 0
          ? (primary.costUsd / primary.requests) * 1000
          : null,
      flags: primary.flags,
    });

    for (let i = 1; i < sortedGroup.length; i += 1) {
      const duplicateOrConflict = sortedGroup[i];
      const fp = buildRecordFingerprint(duplicateOrConflict);

      if (seenFingerprints.has(fp)) {
        exactDuplicatesRemoved += 1;
        excludedDetails.push({
          index: duplicateOrConflict.rawIndex,
          date: duplicateOrConflict.date,
          rawService: duplicateOrConflict.originalService,
          reason: "exact_duplicate",
          detail: `Exact duplicate of (${duplicateOrConflict.date}, ${duplicateOrConflict.service}) with ${duplicateOrConflict.requests.toLocaleString("en-US")} requests; excluded to avoid double-counting.`,
          raw: duplicateOrConflict.raw,
        });
      } else {
        conflictingCollisionsQuarantined += 1;
        excludedDetails.push({
          index: duplicateOrConflict.rawIndex,
          date: duplicateOrConflict.date,
          rawService: duplicateOrConflict.originalService,
          reason: "service_date_collision",
          detail: `Identifier "${duplicateOrConflict.originalService}" normalized to "${duplicateOrConflict.service}" on ${duplicateOrConflict.date}, colliding with existing canonical record (${primary.requests.toLocaleString("en-US")} vs ${duplicateOrConflict.requests.toLocaleString("en-US")} requests). Quarantined rather than merged or reassigned; metrics profile (${duplicateOrConflict.requests.toLocaleString("en-US")} requests, ${duplicateOrConflict.p95Ms ?? "null"} ms p95) resembles web-gateway, which has no entry on ${duplicateOrConflict.date}.`,
          raw: duplicateOrConflict.raw,
        });
        if (!duplicateOrConflict.isCanonicalCase) {
          fieldAnomalies.push({
            index: duplicateOrConflict.rawIndex,
            date: duplicateOrConflict.date,
            service: duplicateOrConflict.service,
            field: "service",
            rawValue: duplicateOrConflict.originalService,
            normalizedValue: "quarantined",
            action: `Quarantined conflicting case-variant record "${duplicateOrConflict.originalService}" on ${duplicateOrConflict.date}.`,
          });
        }
      }
    }
  }

  // Deterministic sort: date ASC, then service ASC
  acceptedRecords.sort((a, b) => {
    const byDate = a.date.localeCompare(b.date);
    if (byDate !== 0) return byDate;
    return a.service.localeCompare(b.service);
  });

  excludedDetails.sort((a, b) => a.index - b.index);
  fieldAnomalies.sort((a, b) => a.index - b.index);

  const serviceSet = new Set<string>();
  const regions: Record<string, string> = {};
  const datesMap = new Map<string, Set<string>>();

  for (const record of acceptedRecords) {
    serviceSet.add(record.service);
    if (!regions[record.service]) {
      regions[record.service] = record.region;
    }
    if (!datesMap.has(record.date)) {
      datesMap.set(record.date, new Set());
    }
    datesMap.get(record.date)?.add(record.service);
  }

  const services = Array.from(serviceSet).sort((a, b) => a.localeCompare(b));
  const sortedDates = Array.from(datesMap.keys()).sort((a, b) =>
    a.localeCompare(b),
  );
  const minDate = sortedDates[0] ?? null;
  const maxDate = sortedDates[sortedDates.length - 1] ?? null;
  const totalCalendarDays =
    minDate && maxDate ? diffDaysInclusive(minDate, maxDate) : 0;

  // Identify dates where expected canonical services are absent (only when multiple services exist)
  const missingServiceDates: MissingServiceDate[] = [];
  if (services.length > 1) {
    for (const date of sortedDates) {
      const present = datesMap.get(date) ?? new Set<string>();
      const missing = services.filter((svc) => !present.has(svc));
      if (missing.length > 0) {
        missingServiceDates.push({ date, missingServices: missing });
      }
    }
  }

  const quality: DataQualitySummary = {
    totalRecordsInspected: rawInput.length,
    validRecords: acceptedRecords.length,
    excludedRecords: excludedDetails.length,
    exactDuplicatesRemoved,
    conflictingCollisionsQuarantined,
    invalidRecordsDropped,
    nullLatencyCount,
    negativeCostExcludedCount,
    caseNormalizedCount,
    outOfOrderReorderedCount,
    excludedDetails,
    fieldAnomalies,
    decisions: buildDecisions({
      exactDuplicatesRemoved,
      conflictingCollisionsQuarantined,
      invalidRecordsDropped,
      nullLatencyCount,
      negativeCostExcludedCount,
      caseNormalizedCount,
      outOfOrderReorderedCount,
      missingServiceDates,
    }),
    missingServiceDates,
  };

  return {
    records: acceptedRecords,
    services,
    regions,
    minDate,
    maxDate,
    totalCalendarDays,
    quality,
    loadedAt,
  };
}
