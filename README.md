# ServicePulse

**Operational clarity. Actionable insights.**

ServicePulse is a full-stack operations analytics dashboard built with Next.js (App Router), TypeScript, Tailwind CSS, and Recharts. It transforms 30 days of multi-service telemetry (`service-usage.json`) into prioritized operational intelligence so an operations lead can assess platform health, spot regressions, isolate affected services, and check data integrity in under ten minutes each morning.

---

## Business Problem

An operations lead oversees eight production services across multiple cloud regions (`ap-south-1`, `ap-southeast-1`, `eu-west-1`, `us-east-1`) over a 30-day reporting window (`2026-10-01` to `2026-10-30`). Raw operational feeds contain duplicate records, case-mismatched identifiers, missing latency readings, negative metered cost anomalies, and out-of-order rows. ServicePulse normalizes these imperfections transparently on the server and answers six core questions:

1. **Overall usage:** Total requests, daily averages, error rate, weighted `p95` latency, and metered cost (`USD`).
2. **Top consumers:** Which services drive request volume (`web-gateway`, `notifications`, `search`) and spend (`web-gateway`, `search`, `payments-api`), plus high unit-cost outliers (`reports`).
3. **Directional shifts:** Period-over-period comparisons across equal preceding windows (or equal intra-period halves when starting at dataset start).
4. **Anomalies requiring attention:** Automated detection of concurrent error-rate and latency degradation (`search` escalating from `2026-10-21` through `2026-10-30`) plus single-day modified Z-score outliers.
5. **What to investigate first:** Ranked operational triage cards separating observed evidence from recommended engineering checks.
6. **Date-range sensitivity:** Unified filtering across KPIs, time-series charts, service breakdown, service table, and insights synchronized via URL parameters.

---

## Key Features

- **Server-Side Data Pipeline:** Deterministic loading, schema validation, deduplication, collision quarantine, chronological sorting, and complete data-quality audit summary (`data/service-usage.json` kept strictly server-side outside `public/`).
- **Synchronized REST API:** `GET /api/usage`, `GET /api/services`, and `GET /api/insights` backed by shared query validation and aggregation logic with zero duplicated business rules.
- **Executive KPI Summary:** Four decision-focused cards (`Total Requests`, `Highest Usage Service`, `Error Rate & Latency`, `Metered Cost (USD)`) with zero-baseline and missing-comparison protection.
- **Interactive Trend Visualization:** Multi-metric Recharts time-series (`Requests`, `Error Rate`, `p95 Latency`, `Cost (USD)`) with `Total` aggregate area mode and `By service` multi-line comparison mode.
- **Interactive Service Distribution & Table:** Sortable telemetry table and clickable distribution bars to isolate any service with one click.
- **Explainable Insight Engine:** Rule-based operational triage using period comparisons and Median/MAD modified Z-scores, clearly distinguishing observations from next-step recommendations.
- **Data Quality Audit Panel:** Transparent disclosure of inspected, valid, excluded, quarantined, and field-flagged records.
- **Shareable URL State & Guardrails:** Bookmarked filter URLs (`startDate`, `endDate`, `service`, `search`, `metric`), aborted in-flight requests to prevent stale UI updates, and client + server date-range validation.

---

## Technology Stack

- **Framework:** Next.js 16 (App Router, Route Handlers, TypeScript strict mode)
- **Frontend:** React 19, Tailwind CSS v4, Recharts, Lucide React
- **Testing:** Vitest, React Testing Library, `@testing-library/jest-dom`, `jsdom`
- **Code Quality:** ESLint (`eslint-config-next`), TypeScript (`tsc --noEmit`)

---

## Architecture & Project Structure

```text
safeAI_dashboard/
├── data/
│   └── service-usage.json          # Raw source dataset (server-side only, never exposed via /public)
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   ├── usage/route.ts      # GET /api/usage
│   │   │   ├── services/route.ts   # GET /api/services
│   │   │   └── insights/route.ts   # GET /api/insights
│   │   ├── globals.css
│   │   ├── layout.tsx
│   │   └── page.tsx
│   ├── components/
│   │   ├── dashboard/              # Header, filters, KPI cards, charts, insights, table, audit
│   │   └── ui/                     # Reusable Card and Badge primitives
│   ├── lib/
│   │   ├── constants/services.ts   # Deterministic service chart palette
│   │   ├── data/
│   │   │   ├── loader.ts           # Cached file loader with mtime & forceRefresh invalidation
│   │   │   ├── validation.ts       # Runtime field & query parameter validation
│   │   │   ├── normalize.ts        # Deduplication, quarantine, sorting, and audit reporting
│   │   │   ├── aggregations.ts     # Shared KPI, daily series, service & delta computations
│   │   │   ├── insights.ts         # Rule-based operational triage & MAD outlier detection
│   │   │   └── service.ts          # Shared API query orchestrator and error handler
│   │   └── utils/
│   │       ├── date.ts             # Strict UTC calendar date parsing and range helpers
│   │       └── format.ts           # Locale-pinned (en-US) numeric, USD, and latency formatters
│   ├── test/
│   │   ├── normalization.test.ts
│   │   ├── aggregation.test.ts
│   │   ├── insights.test.ts
│   │   ├── api.test.ts
│   │   ├── dashboard.test.tsx
│   │   └── setup.ts
│   └── types/
│       └── usage.ts                # Shared strict TypeScript contracts
├── next.config.ts                  # Security headers & outputFileTracingIncludes for ./data/**/*
├── vitest.config.mts
├── tsconfig.json
└── package.json
```

---

## Setup & Running Locally

### Prerequisites

