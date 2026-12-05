"use client";

import type { ReactNode } from "react";
import { Minus, TrendingDown, TrendingUp } from "lucide-react";
import { formatSignedPercent } from "@/lib/utils/format";
import type { MetricDelta } from "@/types/usage";

interface MetricCardProps {
  label: string;
  value: string;
  explanation: string;
  secondaryValue?: string;
  delta?: MetricDelta | null;
  comparisonLabel?: string | null;
  inversePolarity?: boolean;
  icon?: ReactNode;
  accentNote?: string | null;
  onClick?: () => void;
  actionHint?: string;
}

export function MetricCard({
  label,
  value,
  explanation,
  secondaryValue,
  delta,
  comparisonLabel,
  inversePolarity = false,
  icon,
  accentNote,
  onClick,
  actionHint,
}: MetricCardProps) {
  const pct = delta?.percentChange ?? null;
  const hasNumericDelta = pct !== null && Number.isFinite(pct);

  let deltaColor = "border-slate-700/80 bg-slate-800/70 text-slate-300";
  let DeltaIcon = Minus;

  if (hasNumericDelta) {
    if (Math.abs(pct) < 0.5) {
      deltaColor = "border-slate-700/80 bg-slate-800/70 text-slate-300";
      DeltaIcon = Minus;
    } else if (pct > 0) {
      DeltaIcon = TrendingUp;
      deltaColor = inversePolarity
        ? "border-rose-500/35 bg-rose-500/12 text-rose-300"
        : "border-emerald-500/35 bg-emerald-500/12 text-emerald-300";
    } else {
      DeltaIcon = TrendingDown;
      deltaColor = inversePolarity
        ? "border-emerald-500/35 bg-emerald-500/12 text-emerald-300"
        : "border-amber-500/35 bg-amber-500/12 text-amber-300";
    }
  }

  const content = (
    <div className="flex h-full flex-col justify-between gap-3">
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium tracking-wide text-slate-400">
          {label}
        </span>
        {icon ? (
          <span className="rounded-lg border border-slate-800 bg-[#080D1A] p-1.5 text-slate-400">
            {icon}
          </span>
        ) : null}
      </div>

      <div>
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
          <span className="font-mono-num text-2xl font-semibold tracking-tight text-slate-50 sm:text-[26px]">
            {value}
          </span>
          {secondaryValue ? (
            <span className="font-mono-num text-xs font-medium text-sky-300">
              {secondaryValue}
            </span>
          ) : null}
        </div>
        <p className="mt-1 text-xs leading-relaxed text-slate-400">
          {explanation}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/70 pt-2.5 text-[11px]">
        {delta ? (
          hasNumericDelta ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono-num font-medium ${deltaColor}`}
              >
                <DeltaIcon className="h-3 w-3" aria-hidden="true" />
                <span>{formatSignedPercent(pct)}</span>
              </span>
              {comparisonLabel ? (
                <span className="text-slate-500" title={comparisonLabel}>
                  {comparisonLabel.length > 34
                    ? comparisonLabel.split("(")[0].trim()
                    : comparisonLabel}
                </span>
              ) : null}
            </div>
          ) : (
            <span className="text-slate-500">
              {delta.reasonIfUnavailable ?? "Comparison baseline unavailable"}
            </span>
          )
        ) : accentNote ? (
          <span className="text-slate-400">{accentNote}</span>
        ) : (
          <span className="text-slate-500">{actionHint ?? ""}</span>
        )}

        {onClick && actionHint ? (
          <span className="font-medium text-sky-400">{actionHint}</span>
        ) : null}
      </div>
    </div>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="w-full rounded-xl border border-slate-800/80 bg-[#0E1626] p-4 text-left shadow-sm shadow-black/20 transition hover:border-sky-500/40 hover:bg-[#131D31] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
      >
        {content}
      </button>
    );
  }

  return (
    <article className="rounded-xl border border-slate-800/80 bg-[#0E1626] p-4 shadow-sm shadow-black/20">
      {content}
    </article>
  );
}
