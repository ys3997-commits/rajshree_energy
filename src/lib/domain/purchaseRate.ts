/** Shared purchase rate tax factors (client-safe — no Prisma). */
export const PURCHASE_GST_RATE = 0.18;
export const PURCHASE_TCS_RATE = 0.02;

/** How 2% TCS is applied on a vendor purchase. */
export type TcsCalculationBasis =
  | "BASIC_PLUS_GST"
  | "BASIC_PRICE"
  | "NOT_APPLICABLE";

export const DEFAULT_TCS_CALCULATION_BASIS: TcsCalculationBasis =
  "BASIC_PLUS_GST";

export const TCS_CALCULATION_BASIS_OPTIONS: ReadonlyArray<{
  value: TcsCalculationBasis;
  title: string;
}> = [
  {
    value: "BASIC_PLUS_GST",
    title: "TCS on Basic Price + GST",
  },
  {
    value: "BASIC_PRICE",
    title: "TCS on Basic Price",
  },
  {
    value: "NOT_APPLICABLE",
    title: "TCS Not Applicable",
  },
];

export type TcsBasisPeriod = {
  basis: TcsCalculationBasis;
  /** ISO calendar day YYYY-MM-DD when this basis starts. */
  effectiveFrom: string;
};

export function normalizeTcsCalculationBasis(
  value: string | null | undefined,
): TcsCalculationBasis {
  if (value === "BASIC_PRICE" || value === "NOT_APPLICABLE") return value;
  return DEFAULT_TCS_CALCULATION_BASIS;
}

export function formatTcsCalculationBasis(
  value: string | null | undefined,
): string {
  return (
    TCS_CALCULATION_BASIS_OPTIONS.find((opt) => opt.value === value)?.title ??
    TCS_CALCULATION_BASIS_OPTIONS[0].title
  );
}

/**
 * Basis in force on a calendar day.
 * Uses the latest period whose effectiveFrom is on or before that day.
 */
export function resolveTcsBasisAsOf(
  periods: ReadonlyArray<TcsBasisPeriod> | null | undefined,
  asOfDate: string | null | undefined,
  fallback: string | null | undefined = DEFAULT_TCS_CALCULATION_BASIS,
): TcsCalculationBasis {
  const asOf = (asOfDate ?? "").trim().slice(0, 10);
  const rows = (periods ?? [])
    .map((row) => ({
      basis: normalizeTcsCalculationBasis(row.basis),
      effectiveFrom: (row.effectiveFrom ?? "").trim().slice(0, 10),
    }))
    .filter((row) => /^\d{4}-\d{2}-\d{2}$/.test(row.effectiveFrom))
    .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));

  if (rows.length === 0) {
    return normalizeTcsCalculationBasis(fallback);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(asOf)) {
    return rows[0].basis;
  }
  const match = rows.find((row) => row.effectiveFrom <= asOf);
  return match?.basis ?? rows[rows.length - 1].basis;
}

export type RateBreakdown = {
  base: string;
  gst: string;
  tcs: string;
  final: string;
};

function roundAmount(n: number): string {
  return (Math.round(n * 100) / 100).toFixed(2);
}

/**
 * Purchase all-in rate breakdown from base rate.
 * GST = 18% of rate.
 * TCS on Basic Price + GST: 2% of (rate + GST).
 * TCS on Basic Price: 2% of rate.
 * TCS Not Applicable: no TCS.
 * Final = rate + GST + TCS.
 * Safe to import from Client Components.
 */
export function computePurchaseRateBreakdown(
  rate: string | number | null | undefined,
  tcsBasis?: string | null,
): RateBreakdown | null {
  if (rate === undefined || rate === null || rate === "") return null;
  const base = typeof rate === "number" ? rate : Number(rate);
  if (!Number.isFinite(base)) return null;
  const gst = base * PURCHASE_GST_RATE;
  const basis = normalizeTcsCalculationBasis(tcsBasis);
  const tcs =
    basis === "NOT_APPLICABLE"
      ? 0
      : basis === "BASIC_PRICE"
        ? base * PURCHASE_TCS_RATE
        : (base + gst) * PURCHASE_TCS_RATE;
  const final = base + gst + tcs;
  return {
    base: roundAmount(base),
    gst: roundAmount(gst),
    tcs: roundAmount(tcs),
    final: roundAmount(final),
  };
}

