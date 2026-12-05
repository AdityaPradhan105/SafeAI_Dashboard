"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  DollarSign,
  RotateCcw,
  Server,
} from "lucide-react";
import { DashboardFilters } from "@/components/dashboard/DashboardFilters";
import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
import { DataQualityIndicator } from "@/components/dashboard/DataQualityIndicator";
import { EmptyState } from "@/components/dashboard/EmptyState";
import { InsightsPanel } from "@/components/dashboard/InsightsPanel";
import { LoadingState } from "@/components/dashboard/LoadingState";
import { MetricCard } from "@/components/dashboard/MetricCard";
import { ServiceBreakdown } from "@/components/dashboard/ServiceBreakdown";
import { ServiceUsageTable } from "@/components/dashboard/ServiceUsageTable";
import {
  UsageOverviewChart,
  type ChartMetric,
} from "@/components/dashboard/UsageOverviewChart";
import {
  formatCurrencyUsd,
  formatInteger,
  formatLatencyMs,
  formatPercent,
} from "@/lib/utils/format";
import type {
  ApiErrorResponse,
  InsightsApiResponse,
  ServicesApiResponse,
  UsageApiResponse,
} from "@/types/usage";

export interface InitialDashboardParams {
  startDate: string;
  endDate: string;
  service: string;
  search: string;
  metric: ChartMetric;
}

interface ServicePulseDashboardProps {
  initialParams: InitialDashboardParams;
}

function buildApiQueryString(params: {
  startDate: string;
  endDate: string;
  service: string;
  search: string;
  refresh?: boolean;
}): string {
  const qs = new URLSearchParams();
  if (params.startDate) qs.set("startDate", params.startDate);
  if (params.endDate) qs.set("endDate", params.endDate);
  if (params.service && params.service !== "all") {
    qs.set("service", params.service);
  }
  if (params.search.trim()) qs.set("search", params.search.trim());
  if (params.refresh) qs.set("refresh", "true");
  return qs.toString();
}

