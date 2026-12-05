import { NextResponse } from "next/server";
import {
  buildDailySeries,
  buildServiceAggregates,
  buildUsageSummary,
  filterDatasetRecords,
  resolvePeriodComparison,
} from "@/lib/data/aggregations";
import { generateOperationalInsights } from "@/lib/data/insights";
import { loadNormalizedDataset } from "@/lib/data/loader";
import {
  DatasetValidationError,
  QueryValidationError,
  parseUsageQueryFilters,
} from "@/lib/data/validation";
import type {
  ApiErrorResponse,
  ApiMeta,
  InsightsApiResponse,
  NormalizedDataset,
  ServicesApiResponse,
  UsageApiResponse,
} from "@/types/usage";

export interface QueryContext {
  dataset: NormalizedDataset;
  meta: ApiMeta;
  filteredRecords: ReturnType<typeof filterDatasetRecords>;
  comparison: ReturnType<typeof resolvePeriodComparison>;
  serviceAggregates: ReturnType<typeof buildServiceAggregates>;
}

/**
 * Resolves a validated, filter-synchronized analytical snapshot from URLSearchParams
 * and an optional pre-loaded NormalizedDataset (useful for isolated API tests).
 */
export function buildQueryContext(
  searchParams: URLSearchParams,
  injectedDataset?: NormalizedDataset,
): QueryContext {
  const forceRefresh = searchParams.get("refresh") === "true";
  const dataset =
    injectedDataset ?? loadNormalizedDataset({ forceRefresh });

  const filters = parseUsageQueryFilters(searchParams, dataset.services);
  const filteredRecords = filterDatasetRecords(dataset.records, filters);
  const comparison = resolvePeriodComparison(
    { minDate: dataset.minDate, maxDate: dataset.maxDate },
    filters,
  );
  const serviceAggregates = buildServiceAggregates(
    dataset,
    filteredRecords,
    filters,
    comparison,
  );

  const meta: ApiMeta = {
    generatedAt: new Date().toISOString(),
    datasetLoadedAt: dataset.loadedAt,
    datasetBounds: {
      minDate: dataset.minDate,
      maxDate: dataset.maxDate,
      totalCalendarDays: dataset.totalCalendarDays,
    },
    appliedFilters: filters,
    availableServices: dataset.services,
  };

  return {
    dataset,
    meta,
    filteredRecords,
    comparison,
    serviceAggregates,
  };
}

export function buildUsagePayload(
  searchParams: URLSearchParams,
  injectedDataset?: NormalizedDataset,
): UsageApiResponse {
  const ctx = buildQueryContext(searchParams, injectedDataset);
  const summary = buildUsageSummary(
    ctx.dataset,
    ctx.filteredRecords,
    ctx.serviceAggregates,
    ctx.meta.appliedFilters,
    ctx.comparison,
  );
  const dailySeries = buildDailySeries(ctx.filteredRecords);

  return {
    meta: ctx.meta,
    summary,
    dailySeries,
    records: ctx.filteredRecords,
    quality: ctx.dataset.quality,
  };
}

export function buildServicesPayload(
  searchParams: URLSearchParams,
  injectedDataset?: NormalizedDataset,
): ServicesApiResponse {
  const ctx = buildQueryContext(searchParams, injectedDataset);
  return {
    meta: ctx.meta,
    comparison: ctx.comparison,
    services: ctx.serviceAggregates,
    quality: ctx.dataset.quality,
  };
}

export function buildInsightsPayload(
  searchParams: URLSearchParams,
  injectedDataset?: NormalizedDataset,
): InsightsApiResponse {
  const ctx = buildQueryContext(searchParams, injectedDataset);
  const insights = generateOperationalInsights({
    dataset: ctx.dataset,
    filteredRecords: ctx.filteredRecords,
    serviceAggregates: ctx.serviceAggregates,
    filters: ctx.meta.appliedFilters,
    comparison: ctx.comparison,
  });

  return {
    meta: ctx.meta,
    comparison: ctx.comparison,
    insights,
    quality: ctx.dataset.quality,
  };
}

export function handleApiError(err: unknown): NextResponse<ApiErrorResponse> {
  if (err instanceof QueryValidationError) {
    return NextResponse.json(
      {
        error: {
          code: err.code,
          message: err.message,
          details: err.details,
        },
      },
      { status: 400 },
    );
  }

  if (err instanceof DatasetValidationError) {
    return NextResponse.json(
      {
        error: {
          code: err.code,
          message: err.message,
        },
      },
      { status: 500 },
    );
  }

  return NextResponse.json(
    {
      error: {
        code: "INTERNAL_ERROR",
        message: "An unexpected server error occurred while processing usage data.",
      },
    },
    { status: 500 },
  );
}
