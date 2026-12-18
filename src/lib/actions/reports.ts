"use server";

import { CustomerCategory, type Prisma } from "@/generated/prisma";
import { Decimal } from "@prisma/client/runtime/library";
import { prisma } from "@/lib/prisma";
import { purchaseFinalFromLoadedDispatch, purchasePricingOnDate } from "@/lib/domain/purchaseTcsAtDate";
import {
  analysisDispatchProfit,
  balanceOrder,
  computePurchaseOrderStatus,
  diffInQuantity,
  effectiveSaleRate,
  freightAmount,
  lineProfit,
  marginOnCostPercent,
  purchaseBasicAmount,
  toDecimal,
} from "@/lib/domain/computations";
import {
  dueDeltasAfter,
  dueAsOfFromLive,
  discountDueDelta,
  OPENING_DUE_DATE,
  paymentDueDelta,
  purchaseDispatchDueDelta,
  saleDispatchDueDelta,
} from "@/lib/domain/customerDue";
import {
  averageFundRecoveryDays,
  type FundRecoveryMovement,
} from "@/lib/domain/fundRecovery";
import { requirePage } from "@/lib/auth/access";
import {
  formatDispatchTerms,
  formatQualityClass,
} from "@/lib/domain/format";

const qualityClassInclude = {
  origin: { select: { id: true, name: true } },
  qualityOption: { select: { id: true, name: true } },
} as const;

export type MasterDispatchReportFilters = {
  customerId?: string;
  transporterId?: string;
  vesselId?: string;
  vendorId?: string;
  qualityClassId?: string;
  dateFrom?: string;
  dateTo?: string;
};

export async function listMasterDispatchReport(
  filters: MasterDispatchReportFilters = {},
) {
  await requirePage("reports-dispatch");
  const where: Prisma.DispatchWhereInput = {};

  if (filters.customerId) {
    where.order = { customerId: filters.customerId };
  }
  if (filters.transporterId) {
    where.transporterId = filters.transporterId;
  }
  if (filters.vesselId) {
    where.vesselId = filters.vesselId;
  }
  if (filters.vendorId) {
    where.purchaseOrder = { importerId: filters.vendorId };
  }
  if (filters.qualityClassId) {
    where.OR = [
      { purchaseOrder: { qualityClassId: filters.qualityClassId } },
      { vessel: { qualityClassId: filters.qualityClassId } },
      { order: { qualityClassId: filters.qualityClassId } },
    ];
  }
  if (filters.dateFrom || filters.dateTo) {
    where.dispatchDate = {};
    if (filters.dateFrom) {
      where.dispatchDate.gte = new Date(`${filters.dateFrom}T00:00:00.000Z`);
    }
    if (filters.dateTo) {
      where.dispatchDate.lte = new Date(`${filters.dateTo}T23:59:59.999Z`);
    }
  }

  const rows = await prisma.dispatch.findMany({
    where,
    include: {
      vessel: {
        select: {
          id: true,
          vesselName: true,
          qualityClass: { include: qualityClassInclude },
          port: { select: { name: true, state: true } },
        },
      },
      transporter: { select: { id: true, name: true } },
      order: {
        select: {
          id: true,
          poNumber: true,
          rate: true,
          finalRate: true,
          customer: { select: { id: true, name: true } },
          qualityClass: { include: qualityClassInclude },
        },
      },
      purchaseOrder: {
        select: {
          id: true,
          poNumber: true,
          rate: true,
          finalRate: true,
          importer: {
            select: {
              id: true,
              name: true,
              tcsCalculationBasis: true,
              tcsBasisHistory: {
                select: { basis: true, effectiveFrom: true },
              },
            },
          },
          qualityClass: { include: qualityClassInclude },
        },
      },
    },
    orderBy: [{ dispatchDate: "desc" }, { createdAt: "desc" }],
  });

  return rows.map((row) => {
    const freightAmount =
      row.freight != null
        ? toDecimal(row.freight).mul(row.dispatchedQuantity)
        : null;

    const qualityClass =
      row.purchaseOrder?.qualityClass ??
      row.vessel.qualityClass ??
      row.order?.qualityClass ??
      null;

    return {
      id: row.id,
      dispatchDate: row.dispatchDate,
      lorryNumber: row.lorryNumber,
      dispatchedQuantity: row.dispatchedQuantity,
      receivingQuantity: row.receivingQuantity,
      diffInQuantity: diffInQuantity(row),
      vesselName: row.vessel.vesselName,
      gstState: row.vessel.port?.state ?? null,
      qualityClass,
      purchasePoNumber: row.purchasePoNumber,
      purchaseOrderId: row.purchaseOrder?.id ?? null,
      vendorName: row.purchaseOrder?.importer?.name ?? null,
      purchaseBasicRate: row.purchaseOrder?.rate ?? null,
      purchaseTotalRate: row.purchaseOrder
        ? purchasePricingOnDate({
            rate: row.purchaseOrder.rate,
            asOf: row.dispatchDate,
            history: row.purchaseOrder.importer.tcsBasisHistory,
            fallbackBasis: row.purchaseOrder.importer.tcsCalculationBasis,
          }).finalRate
        : null,
      purchaseInvoiceNumber: row.purchaseInvoiceNumber,
      salePoNumber: row.poNumber,
      orderId: row.order?.id ?? null,
      customerName: row.order?.customer?.name ?? null,
      saleBasicRate: row.order?.rate ?? null,
      saleTotalRate: row.order?.finalRate ?? null,
      saleInvoiceNumber: row.saleInvoiceNumber,
      transporterName: row.transporter?.name ?? null,
      freight: row.freight,
      freightAmount,
      dispatchTerms: row.dispatchTerms,
      // Profit uses basic rates only (not final/all-in rates).
      lineProfit: lineProfit({
        saleRate: row.order?.rate ?? null,
        costRate: row.purchaseOrder?.rate ?? null,
        quantity: row.dispatchedQuantity,
        dispatchTerms: row.dispatchTerms,
        freight: row.freight,
      }),
    };
  });
}

export type CustomerAnalysisFilters = {
  dateFrom?: string;
  dateTo?: string;
};

export type CustomerAnalysisListRow = {
  id: string;
  name: string;
  category: CustomerCategory;
  active: boolean;
  city: string | null;
  state: string | null;
  totalQuantity: string;
  openingDue: string;
  due: string;
  totalProfit: string | null;
  marginPmt: string | null;
  /**
   * Purchase basic (rate × MT) for dispatches in the report range.
   */
  purchaseBasic: string;
  /** Freight PMT × MT for dispatches in the report range. */
  freightTotal: string;
  /**
   * Total Margin × 100 / (purchase basic + freight). Null when there is no
   * margin or the cost base is 0.
   */
  marginVsInvestment: string | null;
  /** Amount-weighted average days from supply to recovery; null if none recovered. */
  recoveryOfFund: string | null;
  creditDays: number | null;
};

function addFundRecoveryMovement(
  byCustomer: Map<string, FundRecoveryMovement[]>,
  customerId: string,
  movement: FundRecoveryMovement,
) {
  const amount = toDecimal(movement.amount);
  if (!amount.isFinite() || amount.isZero()) return;
  const list = byCustomer.get(customerId) ?? [];
  list.push(movement);
  byCustomer.set(customerId, list);
}

