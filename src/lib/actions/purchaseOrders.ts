"use server";

import {
  DoCalculationAsPer,
  OrderType,
  PurchaseOrderStatus,
  type Prisma,
} from "@/generated/prisma";
import { revalidatePath } from "next/cache";
import { forgetMemoPrefix, memoize } from "@/lib/memoryCache";
import {
  AccessDeniedError,
  getCurrentAccess,
  requireEditPower, requireSignedIn, requirePage,
} from "@/lib/auth/access";
import { hasFullPower } from "@/lib/auth/fullPower";
import {
  customerAccessFailure,
  UNAUTHORISED_CUSTOMER_MESSAGE,
} from "@/lib/auth/errors";
import {
  execScopeToCustomerWhere,
  getStaffReportExecScope,
  mergePurchaseOrderImporterFilter,
  PURCHASE_ORDERS_PAGE_KEY,
  rowMatchesExecScope,
  type ExecScopeFilter,
} from "@/lib/auth/report-exec-access";
import { prisma, type PrismaTx } from "@/lib/prisma";
import {
  balanceOrder,
  computePurchaseFinalRate,
  computePurchaseOrderStatus,
  toDecimal,
  withPurchaseOrderComputed,
  type DecimalLike,
} from "@/lib/domain/computations";
import {
  adjustCustomerDue,
  dispatchedAmount,
} from "@/lib/domain/customerDue";
import { formatOrderStatusForDisplay } from "@/lib/domain/format";
import {
  nextPurchaseOrderNumber,
  normalizePurchaseOrderNumber,
} from "@/lib/domain/orderNumbers";
import { isoDateOnly } from "@/lib/domain/collectionFollowUps";
import { purchasePricingOnDate } from "@/lib/domain/purchaseTcsAtDate";
import {
  isBlockAmountRequired,
  isDoCalculationAsPer,
  resolveDoRate,
  resolveTcsBasisAsOf,
  type DoCalculationAsPer as DoCalculationAsPerValue,
} from "@/lib/domain/purchaseRate";

export type PurchaseOrderFilters = {
  status?: PurchaseOrderStatus | "";
  orderType?: OrderType | "";
  importerId?: string;
  vesselId?: string;
  qualityClassId?: string;
  portId?: string;
};

async function purchaseOrderExecScopeForList(): Promise<ExecScopeFilter> {
  const access = await getCurrentAccess();
  if (hasFullPower(access)) return "all";
  if (access.kind === "none") return [];
  return getStaffReportExecScope(access, PURCHASE_ORDERS_PAGE_KEY);
}

async function assertPurchaseOrderImporterAccess(
  saleExecutive: string | null | undefined,
) {
  const access = await getCurrentAccess();
  if (hasFullPower(access)) return;
  if (access.kind === "none") throw new AccessDeniedError();
  const scope = getStaffReportExecScope(access, PURCHASE_ORDERS_PAGE_KEY);
  if (scope === "all") return;
  if (!rowMatchesExecScope(saleExecutive, scope)) {
    throw new AccessDeniedError(UNAUTHORISED_CUSTOMER_MESSAGE);
  }
}

export async function assertAuthorisedPurchaseVendor(importerId: string) {
  await requireSignedIn();
  await assertImporterPurchaseOrderAccess(importerId);
}

async function loadImporterTcsBasis(
  importerId: string,
  asOfDate?: string | null,
) {
  const customer = await prisma.customer.findUnique({
    where: { id: importerId },
    select: {
      tcsCalculationBasis: true,
      tcsBasisHistory: {
        orderBy: { effectiveFrom: "desc" },
        select: { basis: true, effectiveFrom: true },
      },
    },
  });
  if (!customer) throw new Error("Vendor not found");
  return resolveTcsBasisAsOf(
    customer.tcsBasisHistory.map((row) => ({
      basis: row.basis,
      effectiveFrom: isoDateOnly(row.effectiveFrom) ?? "",
    })),
    asOfDate,
    customer.tcsCalculationBasis,
  );
}

