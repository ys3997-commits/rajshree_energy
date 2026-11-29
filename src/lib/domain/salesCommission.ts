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
