import {
  CustomerCategory,
  DispatchTerms,
  OrderStatus,
  OrderType,
  PurchaseOrderStatus,
  type Order,
  type PurchaseOrder,
} from "@/generated/prisma";
import { Decimal } from "@prisma/client/runtime/library";
import {
  normalizeTcsCalculationBasis,
  PURCHASE_GST_RATE,
  PURCHASE_TCS_RATE,
} from "@/lib/domain/purchaseRate";
import { SALE_GST_RATE, SALE_TCS_RATE, saleTcsApplies } from "@/lib/domain/saleRate";

export type DecimalLike = Decimal | number | string;

export function toDecimal(value: DecimalLike): Decimal {
  return value instanceof Decimal ? value : new Decimal(value);
}

/** quantity - dispatchedOrder - closingQuantity; null when quantity is null (open order). */
export function balanceOrder(order: {
  quantity: Decimal | null;
  dispatchedOrder: Decimal;
  closingQuantity?: Decimal | null;
}): Decimal | null {
  if (order.quantity == null) return null;
  const closing = order.closingQuantity ?? new Decimal(0);
  return order.quantity.minus(order.dispatchedOrder).minus(closing);
}

/** rate * quantity * 0.18 when both present */
export function computeGst(order: {
  rate: Decimal | null;
  quantity: Decimal | null;
}): Decimal | null {
  if (order.rate == null || order.quantity == null) return null;
  return order.rate.mul(order.quantity).mul(new Decimal("0.18"));
}

const GST_RATE = new Decimal(String(PURCHASE_GST_RATE));
const TCS_RATE = new Decimal(String(PURCHASE_TCS_RATE));
const SALE_GST = new Decimal(String(SALE_GST_RATE));
const SALE_TCS = new Decimal(String(SALE_TCS_RATE));

/**
 * Purchase all-in rate per MT from base rate.
 * GST = 18% of rate.
 * Default TCS = 2% of (rate + GST). Basic-price basis uses 2% of rate.
 * TCS Not Applicable adds no TCS.
 * Final = rate + GST + TCS.
 */
export function computePurchaseFinalRate(
  rate: DecimalLike | null | undefined,
  tcsBasis?: string | null,
): Decimal | null {
  if (rate === undefined || rate === null || rate === "") return null;
  const base = toDecimal(rate);
  const gst = base.mul(GST_RATE);
  const basis = normalizeTcsCalculationBasis(tcsBasis);
  const tcs =
    basis === "NOT_APPLICABLE"
      ? new Decimal(0)
      : basis === "BASIC_PRICE"
        ? base.mul(TCS_RATE)
        : base.plus(gst).mul(TCS_RATE);
  return base.plus(gst).plus(tcs);
}

function finiteDecimal(
  value: DecimalLike | null | undefined,
): Decimal | null {
  if (value == null || value === "") return null;
  try {
    const amount = toDecimal(value);
    return amount.isFinite() ? amount : null;
  } catch {
    return null;
  }
}

/**
 * Dispatch profit on the analysis pages.
 * Calculated only when the row side is Sale.
 * Profit / MT = basic sale price − basic purchase price − freight / MT.
 * Profit amount uses unloaded quantity, or loaded quantity when unloaded is missing.
 */
export function analysisDispatchProfit(input: {
  side: "sale" | "purchase";
  basicSalePrice: DecimalLike | null | undefined;
  basicPurchasePrice: DecimalLike | null | undefined;
  freightPmt: DecimalLike | null | undefined;
  loadedQuantity: DecimalLike | null | undefined;
  unloadedQuantity: DecimalLike | null | undefined;
}): { profitPmt: string | null; profitAmount: string | null } {
  if (input.side !== "sale") {
    return { profitPmt: null, profitAmount: null };
  }
  const sale = finiteDecimal(input.basicSalePrice);
  const purchase = finiteDecimal(input.basicPurchasePrice);
  if (sale == null || purchase == null) {
    return { profitPmt: null, profitAmount: null };
  }
  const freight = finiteDecimal(input.freightPmt) ?? new Decimal(0);
  const profitPmt = sale.minus(purchase).minus(freight);
  const qty =
    finiteDecimal(input.unloadedQuantity) ??
    finiteDecimal(input.loadedQuantity);
  return {
    profitPmt: profitPmt.toDecimalPlaces(2).toString(),
    profitAmount:
      qty == null ? null : profitPmt.mul(qty).toDecimalPlaces(2).toString(),
  };
}