/** @deprecated Prefer computePurchaseRateBreakdown — kept for call sites that only need final. */
export function computePurchaseFinalRatePreview(
  rate: string | number | null | undefined,
): string | null {
  return computePurchaseRateBreakdown(rate)?.final ?? null;
}

/** How DO rate is derived on a purchase order. */
export type DoCalculationAsPer =
  | "BASIC_MINUS_HANDLING"
  | "BASIC_PRICE"
  | "FINAL_PRICE";

export const DO_CALCULATION_OPTIONS: ReadonlyArray<{
  value: DoCalculationAsPer;
  title: string;
}> = [
  {
    value: "BASIC_MINUS_HANDLING",
    title: "Basic − Handling Charge",
  },
  {
    value: "BASIC_PRICE",
    title: "Basic Price",
  },
  {
    value: "FINAL_PRICE",
    title: "Total Price",
  },
];

export function isDoCalculationAsPer(
  value: string | null | undefined,
): value is DoCalculationAsPer {
  return (
    value === "BASIC_MINUS_HANDLING" ||
    value === "BASIC_PRICE" ||
    value === "FINAL_PRICE"
  );
}

/** Block Amount is mandatory for basic-based DO calculation modes. */
export function isBlockAmountRequired(
  doCalculationAsPer: DoCalculationAsPer | null | undefined,
): boolean {
  return (
    doCalculationAsPer === "BASIC_MINUS_HANDLING" ||
    doCalculationAsPer === "BASIC_PRICE"
  );
}

export type DoHandlingBreakdown = {
  basic: string;
  handling: string;
  handlingGst: string;
  deduction: string;
  doRate: string;
};

/**
 * DO rate when subtracting handling + 18% GST on handling from basic price.
 * Example: 10200 − (350 + 63) = 9798
 */
export function computeDoRateMinusHandling(
  basicRate: string | number | null | undefined,
  handlingCharge: string | number | null | undefined,
): DoHandlingBreakdown | null {
  if (
    basicRate === undefined ||
    basicRate === null ||
    basicRate === "" ||
    handlingCharge === undefined ||
    handlingCharge === null ||
    handlingCharge === ""
  ) {
    return null;
  }
  const basic =
    typeof basicRate === "number" ? basicRate : Number(basicRate);
  const handling =
    typeof handlingCharge === "number"
      ? handlingCharge
      : Number(handlingCharge);
  if (!Number.isFinite(basic) || !Number.isFinite(handling)) return null;
  if (handling < 0) return null;
  const handlingGst = handling * PURCHASE_GST_RATE;
  const deduction = handling + handlingGst;
  const doRate = basic - deduction;
  return {
    basic: roundAmount(basic),
    handling: roundAmount(handling),
    handlingGst: roundAmount(handlingGst),
    deduction: roundAmount(deduction),
    doRate: roundAmount(doRate),
  };
}

/** Resolved DO rate string for the selected calculation mode. */
export function resolveDoRate(
  doCalculationAsPer: DoCalculationAsPer,
  basicRate: string | number | null | undefined,
  handlingCharge: string | number | null | undefined,
  tcsBasis?: string | null,
): string | null {
  if (doCalculationAsPer === "BASIC_MINUS_HANDLING") {
    return computeDoRateMinusHandling(basicRate, handlingCharge)?.doRate ?? null;
  }
  const breakdown = computePurchaseRateBreakdown(basicRate, tcsBasis);
  if (!breakdown) return null;
  if (doCalculationAsPer === "BASIC_PRICE") return breakdown.base;
  return breakdown.final;
}