export async function listCustomerAnalysisReport(
  filters: CustomerAnalysisFilters = {},
): Promise<CustomerAnalysisListRow[]> {
  await requirePage("reports-customer-analysis");
  const customers = await prisma.customer.findMany({
    where: {
      category: {
        in: [CustomerCategory.INDUSTRY, CustomerCategory.TRADER],
      },
    },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      category: true,
      active: true,
      city: true,
      state: true,
      openingDue: true,
      due: true,
      creditDays: true,
    },
  });

  const customerIds = customers.map((c) => c.id);
  const dateFilter = dispatchDateWhere(filters);
  const [dispatches, discounts, ledgerDispatches, payments, ledgerDiscounts] =
    await Promise.all([
      prisma.dispatch.findMany({
        where: dateFilter ? { dispatchDate: dateFilter } : undefined,
        select: {
          dispatchedQuantity: true,
          dispatchTerms: true,
          freight: true,
          order: {
            select: {
              customerId: true,
              rate: true,
              finalRate: true,
            },
          },
          purchaseOrder: {
            select: {
              rate: true,
              finalRate: true,
            },
          },
        },
      }),
      prisma.discount.findMany({
        where: customerDiscountWhere(filters),
        select: { customerId: true, status: true, amount: true },
      }),
      customerIds.length === 0
        ? Promise.resolve([])
        : prisma.dispatch.findMany({
            where: {
              OR: [
                { order: { customerId: { in: customerIds } } },
                { purchaseOrder: { importerId: { in: customerIds } } },
              ],
            },
            select: {
              id: true,
              dispatchDate: true,
              dispatchedQuantity: true,
              createdAt: true,
              order: { select: { customerId: true, finalRate: true } },
              purchaseOrder: {
                select: {
                  importerId: true,
                  rate: true,
                  finalRate: true,
                  tcsCalculationBasis: true,
                  importer: {
                    select: {
                      tcsCalculationBasis: true,
                      tcsBasisHistory: {
                        select: { basis: true, effectiveFrom: true },
                      },
                    },
                  },
                },
              },
            },
          }),
      customerIds.length === 0
        ? Promise.resolve([])
        : prisma.payment.findMany({
            where: { customerId: { in: customerIds } },
            select: {
              id: true,
              customerId: true,
              date: true,
              amount: true,
              direction: true,
              createdAt: true,
            },
          }),
      customerIds.length === 0
        ? Promise.resolve([])
        : prisma.discount.findMany({
            where: { customerId: { in: customerIds } },
            select: {
              id: true,
              customerId: true,
              date: true,
              amount: true,
              status: true,
              createdAt: true,
            },
          }),
    ]);
  const dueDeltas = filters.dateTo
    ? await dueDeltasAfter(filters.dateTo)
    : null;

  const discountNet = discountNetByCustomer(discounts);

  const byCustomer = new Map<
    string,
    {
      volume: Decimal;
      profit: Decimal | null;
      purchaseBasic: Decimal;
      freight: Decimal;
    }
  >();

  for (const d of dispatches) {
    const customerId = d.order.customerId;
    let agg = byCustomer.get(customerId);
    if (!agg) {
      agg = {
        volume: new Decimal(0),
        profit: null,
        purchaseBasic: new Decimal(0),
        freight: new Decimal(0),
      };
      byCustomer.set(customerId, agg);
    }
    agg.volume = agg.volume.plus(d.dispatchedQuantity);

    const profit = lineProfit({
      saleRate: d.order.rate,
      costRate: d.purchaseOrder?.rate ?? null,
      quantity: d.dispatchedQuantity,
      dispatchTerms: d.dispatchTerms,
      freight: d.freight,
    });
    if (profit != null) {
      agg.profit = agg.profit == null ? profit : agg.profit.plus(profit);
    }

    const purchase = purchaseBasicAmount(
      d.purchaseOrder?.rate ?? null,
      d.dispatchedQuantity,
    );
    if (purchase != null) agg.purchaseBasic = agg.purchaseBasic.plus(purchase);
    agg.freight = agg.freight.plus(
      freightAmount(d.freight, d.dispatchedQuantity),
    );
  }

  const movementsByCustomer = new Map<string, FundRecoveryMovement[]>();
  for (const customer of customers) {
    addFundRecoveryMovement(movementsByCustomer, customer.id, {
      date: OPENING_DUE_DATE,
      amount: customer.openingDue,
      sortKey: `0|opening|${customer.id}`,
      countsForRecovery: true,
    });
  }
  for (const row of ledgerDispatches) {
    if (row.order) {
      addFundRecoveryMovement(movementsByCustomer, row.order.customerId, {
        date: row.dispatchDate,
        amount: saleDispatchDueDelta(
          row.order.finalRate,
          row.dispatchedQuantity,
        ),
        sortKey: `1|sale|${row.createdAt.toISOString()}|${row.id}`,
        countsForRecovery: true,
      });
    }
    if (row.purchaseOrder) {
      addFundRecoveryMovement(
        movementsByCustomer,
        row.purchaseOrder.importerId,
        {
          date: row.dispatchDate,
          amount: purchaseDispatchDueDelta(
            purchaseFinalFromLoadedDispatch(row),
            row.dispatchedQuantity,
          ),
          sortKey: `2|purchase|${row.createdAt.toISOString()}|${row.id}`,
        },
      );
    }
  }
  for (const payment of payments) {
    if (!payment.customerId) continue;
    addFundRecoveryMovement(movementsByCustomer, payment.customerId, {
      date: payment.date,
      amount: paymentDueDelta(payment.direction, payment.amount),
      sortKey: `3|payment|${payment.createdAt.toISOString()}|${payment.id}`,
    });
  }
  for (const discount of ledgerDiscounts) {
    if (!discount.customerId) continue;
    addFundRecoveryMovement(movementsByCustomer, discount.customerId, {
      date: discount.date,
      amount: discountDueDelta(discount.status, discount.amount),
      sortKey: `4|discount|${discount.createdAt.toISOString()}|${discount.id}`,
    });
  }

  const recoveryOptions = {
    chargeDateFrom: filters.dateFrom
      ? new Date(`${filters.dateFrom}T00:00:00.000Z`)
      : undefined,
    chargeDateTo: filters.dateTo
      ? new Date(`${filters.dateTo}T23:59:59.999Z`)
      : undefined,
  };

  return customers.map((c) => {
    const agg = byCustomer.get(c.id);
    const volume = agg?.volume ?? new Decimal(0);
    const { totalProfit, marginPmt } = withDiscountMargin(
      agg?.profit ?? null,
      discountNet.get(c.id),
      volume,
    );
    const movements = movementsByCustomer.get(c.id) ?? [];
    const recoveryDays = averageFundRecoveryDays(movements, recoveryOptions);
    const purchaseBasic = (agg?.purchaseBasic ?? new Decimal(0))
      .toDecimalPlaces(2)
      .toString();
    const freightTotal = (agg?.freight ?? new Decimal(0))
      .toDecimalPlaces(2)
      .toString();

    return {
      id: c.id,
      name: c.name,
      category: c.category,
      active: c.active,
      city: c.city,
      state: c.state,
      totalQuantity: volume.toString(),
      openingDue: c.openingDue.toString(),
      due: dueDeltas
        ? dueAsOfFromLive(c.due, dueDeltas.get(c.id))
        : c.due.toString(),
      totalProfit,
      marginPmt,
      purchaseBasic,
      freightTotal,
      marginVsInvestment: marginOnCostPercent(
        totalProfit,
        purchaseBasic,
        freightTotal,
      ),
      recoveryOfFund:
        recoveryDays == null ? null : String(recoveryDays),
      creditDays: c.creditDays,
    };
  });
}

