"use client";

export function LoadingState() {
  return (
    <div
      className="space-y-5"
      aria-busy="true"
      aria-label="Loading operations dashboard"
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="h-36 animate-pulse rounded-xl border border-slate-800/80 bg-[#0E1626] p-4"
          >
            <div className="h-3.5 w-24 rounded bg-slate-800" />
            <div className="mt-4 h-7 w-36 rounded bg-slate-800" />
            <div className="mt-2 h-3 w-44 rounded bg-slate-800/70" />
            <div className="mt-5 h-3 w-28 rounded bg-slate-800/60" />
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="h-[400px] animate-pulse rounded-xl border border-slate-800/80 bg-[#0E1626] p-5 lg:col-span-8" />
        <div className="h-[400px] animate-pulse rounded-xl border border-slate-800/80 bg-[#0E1626] p-5 lg:col-span-4" />
      </div>

      <div className="h-64 animate-pulse rounded-xl border border-slate-800/80 bg-[#0E1626] p-5" />
    </div>
  );
}