async function sumPurchaseDispatchCost(
  tx: PrismaTx,
  input: {
    purchasePoNumber: string;
    importerId: string;
    rate: DecimalLike | null;
  },
) {
  const [customer, dispatches] = await Promise.all([
    tx.customer.findUnique({
      where: { id: input.importerId },
      select: {
        tcsCalculationBasis: true,
        tcsBasisHistory: {
          select: { basis: true, effectiveFrom: true },
        },
      },
    }),
    tx.dispatch.findMany({
      where: { purchasePoNumber: input.purchasePoNumber },
      select: { dispatchDate: true, dispatchedQuantity: true },
    }),
  ]);
  let total = toDecimal(0);
  for (const row of dispatches) {
    const finalRate = purchasePricingOnDate({
      rate: input.rate,
      asOf: row.dispatchDate,
      history: customer?.tcsBasisHistory,
      fallbackBasis: customer?.tcsCalculationBasis,
    }).finalRate;
    total = total.plus(dispatchedAmount(finalRate, row.dispatchedQuantity));
  }
  return total;
}

async function applyPurchaseOrderExecScope(
  where: Prisma.PurchaseOrderWhereInput,
) {
  const scope = await purchaseOrderExecScopeForList();
  mergePurchaseOrderImporterFilter(where, execScopeToCustomerWhere(scope));
}

/**
 * Completed POs whose displayed balance is not 0 (typically over-supplied).
 */
async function runningDisplayCompletedPurchaseOrderIds(): Promise<string[]> {
  const rows = await prisma.$queryRaw<Array<{ id: string }>>`
    SELECT id FROM "PurchaseOrder"
    WHERE quantity IS NOT NULL
      AND "orderStatus"::text = 'COMPLETED'
      AND (quantity - "dispatchedOrder" - COALESCE("closingQuantity", 0)) <> 0
  `;
  return rows.map((row) => row.id);
}

/**
 * Match Status column display:
 * - open POs with no quantity show Completed even when stored Running
 * - over-supplied POs show Running even when stored Completed (balance < 0)
 */
function purchaseOrderStatusWhere(
  status: PurchaseOrderStatus,
  extraRunningIds: string[] = [],
): Prisma.PurchaseOrderWhereInput {
  const openWithNoQuantity: Prisma.PurchaseOrderWhereInput = {
    AND: [{ orderType: OrderType.OPEN }, { quantity: null }],
  };

  if (status === PurchaseOrderStatus.RUNNING) {
    const running: Prisma.PurchaseOrderWhereInput = {
      AND: [
        { orderStatus: PurchaseOrderStatus.RUNNING },
        { NOT: openWithNoQuantity },
      ],
    };
    if (extraRunningIds.length === 0) return running;
    return { OR: [running, { id: { in: extraRunningIds } }] };
  }

  return {
    OR: [
      { orderStatus: PurchaseOrderStatus.COMPLETED },
      openWithNoQuantity,
    ],
  };
}

export async function listPurchaseOrders(filters: PurchaseOrderFilters = {}) {
  await requireSignedIn();
  const where: Prisma.PurchaseOrderWhereInput = {};
  const extraRunningIds =
    filters.status === PurchaseOrderStatus.RUNNING
      ? await runningDisplayCompletedPurchaseOrderIds()
      : [];
  if (filters.status) {
    Object.assign(
      where,
      purchaseOrderStatusWhere(filters.status, extraRunningIds),
    );
  }
  if (filters.orderType) where.orderType = filters.orderType;
  if (filters.importerId) where.importerId = filters.importerId;
  if (filters.vesselId) where.vesselId = filters.vesselId;
  if (filters.qualityClassId) where.qualityClassId = filters.qualityClassId;
  if (filters.portId) where.vessel = { portId: filters.portId };

  await applyPurchaseOrderExecScope(where);

  const rows = await prisma.purchaseOrder.findMany({
    where,
    include: {
      importer: { select: { id: true, name: true } },
      vessel: { select: { id: true, vesselName: true } },
      qualityClass: {
        include: {
          origin: { select: { id: true, name: true } },
          qualityOption: { select: { id: true, name: true } },
        },
      },
    },
    orderBy: { createdAt: "desc" },
    relationLoadStrategy: "join",
  });

  const computed = rows.map(withPurchaseOrderComputed);
  if (!filters.status) return computed;

  const want =
    filters.status === PurchaseOrderStatus.COMPLETED ? "Completed" : "Running";
  return computed.filter(
    (row) => formatOrderStatusForDisplay(row) === want,
  );
}

