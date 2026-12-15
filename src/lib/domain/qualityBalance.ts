import { Decimal } from "@prisma/client/runtime/library";
import { toDecimal, type DecimalLike } from "@/lib/domain/computations";
import {
  displayOrderBalance,
  formatQualityClass,
  formatSaleOrderMt,
  type QualityClassLabel,
} from "@/lib/domain/format";

export type QualityBalanceOrder = {
  orderType: string | null | undefined;
  quantity?: { toString(): string } | number | string | null;
  balanceOrder?: { toString(): string } | number | string | null;
  qualityClass?: QualityClassLabel | null;
};

function shownBalance(order: QualityBalanceOrder): Decimal {
  const shown = displayOrderBalance(order);
  if (shown == null || shown === "") return new Decimal(0);
  if (typeof shown === "number" || typeof shown === "string") {
    return toDecimal(shown);
  }
  return toDecimal(shown.toString() as DecimalLike);
}

/** Non-zero balance totals for the rows on screen, one line per quality class. */
export function qualityBalances(orders: QualityBalanceOrder[]): {
  label: string;
  balance: string;
}[] {
  const totals = new Map<string, Decimal>();
  for (const order of orders) {
    const label = formatQualityClass(order.qualityClass);
    const next = (totals.get(label) ?? new Decimal(0)).plus(shownBalance(order));
    totals.set(label, next);
  }
  return [...totals.entries()]
    .filter(([, total]) => !total.isZero())
    .sort(([a], [b]) => a.localeCompare(b, "en"))
    .map(([label, total]) => ({
      label,
      balance: formatSaleOrderMt(total),
    }));
}