/**
 * Sale all-in rate per MT from basic rate and customer category:
 * GST = 18% of rate; vendors and traders also add TCS = 2% of (rate + GST).
 */
export function computeSaleFinalRate(
  rate: DecimalLike | null | undefined,
  category: CustomerCategory | null | undefined,
): Decimal | null {
  if (rate === undefined || rate === null || rate === "") return null;
  const base = toDecimal(rate);
  const gst = base.mul(SALE_GST);
  const withGst = base.plus(gst);
  if (saleTcsApplies(category)) {
    return withGst.plus(withGst.mul(SALE_TCS));
  }
  return withGst;
}

/** Prefer finalRate (all-in) for sale revenue; fall back to base rate. */
export function saleRevenueRate(order: {
  rate: Decimal | null;
  finalRate?: Decimal | null;
}): Decimal | null {
  if (order.finalRate != null) return order.finalRate;
  return order.rate;
}

/** dispatchedQuantity - receivingQuantity once receiving is set.
 * Ex-Port: received equals weight, so diff is always 0. */
export function diffInQuantity(dispatch: {
  dispatchedQuantity: Decimal;
  receivingQuantity: Decimal | null;
  dispatchTerms?: DispatchTerms | null;
}): Decimal | null {
  if (dispatch.dispatchTerms === DispatchTerms.EX_PORT) {
    return new Decimal(0);
  }
  if (dispatch.receivingQuantity == null) return null;
  return dispatch.dispatchedQuantity.minus(dispatch.receivingQuantity);
}

/** Effective received qty — Ex-Port uses dispatched weight. */
export function effectiveReceivingQuantity(dispatch: {
  dispatchedQuantity: Decimal;
  receivingQuantity: Decimal | null;
  dispatchTerms?: DispatchTerms | null;
}): Decimal | null {
  if (dispatch.dispatchTerms === DispatchTerms.EX_PORT) {
    return dispatch.dispatchedQuantity;
  }
  return dispatch.receivingQuantity;
}

/**
 * Freight is billed on the lesser of loading and receiving weight.
 * If receiving is not yet set, loading weight is used.
 */
export function freightBillQuantity(
  loadingWeight: DecimalLike,
  receivingWeight: DecimalLike | null | undefined,
): Decimal {
  const loading = toDecimal(loadingWeight);
  if (receivingWeight == null || receivingWeight === "") return loading;
  const receiving = toDecimal(receivingWeight);
  if (!receiving.isFinite()) return loading;
  return Decimal.min(loading, receiving);
}

/**
 * Transporter Invoice Qty minus the lower of Loaded Qty and Unloaded Qty.
 * Calculated only when loaded qty, unloaded qty, and transporter invoice qty
 * are all present.
 */
export function transporterInvoiceDiffQty(
  transporterInvoiceQty: DecimalLike | null | undefined,
  loadingWeight: DecimalLike | null | undefined,
  receivingWeight: DecimalLike | null | undefined,
): Decimal | null {
  if (transporterInvoiceQty == null || transporterInvoiceQty === "") return null;
  if (loadingWeight == null || loadingWeight === "") return null;
  if (receivingWeight == null || receivingWeight === "") return null;
  const invoice = toDecimal(transporterInvoiceQty);
  const loading = toDecimal(loadingWeight);
  const receiving = toDecimal(receivingWeight);
  if (!invoice.isFinite() || !loading.isFinite() || !receiving.isFinite()) {
    return null;
  }
  return invoice.minus(Decimal.min(loading, receiving));
}

/** Coal debit applies only when Shortage Qty is more than this weight. */
export const TRANSPORT_COAL_DEBIT_THRESHOLD_MT = "0.15";

export type TransportDebitAmounts = {
  debitFreightAmount: Decimal | null;
  debitCoalAmount: Decimal | null;
  debitTotalAmount: Decimal | null;
};