export async function getPurchaseOrder(id: string) {
  await requireSignedIn();
  const order = await prisma.purchaseOrder.findUnique({
    where: { id },
    include: {
      importer: {
        include: {
          tcsBasisHistory: {
            orderBy: { effectiveFrom: "asc" },
            select: { basis: true, effectiveFrom: true },
          },
        },
      },
      vessel: true,
      qualityClass: {
        include: {
          origin: { select: { id: true, name: true } },
          qualityOption: { select: { id: true, name: true } },
        },
      },
      dispatches: {
        include: {
          order: {
            select: {
              id: true,
              poNumber: true,
              rate: true,
              finalRate: true,
              customer: { select: { name: true, category: true } },
              qualityClass: {
                select: {
                  domestic: true,
                  origin: { select: { name: true } },
                  qualityOption: { select: { name: true } },
                },
              },
            },
          },
          transporter: { select: { name: true } },
          vessel: {
            select: {
              vesselName: true,
              qualityClass: {
                select: {
                  domestic: true,
                  origin: { select: { name: true } },
                  qualityOption: { select: { name: true } },
                },
              },
            },
          },
        },
        orderBy: { dispatchDate: "desc" },
      },
    },
  });
  if (!order) return null;
  const access = await getCurrentAccess();
  if (access.kind === "staff") {
    const scope = getStaffReportExecScope(access, PURCHASE_ORDERS_PAGE_KEY);
    if (
      scope !== "all" &&
      !rowMatchesExecScope(order.importer.saleExecutive, scope)
    ) {
      return null;
    }
  }
  return withPurchaseOrderComputed(order);
}

export async function listPurchaseOrdersWithBalance() {
  await requireSignedIn();
  const where: Prisma.PurchaseOrderWhereInput = { orderType: OrderType.REGULAR };
  const access = await getCurrentAccess();
  if (
    access.kind === "staff" &&
    access.pageKeys.includes(PURCHASE_ORDERS_PAGE_KEY)
  ) {
    const scope = getStaffReportExecScope(access, PURCHASE_ORDERS_PAGE_KEY);
    mergePurchaseOrderImporterFilter(where, execScopeToCustomerWhere(scope));
  }

  const scopeKey =
    access.kind === "staff"
      ? `${access.id}:${JSON.stringify(getStaffReportExecScope(access, PURCHASE_ORDERS_PAGE_KEY))}`
      : access.kind;
  return memoize(`home:pos-with-balance:${scopeKey}`, 20_000, async () => {
    const rows = await prisma.purchaseOrder.findMany({
      where: { ...where, quantity: { not: null } },
      include: {
        importer: { select: { name: true } },
        vessel: { select: { vesselName: true } },
        qualityClass: {
          include: {
            origin: { select: { name: true } },
            qualityOption: { select: { name: true } },
          },
        },
      },
      orderBy: { poNumber: "asc" },
    });
    return rows
      .map(withPurchaseOrderComputed)
      .filter((o) => o.balanceOrder != null && !o.balanceOrder.eq(0));
  });
}

/** Suggest next sequential purchase order number (PO 0001, PO 0002, …). */
export async function suggestNextPurchasePoNumber(): Promise<string> {
  await requireSignedIn();
  return memoize("home:next-purchase-po", 30_000, async () => {
    const rows = await prisma.purchaseOrder.findMany({
      select: { poNumber: true },
    });
    return nextPurchaseOrderNumber(rows.map((row) => row.poNumber));
  });
}

