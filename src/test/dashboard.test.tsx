import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ServicePulseDashboard } from "@/components/dashboard/ServicePulseDashboard";
import {
  buildInsightsPayload,
  buildServicesPayload,
  buildUsagePayload,
} from "@/lib/data/service";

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

describe("ServicePulseDashboard UI Integration", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/");

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const urlStr = String(input);
        const url = new URL(urlStr, "http://localhost:3000");

        if (url.pathname === "/api/usage") {
          const payload = buildUsagePayload(url.searchParams);
          return new Response(JSON.stringify(payload), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }
        if (url.pathname === "/api/services") {
          const payload = buildServicesPayload(url.searchParams);
          return new Response(JSON.stringify(payload), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }
        if (url.pathname === "/api/insights") {
          const payload = buildInsightsPayload(url.searchParams);
          return new Response(JSON.stringify(payload), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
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

    // Expand Data Quality audit panel
    fireEvent.click(screen.getByRole("button", { name: /Inspect audit log/i }));
    expect(
      screen.getByText(/Excluded & Quarantined Records/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Quarantined conflicting case-variant record/i),
    ).toBeInTheDocument();
  });

  it("updates dashboard cleanly when filtering by service and displays empty state on unmatched search", async () => {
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

    const serviceSelect = screen.getByLabelText(/^Service$/i);
    fireEvent.change(serviceSelect, { target: { value: "search" } });

    await waitFor(() => {
      expect(screen.getByText("6,930,654")).toBeInTheDocument();
    });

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

  it("prevents invalid date range where end date precedes start date", async () => {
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

    const endInput = screen.getByLabelText(/End date/i);
    fireEvent.change(endInput, { target: { value: "2026-09-15" } });

    expect(
      screen.getByText(/End date \(2026-09-15\) cannot precede start date/i),
    ).toBeInTheDocument();
  });
});