export async function listVendorAnalysisReport(
  filters: CustomerAnalysisFilters = {},
): Promise<CustomerAnalysisListRow[]> {
  await requirePage("reports-vendor-analysis");
  const vendors = await prisma.customer.findMany({
    where: { category: CustomerCategory.SUPPLIER },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      category: true,
      active: true,
      city: true,
      state: true,
      openingDue: true,
      due: true,
      creditDays: true,
    },
  });

  const dateFilter = dispatchDateWhere(filters);
  const [dispatches, discounts] = await Promise.all([
    prisma.dispatch.findMany({
      where: dateFilter ? { dispatchDate: dateFilter } : undefined,
      select: {
        dispatchedQuantity: true,
        dispatchTerms: true,
        freight: true,
        order: {
          select: {
            rate: true,
            finalRate: true,
          },
        },
        purchaseOrder: {
          select: {
            importerId: true,
            rate: true,
            finalRate: true,
          },
        },
      },
    }),
    prisma.discount.findMany({
      where: customerDiscountWhere(filters),
      select: { customerId: true, status: true, amount: true },
    }),
  ]);
  const dueDeltas = filters.dateTo
    ? await dueDeltasAfter(filters.dateTo)
    : null;

  const discountNet = discountNetByCustomer(discounts);

  const byVendor = new Map<
    string,
    { volume: Decimal; profit: Decimal | null }
  >();

  for (const d of dispatches) {
    const vendorId = d.purchaseOrder?.importerId;
    if (!vendorId) continue;
    let agg = byVendor.get(vendorId);
    if (!agg) {
      agg = { volume: new Decimal(0), profit: null };
      byVendor.set(vendorId, agg);
    }
    agg.volume = agg.volume.plus(d.dispatchedQuantity);

    const profit = lineProfit({
      saleRate: d.order.rate,
      costRate: d.purchaseOrder?.rate ?? null,
      quantity: d.dispatchedQuantity,
      dispatchTerms: d.dispatchTerms,
      freight: d.freight,
    });
    if (profit != null) {
      agg.profit = agg.profit == null ? profit : agg.profit.plus(profit);
    }
  }

  return vendors.map((c) => {
    const agg = byVendor.get(c.id);
    const volume = agg?.volume ?? new Decimal(0);
    const { totalProfit, marginPmt } = withDiscountMargin(
      agg?.profit ?? null,
      discountNet.get(c.id),
      volume,
    );

    return {
      id: c.id,
      name: c.name,
      category: c.category,
      active: c.active,
      city: c.city,
      state: c.state,
      totalQuantity: volume.toString(),
      openingDue: c.openingDue.toString(),
      due: dueDeltas
        ? dueAsOfFromLive(c.due, dueDeltas.get(c.id))
        : c.due.toString(),
      totalProfit,
      marginPmt,
      purchaseBasic: "0.00",
      freightTotal: "0.00",
      marginVsInvestment: null,
      recoveryOfFund: null,
      creditDays: c.creditDays,
    };
  });
}

export type CustomerSideMetrics = {
  orderCount: number;
  /** Current open balance (MT); not date-filtered. */
  balanceOrder: string | null;
  dispatchedVolume: string;
  totalProfit: string | null;
  avgProfitPerMt: string | null;
  marginPercent: string | null;
  lastDispatchDate: string | null;
};

export type CustomerAnalysisSaleOrderRow = {
  id: string;
  poNumber: string;
  orderDate: string | null;
  qualityClass: string;
  numberOfLorries: number | null;
  orderType: string;
  quantity: string | null;
  dispatchedOrder: string;
  closingQuantity: string | null;
  balanceOrder: string | null;
  trucksDispatch: number;
  rate: string | null;
  deliveryTerms: string;
};

export type CustomerAnalysisPurchaseOrderRow = {
  id: string;
  poNumber: string;
  orderDate: string | null;
  vendorName: string;
  vesselName: string;
  orderType: string;
  qualityClass: string;
  quantity: string | null;
  dispatchedOrder: string;
  closingQuantity: string | null;
  balanceOrder: string | null;
  rate: string | null;
  finalRate: string | null;
};

export type CustomerAnalysisDispatchRow = {
  id: string;
  side: "sale" | "purchase";
  dispatchDate: string;
  vesselName: string;
  qualityClass: string;
  loadedQuantity: string;
  unloadedQuantity: string | null;
  basicPurchasePrice: string | null;
  basicSalePrice: string | null;
  transporterName: string | null;
  freightPmt: string | null;
  profitPmt: string | null;
  profitAmount: string | null;
};

const analysisQualitySelect = {
  select: {
    domestic: true,
    origin: { select: { name: true } },
    qualityOption: { select: { name: true } },
  },
} as const;

function sumOpenBalances(
  orders: { quantity: Decimal | null; dispatchedOrder: Decimal }[],
): Decimal | null {
  let total = new Decimal(0);
  let any = false;
  for (const order of orders) {
    const bal = balanceOrder(order);
    if (bal == null || bal.lte(0)) continue;
    any = true;
    total = total.plus(bal);
  }
  return any ? total : null;
}

function dispatchDateWhere(
  filters: CustomerAnalysisFilters,
): Prisma.DateTimeFilter | undefined {
  if (!filters.dateFrom && !filters.dateTo) return undefined;
  const range: Prisma.DateTimeFilter = {};
  if (filters.dateFrom) {
    range.gte = new Date(`${filters.dateFrom}T00:00:00.000Z`);
  }
  if (filters.dateTo) {
    range.lte = new Date(`${filters.dateTo}T23:59:59.999Z`);
  }
  return range;
}

function discountNetByCustomer(
  rows: {
    customerId: string | null;
    status: "RECEIVED" | "PAID";
    amount: Decimal;
  }[],
): Map<string, Decimal> {
  const byCustomer = new Map<string, Decimal>();
  for (const row of rows) {
    if (!row.customerId) continue;
    const delta = discountDueDelta(row.status, row.amount);
    if (delta.isZero()) continue;
    const current = byCustomer.get(row.customerId) ?? new Decimal(0);
    byCustomer.set(row.customerId, current.plus(delta));
  }
  return byCustomer;
}

/** Dispatch profit + discount received − discount paid. */
function withDiscountMargin(
  dispatchProfit: Decimal | null,
  discountNet: Decimal | undefined,
  volume: Decimal,
): { totalProfit: string | null; marginPmt: string | null } {
  const profit =
    discountNet != null && !discountNet.isZero()
      ? (dispatchProfit ?? new Decimal(0)).plus(discountNet)
      : dispatchProfit;
  return {
    totalProfit: profit?.toDecimalPlaces(2).toString() ?? null,
    marginPmt:
      profit != null && volume.gt(0)
        ? profit.div(volume).toDecimalPlaces(2).toString()
        : null,
  };
}

function customerDiscountWhere(
  filters: CustomerAnalysisFilters,
  customerId?: string,
): Prisma.DiscountWhereInput {
  const dateFilter = dispatchDateWhere(filters);
  return {
    customerId: customerId ?? { not: null },
    ...(dateFilter ? { date: dateFilter } : {}),
  };
}

function aggregateSide(args: {
  orderCount: number;
  balance: Decimal | null;
  extraProfit?: Decimal | null;
  dispatches: {
    dispatchedQuantity: Decimal;
    dispatchDate: Date;
    dispatchTerms: NonNullable<
      Parameters<typeof lineProfit>[0]["dispatchTerms"]
    >;
    freight: Decimal | null;
    order: {
      rate: Decimal | null;
      finalRate: Decimal | null;
    } | null;
    purchaseOrder: {
      rate: Decimal | null;
      finalRate: Decimal | null;
    } | null;
  }[];
}): CustomerSideMetrics {
  let volume = new Decimal(0);
  let profitTotal: Decimal | null = null;
  let revenueTotal: Decimal | null = null;
  let lastDispatchDate: Date | null = null;

  for (const d of args.dispatches) {
    volume = volume.plus(d.dispatchedQuantity);
    if (
      lastDispatchDate == null ||
      d.dispatchDate.getTime() > lastDispatchDate.getTime()
    ) {
      lastDispatchDate = d.dispatchDate;
    }

    const basicSale = d.order?.rate ?? null;
    const basicCost = d.purchaseOrder?.rate ?? null;

    const profit = lineProfit({
      saleRate: basicSale,
      costRate: basicCost,
      quantity: d.dispatchedQuantity,
      dispatchTerms: d.dispatchTerms,
      freight: d.freight,
    });
    if (profit != null) {
      profitTotal = profitTotal == null ? profit : profitTotal.plus(profit);
    }

    const goodsRate = effectiveSaleRate({
      saleRate: basicSale,
      dispatchTerms: d.dispatchTerms,
      freight: d.freight,
    });
    if (goodsRate != null) {
      const revenue = goodsRate.mul(d.dispatchedQuantity);
      revenueTotal =
        revenueTotal == null ? revenue : revenueTotal.plus(revenue);
    }
  }

  if (args.extraProfit != null && !args.extraProfit.isZero()) {
    profitTotal = (profitTotal ?? new Decimal(0)).plus(args.extraProfit);
  }

  const avgProfitPerMt =
    profitTotal != null && volume.gt(0) ? profitTotal.div(volume) : null;
  const marginPercent =
    profitTotal != null && revenueTotal != null && revenueTotal.gt(0)
      ? profitTotal.div(revenueTotal).mul(100)
      : null;

  return {
    orderCount: args.orderCount,
    balanceOrder: args.balance?.toString() ?? null,
    dispatchedVolume: volume.toString(),
    totalProfit: profitTotal?.toDecimalPlaces(2).toString() ?? null,
    avgProfitPerMt: avgProfitPerMt?.toDecimalPlaces(2).toString() ?? null,
    marginPercent: marginPercent?.toFixed(2) ?? null,
    lastDispatchDate: lastDispatchDate?.toISOString() ?? null,
  };
}