async function assertImporterPurchaseOrderAccess(importerId: string) {
  const importer = await prisma.customer.findUnique({
    where: { id: importerId },
    select: { saleExecutive: true },
  });
  if (!importer) throw new Error("Importer not found");
  await assertPurchaseOrderImporterAccess(importer.saleExecutive);
}

export type CreateRegularPurchaseOrderInput = {
  poNumber: string;
  importerId: string;
  vesselId: string;
  orderDate?: string | null;
  qualityClassId?: string | null;
  rate?: DecimalLike | null;
  quantity: DecimalLike;
  doCalculationAsPer: DoCalculationAsPerValue;
  handlingCharge?: DecimalLike | null;
  blockAmount?: DecimalLike | null;
};

function parseOptionalNonNegativeDecimal(
  value: DecimalLike | null | undefined,
  label: string,
): ReturnType<typeof toDecimal> | null {
  if (value === undefined || value === null || value === "") return null;
  const amount = toDecimal(value);
  if (amount.lt(0)) throw new Error(`${label} must be non-negative`);
  return amount;
}

function resolveDoFields(input: {
  rate: ReturnType<typeof toDecimal> | null;
  doCalculationAsPer: string;
  handlingCharge?: DecimalLike | null;
  blockAmount?: DecimalLike | null;
  tcsCalculationBasis?: string | null;
}) {
  if (!isDoCalculationAsPer(input.doCalculationAsPer)) {
    throw new Error("Select DO Calculation as per");
  }
  const doCalculationAsPer = input.doCalculationAsPer;

  const handlingCharge =
    doCalculationAsPer === "BASIC_MINUS_HANDLING"
      ? parseOptionalNonNegativeDecimal(
          input.handlingCharge,
          "Handling charge",
        )
      : null;
  if (
    doCalculationAsPer === "BASIC_MINUS_HANDLING" &&
    handlingCharge == null
  ) {
    throw new Error("Handling charge is required for this DO calculation");
  }

  const blockAmount = parseOptionalNonNegativeDecimal(
    input.blockAmount,
    "Block Amount",
  );
  if (isBlockAmountRequired(doCalculationAsPer) && blockAmount == null) {
    throw new Error("Block Amount is required for this DO calculation");
  }

  if (
    doCalculationAsPer === "BASIC_MINUS_HANDLING" &&
    input.rate == null
  ) {
    throw new Error("Basic rate is required for this DO calculation");
  }

  const doRateRaw = resolveDoRate(
    doCalculationAsPer,
    input.rate?.toString() ?? null,
    handlingCharge?.toString() ?? null,
    input.tcsCalculationBasis,
  );
  let doRate: ReturnType<typeof toDecimal> | null = null;
  if (doRateRaw != null) {
    doRate = toDecimal(doRateRaw);
    if (doRate.lt(0)) {
      throw new Error("DO rate cannot be negative — check handling charge");
    }
  }

  return {
    doCalculationAsPer: doCalculationAsPer as DoCalculationAsPer,
    handlingCharge,
    blockAmount,
    doRate,
  };
}

export async function createRegularPurchaseOrder(
  input: CreateRegularPurchaseOrderInput,
) {
  await requirePage("purchase-orders");
  try {
    return await createRegularPurchaseOrderInner(input);
  } catch (error) {
    const denied = customerAccessFailure(error);
    if (denied) return denied;
    throw error;
  }
}