/**
 * Debit Freight = Diff Qty × Freight PMT.
 * Debit Coal = Shortage Qty × (Basic Price − Freight PMT) when Shortage Qty
 * is more than 0.15 MT, otherwise 0.
 * Debit Total = Debit Freight + Debit Coal.
 */
export function transportDebitAmounts(input: {
  diffQty: DecimalLike | null | undefined;
  shortageQty: DecimalLike | null | undefined;
  freightPerTon: DecimalLike | null | undefined;
  basicPrice: DecimalLike | null | undefined;
}): TransportDebitAmounts {
  if (input.diffQty == null || input.diffQty === "") {
    return {
      debitFreightAmount: null,
      debitCoalAmount: null,
      debitTotalAmount: null,
    };
  }
  const diff = toDecimal(input.diffQty);
  if (!diff.isFinite()) {
    return {
      debitFreightAmount: null,
      debitCoalAmount: null,
      debitTotalAmount: null,
    };
  }

  const freightPerTon =
    input.freightPerTon == null || input.freightPerTon === ""
      ? null
      : toDecimal(input.freightPerTon);
  const basicPrice =
    input.basicPrice == null || input.basicPrice === ""
      ? null
      : toDecimal(input.basicPrice);

  const debitFreightAmount =
    freightPerTon != null && freightPerTon.isFinite()
      ? diff.mul(freightPerTon)
      : null;

  let debitCoalAmount: Decimal | null = new Decimal(0);
  const shortage =
    input.shortageQty == null || input.shortageQty === ""
      ? null
      : toDecimal(input.shortageQty);
  if (shortage != null && shortage.isFinite() && shortage.gt(TRANSPORT_COAL_DEBIT_THRESHOLD_MT)) {
    if (
      basicPrice == null ||
      freightPerTon == null ||
      !basicPrice.isFinite() ||
      !freightPerTon.isFinite()
    ) {
      debitCoalAmount = null;
    } else {
      debitCoalAmount = shortage.mul(basicPrice.minus(freightPerTon));
    }
  }

  const debitTotalAmount =
    debitFreightAmount != null && debitCoalAmount != null
      ? debitFreightAmount.plus(debitCoalAmount)
      : null;

  return { debitFreightAmount, debitCoalAmount, debitTotalAmount };
}

export function computeOrderStatus(order: {
  orderType?: OrderType;
  quantity: Decimal | null;
  dispatchedOrder: Decimal;
  closingQuantity?: Decimal | null;
}): OrderStatus {
  const bal = balanceOrder({
    quantity: order.quantity,
    dispatchedOrder: order.dispatchedOrder,
    closingQuantity: order.closingQuantity,
  });
  // Only an exact zero balance is Completed. Over-supply (negative balance)
  // stays Running so it matches the Status column and Running filter.
  if (bal != null && bal.eq(0)) {
    return OrderStatus.COMPLETED;
  }
  return OrderStatus.RUNNING;
}

/**
 * Purchase orders are Running until quantity is set and balance is zero
 * (fully dispatched and/or closed). Over-supply stays Running.
 */
export function computePurchaseOrderStatus(order: {
  quantity: Decimal | null;
  dispatchedOrder: Decimal;
  closingQuantity?: Decimal | null;
}): PurchaseOrderStatus {
  const bal = balanceOrder({
    quantity: order.quantity,
    dispatchedOrder: order.dispatchedOrder,
    closingQuantity: order.closingQuantity,
  });
  if (bal != null && bal.eq(0)) {
    return PurchaseOrderStatus.COMPLETED;
  }
  return PurchaseOrderStatus.RUNNING;
}

export function formatDecimal(value: Decimal | null | undefined): string {
  if (value == null) return "—";
  return value.toString();
}

export {
  formatDispatchTerms,
  formatMt,
  formatPurchaseOrderStatus,
  formatRs,
} from "@/lib/domain/format";

export type OrderWithComputed = Order & {
  balanceOrder: Decimal | null;
  gst: Decimal | null;
};