const dispatchInclude = {
  vessel: {
    select: {
      id: true,
      vesselName: true,
      qualityClass: analysisQualitySelect,
    },
  },
  transporter: { select: { name: true } },
  order: {
    select: {
      id: true,
      poNumber: true,
      rate: true,
      finalRate: true,
      qualityClass: analysisQualitySelect,
    },
  },
  purchaseOrder: {
    select: {
      id: true,
      poNumber: true,
      rate: true,
      finalRate: true,
      qualityClass: analysisQualitySelect,
    },
  },
} as const;

function analysisQualityText(
  ...classes: Array<Parameters<typeof formatQualityClass>[0]>
): string {
  for (const qualityClass of classes) {
    const label = formatQualityClass(qualityClass);
    if (label !== "—") return label;
  }
  return "—";
}

export async function getCustomerAnalysis(
  customerId: string,
  filters: CustomerAnalysisFilters = {},
) {
  await requirePage("reports-customer-analysis");
  const customer = await prisma.customer.findUnique({
    where: { id: customerId },
  });
  if (!customer) return null;

  const dateFilter = dispatchDateWhere(filters);
  const dateWhere = dateFilter ? { dispatchDate: dateFilter } : {};

  const [saleOrders, purchaseOrders] = await Promise.all([
    prisma.order.findMany({
      where: { customerId },
      orderBy: [{ createdAt: "desc" }],
      select: {
        id: true,
        poNumber: true,
        orderType: true,
        orderDate: true,
        quantity: true,
        dispatchedOrder: true,
        closingQuantity: true,
        numberOfLorries: true,
        rate: true,
        deliveryTerms: true,
        qualityClass: analysisQualitySelect,
        _count: { select: { dispatches: true } },
      },
    }),
    prisma.purchaseOrder.findMany({
      where: { importerId: customerId },
      orderBy: [{ createdAt: "desc" }],
      select: {
        id: true,
        poNumber: true,
        orderType: true,
        orderDate: true,
        quantity: true,
        dispatchedOrder: true,
        closingQuantity: true,
        rate: true,
        finalRate: true,
        importer: { select: { name: true } },
        vessel: { select: { vesselName: true } },
        qualityClass: analysisQualitySelect,
      },
    }),
  ]);

  const [saleDispatches, purchaseDispatches, discounts] = await Promise.all([
    prisma.dispatch.findMany({
      where: { order: { customerId }, ...dateWhere },
      include: dispatchInclude,
      orderBy: [{ dispatchDate: "desc" }, { createdAt: "desc" }],
    }),
    prisma.dispatch.findMany({
      where: { purchaseOrder: { importerId: customerId }, ...dateWhere },
      include: dispatchInclude,
      orderBy: [{ dispatchDate: "desc" }, { createdAt: "desc" }],
    }),
    prisma.discount.findMany({
      where: customerDiscountWhere(filters, customerId),
      select: { customerId: true, status: true, amount: true },
    }),
  ]);

  const dueDeltas = filters.dateTo
    ? await dueDeltasAfter(filters.dateTo, customerId)
    : null;

  const extraProfit = discountNetByCustomer(discounts).get(customerId) ?? null;
  const isVendor = customer.category === CustomerCategory.SUPPLIER;

  const saleSide = aggregateSide({
    orderCount: saleOrders.length,
    balance: sumOpenBalances(saleOrders),
    extraProfit: isVendor ? null : extraProfit,
    dispatches: saleDispatches,
  });

  const purchaseSide = aggregateSide({
    orderCount: purchaseOrders.length,
    balance: sumOpenBalances(purchaseOrders),
    extraProfit: isVendor ? extraProfit : null,
    dispatches: purchaseDispatches,
  });

  function mapDispatch(
    row: (typeof saleDispatches)[number],
    side: "sale" | "purchase",
  ): CustomerAnalysisDispatchRow {
    const basicSalePrice = row.order?.rate?.toString() ?? null;
    const basicPurchasePrice = row.purchaseOrder?.rate?.toString() ?? null;
    const loadedQuantity = row.dispatchedQuantity.toString();
    const unloadedQuantity = row.receivingQuantity?.toString() ?? null;
    const freightPmt = row.freight?.toString() ?? null;
    const profit = analysisDispatchProfit({
      side,
      basicSalePrice,
      basicPurchasePrice,
      freightPmt,
      loadedQuantity,
      unloadedQuantity,
    });
    return {
      id: row.id,
      side,
      dispatchDate: row.dispatchDate.toISOString(),
      vesselName: row.vessel.vesselName,
      qualityClass: analysisQualityText(
        row.vessel.qualityClass,
        row.order?.qualityClass,
        row.purchaseOrder?.qualityClass,
      ),
      loadedQuantity,
      unloadedQuantity,
      basicPurchasePrice,
      basicSalePrice,
      transporterName: row.transporter?.name ?? null,
      freightPmt,
      profitPmt: profit.profitPmt,
      profitAmount: profit.profitAmount,
    };
  }

  const seen = new Set<string>();
  const dispatches: CustomerAnalysisDispatchRow[] = [];
  for (const row of saleDispatches) {
    seen.add(row.id);
    dispatches.push(mapDispatch(row, "sale"));
  }
  for (const row of purchaseDispatches) {
    if (seen.has(row.id)) continue;
    seen.add(row.id);
    dispatches.push(mapDispatch(row, "purchase"));
  }
  dispatches.sort((a, b) => b.dispatchDate.localeCompare(a.dispatchDate));

  return {
    customer: {
      id: customer.id,
      name: customer.name,
      category: customer.category,
      active: customer.active,
      due: dueDeltas
        ? dueAsOfFromLive(customer.due, dueDeltas.get(customer.id))
        : customer.due.toString(),
      city: customer.city,
      state: customer.state,
      creditDays: customer.creditDays,
      saleExecutive: customer.saleExecutive,
      ownerName: customer.ownerName,
      ownerContact: customer.ownerContact,
      sector: customer.sector,
      email: customer.email,
    },
    saleSide,
    purchaseSide,
    saleOrders: saleOrders.map(
      (o): CustomerAnalysisSaleOrderRow => ({
        id: o.id,
        poNumber: o.poNumber,
        orderDate: o.orderDate?.toISOString() ?? null,
        qualityClass: formatQualityClass(o.qualityClass),
        numberOfLorries: o.numberOfLorries,
        orderType: o.orderType,
        quantity: o.quantity?.toString() ?? null,
        dispatchedOrder: o.dispatchedOrder.toString(),
        closingQuantity: o.closingQuantity?.toString() ?? null,
        balanceOrder: balanceOrder(o)?.toString() ?? null,
        trucksDispatch: o._count.dispatches,
        rate: o.rate?.toString() ?? null,
        deliveryTerms: formatDispatchTerms(o.deliveryTerms),
      }),
    ),
    purchaseOrders: purchaseOrders.map(
      (o): CustomerAnalysisPurchaseOrderRow => ({
        id: o.id,
        poNumber: o.poNumber,
        orderDate: o.orderDate?.toISOString() ?? null,
        vendorName: o.importer.name,
        vesselName: o.vessel.vesselName,
        orderType: o.orderType,
        qualityClass: formatQualityClass(o.qualityClass),
        quantity: o.quantity?.toString() ?? null,
        dispatchedOrder: o.dispatchedOrder.toString(),
        closingQuantity: o.closingQuantity?.toString() ?? null,
        balanceOrder: balanceOrder(o)?.toString() ?? null,
        rate: o.rate?.toString() ?? null,
        finalRate: o.finalRate?.toString() ?? null,
      }),
    ),
    dispatches,
  };
}

export type VesselReportListRow = {
  id: string;
  vesselName: string;
  active: boolean;
  portName: string | null;
  portState: string | null;
  qualityClass: {
    origin: { name: string };
    domestic: boolean;
    qualityOption: { name: string };
  } | null;
  orderQuantity: string;
  dispatchedQuantity: string;
  closingQuantity: string;
  balanceQuantity: string;
  purchaseOrderCount: number;
};