export function ServicePulseDashboard({
  initialParams,
}: ServicePulseDashboardProps) {
  const [startDate, setStartDate] = useState(initialParams.startDate);
  const [endDate, setEndDate] = useState(initialParams.endDate);
  const [selectedService, setSelectedService] = useState(
    initialParams.service || "all",
  );
  const [searchInput, setSearchInput] = useState(initialParams.search);
  const [debouncedSearch, setDebouncedSearch] = useState(initialParams.search);
  const [chartMetric, setChartMetric] = useState<ChartMetric>(
    initialParams.metric,
  );

  const [datasetBounds, setDatasetBounds] = useState<{
    minDate: string | null;
    maxDate: string | null;
    totalCalendarDays: number;
  }>({ minDate: null, maxDate: null, totalCalendarDays: 0 });
  const [availableServices, setAvailableServices] = useState<string[]>([]);

  const [usageData, setUsageData] = useState<UsageApiResponse | null>(null);
  const [servicesData, setServicesData] = useState<ServicesApiResponse | null>(
    null,
  );
  const [insightsData, setInsightsData] = useState<InsightsApiResponse | null>(
    null,
  );

  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [settledQueryKey, setSettledQueryKey] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const abortRef = useRef<AbortController | null>(null);
  const requestSeqRef = useRef(0);
  const lastCompletedRefreshTickRef = useRef(0);

  // Debounce free-text search while keeping controlled input responsive
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const effectiveStartDate = startDate || datasetBounds.minDate || "";
  const effectiveEndDate = endDate || datasetBounds.maxDate || "";

  const dateValidationError = useMemo(() => {
    if (
      effectiveStartDate &&
      effectiveEndDate &&
      effectiveEndDate < effectiveStartDate
    ) {
      return `End date (${effectiveEndDate}) cannot precede start date (${effectiveStartDate}). Adjust the date range to continue.`;
    }
    return null;
  }, [effectiveStartDate, effectiveEndDate]);

  // Synchronize active filters to browser URL for bookmarking/sharing
  useEffect(() => {
    if (typeof window === "undefined") return;
    const urlParams = new URLSearchParams();

    const isDefaultStart =
      datasetBounds.minDate !== null && startDate === datasetBounds.minDate;
    const isDefaultEnd =
      datasetBounds.maxDate !== null && endDate === datasetBounds.maxDate;

    if (startDate && !isDefaultStart) urlParams.set("startDate", startDate);
    if (endDate && !isDefaultEnd) urlParams.set("endDate", endDate);
    if (selectedService && selectedService !== "all") {
      urlParams.set("service", selectedService);
    }
    if (debouncedSearch.trim()) {
      urlParams.set("search", debouncedSearch.trim());
    }
    if (chartMetric !== "requests") {
      urlParams.set("metric", chartMetric);
    }

    const query = urlParams.toString();
    const targetUrl = query
      ? `${window.location.pathname}?${query}`
      : window.location.pathname;
    window.history.replaceState(null, "", targetUrl);
  }, [
    startDate,
    endDate,
    selectedService,
    debouncedSearch,
    chartMetric,
    datasetBounds.minDate,
    datasetBounds.maxDate,
  ]);

  const currentRequestKey = useMemo(
    () =>
      `${buildApiQueryString({
        startDate,
        endDate,
        service: selectedService,
        search: debouncedSearch,
      })}#${refreshTick}`,
    [startDate, endDate, selectedService, debouncedSearch, refreshTick],
  );

  const isFetching =
    !dateValidationError &&
    settledQueryKey !== currentRequestKey &&
    !isInitialLoading;

  useEffect(() => {
    if (dateValidationError) {
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const reqId = ++requestSeqRef.current;
    const useForceRefresh = refreshTick > lastCompletedRefreshTickRef.current;

    const query = buildApiQueryString({
      startDate,
      endDate,
      service: selectedService,
      search: debouncedSearch,
      refresh: useForceRefresh,
    });
    const suffix = query ? `?${query}` : "";

    async function loadTelemetry() {
      try {
        const [usageRes, servicesRes, insightsRes] = await Promise.all([
          fetch(`/api/usage${suffix}`, { signal: controller.signal }),
          fetch(`/api/services${suffix}`, { signal: controller.signal }),
          fetch(`/api/insights${suffix}`, { signal: controller.signal }),
        ]);

        if (controller.signal.aborted || reqId !== requestSeqRef.current) {
          return;
        }

        const failedRes = [usageRes, servicesRes, insightsRes].find(
          (r) => !r.ok,
        );
        if (failedRes) {
          let message = `Request failed with status ${failedRes.status}.`;
          try {
            const errJson = (await failedRes.json()) as ApiErrorResponse;
            if (errJson?.error?.message) {
              message = errJson.error.message;
            }
          } catch {
            // Keep fallback HTTP status message
          }
          if (!controller.signal.aborted && reqId === requestSeqRef.current) {
            lastCompletedRefreshTickRef.current = refreshTick;
            setApiError(message);
            setSettledQueryKey(currentRequestKey);
            setIsInitialLoading(false);
            setIsRefreshing(false);
          }
          return;
        }

        const [usageJson, servicesJson, insightsJson] = (await Promise.all([
          usageRes.json(),
          servicesRes.json(),
          insightsRes.json(),
        ])) as [UsageApiResponse, ServicesApiResponse, InsightsApiResponse];

        if (controller.signal.aborted || reqId !== requestSeqRef.current) {
          return;
        }

        setUsageData(usageJson);
        setServicesData(servicesJson);
        setInsightsData(insightsJson);
        setDatasetBounds(usageJson.meta.datasetBounds);
        setAvailableServices(usageJson.meta.availableServices);
        setApiError(null);
        lastCompletedRefreshTickRef.current = refreshTick;
        setSettledQueryKey(currentRequestKey);
        setIsInitialLoading(false);
        setIsRefreshing(false);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        if (reqId === requestSeqRef.current) {
          lastCompletedRefreshTickRef.current = refreshTick;
          setApiError(
            err instanceof Error
              ? err.message
              : "Unable to load usage telemetry from server.",
          );
          setSettledQueryKey(currentRequestKey);
          setIsInitialLoading(false);
          setIsRefreshing(false);
        }
      }
    }

    void loadTelemetry();

    return () => {
      controller.abort();
    };
  }, [
    startDate,
    endDate,
    selectedService,
    debouncedSearch,
    dateValidationError,
    refreshTick,
    currentRequestKey,
  ]);

  const handleRefresh = useCallback(() => {
    if (dateValidationError) return;
    setIsRefreshing(true);
    setRefreshTick((t) => t + 1);
  }, [dateValidationError]);

  const handleClearFilters = useCallback(() => {
    setStartDate("");
    setEndDate("");
    setSelectedService("all");
    setSearchInput("");
    setDebouncedSearch("");
    setApiError(null);
  }, []);

  const handleDatePresetSelect = useCallback((start: string, end: string) => {
    setStartDate(start);
    setEndDate(end);
  }, []);

  const hasActiveFilters = useMemo(() => {
    const startChanged =
      Boolean(startDate) &&
      datasetBounds.minDate !== null &&
      startDate !== datasetBounds.minDate;
    const endChanged =
      Boolean(endDate) &&
      datasetBounds.maxDate !== null &&
      endDate !== datasetBounds.maxDate;
    return (
      startChanged ||
      endChanged ||
      selectedService !== "all" ||
      searchInput.trim() !== ""
    );
  }, [
    startDate,
    endDate,
    datasetBounds.minDate,
    datasetBounds.maxDate,
    selectedService,
    searchInput,
  ]);

  const activeStart =
    usageData?.meta.appliedFilters.startDate ??
    usageData?.meta.datasetBounds.minDate ??
    null;
  const activeEnd =
    usageData?.meta.appliedFilters.endDate ??
    usageData?.meta.datasetBounds.maxDate ??
    null;
  const activeDays = usageData?.summary.calendarDays ?? 0;

  const activeServiceNames = useMemo(
    () => (servicesData?.services ?? []).map((s) => s.service),
    [servicesData],
  );

  return (
    <div className="min-h-screen bg-[#070C17] text-slate-100">
      <DashboardHeader
        activeStartDate={activeStart}
        activeEndDate={activeEnd}
        activeDays={activeDays}
        datasetLoadedAt={usageData?.meta.datasetLoadedAt ?? null}
        quality={usageData?.quality ?? null}
        isRefreshing={isRefreshing}
        onRefresh={handleRefresh}
      />

      <main className="mx-auto max-w-[1440px] space-y-5 px-4 py-5 sm:px-6 lg:px-8">
        <DashboardFilters
          minDate={datasetBounds.minDate}
          maxDate={datasetBounds.maxDate}
          startDate={startDate || datasetBounds.minDate || ""}
          endDate={endDate || datasetBounds.maxDate || ""}
          selectedService={selectedService}
          searchQuery={searchInput}
          availableServices={availableServices}
          dateError={dateValidationError}
          hasActiveFilters={hasActiveFilters}
          onStartDateChange={setStartDate}
          onEndDateChange={setEndDate}
          onDatePresetSelect={handleDatePresetSelect}
          onServiceChange={setSelectedService}
          onSearchChange={setSearchInput}
          onClearFilters={handleClearFilters}
        />

        {apiError ? (
          <div
            role="alert"
            className="flex flex-col justify-between gap-3 rounded-xl border border-rose-500/35 bg-rose-500/10 p-4 text-xs text-rose-100 sm:flex-row sm:items-center"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-rose-400"
                aria-hidden="true"
              />
              <div>
                <p className="font-semibold text-rose-200">
                  Unable to load filtered telemetry
                </p>
                <p className="mt-0.5 text-rose-200/85">{apiError}</p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={handleClearFilters}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-400/35 bg-rose-500/15 px-3 py-1.5 font-medium text-rose-100 transition hover:bg-rose-500/25 focus-visible:outline-2 focus-visible:outline-sky-400"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reset filters</span>
              </button>
              <button
                type="button"
                onClick={() => setRefreshTick((t) => t + 1)}
                className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 font-medium text-slate-100 transition hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-sky-400"
              >
                Retry
              </button>
            </div>
          </div>
        ) : null}

        {isInitialLoading && !dateValidationError ? (
          <LoadingState />
        ) : !usageData || !servicesData || !insightsData ? (
          <EmptyState
            title="Telemetry could not be loaded"
            description="Check your query parameters or retry loading the dataset from the backend API."
            onReset={handleClearFilters}
          />
        ) : usageData.records.length === 0 ? (
          <div className="space-y-5">
            <EmptyState onReset={handleClearFilters} />
            <DataQualityIndicator quality={usageData.quality} />
          </div>
        ) : (
          <div
            className={`space-y-5 transition-opacity duration-150 ${
              isFetching && !isInitialLoading ? "opacity-75" : "opacity-100"
            }`}
          >
            {/* KPI Summary Row */}
            <section
              aria-label="Key operational metrics"
              className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
            >
              <MetricCard
                label="Total Requests"
                value={formatInteger(usageData.summary.totalRequests)}
                secondaryValue={
                  usageData.summary.avgDailyRequests !== null
                    ? `${formatInteger(usageData.summary.avgDailyRequests)}/day`
                    : undefined
                }
                explanation={`Across ${usageData.summary.recordCount} validated service-day records (${usageData.summary.observedServiceDays} calendar days).`}
                delta={usageData.summary.deltas.avgDailyRequests}
                comparisonLabel={usageData.summary.comparison?.label ?? null}
                icon={<Activity className="h-4 w-4 text-sky-400" aria-hidden="true" />}
              />

              <MetricCard
                label="Highest Usage Service"
                value={
                  usageData.summary.topServiceByRequests?.service ?? "—"
                }
                secondaryValue={
                  usageData.summary.topServiceByRequests
                    ? `${usageData.summary.topServiceByRequests.sharePct.toFixed(1)}% share`
                    : undefined
                }
                explanation={
                  usageData.summary.topServiceByRequests
                    ? `${formatInteger(usageData.summary.topServiceByRequests.value)} requests in ${usageData.summary.topServiceByRequests.region} (${usageData.summary.topServiceByRequests.observedDays}d observed).`
                    : "No services in current scope."
                }
                accentNote={
                  usageData.summary.topServiceByRequests
                    ? selectedService ===
                      usageData.summary.topServiceByRequests.service
                      ? "Filtered to top service"
                      : "Click to focus service"
                    : null
                }
                actionHint={
                  usageData.summary.topServiceByRequests
                    ? selectedService ===
                      usageData.summary.topServiceByRequests.service
                      ? "Show all"
                      : "Filter"
                    : undefined
                }
                onClick={
                  usageData.summary.topServiceByRequests
                    ? () => {
                        const topSvc =
                          usageData.summary.topServiceByRequests?.service ??
                          "all";
                        setSelectedService((prev) =>
                          prev === topSvc ? "all" : topSvc,
                        );
                      }
                    : undefined
                }
                icon={<Server className="h-4 w-4 text-emerald-400" aria-hidden="true" />}
              />

              <MetricCard
                label="Error Rate & Latency"
                value={formatPercent(usageData.summary.overallErrorRate, 2)}
                secondaryValue={
                  usageData.summary.weightedAvgP95Ms !== null
                    ? `${formatLatencyMs(usageData.summary.weightedAvgP95Ms)} p95`
                    : undefined
                }
                explanation={`${formatInteger(usageData.summary.totalErrors)} total errors${usageData.summary.p95ExcludedDays > 0 ? ` · ${usageData.summary.p95ExcludedDays} null p95 omitted` : ""}.`}
                delta={usageData.summary.deltas.errorRate}
                comparisonLabel={usageData.summary.comparison?.label ?? null}
                inversePolarity={true}
                icon={<AlertOctagon className="h-4 w-4 text-rose-400" aria-hidden="true" />}
              />

              <MetricCard
                label="Metered Cost (USD)"
                value={formatCurrencyUsd(usageData.summary.totalCostUsd)}
                secondaryValue={
                  usageData.summary.costPer1kRequests !== null
                    ? `${formatCurrencyUsd(usageData.summary.costPer1kRequests)}/1k`
                    : undefined
                }
                explanation={
                  usageData.summary.topServiceByCost
                    ? `Top spend: ${usageData.summary.topServiceByCost.service} (${formatCurrencyUsd(usageData.summary.topServiceByCost.value)})${usageData.summary.costExcludedDays > 0 ? ` · ${usageData.summary.costExcludedDays} negative cost excluded` : ""}.`
                    : "No metered cost entries in scope."
                }
                delta={usageData.summary.deltas.avgDailyCostUsd}
                comparisonLabel={usageData.summary.comparison?.label ?? null}
                inversePolarity={true}
                icon={<DollarSign className="h-4 w-4 text-amber-400" aria-hidden="true" />}
              />
            </section>

            {/* Primary Visual Analytics: Time-Series + Service Share */}
            <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <div className="lg:col-span-8">
                <UsageOverviewChart
                  dailySeries={usageData.dailySeries}
                  activeServices={activeServiceNames}
                  metric={chartMetric}
                  onMetricChange={setChartMetric}
                />
              </div>
              <div className="lg:col-span-4">
                <ServiceBreakdown
                  services={servicesData.services}
                  selectedService={selectedService}
                  onSelectService={setSelectedService}
                />
              </div>
            </section>

            {/* Operational Triage Insights */}
            <InsightsPanel
              insights={insightsData.insights}
              selectedService={selectedService}
              onFocusService={setSelectedService}
            />

            {/* Detailed Service Table */}
            <ServiceUsageTable
              services={servicesData.services}
              comparison={servicesData.comparison}
              selectedService={selectedService}
              onSelectService={setSelectedService}
            />

            {/* Data Quality & Normalization Transparency */}
            <DataQualityIndicator quality={usageData.quality} />
          </div>
        )}
      </main>
    </div>
  );
}
