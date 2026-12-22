import { describe, expect, it } from "vitest";
import {
  CustomerCategory,
  DispatchTerms,
  OrderStatus,
  OrderType,
  PurchaseOrderStatus,
} from "@/generated/prisma";
import { Decimal } from "@prisma/client/runtime/library";
import {
  analysisDispatchProfit,
  balanceOrder,
  computeGst,
  computeOrderStatus,
  computePurchaseFinalRate,
  computePurchaseOrderStatus,
  computeSaleFinalRate,
  diffInQuantity,
  effectiveSaleRate,
  freightBillQuantity,
  transporterInvoiceDiffQty,
  transportDebitAmounts,
  freightAmount,
  lineProfit,
  marginOnCostPercent,
  profitPerMt,
  purchaseBasicAmount,
} from "./computations";

describe("computeOrderStatus", () => {
  it("is RUNNING when quantity is null (open)", () => {
    expect(
      computeOrderStatus({
        orderType: OrderType.OPEN,
        quantity: null,
        dispatchedOrder: new Decimal(50),
      }),
    ).toBe(OrderStatus.RUNNING);
  });

  it("is RUNNING when nothing dispatched", () => {
    expect(
      computeOrderStatus({
        orderType: OrderType.REGULAR,
        quantity: new Decimal(100),
        dispatchedOrder: new Decimal(0),
      }),
    ).toBe(OrderStatus.RUNNING);
  });

  it("is RUNNING when under quantity", () => {
    expect(
      computeOrderStatus({
        orderType: OrderType.REGULAR,
        quantity: new Decimal(100),
        dispatchedOrder: new Decimal(40),
      }),
    ).toBe(OrderStatus.RUNNING);
  });

  it("is COMPLETED when dispatched equals quantity", () => {
    expect(
      computeOrderStatus({
        orderType: OrderType.REGULAR,
        quantity: new Decimal(100),
        dispatchedOrder: new Decimal(100),
      }),
    ).toBe(OrderStatus.COMPLETED);
  });

  it("stays RUNNING when over-dispatched (negative balance)", () => {
    expect(
      computeOrderStatus({
        orderType: OrderType.REGULAR,
        quantity: new Decimal(300),
        dispatchedOrder: new Decimal(318),
      }),
    ).toBe(OrderStatus.RUNNING);
  });

  it("is COMPLETED when remaining balance is closed", () => {
    expect(
      computeOrderStatus({
        orderType: OrderType.REGULAR,
        quantity: new Decimal(100),
        dispatchedOrder: new Decimal(97),
        closingQuantity: new Decimal(3),
      }),
    ).toBe(OrderStatus.COMPLETED);
  });

  it("stays RUNNING until an open order is fully dispatched", () => {
    expect(
      computeOrderStatus({
        orderType: OrderType.OPEN,
        quantity: new Decimal(80),
        dispatchedOrder: new Decimal(50),
      }),
    ).toBe(OrderStatus.RUNNING);
  });
});

describe("computePurchaseOrderStatus", () => {
  it("is RUNNING when quantity is null (open)", () => {
    expect(
      computePurchaseOrderStatus({
        quantity: null,
        dispatchedOrder: new Decimal(10),
      }),
    ).toBe(PurchaseOrderStatus.RUNNING);
  });

  it("is RUNNING when not fully dispatched", () => {
    expect(
      computePurchaseOrderStatus({
        quantity: new Decimal(100),
        dispatchedOrder: new Decimal(40),
      }),
    ).toBe(PurchaseOrderStatus.RUNNING);
  });

  it("is COMPLETED when fully dispatched", () => {
    expect(
      computePurchaseOrderStatus({
        quantity: new Decimal(100),
        dispatchedOrder: new Decimal(100),
      }),
    ).toBe(PurchaseOrderStatus.COMPLETED);
  });

  it("stays RUNNING when over-dispatched (negative balance)", () => {
    expect(
      computePurchaseOrderStatus({
        quantity: new Decimal(300),
        dispatchedOrder: new Decimal(318),
      }),
    ).toBe(PurchaseOrderStatus.RUNNING);
  });

  it("is COMPLETED when remaining balance is closed", () => {
    expect(
      computePurchaseOrderStatus({
        quantity: new Decimal(100),
        dispatchedOrder: new Decimal(97),
        closingQuantity: new Decimal(3),
      }),
    ).toBe(PurchaseOrderStatus.COMPLETED);
  });
});