export type VesselReportPoRow = {
  id: string;
  poNumber: string;
  orderDate: string | null;
  orderType: string;
  orderStatus: string;
  quantity: string | null;
  dispatchedOrder: string;
  closingQuantity: string | null;
  balanceOrder: string | null;
  vendorName: string;
  rate: string | null;
  finalRate: string | null;
};

function sumDecimal(values: (Decimal | null | undefined)[]): Decimal {
  let total = new Decimal(0);
  for (const v of values) {
    if (v != null) total = total.plus(v);
  }
  return total;
}

/** Aggregate order qty the same way the PO list displays it (open → dispatched). */
function displayOrderQtyValue(order: {
  orderType: string;
  quantity: Decimal | null;
  dispatchedOrder: Decimal;
}): Decimal {
  if (order.orderType === "OPEN") return order.dispatchedOrder;
  return order.quantity ?? new Decimal(0);
}

function displayBalanceValue(order: {
  orderType: string;
  quantity: Decimal | null;
  dispatchedOrder: Decimal;
  closingQuantity: Decimal | null;
}): Decimal {
  if (order.orderType === "OPEN" && order.quantity == null) {
    return new Decimal(0);
  }
  return balanceOrder(order) ?? new Decimal(0);
}

export async function listVesselReport(): Promise<VesselReportListRow[]> {
  await requirePage("reports-vessel");
  const vessels = await prisma.vessel.findMany({
    include: {
      qualityClass: { include: qualityClassInclude },
      port: { select: { name: true, state: true } },
      purchaseOrders: {
        select: {
          orderType: true,
          quantity: true,
          dispatchedOrder: true,
          closingQuantity: true,
        },
      },
    },
    orderBy: { vesselName: "asc" },
  });

  return vessels.map((v) => {
    const pos = v.purchaseOrders;
    return {
      id: v.id,
      vesselName: v.vesselName,
      active: v.active,
      portName: v.port?.name ?? null,
      portState: v.port?.state ?? null,
      qualityClass: v.qualityClass,
      orderQuantity: sumDecimal(pos.map(displayOrderQtyValue)).toString(),
      dispatchedQuantity: sumDecimal(pos.map((o) => o.dispatchedOrder)).toString(),
      closingQuantity: sumDecimal(pos.map((o) => o.closingQuantity)).toString(),
      balanceQuantity: sumDecimal(pos.map(displayBalanceValue)).toString(),
      purchaseOrderCount: pos.length,
    };
  });
}

export async function getVesselReport(vesselId: string) {
  await requirePage("reports-vessel");
  const vessel = await prisma.vessel.findUnique({
    where: { id: vesselId },
    include: {
      qualityClass: { include: qualityClassInclude },
      port: { select: { id: true, name: true, state: true } },
      purchaseOrders: {
        include: {
          importer: { select: { id: true, name: true } },
        },
        orderBy: [{ orderDate: "desc" }, { createdAt: "desc" }],
      },
    },
  });
  if (!vessel) return null;

  const pos = vessel.purchaseOrders;
  const totals = {
    orderQuantity: sumDecimal(pos.map(displayOrderQtyValue)).toString(),
    dispatchedQuantity: sumDecimal(pos.map((o) => o.dispatchedOrder)).toString(),
    closingQuantity: sumDecimal(pos.map((o) => o.closingQuantity)).toString(),
    balanceQuantity: sumDecimal(pos.map(displayBalanceValue)).toString(),
  };

  return {
    vessel: {
      id: vessel.id,
      vesselName: vessel.vesselName,
      active: vessel.active,
      portName: vessel.port?.name ?? null,
      portState: vessel.port?.state ?? null,
      qualityClass: vessel.qualityClass,
    },
    totals,
    purchaseOrders: pos.map(
      (o): VesselReportPoRow => ({
        id: o.id,
        poNumber: o.poNumber,
        orderDate: o.orderDate?.toISOString() ?? null,
        orderType: o.orderType,
        orderStatus: computePurchaseOrderStatus(o),
        quantity: o.quantity?.toString() ?? null,
        dispatchedOrder: o.dispatchedOrder.toString(),
        closingQuantity: o.closingQuantity?.toString() ?? null,
        balanceOrder: balanceOrder(o)?.toString() ?? null,
        vendorName: o.importer.name,
        rate: o.rate?.toString() ?? null,
        finalRate: o.finalRate?.toString() ?? null,
      }),
    ),
  };
}

export type VesselSuppliedListRow = {
  id: string;
  vesselName: string;
  active: boolean;
  qualityClass: {
    origin: { name: string };
    domestic: boolean;
    qualityOption: { name: string };
  } | null;
  totalQuantity: string;
  industryQuantity: string;
  traderVendorQuantity: string;
  stockInHand: string;
};

export async function listVesselSuppliedReport(): Promise<
  VesselSuppliedListRow[]
> {
  await requirePage("reports-vessel-supplied");
  const vessels = await prisma.vessel.findMany({
    include: {
      qualityClass: { include: qualityClassInclude },
      purchaseOrders: {
        select: {
          orderType: true,
          quantity: true,
          dispatchedOrder: true,
          closingQuantity: true,
        },
      },
      dispatches: {
        select: {
          dispatchedQuantity: true,
          order: {
            select: {
              customer: { select: { category: true } },
            },
          },
        },
      },
    },
    orderBy: { vesselName: "asc" },
  });

  return vessels.map((v) => {
    let industry = new Decimal(0);
    let traderVendor = new Decimal(0);

    for (const d of v.dispatches) {
      const qty = d.dispatchedQuantity;
      const category = d.order.customer.category;
      if (category === CustomerCategory.INDUSTRY) {
        industry = industry.plus(qty);
      } else if (
        category === CustomerCategory.TRADER ||
        category === CustomerCategory.SUPPLIER
      ) {
        traderVendor = traderVendor.plus(qty);
      }
    }

    const stockInHand = sumDecimal(v.purchaseOrders.map(displayBalanceValue));
    // Total is the three parts, so their shares add to 100%.
    const total = industry.plus(traderVendor).plus(stockInHand);

    return {
      id: v.id,
      vesselName: v.vesselName,
      active: v.active,
      qualityClass: v.qualityClass,
      totalQuantity: total.toString(),
      industryQuantity: industry.toString(),
      traderVendorQuantity: traderVendor.toString(),
      stockInHand: stockInHand.toString(),
    };
  });
}

export type VesselSuppliedCustomerRow = {
  customerId: string;
  customerName: string;
  category: CustomerCategory;
  totalQuantity: string;
  profit: string | null;
};

export type VesselSuppliedTotals = {
  totalQuantity: string;
  soldQuantity: string;
  stockInHand: string;
};

export async function getVesselSuppliedReport(vesselId: string) {
  await requirePage("reports-vessel-supplied");
  const vessel = await prisma.vessel.findUnique({
    where: { id: vesselId },
    include: {
      qualityClass: { include: qualityClassInclude },
      purchaseOrders: {
        select: {
          orderType: true,
          quantity: true,
          dispatchedOrder: true,
          closingQuantity: true,
        },
      },
      dispatches: {
        select: {
          dispatchedQuantity: true,
          dispatchTerms: true,
          freight: true,
          order: {
            select: {
              rate: true,
              customer: {
                select: { id: true, name: true, category: true },
              },
            },
          },
          purchaseOrder: {
            select: { rate: true },
          },
        },
      },
    },
  });
  if (!vessel) return null;

  const pos = vessel.purchaseOrders;
  const totals: VesselSuppliedTotals = {
    totalQuantity: sumDecimal(pos.map(displayOrderQtyValue)).toString(),
    soldQuantity: sumDecimal(pos.map((o) => o.dispatchedOrder)).toString(),
    stockInHand: sumDecimal(pos.map(displayBalanceValue)).toString(),
  };

  const byCustomer = new Map<
    string,
    {
      customerId: string;
      customerName: string;
      category: CustomerCategory;
      totalQuantity: Decimal;
      profit: Decimal | null;
    }
  >();

  for (const d of vessel.dispatches) {
    const customer = d.order.customer;
    let row = byCustomer.get(customer.id);
    if (!row) {
      row = {
        customerId: customer.id,
        customerName: customer.name,
        category: customer.category,
        totalQuantity: new Decimal(0),
        profit: null,
      };
      byCustomer.set(customer.id, row);
    }

    row.totalQuantity = row.totalQuantity.plus(d.dispatchedQuantity);

    const profit = lineProfit({
      saleRate: d.order.rate,
      costRate: d.purchaseOrder?.rate ?? null,
      quantity: d.dispatchedQuantity,
      dispatchTerms: d.dispatchTerms,
      freight: d.freight,
    });
    if (profit != null) {
      row.profit = row.profit == null ? profit : row.profit.plus(profit);
    }
  }

  const customers: VesselSuppliedCustomerRow[] = [...byCustomer.values()]
    .map((row) => ({
      customerId: row.customerId,
      customerName: row.customerName,
      category: row.category,
      totalQuantity: row.totalQuantity.toString(),
      profit: row.profit?.toDecimalPlaces(2).toString() ?? null,
    }))
    .sort((a, b) => a.customerName.localeCompare(b.customerName));

  return {
    vessel: {
      id: vessel.id,
      vesselName: vessel.vesselName,
      active: vessel.active,
      qualityClass: vessel.qualityClass,
    },
    totals,
    customers,
  };
}

