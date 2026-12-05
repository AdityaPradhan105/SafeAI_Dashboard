import { isValidIsoDate } from "@/lib/utils/date";
import type { UsageQueryFilters } from "@/types/usage";

export class QueryValidationError extends Error {
  public readonly code: string;
  public readonly details?: Record<string, string>;

  constructor(
    code: string,
    message: string,
    details?: Record<string, string>,
  ) {
    super(message);
    this.name = "QueryValidationError";
    this.code = code;
    this.details = details;
  }
}

export class DatasetValidationError extends Error {
  public readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "DatasetValidationError";
    this.code = code;
  }
}

export function isPlainObject(
  value: unknown,
): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Parses a required non-negative integer field (supports finite numbers or integer numeric strings).
 */
export function parseNonNegativeInt(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) && Number.isInteger(value) && value >= 0
      ? value
      : null;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!/^\d+$/.test(trimmed)) return null;
    const parsed = Number(trimmed);
    return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
  }
  return null;
}

/**
 * Parses an optional non-negative finite number (e.g., p95_ms).
 * Returns status='missing' for null/undefined/empty string, 'valid' for >=0 finite numbers,
 * or 'invalid' for negative/NaN/malformed values.
 */
export function parseNullableNonNegativeNumber(value: unknown): {
  status: "valid" | "missing" | "invalid";
  value: number | null;
  raw: unknown;
} {
  if (value === null || value === undefined) {
    return { status: "missing", value: null, raw: value };
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed === "") {
      return { status: "missing", value: null, raw: value };
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) {
      return { status: "invalid", value: null, raw: value };
    }
    if (parsed < 0) {
      return { status: "invalid", value: null, raw: parsed };
    }
    return { status: "valid", value: parsed, raw: parsed };
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      return { status: "invalid", value: null, raw: value };
    }
    if (value < 0) {
      return { status: "invalid", value: null, raw: value };
    }
    return { status: "valid", value, raw: value };
  }
  return { status: "invalid", value: null, raw: value };
}

/**
 * Parses cost_usd while distinguishing missing, negative (excluded from metered cost sums), and invalid values.
 */
export function parseCostUsd(value: unknown): {
  status: "valid" | "missing" | "negative" | "invalid";
  value: number | null;
  rawNumber: number | null;
} {
  if (value === null || value === undefined) {
    return { status: "missing", value: null, rawNumber: null };
  }
  let parsed: number;
  if (typeof value === "number") {
    parsed = value;
  } else if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed === "") {
      return { status: "missing", value: null, rawNumber: null };
    }
    parsed = Number(trimmed);
  } else {
    return { status: "invalid", value: null, rawNumber: null };
  }

  if (!Number.isFinite(parsed)) {
    return { status: "invalid", value: null, rawNumber: null };
  }
  if (parsed < 0) {
    return { status: "negative", value: null, rawNumber: parsed };
  }
  return {
    status: "valid",
    value: Math.round(parsed * 100) / 100,
    rawNumber: parsed,
  };
}

/**
 * Parses and validates URLSearchParams against the available services in the dataset.
 */
export function parseUsageQueryFilters(
  searchParams: URLSearchParams,
  availableServices: string[],
): UsageQueryFilters {
  const rawStartDate = searchParams.get("startDate")?.trim() ?? "";
  const rawEndDate = searchParams.get("endDate")?.trim() ?? "";
  const rawService = searchParams.get("service")?.trim() ?? "";
  const rawSearch = searchParams.get("search")?.trim() ?? "";

  let startDate: string | null = null;
  let endDate: string | null = null;

  if (rawStartDate !== "") {
    if (!isValidIsoDate(rawStartDate)) {
      throw new QueryValidationError(
        "INVALID_START_DATE",
        `Invalid startDate "${rawStartDate}". Expected a valid calendar date in YYYY-MM-DD format.`,
        { startDate: rawStartDate },
      );
    }
    startDate = rawStartDate;
  }

  if (rawEndDate !== "") {
    if (!isValidIsoDate(rawEndDate)) {
      throw new QueryValidationError(
        "INVALID_END_DATE",
        `Invalid endDate "${rawEndDate}". Expected a valid calendar date in YYYY-MM-DD format.`,
        { endDate: rawEndDate },
      );
    }
    endDate = rawEndDate;
  }

  if (startDate && endDate && endDate < startDate) {
    throw new QueryValidationError(
      "INVALID_DATE_RANGE",
      `endDate (${endDate}) cannot precede startDate (${startDate}).`,
      { startDate, endDate },
    );
  }

  let services: string[] = [];
  if (rawService !== "" && rawService.toLowerCase() !== "all") {
    const requested = Array.from(
      new Set(
        rawService
          .split(",")
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean),
      ),
    );
    const availableSet = new Set(availableServices);
    const unknown = requested.filter((s) => !availableSet.has(s));
    if (unknown.length > 0 && availableServices.length > 0) {
      throw new QueryValidationError(
        "UNKNOWN_SERVICE",
        `Unknown service filter: ${unknown.join(", ")}. Available services: ${availableServices.join(", ")}.`,
        { service: rawService },
      );
    }
    services = requested;
  }

  if (rawSearch.length > 120) {
    throw new QueryValidationError(
      "SEARCH_TOO_LONG",
      "Search query cannot exceed 120 characters.",
      { searchLength: String(rawSearch.length) },
    );
  }

  return {
    services,
    startDate,
    endDate,
    search: rawSearch,
  };
}