async function createRegularPurchaseOrderInner(
  input: CreateRegularPurchaseOrderInput,
) {
  const quantity = toDecimal(input.quantity);
  if (quantity.lt(0)) throw new Error("Quantity must be non-negative");

  await assertImporterPurchaseOrderAccess(input.importerId);

  const vessel = await prisma.vessel.findUnique({
    where: { id: input.vesselId },
  });
  if (!vessel) throw new Error("Vessel not found");

  const rate =
    input.rate === undefined || input.rate === null || input.rate === ""
      ? null
      : toDecimal(input.rate);
  if (rate == null || !rate.isFinite()) {
    throw new Error("Basic rate is required");
  }
  if (rate.lt(0)) throw new Error("Basic rate cannot be negative");
  const asOfDate = input.orderDate?.trim() || null;
  const tcsCalculationBasis = await loadImporterTcsBasis(
    input.importerId,
    asOfDate,
  );
  const finalRate = computePurchaseFinalRate(rate, tcsCalculationBasis);
  const doFields = resolveDoFields({
    rate,
    doCalculationAsPer: input.doCalculationAsPer,
    handlingCharge: input.handlingCharge,
    blockAmount: input.blockAmount,
    tcsCalculationBasis,
  });

  const orderStatus = computePurchaseOrderStatus({
    quantity,
    dispatchedOrder: toDecimal(0),
  });

  // Prefer vessel quality when not explicitly provided.
  const qualityClassId =
    input.qualityClassId || vessel.qualityClassId || null;

  const order = await prisma.$transaction(async (tx) => {
    return tx.purchaseOrder.create({
      data: {
        poNumber: normalizePurchaseOrderNumber(input.poNumber),
        orderType: OrderType.REGULAR,
        importerId: input.importerId,
        vesselId: input.vesselId,
        orderDate: input.orderDate ? new Date(input.orderDate) : null,
        qualityClassId,
        rate,
        finalRate,
        tcsCalculationBasis,
        doCalculationAsPer: doFields.doCalculationAsPer,
        handlingCharge: doFields.handlingCharge,
        doRate: doFields.doRate,
        blockAmount: doFields.blockAmount,
        quantity,
        orderStatus,
      },
    });
  });

  forgetMemoPrefix("home:");
  revalidatePath("/purchase-orders");
  revalidatePath("/dispatches");
  revalidatePath("/customers");
  return { id: order.id };
}

export type CreateOpenPurchaseOrderInput = {
  poNumber: string;
  importerId: string;
  vesselId: string;
  orderDate?: string | null;
  qualityClassId?: string | null;
  rate?: DecimalLike | null;
};

export async function createOpenPurchaseOrder(
  input: CreateOpenPurchaseOrderInput,
) {
  await requirePage("purchase-orders");
  await assertImporterPurchaseOrderAccess(input.importerId);

  const vessel = await prisma.vessel.findUnique({
    where: { id: input.vesselId },
  });
  if (!vessel) throw new Error("Vessel not found");

  const rate =
    input.rate === undefined || input.rate === null
      ? null
      : toDecimal(input.rate);
  const tcsCalculationBasis = await loadImporterTcsBasis(
    input.importerId,
    input.orderDate?.trim() || null,
  );
  const finalRate = computePurchaseFinalRate(rate, tcsCalculationBasis);

  const qualityClassId =
    input.qualityClassId || vessel.qualityClassId || null;

  const order = await prisma.purchaseOrder.create({
    data: {
      poNumber: normalizePurchaseOrderNumber(input.poNumber),
      orderType: OrderType.OPEN,
      importerId: input.importerId,
      vesselId: input.vesselId,
      orderDate: input.orderDate ? new Date(input.orderDate) : null,
      qualityClassId,
      rate,
      finalRate,
      tcsCalculationBasis,
      quantity: null,
      orderStatus: PurchaseOrderStatus.RUNNING,
      dispatchedOrder: toDecimal(0),
    },
  });

  forgetMemoPrefix("home:");
  revalidatePath("/purchase-orders");
  revalidatePath("/dispatches");
  return { id: order.id };
}

export async function updatePurchaseOrderFields(
  id: string,
  data: Parameters<typeof updatePurchaseOrderFieldsInner>[1],
) {
  await requirePage("purchase-orders");
  try {
    return await updatePurchaseOrderFieldsInner(id, data);
  } catch (error) {
    const denied = customerAccessFailure(error);
    if (denied) return denied;
    throw error;
  }
}

