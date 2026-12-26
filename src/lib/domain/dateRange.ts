/** Inclusive UTC calendar-day range from YYYY-MM-DD query values. */
export function utcDayRange(
  dateFrom?: string,
  dateTo?: string,
): { gte?: Date; lte?: Date } | undefined {
  const from = dateFrom?.trim() ?? "";
  const to = dateTo?.trim() ?? "";
  const range: { gte?: Date; lte?: Date } = {};
  if (/^\d{4}-\d{2}-\d{2}$/.test(from)) {
    range.gte = new Date(`${from}T00:00:00.000Z`);
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(to)) {
    range.lte = new Date(`${to}T23:59:59.999Z`);
  }
  return range.gte || range.lte ? range : undefined;
}

export function hasDateFilter(dateFrom?: string, dateTo?: string): boolean {
  return Boolean(dateFrom?.trim() || dateTo?.trim());
}

/** India calendar day (YYYY-MM-DD). */
export function todayIsoDayIst(now = new Date()): string {
  return now.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

/** First day of the current India calendar month. */
export function currentMonthStartIst(now = new Date()): string {
  const today = todayIsoDayIst(now);
  return `${today.slice(0, 7)}-01`;
}

/** Last day of the current India calendar month. */
export function currentMonthEndIst(now = new Date()): string {
  return monthEndFromStart(currentMonthStartIst(now));
}

/** Last day for a month start YYYY-MM-01. */
export function monthEndFromStart(monthStart: string): string {
  const [year, month] = monthStart.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${year}-${String(month).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
}

/** India calendar day `days` before today, YYYY-MM-DD. */
export function daysAgoIsoDayIst(days: number, now = new Date()): string {
  const today = todayIsoDayIst(now);
  const [year, month, day] = today.split("-").map(Number);
  const shifted = new Date(Date.UTC(year, month - 1, day - days));
  return shifted.toISOString().slice(0, 10);
}

/**
 * First visit (both params omitted) defaults to the current India month.
 * Explicit empty values mean the user cleared the dates and wants the full history.
 */
export function resolveReportDateRange(
  dateFrom: string | undefined,
  dateTo: string | undefined,
  now = new Date(),
): { dateFrom: string; dateTo: string } {
  if (dateFrom === undefined && dateTo === undefined) {
    return { dateFrom: currentMonthStartIst(now), dateTo: todayIsoDayIst(now) };
  }
  return { dateFrom: dateFrom?.trim() || "", dateTo: dateTo?.trim() || "" };
}

/** Shift a month-start YYYY-MM-01 by `deltaMonths`. */
export function shiftMonthStart(monthStart: string, deltaMonths: number): string {
  const [year, month] = monthStart.split("-").map(Number);
  const shifted = new Date(Date.UTC(year, month - 1 + deltaMonths, 1));
  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, "0")}-01`;
}

export function lastMonthStartIst(now = new Date()): string {
  return shiftMonthStart(currentMonthStartIst(now), -1);
}

export function lastMonthEndIst(now = new Date()): string {
  return monthEndFromStart(lastMonthStartIst(now));
}

/** Indian financial year (1 Apr – 31 Mar). */
export function currentFinancialYearRangeIst(now = new Date()): {
  from: string;
  to: string;
} {
  const today = todayIsoDayIst(now);
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  if (month >= 4) {
    return { from: `${year}-04-01`, to: `${year + 1}-03-31` };
  }
  return { from: `${year - 1}-04-01`, to: `${year}-03-31` };
}
