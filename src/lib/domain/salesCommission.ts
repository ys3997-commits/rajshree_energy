import { Decimal } from "@prisma/client/runtime/library";
import { toDecimal, type DecimalLike } from "@/lib/domain/computations";

/** Commission = dispatched MT × rate (Rs/MT). */
export function commissionAmount(
  dispatchedQuantity: DecimalLike | null | undefined,
  commissionPerMt: DecimalLike | null | undefined,
): Decimal {
  if (dispatchedQuantity == null || commissionPerMt == null) {
    return new Decimal(0);
  }
  const qty = toDecimal(dispatchedQuantity);
  const rate = toDecimal(commissionPerMt);
  if (!qty.isFinite() || !rate.isFinite() || qty.lte(0) || rate.lte(0)) {
    return new Decimal(0);
  }
  return qty.mul(rate).toDecimalPlaces(2);
}

export function normalizeExecutiveKey(name: string | null | undefined): string {
  return (name?.trim() ?? "").toLowerCase();
}

export function displayExecutiveName(name: string | null | undefined): string {
  const trimmed = name?.trim() ?? "";
  return trimmed || "Unassigned";
}

export type CommissionRatePeriod = {
  id?: string;
  /** Inclusive start day YYYY-MM-DD. */
  effectiveFrom: string;
  commissionPerMt: DecimalLike;
};

function isoDay(value: string | Date): string {
  if (typeof value === "string") return value.trim().slice(0, 10);
  return value.toISOString().slice(0, 10);
}

/**
 * Latest rate whose effectiveFrom ≤ asOfDate.
 * Periods must be unique by effectiveFrom; ties are impossible.
 * Returns 0 when no period covers the date.
 */
export function resolveCommissionRate(
  periods: readonly CommissionRatePeriod[],
  asOfDate: string | Date,
): Decimal {
  const asOf = isoDay(asOfDate);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(asOf) || periods.length === 0) {
    return new Decimal(0);
  }

  let bestFrom = "";
  let bestRate: DecimalLike | null = null;
  for (const period of periods) {
    const from = isoDay(period.effectiveFrom);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from)) continue;
    if (from > asOf) continue;
    if (!bestFrom || from > bestFrom) {
      bestFrom = from;
      bestRate = period.commissionPerMt;
    }
  }
  if (bestRate == null) return new Decimal(0);
  const rate = toDecimal(bestRate);
  return rate.isFinite() && rate.gte(0) ? rate : new Decimal(0);
}

/** Effective-from day of the period that applies on asOfDate, or null. */
export function resolveCommissionRateEffectiveFrom(
  periods: readonly CommissionRatePeriod[],
  asOfDate: string | Date,
): string | null {
  const asOf = isoDay(asOfDate);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(asOf) || periods.length === 0) {
    return null;
  }

  let bestFrom = "";
  for (const period of periods) {
    const from = isoDay(period.effectiveFrom);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from)) continue;
    if (from > asOf) continue;
    if (!bestFrom || from > bestFrom) bestFrom = from;
  }
  return bestFrom || null;
}

/** Calendar day before YYYY-MM-DD (UTC). */
export function dayBeforeIso(isoDate: string): string {
  const day = isoDay(isoDate);
  const date = new Date(`${day}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

export type CommissionRateDisplayPeriod = {
  id: string | null;
  effectiveFrom: string;
  /** Inclusive end day, or null while the period is still open. */
  effectiveTo: string | null;
  commissionPerMt: DecimalLike;
  isCurrent: boolean;
};

/**
 * Turns start-only rate rows into clear from→to periods (newest first).
 * Open current period has effectiveTo = null.
 */
export function commissionRateDisplayPeriods(
  periods: readonly CommissionRatePeriod[],
  asOfDate: string | Date = new Date(),
): CommissionRateDisplayPeriod[] {
  const asOf = isoDay(asOfDate);
  const sorted = [...periods]
    .map((period) => ({
      id: period.id?.trim() || null,
      effectiveFrom: isoDay(period.effectiveFrom),
      commissionPerMt: period.commissionPerMt,
    }))
    .filter((period) => /^\d{4}-\d{2}-\d{2}$/.test(period.effectiveFrom))
    .sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));

  const withRanges: CommissionRateDisplayPeriod[] = sorted.map(
    (period, index) => {
      const next = sorted[index + 1];
      const effectiveTo = next ? dayBeforeIso(next.effectiveFrom) : null;
      const isCurrent =
        period.effectiveFrom <= asOf &&
        (effectiveTo == null || effectiveTo >= asOf);
      return {
        id: period.id,
        effectiveFrom: period.effectiveFrom,
        effectiveTo,
        commissionPerMt: period.commissionPerMt,
        isCurrent,
      };
    },
  );

  return withRanges.reverse();
}