async function updatePurchaseOrderFieldsInner(
  id: string,
  data: {
    poNumber?: string;
    orderDate?: string | null;
    importerId?: string;
    vesselId?: string;
    quantity?: DecimalLike;
    rate?: DecimalLike | null;
    qualityClassId?: string | null;
    closingQuantity?: DecimalLike | null;
    doCalculationAsPer?: DoCalculationAsPerValue | null;
    handlingCharge?: DecimalLike | null;
    blockAmount?: DecimalLike | null;
  },
) {
  await requireEditPower("purchase-orders");

  const existing = await prisma.purchaseOrder.findUnique({
    where: { id },
    include: { importer: { select: { saleExecutive: true } } },
  });
  if (!existing) throw new Error("Purchase order not found");
  await assertPurchaseOrderImporterAccess(existing.importer.saleExecutive);

  let importerId = existing.importerId;
  if (data.importerId !== undefined && data.importerId !== existing.importerId) {
    if (!data.importerId) throw new Error("Vendor is required");
    await assertImporterPurchaseOrderAccess(data.importerId);
    importerId = data.importerId;
  }

  let vesselId = existing.vesselId;
  if (data.vesselId !== undefined && data.vesselId !== existing.vesselId) {
    if (!data.vesselId) throw new Error("Vessel is required");
    const vessel = await prisma.vessel.findUnique({
      where: { id: data.vesselId },
      select: { id: true },
    });
    if (!vessel) throw new Error("Vessel not found");
    vesselId = data.vesselId;
  }

  let poNumber = existing.poNumber;
  if (data.poNumber !== undefined) {
    poNumber = normalizePurchaseOrderNumber(data.poNumber);
    if (poNumber !== existing.poNumber) {
      const taken = await prisma.purchaseOrder.findUnique({ where: { poNumber } });
      if (taken) {
        throw new Error(`Purchase order number ${poNumber} is already taken`);
      }
    }
  }

  const quantity =
    data.quantity !== undefined ? toDecimal(data.quantity) : existing.quantity;

  let closingQuantity = existing.closingQuantity;
  if (data.closingQuantity !== undefined) {
    if (data.closingQuantity === null || data.closingQuantity === "") {
      closingQuantity = null;
    } else {
      closingQuantity = toDecimal(data.closingQuantity);
      if (!closingQuantity.isFinite() || closingQuantity.lt(0)) {
        throw new Error("Closing quantity must be a valid amount ≥ 0");
      }
      if (quantity != null) {
        const maxClosing = quantity.minus(existing.dispatchedOrder);
        if (maxClosing.gte(0) && closingQuantity.gt(maxClosing)) {
          throw new Error(
            `Closing quantity cannot exceed remaining (${maxClosing})`,
          );
        }
      }
    }
  }

  let rate = existing.rate;
  if (data.rate !== undefined) {
    rate = data.rate === null ? null : toDecimal(data.rate);
  }
  const importerChanged = importerId !== existing.importerId;
  const asOfDate =
    data.orderDate !== undefined
      ? data.orderDate
      : isoDateOnly(existing.orderDate);
  const tcsCalculationBasis = await loadImporterTcsBasis(importerId, asOfDate);
  const basisChanged = tcsCalculationBasis !== existing.tcsCalculationBasis;
  const finalRate =
    data.rate !== undefined || importerChanged || basisChanged
      ? computePurchaseFinalRate(rate, tcsCalculationBasis)
      : existing.finalRate;

  const doFields =
    data.doCalculationAsPer !== undefined && data.doCalculationAsPer !== null
      ? resolveDoFields({
          rate,
          doCalculationAsPer: data.doCalculationAsPer,
          handlingCharge:
            data.handlingCharge !== undefined
              ? data.handlingCharge
              : existing.handlingCharge,
          blockAmount:
            data.blockAmount !== undefined
              ? data.blockAmount
              : existing.blockAmount,
          tcsCalculationBasis,
        })
      : (data.rate !== undefined || basisChanged || importerChanged) &&
          existing.doCalculationAsPer
        ? resolveDoFields({
            rate,
            doCalculationAsPer: existing.doCalculationAsPer,
            handlingCharge:
              data.handlingCharge !== undefined
                ? data.handlingCharge
                : existing.handlingCharge,
            blockAmount:
              data.blockAmount !== undefined
                ? data.blockAmount
                : existing.blockAmount,
            tcsCalculationBasis,
          })
        : null;

  const orderStatus = computePurchaseOrderStatus({
    quantity,
    dispatchedOrder: existing.dispatchedOrder,
    closingQuantity,
  });

  const order = await prisma.$transaction(async (tx) => {
    const oldAmount = await sumPurchaseDispatchCost(tx, {
      purchasePoNumber: existing.poNumber,
      importerId: existing.importerId,
      rate: existing.rate,
    });
    const newAmount = await sumPurchaseDispatchCost(tx, {
      purchasePoNumber: existing.poNumber,
      importerId,
      rate,
    });
    const updated = await tx.purchaseOrder.update({
      where: { id },
      data: {
        poNumber,
        importer: { connect: { id: importerId } },
        vessel: { connect: { id: vesselId } },
        quantity,
        rate,
        tcsCalculationBasis,
        ...(data.rate !== undefined || importerChanged || basisChanged
          ? { finalRate }
          : {}),
        ...(doFields
          ? {
              doCalculationAsPer: doFields.doCalculationAsPer,
              handlingCharge: doFields.handlingCharge,
              doRate: doFields.doRate,
              blockAmount: doFields.blockAmount,
            }
          : {}),
        ...(data.qualityClassId !== undefined
          ? data.qualityClassId
            ? { qualityClass: { connect: { id: data.qualityClassId } } }
            : { qualityClass: { disconnect: true } }
          : {}),
        ...(data.closingQuantity !== undefined ? { closingQuantity } : {}),
        ...(data.orderDate !== undefined
          ? { orderDate: data.orderDate ? new Date(data.orderDate) : null }
          : {}),
        orderStatus,
      },
    });

    if (importerId !== existing.importerId) {
      await tx.dispatch.updateMany({
        where: { purchasePoNumber: poNumber },
        data: { importerId },
      });
      await adjustCustomerDue(tx, existing.importerId, oldAmount);
      await adjustCustomerDue(tx, importerId, newAmount.neg());
    } else {
      await adjustCustomerDue(tx, existing.importerId, oldAmount.minus(newAmount));
    }
    if (vesselId !== existing.vesselId) {
      await tx.dispatch.updateMany({
        where: { purchasePoNumber: poNumber },
        data: { vesselId },
      });
      await tx.payment.updateMany({
        where: { doPurchaseOrderId: id },
        data: { doVesselId: vesselId },
      });
    }
    return updated;
  });

  forgetMemoPrefix("home:");
  revalidatePath("/purchase-orders");
  revalidatePath(`/purchase-orders/${id}`);
  revalidatePath("/customers");
  revalidatePath("/dispatches");
  revalidatePath("/reports/do-in-hand");
  return { id: order.id };
}

