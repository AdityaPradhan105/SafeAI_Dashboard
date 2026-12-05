const EN_US_INT = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 0,
});

const EN_US_COMPACT = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 2,
});

const EN_US_USD = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const EN_US_USD_WHOLE = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

export function formatInteger(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—";
  }
  return EN_US_INT.format(Math.round(value));
}

export function formatCompactNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—";
  }
  if (Math.abs(value) < 1000) {
    return EN_US_INT.format(Math.round(value));
  }
  return EN_US_COMPACT.format(value);
}

export function formatCurrencyUsd(
  value: number | null | undefined,
  wholeDollars = false,
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—";
  }
  return wholeDollars ? EN_US_USD_WHOLE.format(value) : EN_US_USD.format(value);
}

export function formatPercent(
  ratio: number | null | undefined,
  decimals = 2,
): string {
  if (ratio === null || ratio === undefined || !Number.isFinite(ratio)) {
    return "—";
  }
  return `${(ratio * 100).toFixed(decimals)}%`;
}

export function formatPercentPoints(
  pctValue: number | null | undefined,
  decimals = 1,
): string {
  if (pctValue === null || pctValue === undefined || !Number.isFinite(pctValue)) {
    return "—";
  }
  return `${pctValue.toFixed(decimals)}%`;
}

export function formatSignedPercent(
  pctValue: number | null | undefined,
  decimals = 1,
): string {
  if (pctValue === null || pctValue === undefined || !Number.isFinite(pctValue)) {
    return "N/A";
  }
  const rounded = Number(pctValue.toFixed(decimals));
  if (rounded === 0) return "0.0%";
  const sign = rounded > 0 ? "+" : "";
  return `${sign}${rounded.toFixed(decimals)}%`;
}

export function formatLatencyMs(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—";
  }
  return `${EN_US_INT.format(Math.round(value))} ms`;
}

export function formatTimestampUtc(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return isoTimestamp;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(date);
}