export type PurchaseOrderWithComputed = PurchaseOrder & {
  balanceOrder: Decimal | null;
};

export function withOrderComputed<T extends Order>(order: T): T & {
  balanceOrder: Decimal | null;
  gst: Decimal | null;
} {
  return {
    ...order,
    balanceOrder: balanceOrder(order),
    gst: computeGst(order),
  };
}

export function withPurchaseOrderComputed<T extends PurchaseOrder>(
  order: T,
): T & {
  balanceOrder: Decimal | null;
} {
  return {
    ...order,
    balanceOrder: balanceOrder(order),
  };
}

/**
 * Goods sale rate per MT after stripping freight for FOR dispatches.
 * Ex-Port: sale rate is used as-is.
 */
export function effectiveSaleRate(args: {
  saleRate: Decimal | null;
  dispatchTerms: DispatchTerms;
  freight: Decimal | null;
}): Decimal | null {
  if (args.saleRate == null) return null;
  if (args.dispatchTerms === DispatchTerms.FOR) {
    if (args.freight == null) return null;
    return args.saleRate.minus(args.freight);
  }
  return args.saleRate;
}

/** Sale rate − purchase (cost) rate per MT when both present.
 * Uses basic rates; FOR subtracts freight PMT from sale before subtracting cost.
 */
export function profitPerMt(args: {
  saleRate: Decimal | null;
  costRate: Decimal | null;
  dispatchTerms?: DispatchTerms;
  freight?: Decimal | null;
}): Decimal | null {
  const goodsRate =
    args.dispatchTerms != null
      ? effectiveSaleRate({
          saleRate: args.saleRate,
          dispatchTerms: args.dispatchTerms,
          freight: args.freight ?? null,
        })
      : args.saleRate;
  if (goodsRate == null || args.costRate == null) return null;
  return goodsRate.minus(args.costRate);
}

/** Prefer finalRate (all-in) for costing; fall back to base rate. */
export function purchaseCostRate(order: {
  rate: Decimal | null;
  finalRate?: Decimal | null;
}): Decimal | null {
  if (order.finalRate != null) return order.finalRate;
  return order.rate;
}

/**
 * Line profit = weight × (basic sale − freight PMT if FOR − basic purchase).
 * Pass basic rates (order.rate / purchaseOrder.rate), not final/all-in rates.
 */
export function lineProfit(args: {
  saleRate: Decimal | null;
  costRate: Decimal | null;
  quantity: Decimal;
  dispatchTerms?: DispatchTerms;
  freight?: Decimal | null;
}): Decimal | null {
  const perMt = profitPerMt(args);
  if (perMt == null) return null;
  return perMt.mul(args.quantity);
}

/** Purchase basic rate × dispatched MT. */
export function purchaseBasicAmount(
  purchaseRate: DecimalLike | null | undefined,
  quantity: DecimalLike,
): Decimal | null {
  if (purchaseRate == null) return null;
  const rate = toDecimal(purchaseRate);
  const qty = toDecimal(quantity);
  if (!rate.isFinite() || !qty.isFinite()) return null;
  return rate.mul(qty);
}

/** Freight PMT × dispatched MT; 0 when freight is missing (Ex-Port). */
export function freightAmount(
  freightPmt: DecimalLike | null | undefined,
  quantity: DecimalLike,
): Decimal {
  if (freightPmt == null) return new Decimal(0);
  const freight = toDecimal(freightPmt);
  const qty = toDecimal(quantity);
  if (!freight.isFinite() || !qty.isFinite()) return new Decimal(0);
  return freight.mul(qty);
}

/**
 * Total Margin × 100 / (purchase basic + freight).
 * Null when margin is missing or the cost base is 0.
 */
export function marginOnCostPercent(
  margin: DecimalLike | null | undefined,
  purchaseBasic: DecimalLike,
  freight: DecimalLike,
): string | null {
  if (margin == null || margin === "") return null;
  const value = toDecimal(margin);
  const base = toDecimal(purchaseBasic).plus(toDecimal(freight));
  if (!value.isFinite() || !base.isFinite() || base.isZero()) return null;
  return value.div(base).mul(100).toDecimalPlaces(2).toString();
}