describe("computed balances", () => {
  it("balanceOrder is null when quantity is null", () => {
    expect(
      balanceOrder({
        quantity: null,
        dispatchedOrder: new Decimal(10),
      }),
    ).toBeNull();
  });

  it("balanceOrder subtracts dispatched", () => {
    expect(
      balanceOrder({
        quantity: new Decimal(100),
        dispatchedOrder: new Decimal(25),
      })?.toString(),
    ).toBe("75");
  });

  it("balanceOrder subtracts closing quantity", () => {
    expect(
      balanceOrder({
        quantity: new Decimal(100),
        dispatchedOrder: new Decimal(97),
        closingQuantity: new Decimal(3),
      })?.toString(),
    ).toBe("0");
  });

  it("gst is rate * qty * 0.18", () => {
    expect(
      computeGst({
        rate: new Decimal(100),
        quantity: new Decimal(10),
      })?.toString(),
    ).toBe("180");
  });

  it("purchase finalRate = rate + GST 18% + TCS 2% of (rate+GST)", () => {
    // 1000 + 180 + 2% of 1180 = 1000 + 180 + 23.6 = 1203.6
    expect(computePurchaseFinalRate(1000)?.toString()).toBe("1203.6");
    expect(computePurchaseFinalRate(null)).toBeNull();
  });

  it("purchase finalRate with TCS on basic price = rate + GST + 2% of rate", () => {
    // 1000 + 180 + 2% of 1000 = 1000 + 180 + 20 = 1200
    expect(computePurchaseFinalRate(1000, "BASIC_PRICE")?.toString()).toBe(
      "1200",
    );
  });

  it("purchase finalRate with TCS not applicable = rate + GST", () => {
    expect(computePurchaseFinalRate(1000, "NOT_APPLICABLE")?.toString()).toBe(
      "1180",
    );
  });

  it("calculates sale dispatch profit from sale, purchase, and freight", () => {
    expect(
      analysisDispatchProfit({
        side: "sale",
        basicSalePrice: 10000,
        basicPurchasePrice: 8000,
        freightPmt: 500,
        loadedQuantity: 40,
        unloadedQuantity: 38,
      }),
    ).toEqual({ profitPmt: "1500", profitAmount: "57000" });
  });

  it("uses loaded quantity when unloaded quantity is missing", () => {
    expect(
      analysisDispatchProfit({
        side: "sale",
        basicSalePrice: "10000",
        basicPurchasePrice: "8000",
        freightPmt: null,
        loadedQuantity: "10",
        unloadedQuantity: null,
      }),
    ).toEqual({ profitPmt: "2000", profitAmount: "20000" });
  });

  it("does not calculate profit on a purchase-side dispatch", () => {
    expect(
      analysisDispatchProfit({
        side: "purchase",
        basicSalePrice: 10000,
        basicPurchasePrice: 8000,
        freightPmt: 500,
        loadedQuantity: 40,
        unloadedQuantity: 38,
      }),
    ).toEqual({ profitPmt: null, profitAmount: null });
  });

  it("sale finalRate for industry = rate + GST 18% (no TCS)", () => {
    // 1000 + 180 = 1180
    expect(
      computeSaleFinalRate(1000, CustomerCategory.INDUSTRY)?.toString(),
    ).toBe("1180");
    expect(computeSaleFinalRate(null, CustomerCategory.INDUSTRY)).toBeNull();
  });

  it("sale finalRate for trader = rate + GST 18% + TCS 2% of (rate+GST)", () => {
    // 1000 + 180 + 2% of 1180 = 1203.6
    expect(
      computeSaleFinalRate(1000, CustomerCategory.TRADER)?.toString(),
    ).toBe("1203.6");
  });

  it("sale finalRate for vendor = rate + GST 18% + TCS 2% of (rate+GST)", () => {
    expect(
      computeSaleFinalRate(1000, CustomerCategory.SUPPLIER)?.toString(),
    ).toBe("1203.6");
  });

  it("diffInQuantity is null until receiving is set", () => {
    expect(
      diffInQuantity({
        dispatchedQuantity: new Decimal(10),
        receivingQuantity: null,
      }),
    ).toBeNull();
  });

  it("diffInQuantity = dispatched - receiving", () => {
    expect(
      diffInQuantity({
        dispatchedQuantity: new Decimal(10),
        receivingQuantity: new Decimal(9.5),
      })?.toString(),
    ).toBe("0.5");
  });
});

describe("freightBillQuantity", () => {
  it("uses loading weight when receiving is missing", () => {
    expect(freightBillQuantity(30, null).toString()).toBe("30");
  });

  it("uses the lesser of loading and receiving", () => {
    expect(freightBillQuantity(30, 28).toString()).toBe("28");
    expect(freightBillQuantity(27, 29).toString()).toBe("27");
  });
});

