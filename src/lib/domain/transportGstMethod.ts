/** Client-safe GST method helpers (no Prisma / Node-only imports). */

export type GstMethodCode = "RCM" | "FCM";

export const DEFAULT_GST_METHOD: GstMethodCode = "RCM";

export const GST_METHOD_OPTIONS: ReadonlyArray<{
  value: GstMethodCode;
  title: string;
}> = [
  { value: "RCM", title: "RCM" },
  { value: "FCM", title: "FCM" },
];

export type GstMethodPeriod = {
  gstMethod: GstMethodCode;
  /** ISO calendar day YYYY-MM-DD when this method starts. */
  effectiveFrom: string;
};

export function normalizeGstMethod(
  value: string | null | undefined,
): GstMethodCode {
  return value === "FCM" ? "FCM" : DEFAULT_GST_METHOD;
}

export function formatGstMethod(value: string | null | undefined): string {
  return (
    GST_METHOD_OPTIONS.find((opt) => opt.value === value)?.title ??
    GST_METHOD_OPTIONS[0].title
  );
}

/**
 * GST method in force on a calendar day.
 * Uses the latest period whose effectiveFrom is on or before that day.
 */
export function resolveGstMethodAsOf(
  periods: ReadonlyArray<GstMethodPeriod> | null | undefined,
  asOfDate: string | null | undefined,
  fallback: string | null | undefined = DEFAULT_GST_METHOD,
): GstMethodCode {
  const asOf = (asOfDate ?? "").trim().slice(0, 10);
  const rows = (periods ?? [])
    .map((row) => ({
      gstMethod: normalizeGstMethod(row.gstMethod),
      effectiveFrom: (row.effectiveFrom ?? "").trim().slice(0, 10),
    }))
    .filter((row) => /^\d{4}-\d{2}-\d{2}$/.test(row.effectiveFrom))
    .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));

  if (rows.length === 0) {
    return normalizeGstMethod(fallback);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(asOf)) {
    return rows[0].gstMethod;
  }
  const match = rows.find((row) => row.effectiveFrom <= asOf);
  return match?.gstMethod ?? rows[rows.length - 1].gstMethod;
}