export type QualityReportListRow = {
  id: string;
  qualityClass: {
    origin: { name: string };
    domestic: boolean;
    qualityOption: { name: string };
  };
  /** Sum of purchase-order quantity for this quality. */
  vesselQuantity: string;
  /** Sum of dispatched quantity on those purchase orders. */
  dispatchedQuantity: string;
  /** Sum of closing quantity on those purchase orders. */
  closingQuantity: string;
  poBalance: string;
  soBalance: string;
  unsoldQuantity: string;
};

export type QualityReportVesselRow = {
  id: string;
  vesselName: string;
  active: boolean;
  portName: string | null;
  portState: string | null;
  vesselQuantity: string;
  dispatchedQuantity: string;
  closingQuantity: string;
  balanceQuantity: string;
};

const orderBalanceSelect = {
  orderType: true,
  quantity: true,
  dispatchedOrder: true,
  closingQuantity: true,
} as const;

export async function listQualityReport(): Promise<QualityReportListRow[]> {
  await requirePage("reports-quality");
  const classes = await prisma.qualityClass.findMany({
    include: {
      ...qualityClassInclude,
      purchaseOrders: { select: orderBalanceSelect },
      orders: { select: orderBalanceSelect },
    },
  });

  const rows = classes.map((qc) => {
    const vesselQuantity = sumDecimal(
      qc.purchaseOrders.map(displayOrderQtyValue),
    );
    const dispatchedQuantity = sumDecimal(
      qc.purchaseOrders.map((o) => o.dispatchedOrder),
    );
    const closingQuantity = sumDecimal(
      qc.purchaseOrders.map((o) => o.closingQuantity),
    );
    const poBalance = sumDecimal(qc.purchaseOrders.map(displayBalanceValue));
    const soBalance = sumDecimal(qc.orders.map(displayBalanceValue));
    const unsold = poBalance.minus(soBalance);
    return {
      id: qc.id,
      qualityClass: {
        origin: qc.origin,
        domestic: qc.domestic,
        qualityOption: qc.qualityOption,
      },
      vesselQuantity: vesselQuantity.toString(),
      dispatchedQuantity: dispatchedQuantity.toString(),
      closingQuantity: closingQuantity.toString(),
      poBalance: poBalance.toString(),
      soBalance: soBalance.toString(),
      unsoldQuantity: unsold.toString(),
    };
  });

  rows.sort((a, b) =>
    formatQualityClassLabel(a.qualityClass).localeCompare(
      formatQualityClassLabel(b.qualityClass),
    ),
  );
  return rows;
}

function formatQualityClassLabel(qc: {
  origin: { name: string };
  domestic: boolean;
  qualityOption: { name: string };
}): string {
  const domestic = qc.domestic ? "Domestic" : "Imported";
  return `${domestic} · ${qc.origin.name} · ${qc.qualityOption.name}`;
}

export async function getQualityReport(qualityClassId: string) {
  await requirePage("reports-quality");
  const qualityClass = await prisma.qualityClass.findUnique({
    where: { id: qualityClassId },
    include: {
      ...qualityClassInclude,
      purchaseOrders: { select: orderBalanceSelect },
      orders: { select: orderBalanceSelect },
    },
  });
  if (!qualityClass) return null;

  const poBalance = sumDecimal(
    qualityClass.purchaseOrders.map(displayBalanceValue),
  );
  const soBalance = sumDecimal(qualityClass.orders.map(displayBalanceValue));
  const unsold = poBalance.minus(soBalance);

  // Vessels with POs of this quality, plus vessels tagged with this quality.
  const vessels = await prisma.vessel.findMany({
    where: {
      OR: [
        { qualityClassId },
        { purchaseOrders: { some: { qualityClassId } } },
      ],
    },
    include: {
      port: { select: { name: true, state: true } },
      purchaseOrders: {
        where: { qualityClassId },
        select: orderBalanceSelect,
      },
    },
    orderBy: { vesselName: "asc" },
  });

  return {
    qualityClass: {
      id: qualityClass.id,
      origin: qualityClass.origin,
      domestic: qualityClass.domestic,
      qualityOption: qualityClass.qualityOption,
    },
    totals: {
      poBalance: poBalance.toString(),
      soBalance: soBalance.toString(),
      unsoldQuantity: unsold.toString(),
    },
    vessels: vessels.map(
      (v): QualityReportVesselRow => ({
        id: v.id,
        vesselName: v.vesselName,
        active: v.active,
        portName: v.port?.name ?? null,
        portState: v.port?.state ?? null,
        vesselQuantity: sumDecimal(
          v.purchaseOrders.map(displayOrderQtyValue),
        ).toString(),
        dispatchedQuantity: sumDecimal(
          v.purchaseOrders.map((o) => o.dispatchedOrder),
        ).toString(),
        closingQuantity: sumDecimal(
          v.purchaseOrders.map((o) => o.closingQuantity),
        ).toString(),
        balanceQuantity: sumDecimal(
          v.purchaseOrders.map(displayBalanceValue),
        ).toString(),
      }),
    ),
  };
}

export type SaleGeoAnalysisFilters = {
  dateFrom?: string;
  dateTo?: string;
};

export type SaleGeoCityRow = {
  city: string;
  quantity: string;
  /** Share of this product's total dispatched quantity. */
  percent: string;
};

export type SaleGeoStateRow = {
  state: string;
  quantity: string;
  /** Share of this product's total dispatched quantity. */
  percent: string;
  cities: SaleGeoCityRow[];
};

export type SaleGeoProductRow = {
  productKey: string;
  /** Short product label (quality grade), e.g. "6000 GCV". */
  product: string;
  /** Full quality class label for clarity when grades repeat. */
  productDetail: string | null;
  quantity: string;
  /** Share of grand total dispatched quantity. */
  percent: string;
  states: SaleGeoStateRow[];
};

export type SaleGeoCityFlatRow = {
  city: string;
  state: string;
  quantity: string;
  percent: string;
};

export type SaleGeoCityProductRow = {
  productKey: string;
  product: string;
  productDetail: string | null;
  quantity: string;
  percent: string;
  cities: SaleGeoCityFlatRow[];
};

export type SaleGeoAnalysisReport = {
  totalQuantity: string;
  domesticQuantity: string;
  importedQuantity: string;
  productCount: number;
  stateCount: number;
  cityCount: number;
  /** Product → state → city hierarchy (state-wise view). */
  products: SaleGeoProductRow[];
  /** Product → city hierarchy (city-wise view). */
  cityProducts: SaleGeoCityProductRow[];
};

function normalizePlace(value: string | null | undefined): string {
  const trimmed = value?.trim();
  return trimmed ? trimmed : "Unspecified";
}

function pctOf(part: Decimal, whole: Decimal): string {
  if (whole.isZero()) return "0.00";
  return part.mul(100).div(whole).toFixed(2);
}

/**
 * Sale-side geographic analysis: dispatched MT by product (quality),
 * buyer state, and buyer city.
 */