export type CompleteOpenPurchaseOrderInput = {
  quantity: DecimalLike;
  rate?: DecimalLike | null;
  qualityClassId?: string | null;
};

export async function completeOpenPurchaseOrder(
  orderId: string,
  details: CompleteOpenPurchaseOrderInput,
): Promise<void> {
  await requireEditPower("purchase-orders");

  const quantity = toDecimal(details.quantity);
  if (quantity.lt(0)) {
    throw new Error("Quantity must be non-negative");
  }

  await prisma.$transaction(async (tx) => {
    const order = await tx.purchaseOrder.findUnique({
      where: { id: orderId },
      include: { importer: { select: { saleExecutive: true } } },
    });
    if (!order) throw new Error("Purchase order not found");
    await assertPurchaseOrderImporterAccess(order.importer.saleExecutive);
    if (order.orderType !== OrderType.OPEN) {
      throw new Error("Only OPEN purchase orders can be completed this way");
    }

    const rate =
      details.rate === undefined || details.rate === null
        ? null
        : toDecimal(details.rate);
    const tcsCalculationBasis =
      details.rate === undefined
        ? order.tcsCalculationBasis
        : await loadImporterTcsBasis(
            order.importerId,
            isoDateOnly(order.orderDate),
          );
    const nextFinalRate =
      details.rate === undefined
        ? order.finalRate
        : computePurchaseFinalRate(rate, tcsCalculationBasis);

    const nextStatus = computePurchaseOrderStatus({
      quantity,
      dispatchedOrder: order.dispatchedOrder,
      closingQuantity: order.closingQuantity,
    });

    const oldAmount = await sumPurchaseDispatchCost(tx, {
      purchasePoNumber: order.poNumber,
      importerId: order.importerId,
      rate: order.rate,
    });
    const newAmount = await sumPurchaseDispatchCost(tx, {
      purchasePoNumber: order.poNumber,
      importerId: order.importerId,
      rate: details.rate === undefined ? order.rate : rate,
    });

    await tx.purchaseOrder.update({
      where: { id: orderId },
      data: {
        quantity,
        rate,
        ...(details.rate !== undefined
          ? { finalRate: nextFinalRate, tcsCalculationBasis }
          : {}),
        qualityClassId:
          details.qualityClassId === undefined
            ? undefined
            : details.qualityClassId,
        orderStatus: nextStatus,
      },
    });

    await adjustCustomerDue(
      tx,
      order.importerId,
      oldAmount.minus(newAmount),
    );
  });

  forgetMemoPrefix("home:");
  revalidatePath("/purchase-orders");
  revalidatePath(`/purchase-orders/${orderId}`);
  revalidatePath("/customers");
}