- Node.js `>= 20` (developed on Node `24.x`)
- `npm`

### One-Command Startup

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser. Both the frontend UI and backend Route Handlers start together from this single command.

### Environment Variables

No environment variables or API keys are required. The application operates solely on the local server-side dataset at `data/service-usage.json`.

### Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the full-stack Next.js development server |
| `npm run build` | Build production server and client bundles |
| `npm run start` | Run the production build locally |
| `npm test` | Run all Vitest unit, API, and UI integration tests |
| `npm run typecheck` | Run strict TypeScript checking (`tsc --noEmit`) |
| `npm run lint` | Run ESLint checks across the codebase |

---

## API Documentation

All three endpoints accept identical optional query parameters so metrics, charts, tables, and insights always reflect the exact same filter state:

| Query Parameter | Type | Description |
| --- | --- | --- |
| `startDate` | `YYYY-MM-DD` | Inclusive start calendar date |
| `endDate` | `YYYY-MM-DD` | Inclusive end calendar date (must not precede `startDate`) |
| `service` | `string` | `all`, a canonical service slug, or comma-separated service slugs |
| `search` | `string` | Case-insensitive substring filter across service, region, or date (`<= 120` chars) |
| `refresh` | `true` | Optional cache bypass to reload `data/service-usage.json` from disk |

Invalid query inputs (`400 Bad Request`) return a structured JSON envelope:

```json
{
  "error": {
    "code": "INVALID_DATE_RANGE",
    "message": "endDate (2026-10-10) cannot precede startDate (2026-10-20)."
  }
}
```

### `GET /api/usage`
Returns `meta` (dataset bounds, applied filters, load timestamp), `summary` (KPI totals, top services, period comparison metadata and deltas), `dailySeries` (sorted chronological points with per-service breakdowns), filtered normalized `records`, and `quality` audit summary.

### `GET /api/services`
Returns `meta`, active `comparison` window metadata, per-service aggregated metrics (`observedDays`, `totalRequests`, `avgDailyRequests`, `errorRate`, `avgP95Ms`, `totalCostUsd`, `costPer1kRequests`, period deltas, and `trend` classification), and `quality`.

### `GET /api/insights`
Returns `meta`, `comparison`, prioritized `insights` (`critical`, `warning`, `info`) with structured `observation`, `evidence`, `whyInvestigate`, and `recommendation` fields, and `quality`.

---

## Data Normalization Decisions (`service-usage.json`)

Inspection of the original `241`-record dataset (`2026-10-01` to `2026-10-30`) uncovered five concrete data-quality issues, each handled deterministically and preserved in `DataQualitySummary` without modifying `data/service-usage.json`:

1. **Exact Duplicate (`2026-10-12`, `payments-api`):**
   - Two identical records (`92,895` requests, `280` errors, `167 ms` p95, `$92.04`).
   - **Rule:** Retained first occurrence and excluded `1` exact duplicate to prevent double-counting.
2. **Case-Variant Service Collision (`2026-10-19`, `"Payments-API"`):**
   - Lowercasing `"Payments-API"` (`588,035` requests, `737` errors, `46 ms` p95, `$147.03`) produces `"payments-api"`, colliding with the existing canonical `payments-api` record (`95,398` requests, `183 ms` p95, `$96.98`) on the same date while `web-gateway` is absent on `2026-10-19`.
   - **Rule:** Prefer exact lowercase canonical match and quarantine the conflicting `"Payments-API"` record rather than merging it into `payments-api` (which would cause a false 6x spike) or guessing reassignment to `web-gateway`. The quarantine and missing `web-gateway` coverage (`29/30` days) are explicitly reported in both Data Quality and Insights, and `web-gateway` daily averages divide by its `29` observed days rather than fabricating a zero day.
3. **Negative Metered Cost (`2026-10-09`, `search`):**
   - `cost_usd` is `-130.28` on an active day with `273,809` requests and `1,695` errors.
   - **Rule:** Preserve valid `requests`, `errors`, and `p95_ms` (`248 ms`), set `costUsd` to `null`, exclude from `cost_usd` sums, and compute `search` unit cost (`$0.50 / 1k requests`) strictly over the `29` valid cost-matched days.
4. **Missing Tail Latency (`p95_ms: null`):**
   - Occurs on `2026-10-05` (`media-resize`) and `2026-10-15` (`auth-api`).
   - **Rule:** Keep `p95Ms` as `null` (never coerced to `0 ms`) and omit from latency average denominators.
5. **Out-of-Order Records (`2026-10-25`, `ledger`):**
   - Appears after `2026-10-26` entries in the source array.
   - **Rule:** Sort all validated records deterministically by `(date ASC, service ASC)`.

---

## Vercel Deployment Notes

- `next.config.ts` configures `outputFileTracingIncludes: { "/api/**": ["./data/**/*"] }` so serverless Route Handlers reliably bundle `data/service-usage.json` in production.
- No secrets or local filesystem paths outside `process.cwd()` are used.
- Deploy cleanly by importing the repository in Vercel with default Next.js build settings (`npm run build`).

---

## Known Limitations & Future Improvements

- **Static Local Dataset:** Telemetry is read from `data/service-usage.json` rather than a live database or streaming ingestion pipeline.
- **Unattributed Quarantined Record:** The `2026-10-19` `"Payments-API"` row is quarantined rather than automatically mapped to `web-gateway` because automated heuristic reassignment without an upstream source ID carries attribution risk.
- **Future Improvements:** Add configurable per-service SLO thresholds (error rate and `p95` latency budgets), day-of-week-aware seasonal baselines (weekday vs. weekend normalization), and persistent audit acknowledgement workflows.
