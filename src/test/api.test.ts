import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { GET as getInsights } from "@/app/api/insights/route";
import { GET as getServices } from "@/app/api/services/route";
import { GET as getUsage } from "@/app/api/usage/route";
import type {
  ApiErrorResponse,
  InsightsApiResponse,
  ServicesApiResponse,
  UsageApiResponse,
} from "@/types/usage";

function makeRequest(pathWithQuery: string): NextRequest {
  return new NextRequest(`http://localhost:3000${pathWithQuery}`);
}

describe("REST API Route Handlers", () => {
  it("returns synchronized usage, services, and insights payloads on GET", async () => {
    const [usageRes, servicesRes, insightsRes] = await Promise.all([
      getUsage(makeRequest("/api/usage")),
      getServices(makeRequest("/api/services")),
      getInsights(makeRequest("/api/insights")),
    ]);

    expect(usageRes.status).toBe(200);
    expect(servicesRes.status).toBe(200);
    expect(insightsRes.status).toBe(200);

    const usage = (await usageRes.json()) as UsageApiResponse;
    const services = (await servicesRes.json()) as ServicesApiResponse;
    const insights = (await insightsRes.json()) as InsightsApiResponse;

    expect(usage.summary.totalRequests).toBe(44229319);
    expect(usage.dailySeries).toHaveLength(30);
    expect(services.services).toHaveLength(8);
    expect(insights.insights.length).toBeGreaterThan(0);
    expect(insights.insights[0].affectedService).toBe("search");
    expect(usage.quality.validRecords).toBe(239);
  });

  it("filters consistently across /api/usage, /api/services, and /api/insights", async () => {
    const query = "?service=search&startDate=2026-10-24&endDate=2026-10-30";
    const [usageRes, servicesRes, insightsRes] = await Promise.all([
      getUsage(makeRequest(`/api/usage${query}`)),
      getServices(makeRequest(`/api/services${query}`)),
      getInsights(makeRequest(`/api/insights${query}`)),
    ]);

    expect(usageRes.status).toBe(200);
    const usage = (await usageRes.json()) as UsageApiResponse;
    const services = (await servicesRes.json()) as ServicesApiResponse;
    const insights = (await insightsRes.json()) as InsightsApiResponse;

    expect(usage.records).toHaveLength(7);
    expect(services.services).toHaveLength(1);
    expect(services.services[0].service).toBe("search");
    expect(usage.summary.totalRequests).toBe(services.services[0].totalRequests);
    expect(
      insights.insights.some((i) => i.affectedService === "search"),
    ).toBe(true);
  });

  it("sets no-store cache control when refresh=true is requested", async () => {
    const res = await getUsage(makeRequest("/api/usage?refresh=true"));
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });

  it("returns 400 validation errors for invalid dates, inverted ranges, unknown services, and overlong search", async () => {
    const invertedRes = await getUsage(
      makeRequest("/api/usage?startDate=2026-10-20&endDate=2026-10-10"),
    );
    expect(invertedRes.status).toBe(400);
    const invertedJson = (await invertedRes.json()) as ApiErrorResponse;
    expect(invertedJson.error.code).toBe("INVALID_DATE_RANGE");

    const invalidCalendarRes = await getServices(
      makeRequest("/api/services?startDate=2026-02-30"),
    );
    expect(invalidCalendarRes.status).toBe(400);
    const invalidCalendarJson =
      (await invalidCalendarRes.json()) as ApiErrorResponse;
    expect(invalidCalendarJson.error.code).toBe("INVALID_START_DATE");

    const unknownSvcRes = await getInsights(
      makeRequest("/api/insights?service=nonexistent-service"),
    );
    expect(unknownSvcRes.status).toBe(400);
    const unknownSvcJson = (await unknownSvcRes.json()) as ApiErrorResponse;
    expect(unknownSvcJson.error.code).toBe("UNKNOWN_SERVICE");

    const longSearch = "a".repeat(121);
    const longSearchRes = await getUsage(
      makeRequest(`/api/usage?search=${longSearch}`),
    );
    expect(longSearchRes.status).toBe(400);
    const longSearchJson = (await longSearchRes.json()) as ApiErrorResponse;
    expect(longSearchJson.error.code).toBe("SEARCH_TOO_LONG");
  });
});
