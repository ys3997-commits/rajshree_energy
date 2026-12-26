"use server";

import { DispatchTerms, OrderStatus, OrderType, type Prisma } from "@/generated/prisma";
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
  mergeOrderCustomerFilter,
  rowMatchesExecScope,
  SALE_ORDERS_PAGE_KEY,
  type ExecScopeFilter,
} from "@/lib/auth/report-exec-access";
import { prisma } from "@/lib/prisma";
import {
  balanceOrder,
  computeOrderStatus,
  computeSaleFinalRate,
  toDecimal,
  withOrderComputed,
  type DecimalLike,
} from "@/lib/domain/computations";
import {
  adjustCustomerDue,
  dispatchedAmount,
} from "@/lib/domain/customerDue";
import { formatOrderStatusForDisplay } from "@/lib/domain/format";
import { normalizeSaleOrderNumber } from "@/lib/domain/orderNumbers";

export type OrderFilters = {
  status?: string;
  orderType?: OrderType | "";
  customerId?: string;
  portId?: string;
  orderById?: string;
  saleExecutive?: string;
  qualityClassId?: string;
};

/** Accept only current enum values; map legacy sale statuses to Running. */
function normalizeOrderStatusFilter(
  status: string | null | undefined,
): OrderStatus | undefined {
  if (!status) return undefined;
  if (status === OrderStatus.RUNNING || status === OrderStatus.COMPLETED) {
    return status;
  }
  if (
    status === "PENDING" ||
    status === "OPEN" ||
    status === "PARTIALLY_DISPATCHED"
  ) {
    return OrderStatus.RUNNING;
  }
  return undefined;
}

async function saleOrderExecScopeForList(): Promise<ExecScopeFilter> {
  const access = await getCurrentAccess();
  if (hasFullPower(access)) return "all";
  if (access.kind === "none") return [];
  return getStaffReportExecScope(access, SALE_ORDERS_PAGE_KEY);
}

async function assertSaleOrderCustomerAccess(
  saleExecutive: string | null | undefined,
) {
  const access = await getCurrentAccess();
  if (hasFullPower(access)) return;
  if (access.kind === "none") throw new AccessDeniedError();
  const scope = getStaffReportExecScope(access, SALE_ORDERS_PAGE_KEY);
  if (scope === "all") return;
  if (!rowMatchesExecScope(saleExecutive, scope)) {
    throw new AccessDeniedError(UNAUTHORISED_CUSTOMER_MESSAGE);
  }
}

export async function assertAuthorisedSaleCustomer(customerId: string) {
  await requireSignedIn();
  const customer = await prisma.customer.findUnique({
    where: { id: customerId },
    select: { saleExecutive: true },
  });
  if (!customer) throw new Error("Customer not found");
  await assertSaleOrderCustomerAccess(customer.saleExecutive);
}

async function applySaleOrderExecScope(where: Prisma.OrderWhereInput) {
  const scope = await saleOrderExecScopeForList();
  mergeOrderCustomerFilter(where, execScopeToCustomerWhere(scope));
}

/**
 * Completed rows whose displayed balance is not 0 (typically over-supplied).
 * Stored status is Completed, but the Status column shows Running.
 */
