"use client";

import {
  AlertTriangle,
  ArrowRight,
  Compass,
  Flame,
  Info,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Card, CardHeader } from "@/components/ui/Card";
import type { InsightSeverity, OperationalInsight } from "@/types/usage";

interface InsightsPanelProps {
  insights: OperationalInsight[];
  selectedService: string;
  onFocusService: (service: string) => void;
}

const SEVERITY_META: Record<
  InsightSeverity,
  {
    label: string;
    variant: "critical" | "warning" | "info";
    borderClass: string;
    Icon: typeof Flame;
  }
> = {
  critical: {
    label: "Critical",
    variant: "critical",
    borderClass: "border-rose-500/35 bg-rose-500/[0.04]",
    Icon: Flame,
  },
  warning: {
    label: "Watch",
    variant: "warning",
    borderClass: "border-amber-500/30 bg-amber-500/[0.03]",
    Icon: AlertTriangle,
  },
  info: {
    label: "Observation",
    variant: "info",
    borderClass: "border-slate-800 bg-[#0A111F]/70",
    Icon: Info,
  },
};

export function InsightsPanel({
  insights,
  selectedService,
  onFocusService,
}: InsightsPanelProps) {
  return (
    <Card>
      <CardHeader
        title="Investigate First — Operational Insights"
        subtitle="Rule-based triage separating observed telemetry from recommended next checks"
        action={
          <Badge variant="neutral">
            <Compass className="h-3 w-3 text-sky-400" aria-hidden="true" />
            <span>
              {insights.length} finding{insights.length === 1 ? "" : "s"}
            </span>
          </Badge>
        }
      />

      <div className="p-4 sm:p-5">
        {insights.length === 0 ? (
          <p className="text-xs text-slate-400">
            No significant operational anomalies detected in the active filter window.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
            {insights.map((insight) => {
              const meta = SEVERITY_META[insight.severity];
              const Icon = meta.Icon;
              const isFocused =
                insight.affectedService !== null &&
                selectedService === insight.affectedService;

              return (
                <article
                  key={insight.id}
                  className={`flex flex-col justify-between gap-3 rounded-xl border p-4 ${meta.borderClass}`}
                >
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={meta.variant}>
                          <Icon className="h-3 w-3" aria-hidden="true" />
                          <span>{meta.label}</span>
                        </Badge>
                        <span className="rounded border border-slate-800 bg-[#080D1A] px-2 py-0.5 text-[11px] font-medium capitalize text-slate-400">
                          {insight.category.replace("_", " ")}
                        </span>
                      </div>

                      {insight.affectedService ? (
                        <button
                          type="button"
                          onClick={() =>
                            onFocusService(
                              isFocused ? "all" : (insight.affectedService as string),
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-slate-700/80 bg-slate-800/70 px-2 py-1 text-[11px] font-medium text-sky-300 transition hover:border-sky-500/40 hover:text-sky-200 focus-visible:outline-2 focus-visible:outline-sky-400"
                        >
                          <span>
                            {isFocused
                              ? "Show all services"
                              : `Focus ${insight.affectedService}`}
                          </span>
                          <ArrowRight className="h-3 w-3" aria-hidden="true" />
                        </button>
                      ) : null}
                    </div>

                    <h3 className="text-sm font-semibold text-slate-100">
                      {insight.title}
                    </h3>

                    <dl className="space-y-2 text-xs leading-relaxed">
                      <div>
                        <dt className="font-medium text-slate-400">
                          Observation
                        </dt>
                        <dd className="text-slate-200">{insight.observation}</dd>
                      </div>
                      <div>
                        <dt className="font-medium text-slate-400">
                          Supporting evidence
                        </dt>
                        <dd className="text-slate-300">{insight.evidence}</dd>
                      </div>
                      <div>
                        <dt className="font-medium text-slate-400">
                          Why investigate
                        </dt>
                        <dd className="text-slate-300">
                          {insight.whyInvestigate}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  <div className="rounded-lg border border-slate-800/80 bg-[#080D1A]/80 px-3 py-2 text-xs">
                    <span className="font-semibold text-sky-300">
                      Recommended check:{" "}
                    </span>
                    <span className="text-slate-300">
                      {insight.recommendation}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </Card>
  );
}
