"use client";

import { AlertCircle, RotateCcw, Search, SlidersHorizontal, X } from "lucide-react";
import { addDaysIso, diffDaysInclusive } from "@/lib/utils/date";

interface DashboardFiltersProps {
  minDate: string | null;
  maxDate: string | null;
  startDate: string;
  endDate: string;
  selectedService: string;
  searchQuery: string;
  availableServices: string[];
  dateError: string | null;
  hasActiveFilters: boolean;
  onStartDateChange: (value: string) => void;
  onEndDateChange: (value: string) => void;
  onDatePresetSelect: (start: string, end: string) => void;
  onServiceChange: (service: string) => void;
  onSearchChange: (search: string) => void;
  onClearFilters: () => void;
}

export function DashboardFilters({
  minDate,
  maxDate,
  startDate,
  endDate,
  selectedService,
  searchQuery,
  availableServices,
  dateError,
  hasActiveFilters,
  onStartDateChange,
  onEndDateChange,
  onDatePresetSelect,
  onServiceChange,
  onSearchChange,
  onClearFilters,
}: DashboardFiltersProps) {
  const presets =
    minDate && maxDate
      ? [
          { label: "Full 30d", start: minDate, end: maxDate },
          {
            label: "Last 14d",
            start:
              addDaysIso(maxDate, -13) >= minDate
                ? addDaysIso(maxDate, -13)
                : minDate,
            end: maxDate,
          },
          {
            label: "Last 7d",
            start:
              addDaysIso(maxDate, -6) >= minDate
                ? addDaysIso(maxDate, -6)
                : minDate,
            end: maxDate,
          },
        ]
      : [];

  const activeDaysCount =
    startDate && endDate && endDate >= startDate
      ? diffDaysInclusive(startDate, endDate)
      : null;

  return (
    <section
      aria-label="Dashboard filters"
      className="rounded-xl border border-slate-800/80 bg-[#0E1626] p-4 shadow-sm shadow-black/20"
    >
      <div className="flex flex-col gap-3.5 lg:flex-row lg:items-end lg:justify-between">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:flex lg:flex-wrap lg:items-end">
          {/* Date presets */}
          {presets.length > 0 ? (
            <div className="flex flex-col gap-1.5">
              <span className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-slate-400">
                <SlidersHorizontal className="h-3 w-3 text-sky-400" aria-hidden="true" />
                <span>Window</span>
                {activeDaysCount !== null ? (
                  <span className="font-mono-num text-slate-500">
                    ({activeDaysCount}d)
                  </span>
                ) : null}
              </span>
              <div
                className="inline-flex rounded-lg border border-slate-800 bg-[#080D1A] p-0.5"
                role="group"
                aria-label="Date range presets"
              >
                {presets.map((preset) => {
                  const isActive =
                    startDate === preset.start && endDate === preset.end;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() =>
                        onDatePresetSelect(preset.start, preset.end)
                      }
                      aria-pressed={isActive}
                      className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 ${
                        isActive
                          ? "bg-sky-500/20 text-sky-300 shadow-xs"
                          : "text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          {/* Start date */}
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="filter-start-date"
              className="text-[11px] font-medium uppercase tracking-wider text-slate-400"
            >
              Start date
            </label>
            <input
              id="filter-start-date"
              type="date"
              value={startDate}
              min={minDate ?? undefined}
              max={endDate || maxDate || undefined}
              onChange={(e) => onStartDateChange(e.target.value)}
              className="h-9 rounded-lg border border-slate-800 bg-[#080D1A] px-2.5 text-xs font-medium text-slate-100 transition focus:border-sky-500/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40"
            />
          </div>

          {/* End date */}
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="filter-end-date"
              className="text-[11px] font-medium uppercase tracking-wider text-slate-400"
            >
              End date
            </label>
            <input
              id="filter-end-date"
              type="date"
              value={endDate}
              min={startDate || minDate || undefined}
              max={maxDate ?? undefined}
              onChange={(e) => onEndDateChange(e.target.value)}
              className="h-9 rounded-lg border border-slate-800 bg-[#080D1A] px-2.5 text-xs font-medium text-slate-100 transition focus:border-sky-500/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40"
            />
          </div>

          {/* Service selector */}
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="filter-service"
              className="text-[11px] font-medium uppercase tracking-wider text-slate-400"
            >
              Service
            </label>
            <select
              id="filter-service"
              value={selectedService}
              onChange={(e) => onServiceChange(e.target.value)}
              className="h-9 min-w-[170px] rounded-lg border border-slate-800 bg-[#080D1A] px-2.5 text-xs font-medium text-slate-100 transition focus:border-sky-500/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40"
            >
              <option value="all">
                All services ({availableServices.length})
              </option>
              {availableServices.map((svc) => (
                <option key={svc} value={svc}>
                  {svc}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Search and clear */}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="flex flex-col gap-1.5 sm:w-64">
            <label
              htmlFor="filter-search"
              className="text-[11px] font-medium uppercase tracking-wider text-slate-400"
            >
              Search service or region
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-500"
                aria-hidden="true"
              />
              <input
                id="filter-search"
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="e.g. search, ap-south-1..."
                maxLength={120}
                className="h-9 w-full rounded-lg border border-slate-800 bg-[#080D1A] pr-8 pl-8 text-xs text-slate-100 placeholder:text-slate-500 transition focus:border-sky-500/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => onSearchChange("")}
                  aria-label="Clear search query"
                  className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-100 focus-visible:outline-2 focus-visible:outline-sky-400"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ) : null}
            </div>
          </div>

          <button
            type="button"
            onClick={onClearFilters}
            disabled={!hasActiveFilters}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-800 bg-[#080D1A] px-3 text-xs font-medium text-slate-300 transition hover:border-slate-700 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Clear filters</span>
          </button>
        </div>
      </div>

      {dateError ? (
        <div
          role="alert"
          className="mt-3 flex items-center gap-2 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
          <span>{dateError}</span>
        </div>
      ) : null}
    </section>
  );
}
