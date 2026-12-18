import { isoDateOnly } from "@/lib/domain/collectionFollowUps";
import {
  computePurchaseFinalRate,
  type DecimalLike,
} from "@/lib/domain/computations";
import {
  resolveTcsBasisAsOf,
  type TcsBasisPeriod,
  type TcsCalculationBasis,
} from "@/lib/domain/purchaseRate";
import { Decimal } from "@prisma/client/runtime/library";

export type TcsHistoryRow = {
  basis: string;
  effectiveFrom: Date | string;
};

export function tcsPeriodsFromHistory(
  rows: readonly TcsHistoryRow[] | null | undefined,
): TcsBasisPeriod[] {
  return (rows ?? []).map((row) => ({
    basis: row.basis as TcsCalculationBasis,
    effectiveFrom: isoDateOnly(row.effectiveFrom) ?? "",
  }));
}

/** TCS basis and all-in purchase rate in force on a dispatch day. */
export function purchasePricingOnDate(input: {
  rate: DecimalLike | null | undefined;
  asOf: Date | string | null | undefined;
  history?: readonly TcsHistoryRow[] | null;
  fallbackBasis?: string | null;
}): { basis: TcsCalculationBasis; finalRate: Decimal | null } {
  const basis = resolveTcsBasisAsOf(
    tcsPeriodsFromHistory(input.history),
    isoDateOnly(input.asOf),
    input.fallbackBasis,
  );
  return {
    basis,
    finalRate: computePurchaseFinalRate(input.rate, basis),
  };
}

/** All-in rate for one dispatch. Uses vendor history on that day when it was loaded. */
export function purchaseFinalFromLoadedDispatch(row: {
  dispatchDate: Date | string;
  purchaseOrder: {
    rate?: DecimalLike | null;
    finalRate?: { toString(): string } | string | number | null;
    tcsCalculationBasis?: string | null;
    importer?: {
      tcsCalculationBasis?: string | null;
      tcsBasisHistory?: readonly TcsHistoryRow[] | null;
    } | null;
  } | null;
}): Decimal | null {
  const purchase = row.purchaseOrder;
  if (!purchase) return null;
  const history = purchase.importer?.tcsBasisHistory;
  if (history && history.length > 0) {
    return purchasePricingOnDate({
      rate: purchase.rate,
      asOf: row.dispatchDate,
      history,
      fallbackBasis:
        purchase.importer?.tcsCalculationBasis ?? purchase.tcsCalculationBasis,
    }).finalRate;
  }
  if (purchase.finalRate == null || purchase.finalRate === "") return null;
  return new Decimal(purchase.finalRate.toString());
}