export async function listSaleGeoAnalysisReport(
  filters: SaleGeoAnalysisFilters = {},
): Promise<SaleGeoAnalysisReport> {
  await requirePage("reports-sale-analysis");
  const where: Prisma.DispatchWhereInput = {};
  if (filters.dateFrom || filters.dateTo) {
    where.dispatchDate = {};
    if (filters.dateFrom) {
      where.dispatchDate.gte = new Date(`${filters.dateFrom}T00:00:00.000Z`);
    }
    if (filters.dateTo) {
      where.dispatchDate.lte = new Date(`${filters.dateTo}T23:59:59.999Z`);
    }
  }

  const rows = await prisma.dispatch.findMany({
    where,
    select: {
      dispatchedQuantity: true,
      order: {
        select: {
          customer: { select: { state: true, city: true } },
          qualityClass: { include: qualityClassInclude },
        },
      },
      vessel: {
        select: { qualityClass: { include: qualityClassInclude } },
      },
      purchaseOrder: {
        select: { qualityClass: { include: qualityClassInclude } },
      },
    },
  });

  type CityAgg = { quantity: Decimal };
  type StateAgg = { quantity: Decimal; cities: Map<string, CityAgg> };
  type ProductAgg = {
    product: string;
    productDetail: string | null;
    quantity: Decimal;
    states: Map<string, StateAgg>;
  };

  const productsMap = new Map<string, ProductAgg>();
  const allStates = new Set<string>();
  const allCities = new Set<string>();
  let grandTotal = new Decimal(0);
  let domesticTotal = new Decimal(0);
  let importedTotal = new Decimal(0);

  for (const row of rows) {
    const qualityClass =
      row.purchaseOrder?.qualityClass ??
      row.vessel.qualityClass ??
      row.order?.qualityClass ??
      null;

    const productKey = qualityClass?.id ?? "__unknown__";
    const product = qualityClass?.qualityOption.name ?? "Unspecified";
    const detail = qualityClass
      ? formatQualityClassLabel(qualityClass)
      : null;
    // Prefer short grade name; keep detail when it differs meaningfully.
    const productDetail =
      detail && detail !== product ? detail : null;

    const state = normalizePlace(row.order?.customer?.state);
    const city = normalizePlace(row.order?.customer?.city);
    const qty = toDecimal(row.dispatchedQuantity);

    grandTotal = grandTotal.plus(qty);
    if (qualityClass?.domestic === true) {
      domesticTotal = domesticTotal.plus(qty);
    } else {
      importedTotal = importedTotal.plus(qty);
    }
    allStates.add(state);
    allCities.add(`${state}::${city}`);

    let productAgg = productsMap.get(productKey);
    if (!productAgg) {
      productAgg = {
        product,
        productDetail,
        quantity: new Decimal(0),
        states: new Map(),
      };
      productsMap.set(productKey, productAgg);
    }
    productAgg.quantity = productAgg.quantity.plus(qty);

    let stateAgg = productAgg.states.get(state);
    if (!stateAgg) {
      stateAgg = { quantity: new Decimal(0), cities: new Map() };
      productAgg.states.set(state, stateAgg);
    }
    stateAgg.quantity = stateAgg.quantity.plus(qty);

    let cityAgg = stateAgg.cities.get(city);
    if (!cityAgg) {
      cityAgg = { quantity: new Decimal(0) };
      stateAgg.cities.set(city, cityAgg);
    }
    cityAgg.quantity = cityAgg.quantity.plus(qty);
  }

  const products: SaleGeoProductRow[] = [...productsMap.entries()]
    .map(([productKey, p]) => {
      const states: SaleGeoStateRow[] = [...p.states.entries()]
        .map(([state, s]) => {
          const cities: SaleGeoCityRow[] = [...s.cities.entries()]
            .map(([city, c]) => ({
              city,
              quantity: c.quantity.toFixed(2),
              percent: pctOf(c.quantity, p.quantity),
            }))
            .sort(
              (a, b) =>
                Number(b.quantity) - Number(a.quantity) ||
                a.city.localeCompare(b.city),
            );

          return {
            state,
            quantity: s.quantity.toFixed(2),
            percent: pctOf(s.quantity, p.quantity),
            cities,
          };
        })
        .sort(
          (a, b) =>
            Number(b.quantity) - Number(a.quantity) ||
            a.state.localeCompare(b.state),
        );

      return {
        productKey,
        product: p.product,
        productDetail: p.productDetail,
        quantity: p.quantity.toFixed(2),
        percent: pctOf(p.quantity, grandTotal),
        states,
      };
    })
    .sort(
      (a, b) =>
        Number(b.quantity) - Number(a.quantity) ||
        a.product.localeCompare(b.product),
    );

  const cityProducts: SaleGeoCityProductRow[] = products.map((p) => {
    const cityMap = new Map<string, SaleGeoCityFlatRow>();
    for (const state of p.states) {
      for (const city of state.cities) {
        const key = `${city.city}::${state.state}`;
        const existing = cityMap.get(key);
        if (existing) {
          const nextQty = new Decimal(existing.quantity).plus(city.quantity);
          cityMap.set(key, {
            city: city.city,
            state: state.state,
            quantity: nextQty.toFixed(2),
            percent: city.percent,
          });
        } else {
          cityMap.set(key, {
            city: city.city,
            state: state.state,
            quantity: city.quantity,
            percent: city.percent,
          });
        }
      }
    }

    const cities = [...cityMap.values()].sort(
      (a, b) =>
        Number(b.quantity) - Number(a.quantity) ||
        a.city.localeCompare(b.city),
    );

    // Recompute city % from product total after any merges.
    const productQty = new Decimal(p.quantity);
    for (const city of cities) {
      city.percent = pctOf(new Decimal(city.quantity), productQty);
    }

    return {
      productKey: p.productKey,
      product: p.product,
      productDetail: p.productDetail,
      quantity: p.quantity,
      percent: p.percent,
      cities,
    };
  });

  return {
    totalQuantity: grandTotal.toFixed(2),
    domesticQuantity: domesticTotal.toFixed(2),
    importedQuantity: importedTotal.toFixed(2),
    productCount: products.length,
    stateCount: allStates.size,
    cityCount: allCities.size,
    products,
    cityProducts,
  };
}

export type ProfitAnalysisRow = {
  date: string;
  domesticQuantity: string;
  domesticProfit: string;
  importedQuantity: string;
  importedProfit: string;
  totalQuantity: string;
  totalProfit: string;
  truckCount: string;
};

