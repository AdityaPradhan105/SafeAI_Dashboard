import { NextRequest } from "next/server";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET as getInsights } from "@/app/api/insights/route";
import { GET as getServices } from "@/app/api/services/route";
import { GET as getUsage } from "@/app/api/usage/route";
import { ServicePulseDashboard } from "@/components/dashboard/ServicePulseDashboard";

// Mock Recharts ResponsiveContainer so charts render deterministically in jsdom without ResizeObserver
vi.mock("recharts", async () => {
  const actual = await vi.importActual<typeof import("recharts")>("recharts");
  return {
    ...actual,
    ResponsiveContainer: ({
      children,
    }: {
      children: React.ReactNode;
    }) => <div style={{ width: 800, height: 320 }}>{children}</div>,
  };
});

describe("ServicePulseDashboard Full-Stack UI Integration", () => {
  let fetchedUrls: string[] = [];

  beforeEach(() => {
    window.history.replaceState(null, "", "/");
    fetchedUrls = [];

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const urlStr = String(input);
        fetchedUrls.push(urlStr);
        const fullUrl = new URL(urlStr, "http://localhost:3000");
        const nextReq = new NextRequest(fullUrl.toString());

        if (fullUrl.pathname === "/api/usage") {
          return getUsage(nextReq);
        }
        if (fullUrl.pathname === "/api/services") {
          return getServices(nextReq);
        }
        if (fullUrl.pathname === "/api/insights") {
          return getInsights(nextReq);
        }
        return new Response("Not Found", { status: 404 });
      }),
    );
  });

  it("renders KPI cards, insights, service table, and expandable data-quality audit from API", async () => {
    render(
      <ServicePulseDashboard
        initialParams={{
          startDate: "",
          endDate: "",
          service: "all",
          search: "",
          metric: "requests",
        }}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText("44,229,319")).toBeInTheDocument();
    });

    expect(screen.getByText("ServicePulse")).toBeInTheDocument();
    expect(screen.getByText("0.38%")).toBeInTheDocument();
    expect(screen.getByText("$16,713.25")).toBeInTheDocument();
    expect(
      screen.getByText(/Sharp error-rate and p95 latency degradation/i),
    ).toBeInTheDocument();
    expect(screen.getByText("29/30d")).toBeInTheDocument();

    // Expand Data Quality audit panel
    fireEvent.click(screen.getByRole("button", { name: /Inspect audit log/i }));
    expect(
      screen.getByText(/Excluded & Quarantined Records/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Quarantined conflicting case-variant record/i),
    ).toBeInTheDocument();
  });

  it("supports chart metric switching, series mode toggle, date presets, table sorting, and refresh", async () => {
    render(
      <ServicePulseDashboard
        initialParams={{
          startDate: "",
          endDate: "",
          service: "all",
          search: "",
          metric: "requests",
        }}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText("44,229,319")).toBeInTheDocument();
    });

    // Switch chart metric tabs and series mode
    fireEvent.click(screen.getByRole("tab", { name: "Error Rate" }));
    expect(window.location.search).toContain("metric=errorRate");

    fireEvent.click(screen.getByRole("button", { name: "By service" }));
    expect(
      screen.getByRole("button", { name: "By service" }),
    ).toHaveAttribute("aria-pressed", "true");

    // Date preset: Last 7d updates all KPIs and URL state
    fireEvent.click(screen.getByRole("button", { name: "Last 7d" }));
    await waitFor(() => {
      expect(window.location.search).toContain("startDate=2026-10-24");
    });
    expect(screen.queryByText("44,229,319")).not.toBeInTheDocument();

    // Sort table by Service ascending/descending
    const serviceSortBtn = screen.getByRole("button", { name: /^Service$/i });
    fireEvent.click(serviceSortBtn);
    const serviceHeader = serviceSortBtn.closest("th");
    expect(serviceHeader).toHaveAttribute("aria-sort", "ascending");

    // Manual Refresh passes refresh=true to backend API
    fireEvent.click(
      screen.getByRole("button", { name: /Refresh usage dataset from server/i }),
    );
    await waitFor(() => {
      expect(fetchedUrls.some((u) => u.includes("refresh=true"))).toBe(true);
    });

    // Return to Full 30d preset
    fireEvent.click(screen.getByRole("button", { name: "Full 30d" }));
    await waitFor(() => {
      expect(screen.getByText("44,229,319")).toBeInTheDocument();
    });
  });

  it("updates dashboard cleanly when filtering by service, clicking insights focus, and handling unmatched search", async () => {
    render(
      <ServicePulseDashboard
        initialParams={{
          startDate: "",
          endDate: "",
          service: "all",
          search: "",
          metric: "requests",
        }}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText("44,229,319")).toBeInTheDocument();
    });

    // Focus search via insight quick action
    fireEvent.click(screen.getByRole("button", { name: /Focus search/i }));

    await waitFor(() => {
      expect(screen.getByText("6,930,654")).toBeInTheDocument();
    });
    expect(window.location.search).toContain("service=search");

    // Search yielding empty state
    const searchInput = screen.getByLabelText(/Search service or region/i);
    fireEvent.change(searchInput, { target: { value: "no-such-service-xyz" } });

    await waitFor(() => {
      expect(
        screen.getByText(/No usage telemetry matches the active filters/i),
      ).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /Reset all filters/i }));

    await waitFor(() => {
      expect(screen.getByText("44,229,319")).toBeInTheDocument();
    });
  });

  it("handles inverted initial URL date range without infinite loading and recovers on reset", async () => {
    render(
      <ServicePulseDashboard
        initialParams={{
          startDate: "2026-10-20",
          endDate: "2026-10-10",
          service: "all",
          search: "",
          metric: "requests",
        }}
      />,
    );

    expect(
      screen.getByText(/End date \(2026-10-10\) cannot precede start date/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Telemetry could not be loaded/i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Reset all filters/i }));

    await waitFor(() => {
      expect(screen.getByText("44,229,319")).toBeInTheDocument();
    });
  });

  it("surfaces backend 400 API error cleanly for invalid service URL parameter and recovers on reset", async () => {
    render(
      <ServicePulseDashboard
        initialParams={{
          startDate: "",
          endDate: "",
          service: "nonexistent-service",
          search: "",
          metric: "requests",
        }}
      />,
    );

    await waitFor(() => {
      expect(
        screen.getByText(/Unknown service filter: nonexistent-service/i),
      ).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /^Reset filters$/i }));

    await waitFor(() => {
      expect(screen.getByText("44,229,319")).toBeInTheDocument();
    });
  });

  it("displays an informative chart empty notice when viewing excluded single-day cost telemetry", async () => {
    render(
      <ServicePulseDashboard
        initialParams={{
          startDate: "2026-10-09",
          endDate: "2026-10-09",
          service: "search",
          search: "",
          metric: "costUsd",
        }}
      />,
    );

    await waitFor(() => {
      expect(
        screen.getByText(/No valid Cost \(USD\) observations in the selected window/i),
      ).toBeInTheDocument();
    });
    expect(screen.getAllByText("273,809").length).toBeGreaterThanOrEqual(1);

    // Clicking Highest Usage Service KPI card clears search -> loads all services -> clicking again selects web-gateway
    const topSvcBtn = screen.getByRole("button", {
      name: /Highest Usage Service/i,
    });
    fireEvent.click(topSvcBtn);
    await waitFor(() => {
      expect(window.location.search).not.toContain("service=search");
      expect(
        screen.getByRole("button", { name: /Highest Usage Service/i }),
      ).toHaveTextContent("web-gateway");
    });
    fireEvent.click(
      screen.getByRole("button", { name: /Highest Usage Service/i }),
    );
    await waitFor(() => {
      expect(window.location.search).toContain("service=web-gateway");
    });
  });

  it("supports ServiceBreakdown ranking tabs, breakdown click-to-filter, custom date inputs, search clear button, and audit collapse", async () => {
    render(
      <ServicePulseDashboard
        initialParams={{
          startDate: "",
          endDate: "",
          service: "all",
          search: "",
          metric: "requests",
        }}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText("44,229,319")).toBeInTheDocument();
    });

    // Switch ServiceBreakdown ranking tabs (Cost & Errors)
    const costRankBtn = screen.getByRole("button", { name: /^Cost$/i });
    const errorsRankBtn = screen.getByRole("button", { name: /^Errors$/i });
    fireEvent.click(costRankBtn);
    expect(costRankBtn).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(errorsRankBtn);
    expect(errorsRankBtn).toHaveAttribute("aria-pressed", "true");

    // Click notifications row inside ServiceBreakdown to isolate it
    const notificationsBtn = screen
      .getAllByRole("button")
      .find((b) => b.textContent?.includes("notifications") && b.hasAttribute("aria-pressed"));
    expect(notificationsBtn).toBeDefined();
    fireEvent.click(notificationsBtn!);

    await waitFor(() => {
      expect(screen.getByText("10,581,698")).toBeInTheDocument();
    });
    expect(window.location.search).toContain("service=notifications");

    // Custom Start date and End date inputs
    const startInput = screen.getByLabelText(/Start date/i);
    const endInput = screen.getByLabelText(/End date/i);
    fireEvent.change(startInput, { target: { value: "2026-10-01" } });
    fireEvent.change(endInput, { target: { value: "2026-10-03" } });

    await waitFor(() => {
      expect(window.location.search).toContain("endDate=2026-10-03");
    });

    // Search input + Clear search query button
    const searchInput = screen.getByLabelText(/Search service or region/i);
    fireEvent.change(searchInput, { target: { value: "ap-south-1" } });
    const clearSearchBtn = screen.getByRole("button", {
      name: /Clear search query/i,
    });
    fireEvent.click(clearSearchBtn);
    expect(searchInput).toHaveValue("");

    // Clear all filters returns to full 30-day dataset
    fireEvent.click(screen.getByRole("button", { name: /^Clear filters$/i }));
    await waitFor(() => {
      expect(screen.getByText("44,229,319")).toBeInTheDocument();
    });

    // Data quality audit log open and close
    fireEvent.click(screen.getByRole("button", { name: /Inspect audit log/i }));
    expect(screen.getByText(/Hide audit details/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Hide audit details/i }));
    expect(
      screen.queryByText(/Excluded & Quarantined Records/i),
    ).not.toBeInTheDocument();
  });
});