/**
 * Write off the remaining balance as closingQuantity and mark the PO completed.
 */
export async function closePurchaseOrderQuantity(id: string) {
  await requirePage("purchase-orders");
  const existing = await prisma.purchaseOrder.findUnique({
    where: { id },
    include: { importer: { select: { saleExecutive: true } } },
  });
  if (!existing) throw new Error("Purchase order not found");
  await assertPurchaseOrderImporterAccess(existing.importer.saleExecutive);
  if (existing.quantity == null) {
    throw new Error("Set purchase order quantity before closing");
  }
  if (existing.closingQuantity != null) {
    throw new Error("Quantity already closed for this purchase order");
  }

  const bal = balanceOrder(existing);
  if (bal == null || bal.eq(0)) {
    throw new Error("No remaining balance to close");
  }

  await prisma.$transaction(async (tx) => {
    await tx.purchaseOrder.update({
      where: { id },
      data: {
        closingQuantity: bal,
        orderStatus: PurchaseOrderStatus.COMPLETED,
      },
    });
  });

  forgetMemoPrefix("home:");
  revalidatePath("/purchase-orders");
  revalidatePath(`/purchase-orders/${id}`);
  revalidatePath("/customers");
  revalidatePath("/");
  return { id, closingQuantity: bal.toString() };
}

export async function deletePurchaseOrder(id: string): Promise<void> {
  await requirePage("purchase-orders");
  await prisma.$transaction(async (tx) => {
    const existing = await tx.purchaseOrder.findUnique({
      where: { id },
      select: {
        id: true,
        importer: { select: { saleExecutive: true } },
        dispatches: { select: { id: true }, take: 1 },
      },
    });
    if (!existing) throw new Error("Purchase order not found");
    await assertPurchaseOrderImporterAccess(existing.importer.saleExecutive);
    if (existing.dispatches.length > 0) {
      throw new Error(
        "Cannot delete a purchase order with dispatches. Delete dispatches first.",
      );
    }

    await tx.purchaseOrder.delete({ where: { id } });
  });

  forgetMemoPrefix("home:");
  revalidatePath("/purchase-orders");
  revalidatePath(`/purchase-orders/${id}`);
  revalidatePath("/customers");
}
