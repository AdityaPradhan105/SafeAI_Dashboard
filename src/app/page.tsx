import { ServicePulseDashboard } from "@/components/dashboard/ServicePulseDashboard";
import type { ChartMetric } from "@/components/dashboard/UsageOverviewChart";

export const dynamic = "force-dynamic";

interface HomePageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function getParam(
  params: Record<string, string | string[] | undefined>,
  key: string,
): string {
  const value = params[key];
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

const VALID_METRICS: ReadonlySet<ChartMetric> = new Set([
  "requests",
  "errorRate",
  "p95Ms",
  "costUsd",
]);

export default async function HomePage({ searchParams }: HomePageProps) {
  const resolved = await searchParams;
  const rawMetric = getParam(resolved, "metric") as ChartMetric;
  const metric: ChartMetric = VALID_METRICS.has(rawMetric)
    ? rawMetric
    : "requests";

  return (
    <ServicePulseDashboard
      initialParams={{
        startDate: getParam(resolved, "startDate"),
        endDate: getParam(resolved, "endDate"),
        service: getParam(resolved, "service") || "all",
        search: getParam(resolved, "search"),
        metric,
      }}
    />
  );
}
