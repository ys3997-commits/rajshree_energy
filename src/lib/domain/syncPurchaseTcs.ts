import { DoCalculationAsPer } from "@/generated/prisma";
import { isoDateOnly } from "@/lib/domain/collectionFollowUps";
import {
  computePurchaseFinalRate,
  type DecimalLike,
} from "@/lib/domain/computations";
import {
  adjustCustomerDue,
  dispatchedAmount,
} from "@/lib/domain/customerDue";
import {
  resolveTcsBasisAsOf,
  type TcsCalculationBasis,
} from "@/lib/domain/purchaseRate";
import type { PrismaTx } from "@/lib/prisma";
import { Decimal } from "@prisma/client/runtime/library";

function money3(value: Decimal | null | undefined): Decimal | null {
  if (value == null) return null;
  return new Decimal(value.toString()).toDecimalPlaces(3);
}

function sameMoney(
  current: Decimal | null | undefined,
  next: Decimal | null,
): boolean {
  const left = money3(current);
  const right = money3(next);
  if (left == null && right == null) return true;
  if (left == null || right == null) return false;
  return left.equals(right);
}

/**
 * Copy the vendor's dated TCS basis onto each purchase order (as of the PO date)
 * and move vendor due by the change in dispatched amount.
 */
export async function syncImporterPurchaseOrdersToTcs(
  tx: PrismaTx,
  importerId: string,
): Promise<number> {
  const customer = await tx.customer.findUnique({
    where: { id: importerId },
    select: {
      tcsCalculationBasis: true,
      tcsBasisHistory: {
        orderBy: { effectiveFrom: "desc" },
        select: { basis: true, effectiveFrom: true },
      },
    },
  });
  if (!customer) return 0;

  const periods = customer.tcsBasisHistory.map((row) => ({
    basis: row.basis as TcsCalculationBasis,
    effectiveFrom: isoDateOnly(row.effectiveFrom) ?? "",
  }));

  const orders = await tx.purchaseOrder.findMany({
    where: { importerId },
    select: {
      id: true,
      orderDate: true,
      rate: true,
      finalRate: true,
      tcsCalculationBasis: true,
      doCalculationAsPer: true,
      doRate: true,
      dispatchedOrder: true,
    },
  });

  let updated = 0;
  for (const order of orders) {
    const basis = resolveTcsBasisAsOf(
      periods,
      isoDateOnly(order.orderDate),
      customer.tcsCalculationBasis,
    );
    const nextFinal = computePurchaseFinalRate(
      order.rate as DecimalLike | null,
      basis,
    );
    const nextDoRate =
      order.doCalculationAsPer === DoCalculationAsPer.FINAL_PRICE
        ? nextFinal
        : order.doRate;
    const basisChanged = basis !== order.tcsCalculationBasis;
    const finalChanged = !sameMoney(order.finalRate, nextFinal);
    const doRateChanged = !sameMoney(order.doRate, nextDoRate);
    if (!basisChanged && !finalChanged && !doRateChanged) continue;

    const storedFinal = money3(nextFinal);
    const storedDoRate = money3(nextDoRate);
    await tx.purchaseOrder.update({
      where: { id: order.id },
      data: {
        tcsCalculationBasis: basis,
        finalRate: storedFinal,
        ...(order.doCalculationAsPer === DoCalculationAsPer.FINAL_PRICE
          ? { doRate: storedDoRate }
          : {}),
      },
    });

    const oldAmount = dispatchedAmount(order.finalRate, order.dispatchedOrder);
    const newAmount = dispatchedAmount(storedFinal, order.dispatchedOrder);
    await adjustCustomerDue(tx, importerId, oldAmount.minus(newAmount));
    updated += 1;
  }

  return updated;
}