function isoLocalDay(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function isDomesticDispatch(row: {
  purchaseOrder: { qualityClass: { domestic: boolean } | null } | null;
  vessel: { qualityClass: { domestic: boolean } | null };
  order: { qualityClass: { domestic: boolean } | null } | null;
}): boolean {
  const qc =
    row.purchaseOrder?.qualityClass ??
    row.vessel.qualityClass ??
    row.order?.qualityClass ??
    null;
  return qc?.domestic === true;
}

function emptyProfitDay() {
  return {
    domesticQty: new Decimal(0),
    importedQty: new Decimal(0),
    domesticProfit: new Decimal(0),
    importedProfit: new Decimal(0),
    trucks: 0,
  };
}

export async function listProfitAnalysisReport(
  filters: CustomerAnalysisFilters = {},
): Promise<ProfitAnalysisRow[]> {
  await requirePage("reports-profit-analysis");
  const dateFilter = dispatchDateWhere(filters);
  const [dispatches, discounts] = await Promise.all([
    prisma.dispatch.findMany({
      where: dateFilter ? { dispatchDate: dateFilter } : undefined,
      select: {
        dispatchDate: true,
        dispatchedQuantity: true,
        dispatchTerms: true,
        freight: true,
        purchaseOrder: {
          select: {
            rate: true,
            qualityClass: { select: { domestic: true } },
          },
        },
        vessel: {
          select: { qualityClass: { select: { domestic: true } } },
        },
        order: {
          select: {
            rate: true,
            qualityClass: { select: { domestic: true } },
          },
        },
      },
    }),
    prisma.discount.findMany({
      where: dateFilter ? { date: dateFilter } : undefined,
      select: {
        date: true,
        status: true,
        amount: true,
        coalOrigin: true,
      },
    }),
  ]);

  const byDate = new Map<string, ReturnType<typeof emptyProfitDay>>();

  for (const d of dispatches) {
    const date = isoLocalDay(d.dispatchDate);
    let agg = byDate.get(date);
    if (!agg) {
      agg = emptyProfitDay();
      byDate.set(date, agg);
    }
    agg.trucks += 1;

    const domestic = isDomesticDispatch(d);
    if (domestic) {
      agg.domesticQty = agg.domesticQty.plus(d.dispatchedQuantity);
    } else {
      agg.importedQty = agg.importedQty.plus(d.dispatchedQuantity);
    }

    const profit = lineProfit({
      saleRate: d.order.rate,
      costRate: d.purchaseOrder?.rate ?? null,
      quantity: d.dispatchedQuantity,
      dispatchTerms: d.dispatchTerms,
      freight: d.freight,
    });
    if (profit != null) {
      if (domestic) {
        agg.domesticProfit = agg.domesticProfit.plus(profit);
      } else {
        agg.importedProfit = agg.importedProfit.plus(profit);
      }
    }
  }

  for (const row of discounts) {
    const delta = discountDueDelta(row.status, row.amount);
    if (delta.isZero()) continue;

    const date = isoLocalDay(row.date);
    let agg = byDate.get(date);
    if (!agg) {
      agg = emptyProfitDay();
      byDate.set(date, agg);
    }

    if (row.coalOrigin === "DOMESTIC") {
      agg.domesticProfit = agg.domesticProfit.plus(delta);
    } else if (row.coalOrigin === "IMPORTED") {
      agg.importedProfit = agg.importedProfit.plus(delta);
    }
  }

  return [...byDate.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([date, agg]) => ({
      date,
      domesticQuantity: agg.domesticQty.toString(),
      domesticProfit: agg.domesticProfit.toDecimalPlaces(2).toString(),
      importedQuantity: agg.importedQty.toString(),
      importedProfit: agg.importedProfit.toDecimalPlaces(2).toString(),
      totalQuantity: agg.domesticQty.plus(agg.importedQty).toString(),
      totalProfit: agg.domesticProfit
        .plus(agg.importedProfit)
        .toDecimalPlaces(2)
        .toString(),
      truckCount: String(agg.trucks),
    }));
}

export async function listProfitAnalysisMonthReport(
  filters: CustomerAnalysisFilters = {},
): Promise<ProfitAnalysisRow[]> {
  await requirePage("reports-profit-analysis");
  const dailyRows = await listProfitAnalysisReport(filters);
  const byMonth = new Map<string, ReturnType<typeof emptyProfitDay>>();

  for (const row of dailyRows) {
    const month = row.date.slice(0, 7);
    let agg = byMonth.get(month);
    if (!agg) {
      agg = emptyProfitDay();
      byMonth.set(month, agg);
    }
    agg.domesticQty = agg.domesticQty.plus(row.domesticQuantity);
    agg.importedQty = agg.importedQty.plus(row.importedQuantity);
    agg.domesticProfit = agg.domesticProfit.plus(row.domesticProfit);
    agg.importedProfit = agg.importedProfit.plus(row.importedProfit);
    agg.trucks += Number(row.truckCount) || 0;
  }

  return [...byMonth.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([month, agg]) => ({
      date: month,
      domesticQuantity: agg.domesticQty.toString(),
      domesticProfit: agg.domesticProfit.toDecimalPlaces(2).toString(),
      importedQuantity: agg.importedQty.toString(),
      importedProfit: agg.importedProfit.toDecimalPlaces(2).toString(),
      totalQuantity: agg.domesticQty.plus(agg.importedQty).toString(),
      totalProfit: agg.domesticProfit
        .plus(agg.importedProfit)
        .toDecimalPlaces(2)
        .toString(),
      truckCount: String(agg.trucks),
    }));
}

export type PurchaseSaleRow = {
  date: string;
  quantity: string;
  purchaseAmount: string;
  saleAmount: string;
  freightAmount: string;
  profit: string;
  truckCount: string;
};

function emptyPurchaseSale() {
  return {
    quantity: new Decimal(0),
    purchaseAmount: new Decimal(0),
    saleAmount: new Decimal(0),
    freightAmount: new Decimal(0),
    profit: new Decimal(0),
    trucks: 0,
  };
}

function toPurchaseSaleRow(
  period: string,
  agg: ReturnType<typeof emptyPurchaseSale>,
): PurchaseSaleRow {
  return {
    date: period,
    quantity: agg.quantity.toString(),
    purchaseAmount: agg.purchaseAmount.toDecimalPlaces(2).toString(),
    saleAmount: agg.saleAmount.toDecimalPlaces(2).toString(),
    freightAmount: agg.freightAmount.toDecimalPlaces(2).toString(),
    profit: agg.profit.toDecimalPlaces(2).toString(),
    truckCount: String(agg.trucks),
  };
}

/** Day-wise quantity, invoice amounts, invoice profit, and trucks. */
export async function listPurchaseSaleReport(
  filters: CustomerAnalysisFilters = {},
): Promise<PurchaseSaleRow[]> {
  await requirePage("reports-purchase-sale");
  const dateFilter = dispatchDateWhere(filters);
  const dispatches = await prisma.dispatch.findMany({
    where: dateFilter ? { dispatchDate: dateFilter } : undefined,
    select: {
      dispatchDate: true,
      dispatchedQuantity: true,
      freight: true,
      purchaseOrder: {
        select: {
          rate: true,
          finalRate: true,
          tcsCalculationBasis: true,
          importer: {
            select: {
              tcsCalculationBasis: true,
              tcsBasisHistory: {
                select: { basis: true, effectiveFrom: true },
              },
            },
          },
        },
      },
      order: { select: { finalRate: true } },
    },
  });

  const byDate = new Map<string, ReturnType<typeof emptyPurchaseSale>>();

  for (const d of dispatches) {
    const date = isoLocalDay(d.dispatchDate);
    let agg = byDate.get(date);
    if (!agg) {
      agg = emptyPurchaseSale();
      byDate.set(date, agg);
    }

    agg.quantity = agg.quantity.plus(d.dispatchedQuantity);
    agg.trucks += 1;

    // Invoice total = all-in rate (basic + GST + TCS) × dispatched quantity.
    const purchase = purchaseBasicAmount(
      purchaseFinalFromLoadedDispatch(d),
      d.dispatchedQuantity,
    );
    if (purchase != null) {
      agg.purchaseAmount = agg.purchaseAmount.plus(purchase);
    }

    const sale = purchaseBasicAmount(
      d.order.finalRate,
      d.dispatchedQuantity,
    );
    if (sale != null) agg.saleAmount = agg.saleAmount.plus(sale);

    // Freight amount = freight per tonne × dispatched quantity.
    const freight = freightAmount(d.freight, d.dispatchedQuantity);
    agg.freightAmount = agg.freightAmount.plus(freight);

    // Sale invoice − freight amount − purchase invoice.
    agg.profit = agg.profit
      .plus(sale ?? 0)
      .minus(freight)
      .minus(purchase ?? 0);
  }

  return [...byDate.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([date, agg]) => toPurchaseSaleRow(date, agg));
}

export async function listPurchaseSaleMonthReport(
  filters: CustomerAnalysisFilters = {},
): Promise<PurchaseSaleRow[]> {
  await requirePage("reports-purchase-sale");
  const dailyRows = await listPurchaseSaleReport(filters);
  const byMonth = new Map<string, ReturnType<typeof emptyPurchaseSale>>();

  for (const row of dailyRows) {
    const month = row.date.slice(0, 7);
    let agg = byMonth.get(month);
    if (!agg) {
      agg = emptyPurchaseSale();
      byMonth.set(month, agg);
    }
    agg.quantity = agg.quantity.plus(row.quantity);
    agg.purchaseAmount = agg.purchaseAmount.plus(row.purchaseAmount);
    agg.saleAmount = agg.saleAmount.plus(row.saleAmount);
    agg.freightAmount = agg.freightAmount.plus(row.freightAmount);
    agg.profit = agg.profit.plus(row.profit);
    agg.trucks += Number(row.truckCount) || 0;
  }

  return [...byMonth.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([month, agg]) => toPurchaseSaleRow(month, agg));
}

