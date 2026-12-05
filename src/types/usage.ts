export type RecordFlag =
  | "missing_p95_ms"
  | "missing_cost_usd"
  | "negative_cost_excluded"
  | "service_case_normalized";

export interface NormalizedUsageRecord {
  id: string;
  date: string;
  service: string;
  originalService: string;
  region: string;
  requests: number;
  errors: number;
  errorRate: number;
  p95Ms: number | null;
  costUsd: number | null;
  rawCostUsd: number | null;
  costPer1kRequests: number | null;
  flags: RecordFlag[];
}

export type ExclusionReason =
  | "invalid_structure"
  | "invalid_date"
  | "missing_service"
  | "missing_region"
  | "invalid_requests"
  | "invalid_errors"
  | "exact_duplicate"
  | "service_date_collision";

export interface ExcludedRecord {
  index: number;
  date: string | null;
  rawService: string | null;
  reason: ExclusionReason;
  detail: string;
  raw: unknown;
}

export interface FieldAnomaly {
  index: number;
  date: string;
  service: string;
  field: "p95_ms" | "cost_usd" | "service" | "order";
  rawValue: unknown;
  normalizedValue: unknown;
  action: string;
}

export interface NormalizationDecision {
  id: string;
  issue: string;
  affectedCount: number;
  rule: string;
  impact: string;
}

export interface MissingServiceDate {
  date: string;
  missingServices: string[];
}

export interface DataQualitySummary {
  totalRecordsInspected: number;
  validRecords: number;
  excludedRecords: number;
  exactDuplicatesRemoved: number;
  conflictingCollisionsQuarantined: number;
  invalidRecordsDropped: number;
  nullLatencyCount: number;
  negativeCostExcludedCount: number;
  caseNormalizedCount: number;
  outOfOrderReorderedCount: number;
  excludedDetails: ExcludedRecord[];
  fieldAnomalies: FieldAnomaly[];
  decisions: NormalizationDecision[];
  missingServiceDates: MissingServiceDate[];
}

export interface NormalizedDataset {
  records: NormalizedUsageRecord[];
  services: string[];
  regions: Record<string, string>;
  minDate: string | null;
  maxDate: string | null;
  totalCalendarDays: number;
  quality: DataQualitySummary;
  loadedAt: string;
}

export interface UsageQueryFilters {
  services: string[];
  startDate: string | null;
  endDate: string | null;
  search: string;
}

export type ComparisonMode =
  | "preceding_period"
  | "intra_period_split"
  | "unavailable";

export interface PeriodWindow {
  start: string;
  end: string;
  days: number;
}

export interface PeriodComparisonMeta {
  mode: ComparisonMode;
  current: PeriodWindow;
  baseline: PeriodWindow | null;
  label: string;
}

export interface MetricDelta {
  currentValue: number | null;
  baselineValue: number | null;
  percentChange: number | null;
  absoluteChange: number | null;
  baselineAvailable: boolean;
  reasonIfUnavailable: string | null;
}

export interface TopServiceSummary {
  service: string;
  region: string;
  value: number;
  sharePct: number;
  observedDays: number;
}

export interface UsageSummaryMetrics {
  recordCount: number;
  calendarDays: number;
  observedServiceDays: number;
  totalRequests: number;
  avgDailyRequests: number | null;
  totalErrors: number;
  overallErrorRate: number | null;
  totalCostUsd: number | null;
  costExcludedDays: number;
  costPer1kRequests: number | null;
  weightedAvgP95Ms: number | null;
  p95ExcludedDays: number;
  topServiceByRequests: TopServiceSummary | null;
  topServiceByCost: TopServiceSummary | null;
  comparison: PeriodComparisonMeta | null;
  deltas: {
    avgDailyRequests: MetricDelta;
    errorRate: MetricDelta;
    avgDailyCostUsd: MetricDelta;
    weightedAvgP95Ms: MetricDelta;
  };
}

export interface DailyServiceBreakdownPoint {
  service: string;
  requests: number;
  errors: number;
  errorRate: number;
  p95Ms: number | null;
  costUsd: number | null;
}

export interface DailyAggregate {
  date: string;
  dayOfWeek: string;
  isWeekend: boolean;
  requests: number;
  errors: number;
  errorRate: number;
  costUsd: number | null;
  weightedP95Ms: number | null;
  observedServices: number;
  missingCostCount: number;
  missingP95Count: number;
  byService: Record<string, DailyServiceBreakdownPoint>;
}

export type ServiceTrend =
  | "rising"
  | "declining"
  | "stable"
  | "degrading"
  | "insufficient_data";

export interface ServiceAggregate {
  service: string;
  region: string;
  observedDays: number;
  expectedDays: number;
  totalRequests: number;
  requestSharePct: number;
  avgDailyRequests: number | null;
  totalErrors: number;
  errorRate: number;
  avgP95Ms: number | null;
  maxP95Ms: number | null;
  p95ObservedDays: number;
  totalCostUsd: number | null;
  costSharePct: number | null;
  costObservedDays: number;
  costPer1kRequests: number | null;
  recentAvgDailyRequests: number | null;
  baselineAvgDailyRequests: number | null;
  requestsChangePct: number | null;
  recentErrorRate: number | null;
  baselineErrorRate: number | null;
  errorRateChangePct: number | null;
  recentAvgP95Ms: number | null;
  baselineAvgP95Ms: number | null;
  p95ChangePct: number | null;
  recentAvgDailyCostUsd: number | null;
  baselineAvgDailyCostUsd: number | null;
  costChangePct: number | null;
  trend: ServiceTrend;
  trendSummary: string;
}

export type InsightSeverity = "critical" | "warning" | "info";
export type InsightCategory =
  | "reliability"
  | "latency"
  | "volume"
  | "cost_efficiency"
  | "concentration"
  | "data_quality"
  | "coverage";

export interface OperationalInsight {
  id: string;
  severity: InsightSeverity;
  category: InsightCategory;
  title: string;
  affectedService: string | null;
  observation: string;
  evidence: string;
  whyInvestigate: string;
  recommendation: string;
  priorityScore: number;
}

export interface ApiMeta {
  generatedAt: string;
  datasetLoadedAt: string;
  datasetBounds: {
    minDate: string | null;
    maxDate: string | null;
    totalCalendarDays: number;
  };
  appliedFilters: UsageQueryFilters;
  availableServices: string[];
}

export interface UsageApiResponse {
  meta: ApiMeta;
  summary: UsageSummaryMetrics;
  dailySeries: DailyAggregate[];
  records: NormalizedUsageRecord[];
  quality: DataQualitySummary;
}

export interface ServicesApiResponse {
  meta: ApiMeta;
  comparison: PeriodComparisonMeta | null;
  services: ServiceAggregate[];
  quality: DataQualitySummary;
}

export interface InsightsApiResponse {
  meta: ApiMeta;
  comparison: PeriodComparisonMeta | null;
  insights: OperationalInsight[];
  quality: DataQualitySummary;
}

export interface ApiErrorResponse {
  error: {
    code: string;
    message: string;
    details?: Record<string, string>;
  };
}