describe("transporterInvoiceDiffQty", () => {
  it("is null until transporter invoice qty is entered", () => {
    expect(transporterInvoiceDiffQty(null, 30, 28)).toBeNull();
    expect(transporterInvoiceDiffQty("", 30, 28)).toBeNull();
  });

  it("is null until unloaded qty is available", () => {
    expect(transporterInvoiceDiffQty(29, 30, null)).toBeNull();
  });

  it("is transporter invoice qty minus the lower of loaded and unloaded qty", () => {
    expect(transporterInvoiceDiffQty(26, 30, 28)?.toString()).toBe("-2");
    expect(transporterInvoiceDiffQty("31.5", 30, 32)?.toString()).toBe("1.5");
  });
});

describe("transportDebitAmounts", () => {
  it("debits freight on the full diff and coal from shortage above 0.15 MT", () => {
    const below = transportDebitAmounts({
      diffQty: "0.16",
      shortageQty: "0.15",
      freightPerTon: 100,
      basicPrice: 5000,
    });
    expect(below.debitFreightAmount?.toString()).toBe("16");
    expect(below.debitCoalAmount?.toString()).toBe("0");
    expect(below.debitTotalAmount?.toString()).toBe("16");

    const above = transportDebitAmounts({
      diffQty: "0.10",
      shortageQty: "0.16",
      freightPerTon: 100,
      basicPrice: 5000,
    });
    expect(above.debitFreightAmount?.toString()).toBe("10");
    expect(above.debitCoalAmount?.toString()).toBe("784");
    expect(above.debitTotalAmount?.toString()).toBe("794");
  });
});

describe("over-dispatch rules (pure checks mirroring createDispatch)", () => {
  it("does not block sale-order over-dispatch (qty independent of SO)", () => {
    const bal = balanceOrder({
      quantity: new Decimal(100),
      dispatchedOrder: new Decimal(90),
    })!;
    const requested = new Decimal(20);
    // Balance math still works; createDispatch does not enforce SO cap
    expect(requested.gt(bal)).toBe(true);
  });

  it("does not block purchase-order over-dispatch (qty independent of PO)", () => {
    const bal = balanceOrder({
      quantity: new Decimal(50),
      dispatchedOrder: new Decimal(40),
    })!;
    const requested = new Decimal(15);
    // Balance math still works; createDispatch does not enforce PO cap
    expect(requested.gt(bal)).toBe(true);
  });

  it("open-order balance is null when quantity is null", () => {
    const bal = balanceOrder({
      quantity: null,
      dispatchedOrder: new Decimal(0),
    });
    expect(bal).toBeNull();
  });
});

describe("FOR / Ex-Port profit", () => {
  it("Ex-Port uses sale rate directly", () => {
    expect(
      effectiveSaleRate({
        saleRate: new Decimal(8500),
        dispatchTerms: DispatchTerms.EX_PORT,
        freight: null,
      })?.toString(),
    ).toBe("8500");
    expect(
      profitPerMt({
        saleRate: new Decimal(8500),
        costRate: new Decimal(7200),
        dispatchTerms: DispatchTerms.EX_PORT,
        freight: null,
      })?.toString(),
    ).toBe("1300");
  });

  it("FOR subtracts freight before profit", () => {
    expect(
      effectiveSaleRate({
        saleRate: new Decimal(8500),
        dispatchTerms: DispatchTerms.FOR,
        freight: new Decimal(400),
      })?.toString(),
    ).toBe("8100");
    expect(
      profitPerMt({
        saleRate: new Decimal(8500),
        costRate: new Decimal(7200),
        dispatchTerms: DispatchTerms.FOR,
        freight: new Decimal(400),
      })?.toString(),
    ).toBe("900");
  });

  it("line profit multiplies per-MT profit by quantity", () => {
    expect(
      lineProfit({
        saleRate: new Decimal(8500),
        costRate: new Decimal(7200),
        quantity: new Decimal(100),
        dispatchTerms: DispatchTerms.FOR,
        freight: new Decimal(400),
      })?.toString(),
    ).toBe("90000");
  });
});

describe("margin on purchase basic + freight", () => {
  it("is Total Margin × 100 / (purchase basic + freight)", () => {
    expect(purchaseBasicAmount(7200, 10)?.toString()).toBe("72000");
    expect(freightAmount(400, 10).toString()).toBe("4000");
    expect(marginOnCostPercent("2100", "72000", "4000")).toBe("2.76");
  });

  it("returns null when cost base is zero", () => {
    expect(marginOnCostPercent("2100", 0, 0)).toBeNull();
    expect(marginOnCostPercent(null, "72000", "4000")).toBeNull();
  });
});
