const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const SHORT_WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/**
 * Strictly validates a YYYY-MM-DD calendar date without silently rolling over invalid dates
 * like 2026-02-30 or 2026-13-01.
 */
export function isValidIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !ISO_DATE_RE.test(value)) {
    return false;
  }
  const [yearStr, monthStr, dayStr] = value.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);

  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return false;
  }

  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

/**
 * Parses a validated YYYY-MM-DD date string into a UTC Date at midnight.
 */
export function parseIsoDateUtc(dateStr: string): Date {
  const [year, month, day] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

/**
 * Formats a UTC Date object back to YYYY-MM-DD.
 */
export function toIsoDateUtc(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Adds a signed integer number of days to a YYYY-MM-DD date string in UTC.
 */
export function addDaysIso(dateStr: string, deltaDays: number): string {
  const dt = parseIsoDateUtc(dateStr);
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return toIsoDateUtc(dt);
}

/**
 * Inclusive number of calendar days between startDate and endDate (YYYY-MM-DD).
 */
export function diffDaysInclusive(startDate: string, endDate: string): number {
  const msPerDay = 86_400_000;
  const start = parseIsoDateUtc(startDate).getTime();
  const end = parseIsoDateUtc(endDate).getTime();
  return Math.floor((end - start) / msPerDay) + 1;
}

/**
 * Enumerates all YYYY-MM-DD calendar days between startDate and endDate inclusive.
 */
export function enumerateDatesInclusive(
  startDate: string,
  endDate: string,
): string[] {
  const count = diffDaysInclusive(startDate, endDate);
  if (count <= 0) return [];
  const result: string[] = [];
  for (let i = 0; i < count; i += 1) {
    result.push(addDaysIso(startDate, i));
  }
  return result;
}

/**
 * Returns deterministic short weekday label and weekend flag in UTC.
 */
export function getDayMetadata(dateStr: string): {
  dayOfWeek: string;
  isWeekend: boolean;
} {
  const dow = parseIsoDateUtc(dateStr).getUTCDay();
  return {
    dayOfWeek: SHORT_WEEKDAYS[dow] ?? "Unknown",
    isWeekend: dow === 0 || dow === 6,
  };
}

/**
 * Formats YYYY-MM-DD to concise display like "Oct 19" or "Oct 19, 2026".
 */
export function formatShortDate(
  dateStr: string,
  includeYear = false,
): string {
  if (!isValidIsoDate(dateStr)) return dateStr;
  const [year, month, day] = dateStr.split("-").map(Number);
  const mon = SHORT_MONTHS[month - 1] ?? "";
  return includeYear ? `${mon} ${day}, ${year}` : `${mon} ${day}`;
}

/**
 * Formats a date range cleanly, e.g., "Oct 1 – Oct 30, 2026".
 */
export function formatDateRange(startDate: string, endDate: string): string {
  if (!isValidIsoDate(startDate) || !isValidIsoDate(endDate)) {
    return `${startDate} – ${endDate}`;
  }
  if (startDate === endDate) {
    return formatShortDate(startDate, true);
  }
  const startYear = startDate.slice(0, 4);
  const endYear = endDate.slice(0, 4);
  if (startYear === endYear) {
    return `${formatShortDate(startDate, false)} – ${formatShortDate(endDate, true)}`;
  }
  return `${formatShortDate(startDate, true)} – ${formatShortDate(endDate, true)}`;
}