async function runningDisplayCompletedOrderIds(): Promise<string[]> {
  return memoize("home:running-display-completed-orders", 15_000, async () => {
    const rows = await prisma.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM "Order"
      WHERE quantity IS NOT NULL
        AND "orderStatus"::text = 'COMPLETED'
        AND (quantity - "dispatchedOrder" - COALESCE("closingQuantity", 0)) <> 0
    `;
    return rows.map((row) => row.id);
  });
}

/**
 * Match Status column display:
 * - open orders with no quantity show Completed even when stored Running
 * - over-supplied orders show Running even when stored Completed (balance < 0)
 */
function orderStatusWhere(
  status: OrderStatus,
  extraRunningIds: string[] = [],
): Prisma.OrderWhereInput {
  const openWithNoQuantity: Prisma.OrderWhereInput = {
    AND: [{ orderType: OrderType.OPEN }, { quantity: null }],
  };

  if (status === OrderStatus.RUNNING) {
    const running: Prisma.OrderWhereInput = {
      AND: [
        { orderStatus: OrderStatus.RUNNING },
        { NOT: openWithNoQuantity },
      ],
    };
    if (extraRunningIds.length === 0) return running;
    return { OR: [running, { id: { in: extraRunningIds } }] };
  }

  return {
    OR: [{ orderStatus: OrderStatus.COMPLETED }, openWithNoQuantity],
  };
}

export async function listOrders(filters: OrderFilters = {}) {
  await requireSignedIn();
  const where: Prisma.OrderWhereInput = {};
  const status = normalizeOrderStatusFilter(filters.status);
  const extraRunningIds =
    status === OrderStatus.RUNNING
      ? await runningDisplayCompletedOrderIds()
      : [];
  if (status) Object.assign(where, orderStatusWhere(status, extraRunningIds));
  if (filters.orderType) where.orderType = filters.orderType;
  if (filters.customerId) where.customerId = filters.customerId;
  if (filters.portId) where.portId = filters.portId;
  if (filters.orderById) where.orderById = filters.orderById;
  if (filters.qualityClassId) where.qualityClassId = filters.qualityClassId;
  if (filters.saleExecutive) {
    where.customer = { saleExecutive: filters.saleExecutive };
  }

  await applySaleOrderExecScope(where);

  const rows = await prisma.order.findMany({
    where,
    include: {
      customer: {
        select: {
          id: true,
          name: true,
          city: true,
          state: true,
          category: true,
          purchaserName: true,
          purchaserContact: true,
        },
      },
      orderBy: { select: { id: true, name: true } },
      port: { select: { id: true, name: true } },
      qualityClass: {
        select: {
          domestic: true,
          origin: { select: { id: true, name: true } },
          qualityOption: { select: { id: true, name: true } },
        },
      },
      dispatches: {
        take: 1,
        orderBy: { dispatchDate: "desc" },
        select: {
          dispatchDate: true,
          purchaseOrder: {
            select: {
              qualityClass: {
                select: {
                  domestic: true,
                  origin: { select: { id: true, name: true } },
                  qualityOption: { select: { id: true, name: true } },
                },
              },
              vessel: {
                select: {
                  qualityClass: {
                    select: {
                      domestic: true,
                      origin: { select: { id: true, name: true } },
                      qualityOption: { select: { id: true, name: true } },
                    },
                  },
                },
              },
            },
          },
        },
      },
      _count: { select: { dispatches: true } },
    },
    orderBy: { createdAt: "desc" },
    relationLoadStrategy: "join",
  });

  const computed = rows.map((row) => {
    const base = withOrderComputed(row);
    if (base.qualityClass) return base;
    const purchase = row.dispatches[0]?.purchaseOrder;
    const qualityClass =
      purchase?.qualityClass ?? purchase?.vessel?.qualityClass ?? null;
    return { ...base, qualityClass };
  });
  if (!status) return computed;

  // Keep filter aligned with Status column (balance-based display).
  const want = status === OrderStatus.COMPLETED ? "Completed" : "Running";
  return computed.filter(
    (row) => formatOrderStatusForDisplay(row) === want,
  );
}

export async function getOrder(id: string) {
  await requireSignedIn();
  const order = await prisma.order.findUnique({
    where: { id },
    include: {
      customer: true,
      orderBy: true,
      port: { select: { id: true, name: true } },
      qualityClass: {
        include: {
          origin: { select: { id: true, name: true } },
          qualityOption: { select: { id: true, name: true } },
        },
      },
      dispatches: {
        include: {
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
          purchaseOrder: {
            select: {
              id: true,
              poNumber: true,
              rate: true,
              tcsCalculationBasis: true,
              importer: {
                select: {
                  name: true,
                  tcsCalculationBasis: true,
                  tcsBasisHistory: {
                    select: { basis: true, effectiveFrom: true },
                  },
                },
              },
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
    const scope = getStaffReportExecScope(access, SALE_ORDERS_PAGE_KEY);
    if (
      scope !== "all" &&
      !rowMatchesExecScope(order.customer.saleExecutive, scope)
    ) {
      return null;
    }
  }
  return withOrderComputed(order);
}

export async function listOrdersWithBalance() {
  await requireSignedIn();
  const where: Prisma.OrderWhereInput = { orderType: OrderType.REGULAR };
  const access = await getCurrentAccess();
  if (access.kind === "staff" && access.pageKeys.includes(SALE_ORDERS_PAGE_KEY)) {
    const scope = getStaffReportExecScope(access, SALE_ORDERS_PAGE_KEY);
    mergeOrderCustomerFilter(where, execScopeToCustomerWhere(scope));
  }

  const scopeKey =
    access.kind === "staff"
      ? `${access.id}:${JSON.stringify(getStaffReportExecScope(access, SALE_ORDERS_PAGE_KEY))}`
      : access.kind;
  return memoize(`home:orders-with-balance:${scopeKey}`, 20_000, async () => {
    const rows = await prisma.order.findMany({
      where: { ...where, quantity: { not: null } },
      include: { customer: { select: { name: true, category: true } } },
      orderBy: { poNumber: "asc" },
    });
    return rows
      .map(withOrderComputed)
      .filter((o) => o.balanceOrder != null && !o.balanceOrder.eq(0));
  });
}

export type CreateRegularOrderInput = {
  poNumber: string;
  customerId: string;
  orderDate?: string | null;
  portId?: string | null;
  qualityClassId?: string | null;
  rate?: DecimalLike | null;
  quantity: DecimalLike;
  numberOfLorries?: number | null;
  deliveryTerms?: DispatchTerms;
  orderById?: string | null;
};

async function resolveCustomerForSaleOrder(customerId: string) {
  const customer = await prisma.customer.findUnique({
    where: { id: customerId },
    select: { category: true, creditDays: true, saleExecutive: true },
  });
  if (!customer) throw new Error("Customer not found");
  await assertSaleOrderCustomerAccess(customer.saleExecutive);
  return customer;
}

export async function createRegularOrder(input: CreateRegularOrderInput) {
  await requirePage("orders");
  try {
    return await createRegularOrderInner(input);
  } catch (error) {
    const denied = customerAccessFailure(error);
    if (denied) return denied;
    throw error;
  }
}

async function createRegularOrderInner(input: CreateRegularOrderInput) {
  const quantity = toDecimal(input.quantity);
  const rate =
    input.rate === undefined || input.rate === null
      ? null
      : toDecimal(input.rate);
  const numberOfLorries =
    input.numberOfLorries === undefined || input.numberOfLorries === null
      ? null
      : Number(input.numberOfLorries);
  if (
    numberOfLorries != null &&
    (!Number.isInteger(numberOfLorries) || numberOfLorries < 0)
  ) {
    throw new Error("Number of lorries must be a whole number ≥ 0");
  }
  const customer = await resolveCustomerForSaleOrder(input.customerId);
  const finalRate = computeSaleFinalRate(rate, customer.category);

  const orderStatus = computeOrderStatus({
    orderType: OrderType.REGULAR,
    quantity,
    dispatchedOrder: toDecimal(0),
  });

  const order = await prisma.$transaction(async (tx) => {
    return tx.order.create({
      data: {
        poNumber: normalizeSaleOrderNumber(input.poNumber),
        orderType: OrderType.REGULAR,
        customerId: input.customerId,
        orderDate: input.orderDate ? new Date(input.orderDate) : null,
        portId: input.portId || null,
        creditDays: customer.creditDays,
        qualityClassId: input.qualityClassId || null,
        rate,
        finalRate,
        quantity,
        numberOfLorries,
        deliveryTerms: input.deliveryTerms ?? DispatchTerms.EX_PORT,
        orderById: input.orderById || null,
        orderStatus,
      },
    });
  });

  forgetMemoPrefix("home:");
  revalidatePath("/orders");
  revalidatePath("/customers");
  return { id: order.id };
}

export async function updateOrderFields(
  id: string,
  data: Parameters<typeof updateOrderFieldsInner>[1],
) {
  await requirePage("orders");
  try {
    return await updateOrderFieldsInner(id, data);
  } catch (error) {
    const denied = customerAccessFailure(error);
    if (denied) return denied;
    throw error;
  }
}

async function updateOrderFieldsInner(
  id: string,
  data: {
    poNumber?: string;
    customerId?: string;
    orderDate?: string | null;
    quantity?: DecimalLike;
    rate?: DecimalLike | null;
    creditDays?: number | null;
    qualityClassId?: string | null;
    portId?: string | null;
    deliveryTerms?: DispatchTerms | null;
    numberOfLorries?: number | null;
    closingQuantity?: DecimalLike | null;
  },
) {
  await requireEditPower("orders");

  const existing = await prisma.order.findUnique({
    where: { id },
    include: { customer: { select: { category: true, saleExecutive: true } } },
  });
  if (!existing) throw new Error("Order not found");
  await assertSaleOrderCustomerAccess(existing.customer.saleExecutive);

  let customerId = existing.customerId;
  let category = existing.customer.category;
  if (data.customerId !== undefined && data.customerId !== existing.customerId) {
    if (!data.customerId) throw new Error("Customer is required");
    const nextCustomer = await prisma.customer.findUnique({
      where: { id: data.customerId },
      select: { category: true, saleExecutive: true },
    });
    if (!nextCustomer) throw new Error("Customer not found");
    await assertSaleOrderCustomerAccess(nextCustomer.saleExecutive);
    customerId = data.customerId;
    category = nextCustomer.category;
  }
  const customerChanged = customerId !== existing.customerId;

  let poNumber = existing.poNumber;
  if (data.poNumber !== undefined) {
    poNumber = normalizeSaleOrderNumber(data.poNumber);
    if (poNumber !== existing.poNumber) {
      const taken = await prisma.order.findUnique({ where: { poNumber } });
      if (taken) {
        throw new Error(`Sale order number ${poNumber} is already taken`);
      }
    }
  }

  const quantity =
    data.quantity !== undefined ? toDecimal(data.quantity) : existing.quantity;

  let numberOfLorries = existing.numberOfLorries;
  if (data.numberOfLorries !== undefined) {
    if (data.numberOfLorries === null) {
      numberOfLorries = null;
    } else {
      numberOfLorries = Number(data.numberOfLorries);
      if (!Number.isInteger(numberOfLorries) || numberOfLorries < 0) {
        throw new Error("Number of lorries must be a whole number ≥ 0");
      }
    }
  }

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
  const finalRate =
    data.rate !== undefined || customerChanged
      ? computeSaleFinalRate(rate, category)
      : existing.finalRate;

  const orderStatus = computeOrderStatus({
    orderType: existing.orderType,
    quantity,
    dispatchedOrder: existing.dispatchedOrder,
    closingQuantity,
  });

  const oldAmount = dispatchedAmount(
    existing.finalRate,
    existing.dispatchedOrder,
  );
  const newAmount = dispatchedAmount(finalRate, existing.dispatchedOrder);

  const order = await prisma.$transaction(async (tx) => {
    const updated = await tx.order.update({
      where: { id },
      data: {
        poNumber,
        customerId,
        quantity,
        rate,
        ...(data.rate !== undefined || customerChanged ? { finalRate } : {}),
        creditDays: data.creditDays === undefined ? undefined : data.creditDays,
        qualityClassId:
          data.qualityClassId === undefined ? undefined : data.qualityClassId,
        portId: data.portId === undefined ? undefined : data.portId || null,
        deliveryTerms:
          data.deliveryTerms === undefined ? undefined : data.deliveryTerms,
        numberOfLorries:
          data.numberOfLorries === undefined ? undefined : numberOfLorries,
        closingQuantity:
          data.closingQuantity === undefined ? undefined : closingQuantity,
        orderDate:
          data.orderDate === undefined
            ? undefined
            : data.orderDate
              ? new Date(data.orderDate)
              : null,
        orderStatus,
      },
    });

    if (customerChanged) {
      await adjustCustomerDue(tx, existing.customerId, oldAmount.neg());
      await adjustCustomerDue(tx, customerId, newAmount);
    } else {
      await adjustCustomerDue(
        tx,
        existing.customerId,
        newAmount.minus(oldAmount),
      );
    }
    return updated;
  });

  forgetMemoPrefix("home:");
  revalidatePath("/orders");
  revalidatePath(`/orders/${id}`);
  revalidatePath("/customers");
  return { id: order.id };
}

/**
 * Write off the remaining balance as closingQuantity and mark the order completed.
 * Balance becomes 0.
 */
export async function closeOrderQuantity(id: string) {
  await requirePage("orders");
  const existing = await prisma.order.findUnique({
    where: { id },
    include: { customer: { select: { saleExecutive: true } } },
  });
  if (!existing) throw new Error("Order not found");
  await assertSaleOrderCustomerAccess(existing.customer.saleExecutive);
  if (existing.quantity == null) {
    throw new Error("Set order quantity before closing");
  }
  if (existing.closingQuantity != null) {
    throw new Error("Quantity already closed for this order");
  }

  const bal = balanceOrder(existing);
  if (bal == null || bal.eq(0)) {
    throw new Error("No remaining balance to close");
  }

  await prisma.$transaction(async (tx) => {
    await tx.order.update({
      where: { id },
      data: {
        closingQuantity: bal,
        orderStatus: OrderStatus.COMPLETED,
      },
    });
  });

  forgetMemoPrefix("home:");
  revalidatePath("/orders");
  revalidatePath(`/orders/${id}`);
  revalidatePath("/customers");
  revalidatePath("/");
  return { id, closingQuantity: bal.toString() };
}

export async function deleteOrder(id: string): Promise<void> {
  await requirePage("orders");
  await prisma.$transaction(async (tx) => {
    const existing = await tx.order.findUnique({
      where: { id },
      select: {
        id: true,
        customer: { select: { saleExecutive: true } },
        dispatches: { select: { id: true }, take: 1 },
      },
    });
    if (!existing) throw new Error("Order not found");
    await assertSaleOrderCustomerAccess(existing.customer.saleExecutive);
    if (existing.dispatches.length > 0) {
      throw new Error("Cannot delete an order with dispatches. Delete dispatches first.");
    }

    await tx.order.delete({ where: { id } });
  });

  forgetMemoPrefix("home:");
  revalidatePath("/orders");
  revalidatePath(`/orders/${id}`);
  revalidatePath("/customers");
}
