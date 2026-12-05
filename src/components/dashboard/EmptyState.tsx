"use client";

import { Inbox, RotateCcw } from "lucide-react";

interface EmptyStateProps {
  title?: string;
  description?: string;
  canReset?: boolean;
  onReset?: () => void;
}

export function EmptyState({
  title = "No usage telemetry matches the active filters",
  description = "Adjust the date range, clear the search query, or switch back to all services to inspect available metrics.",
  canReset = true,
  onReset,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 bg-[#0E1626]/70 px-6 py-14 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-full border border-slate-700/80 bg-slate-800/70 text-slate-400">
        <Inbox className="h-5 w-5" aria-hidden="true" />
      </div>
      <h3 className="mt-4 text-base font-semibold text-slate-100">{title}</h3>
      <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-400">
        {description}
      </p>
      {canReset && onReset ? (
        <button
          type="button"
          onClick={onReset}
          className="mt-5 inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-3.5 py-2 text-xs font-medium text-sky-200 transition hover:bg-sky-500/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Reset all filters</span>
        </button>
      ) : null}
    </div>
  );
}
