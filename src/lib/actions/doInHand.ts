"use server";

import { PaymentDirection } from "@/generated/prisma";
import { requirePage, requireSignedIn } from "@/lib/auth/access";
import {
  displayOrderBalance,
  displayOrderQuantity,
  formatAmount,
  formatBankAmount,
  formatDateDdMmYyyy,
  formatOrderStatusForDisplay,
  formatQualityClass,
  formatSaleOrderMt,
} from "@/lib/domain/format";
import { toDecimal, withPurchaseOrderComputed } from "@/lib/domain/computations";
import { memoize } from "@/lib/memoryCache";
import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";

const PAGE_KEY = "reports-do-in-hand";
const PAGE_PATH = "/reports/do-in-hand";

export type DoInHandPurchaseOrderRow = {
  id: string;
  poNumber: string;
  date: string;
  dateIso: string;
  vendor: string;
  vessel: string;
  qualityClass: string;
  quantity: string;
  dispatched: string;
  balance: string;
  /** PO quantity × final rate. */
  totalAmount: string;
  /** Sum of Fund Paid (SENT) adjusted to this purchase order. */
  fundPaid: string;
  /** Block amount stored on the purchase order. */
  blockAmount: string;
  /** PO quantity × final rate − fund paid. */
  balanceAmountToPay: string;
  /**
   * ((Fund Paid − Block Amount) ÷ DO Rate) − Dispatched.
   */
  deliveryOrder: string;
};

/** One running purchase order, shown in the vendor-fund dropdown. */
export type DoInHandPurchaseOrderOption = {
  id: string;
  vesselId: string;
  vesselName: string;
  vendorId: string;
  vendorName: string;
  date: string;
  dateIso: string;
  /** Vessel : PO date : vendor. PO number is added only when that line would repeat. */
  label: string;
};

export type DoInHandFundRow = {
  id: string;
  date: string;
  dateIso: string;
  vendorId: string;
  vendorName: string;
  accountName: string;
  amount: string;
  direction: "RECEIVED" | "SENT";
  directionLabel: string;
  doPurchaseOrderId: string | null;
  doPurchaseOrderLabel: string | null;
  doVesselId: string | null;
  doVesselName: string | null;
  doStatus: "PENDING" | "COMPLETED";
  /** True when this fund is not yet adjusted to one purchase order. */
  needsPurchaseOrder: boolean;
  purchaseOrders: DoInHandPurchaseOrderOption[];
};

async function openBalancePurchaseOrders() {
  const rows = await prisma.purchaseOrder.findMany({
    where: { quantity: { not: null } },
    include: {
      importer: { select: { id: true, name: true } },
      vessel: { select: { id: true, vesselName: true } },
      qualityClass: {
        include: {
          origin: { select: { name: true } },
          qualityOption: { select: { name: true } },
        },
      },
    },
    orderBy: [{ orderDate: "desc" }, { createdAt: "desc" }],
  });

  // Same rule as PO list Status column: displayed balance must not be 0.
  return rows
    .map(withPurchaseOrderComputed)
    .filter((row) => formatOrderStatusForDisplay(row) === "Running");
}

function vendorVesselKey(vendorId: string, vesselId: string): string {
  return `${vendorId}::${vesselId}`;
}

/**
 * Delivery Order MT = ((fund paid − block amount) ÷ DO rate) − dispatched.
 * Returns null when DO rate is missing or not positive.
 */
function computeDeliveryOrderMt(
  fundPaid: ReturnType<typeof toDecimal>,
  blockAmount: ReturnType<typeof toDecimal> | null | undefined,
  doRate: ReturnType<typeof toDecimal> | null | undefined,
  dispatched: ReturnType<typeof toDecimal>,
): ReturnType<typeof toDecimal> | null {
  if (doRate == null || !doRate.gt(0)) return null;
  const block = blockAmount != null ? blockAmount : toDecimal(0);
  return fundPaid.minus(block).div(doRate).minus(dispatched);
}

type OpenPurchaseOrder = Awaited<
  ReturnType<typeof openBalancePurchaseOrders>
>[number];

type FundAllocationPayment = {
  customerId: string | null;
  doVesselId: string | null;
  doPurchaseOrderId: string | null;
};

function purchaseOrderChoices(openOrders: OpenPurchaseOrder[]) {
  return { byId: new Set(openOrders.map((row) => row.id)) };
}

/**
 * Every purchase order for these vendors, including completed ones, grouped
 * by vendor + vessel. Used so an old vessel assignment is kept only when that
 * pair has a single order in total.
 */
async function purchaseOrderIdsByVendorVessel(
  vendorIds: string[],
): Promise<Map<string, string[]>> {
  const map = new Map<string, string[]>();
  if (vendorIds.length === 0) return map;
  const rows = await prisma.purchaseOrder.findMany({
    where: { importerId: { in: vendorIds } },
    select: { id: true, importerId: true, vesselId: true },
  });
  for (const row of rows) {
    const key = vendorVesselKey(row.importerId, row.vesselId);
    const list = map.get(key) ?? [];
    list.push(row.id);
    map.set(key, list);
  }
  return map;
}

/**
 * Open purchase order this fund belongs to.
 * An explicit purchase order wins. A vessel-only assignment is used only when
 * that vendor has exactly one purchase order ever on that vessel, and it is
 * still open. Several orders on one vessel are left for the user to choose,
 * so older money is not moved onto a newer date.
 */
function resolveOpenPurchaseOrderId(
  payment: FundAllocationPayment,
  choices: ReturnType<typeof purchaseOrderChoices>,
  historyByVendorVessel: Map<string, string[]>,
): string | null {
  if (payment.doPurchaseOrderId) {
    return choices.byId.has(payment.doPurchaseOrderId)
      ? payment.doPurchaseOrderId
      : null;
  }
  if (!payment.customerId || !payment.doVesselId) return null;
  const history =
    historyByVendorVessel.get(
      vendorVesselKey(payment.customerId, payment.doVesselId),
    ) ?? [];
  if (history.length !== 1) return null;
  return choices.byId.has(history[0]) ? history[0] : null;
}

/**
 * Fund Paid total per purchase order (SENT payments only).
 */
async function fundPaidByPurchaseOrder(
  openOrders: OpenPurchaseOrder[],
): Promise<Map<string, ReturnType<typeof toDecimal>>> {
  const totals = new Map<string, ReturnType<typeof toDecimal>>();
  if (openOrders.length === 0) return totals;

  const choices = purchaseOrderChoices(openOrders);
  const vendorIds = [...new Set(openOrders.map((row) => row.importerId))];
  const historyByVendorVessel = await purchaseOrderIdsByVendorVessel(vendorIds);
  const openIds = [...choices.byId];

  const payments = await prisma.payment.findMany({
    where: {
      transporterId: null,
      investmentCompanyId: null,
      direction: PaymentDirection.SENT,
      OR: [
        { doPurchaseOrderId: { in: openIds } },
        { customerId: { in: vendorIds }, doVesselId: { not: null } },
      ],
    },
    select: {
      customerId: true,
      doVesselId: true,
      doPurchaseOrderId: true,
      amount: true,
    },
  });

  for (const payment of payments) {
    const purchaseOrderId = resolveOpenPurchaseOrderId(
      payment,
      choices,
      historyByVendorVessel,
    );
    if (!purchaseOrderId) continue;
    const prev = totals.get(purchaseOrderId) ?? toDecimal(0);
    totals.set(purchaseOrderId, prev.plus(toDecimal(payment.amount)));
  }

  return totals;
}

export async function listDoInHandRunningPurchaseOrders(): Promise<
  DoInHandPurchaseOrderRow[]
> {
  await requirePage(PAGE_KEY);

  const rows = await openBalancePurchaseOrders();
  const fundPaidMap = await fundPaidByPurchaseOrder(rows);

  return rows.map((row) => {
    const fundPaid = fundPaidMap.get(row.id) ?? toDecimal(0);
    const finalRate = row.finalRate != null ? toDecimal(row.finalRate) : null;
    const doRate = row.doRate != null ? toDecimal(row.doRate) : null;
    const blockAmount =
      row.blockAmount != null ? toDecimal(row.blockAmount) : null;

    let deliveryOrderDisplay = "—";
    let totalAmountDisplay = "—";
    let balanceAmountToPayDisplay = "—";
    const orderQtyRaw = displayOrderQuantity(row);
    const orderQty = toDecimal(
      orderQtyRaw == null || orderQtyRaw === ""
        ? 0
        : orderQtyRaw.toString(),
    );
    if (finalRate != null && finalRate.gt(0)) {
      // Total amount = PO quantity × final rate
      const totalAmount = orderQty.times(finalRate);
      totalAmountDisplay = formatAmount(totalAmount);
      // Balance amount to pay = PO quantity × final rate − fund paid
      balanceAmountToPayDisplay = formatAmount(totalAmount.minus(fundPaid));
    }

    const dispatched = toDecimal(row.dispatchedOrder);
    const deliveryOrder = computeDeliveryOrderMt(
      fundPaid,
      blockAmount,
      doRate,
      dispatched,
    );
    if (deliveryOrder != null) {
      deliveryOrderDisplay = formatSaleOrderMt(deliveryOrder);
    }

    const orderDateIso = row.orderDate?.toISOString() ?? null;
    const orderDateLabel = formatDateDdMmYyyy(orderDateIso);
    return {
      id: row.id,
      poNumber: row.poNumber,
      date: orderDateLabel,
      dateIso: orderDateIso?.slice(0, 10) ?? "",
      vendor: row.importer.name,
      vessel:
        orderDateLabel === "—"
          ? row.vessel.vesselName
          : `${row.vessel.vesselName} : ${orderDateLabel}`,
      qualityClass: formatQualityClass(row.qualityClass),
      quantity: formatSaleOrderMt(displayOrderQuantity(row)),
      dispatched: formatSaleOrderMt(row.dispatchedOrder),
      balance: formatSaleOrderMt(displayOrderBalance(row)),
      totalAmount: totalAmountDisplay,
      fundPaid: formatAmount(fundPaid),
      blockAmount:
        row.blockAmount != null ? formatAmount(row.blockAmount) : "—",
      balanceAmountToPay: balanceAmountToPayDisplay,
      deliveryOrder: deliveryOrderDisplay,
    };
  });
}

export type HomeDoInHandRow = {
  id: string;
  vendorName: string;
  vesselName: string;
  origin: string;
  quality: string;
  doInHand: string;
};

/** True when the quantity would render as 0.00 MT. */
function displaysAsZeroMt(value: string): boolean {
  const n = Number(value);
  if (!Number.isFinite(n)) return false;
  return Math.abs(n) < 0.005;
}

/**
 * Home DO in Hand lists: domestic / imported, one row per running PO.
 * Hides uncomputable rows and rows that display as 0.00 MT.
 */
export async function getHomeDoInHandLists(): Promise<{
  domestic: HomeDoInHandRow[];
  imported: HomeDoInHandRow[];
}> {
  await requireSignedIn();
  return memoize("home:do-in-hand", 20_000, async () => {
    const rows = await openBalancePurchaseOrders();
    const fundPaidMap = await fundPaidByPurchaseOrder(rows);

    const mapped = rows
      .filter((row) => row.qualityClass != null)
      .map((row) => {
        const fundPaid = fundPaidMap.get(row.id) ?? toDecimal(0);
        const doRate = row.doRate != null ? toDecimal(row.doRate) : null;
        const blockAmount =
          row.blockAmount != null ? toDecimal(row.blockAmount) : null;
        const qc = row.qualityClass!;

        const dispatched = toDecimal(row.dispatchedOrder);
        const deliveryOrder = computeDeliveryOrderMt(
          fundPaid,
          blockAmount,
          doRate,
          dispatched,
        );

        return {
          id: row.id,
          vendorName: row.importer.name,
          vesselName: row.vessel.vesselName,
          domestic: qc.domestic === true,
          origin: qc.origin.name,
          quality: qc.qualityOption.name,
          doInHand: deliveryOrder?.toString() ?? null,
        };
      })
      // Running POs only (from openBalancePurchaseOrders). Hide 0 MT rows.
      .filter((row) => row.doInHand != null && !displaysAsZeroMt(row.doInHand));

    function toList(domestic: boolean): HomeDoInHandRow[] {
      return mapped
        .filter((row) => row.domestic === domestic)
        .map(({ id, vendorName, vesselName, origin, quality, doInHand }) => ({
          id,
          vendorName,
          vesselName,
          origin,
          quality,
          doInHand: doInHand!,
        }));
    }

    return {
      domestic: toList(true),
      imported: toList(false),
    };
  });
}

function purchaseOrderOptionLabel(
  vesselName: string,
  date: string,
  vendorName: string,
): string {
  return `${vesselName} : ${date} : ${vendorName}`;
}

export async function listDoInHandFunds(): Promise<DoInHandFundRow[]> {
  await requirePage(PAGE_KEY);

  const openOrders = await openBalancePurchaseOrders();
  if (openOrders.length === 0) return [];

  const vendorIds = [...new Set(openOrders.map((row) => row.importerId))];
  const choices = purchaseOrderChoices(openOrders);
  const historyByVendorVessel = await purchaseOrderIdsByVendorVessel(vendorIds);

  const purchaseOrders: DoInHandPurchaseOrderOption[] = openOrders.map(
    (row) => {
      const orderDateIso = row.orderDate?.toISOString() ?? null;
      const date = formatDateDdMmYyyy(orderDateIso);
      return {
        id: row.id,
        vesselId: row.vesselId,
        vesselName: row.vessel.vesselName,
        vendorId: row.importerId,
        vendorName: row.importer.name,
        date,
        dateIso: orderDateIso?.slice(0, 10) ?? "",
        label: purchaseOrderOptionLabel(
          row.vessel.vesselName,
          date,
          row.importer.name,
        ),
      };
    },
  );
  purchaseOrders.sort((a, b) => {
    const vendor = a.vendorName.localeCompare(b.vendorName, undefined, {
      sensitivity: "base",
    });
    if (vendor !== 0) return vendor;
    const vessel = a.vesselName.localeCompare(b.vesselName, undefined, {
      sensitivity: "base",
    });
    if (vessel !== 0) return vessel;
    return b.dateIso.localeCompare(a.dateIso);
  });
  const labelCounts = new Map<string, number>();
  for (const option of purchaseOrders) {
    labelCounts.set(option.label, (labelCounts.get(option.label) ?? 0) + 1);
  }
  const poNumberById = new Map(openOrders.map((row) => [row.id, row.poNumber]));
  for (const option of purchaseOrders) {
    if ((labelCounts.get(option.label) ?? 0) > 1) {
      const poNumber = poNumberById.get(option.id);
      if (poNumber) option.label = `${option.label} : ${poNumber}`;
    }
  }
  const optionById = new Map(purchaseOrders.map((option) => [option.id, option]));

  // Fund paid / fund received for vendors who still have a PO with balance ≠ 0.
  const vendorIdSet = new Set(vendorIds);
  const payments = await prisma.payment.findMany({
    where: {
      customerId: { in: vendorIds },
      transporterId: null,
      investmentCompanyId: null,
    },
    include: {
      customer: { select: { id: true, name: true } },
      bankAccount: { select: { accountName: true, bankName: true } },
      doVessel: { select: { id: true, vesselName: true } },
      doPurchaseOrder: {
        select: {
          id: true,
          poNumber: true,
          orderDate: true,
          importer: { select: { id: true, name: true } },
          vessel: { select: { id: true, vesselName: true } },
        },
      },
    },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
  });

  const links: { id: string; purchaseOrderId: string }[] = [];

  const mapped: DoInHandFundRow[] = payments
    .filter(
      (row) =>
        !!row.customerId &&
        !!row.customer &&
        vendorIdSet.has(row.customerId),
    )
    .map((row) => {
      const vendorId = row.customerId!;
      const accountName = row.bankAccount
        ? row.bankAccount.bankName
          ? `${row.bankAccount.accountName} (${row.bankAccount.bankName})`
          : row.bankAccount.accountName
        : "—";

      let purchaseOrderId = resolveOpenPurchaseOrderId(
        row,
        choices,
        historyByVendorVessel,
      );
      const resolvedOption = purchaseOrderId
        ? optionById.get(purchaseOrderId)
        : undefined;
      if (resolvedOption && resolvedOption.vendorId !== vendorId) {
        purchaseOrderId = null;
      }
      if (!row.doPurchaseOrderId && purchaseOrderId) {
        links.push({ id: row.id, purchaseOrderId });
      }

      let options = purchaseOrders.filter(
        (option) => option.vendorId === vendorId,
      );
      let purchaseOrderLabel =
        (purchaseOrderId && optionById.get(purchaseOrderId)?.label) || null;

      const stored = row.doPurchaseOrder;
      if (
        stored &&
        stored.importer.id === vendorId &&
        !optionById.has(stored.id)
      ) {
        const storedDate = formatDateDdMmYyyy(
          stored.orderDate?.toISOString() ?? null,
        );
        const storedOption: DoInHandPurchaseOrderOption = {
          id: stored.id,
          vesselId: stored.vessel.id,
          vesselName: stored.vessel.vesselName,
          vendorId: stored.importer.id,
          vendorName: stored.importer.name,
          date: storedDate,
          dateIso: stored.orderDate?.toISOString().slice(0, 10) ?? "",
          label: purchaseOrderOptionLabel(
            stored.vessel.vesselName,
            storedDate,
            stored.importer.name,
          ),
        };
        options = [...options, storedOption];
        purchaseOrderId = stored.id;
        purchaseOrderLabel = storedOption.label;
      }

      const needsPurchaseOrder = !purchaseOrderId;

      return {
        id: row.id,
        date: formatDateDdMmYyyy(row.date.toISOString()),
        dateIso: row.date.toISOString().slice(0, 10),
        vendorId,
        vendorName: row.customer!.name,
        accountName,
        amount: formatBankAmount(row.amount),
        direction: row.direction,
        directionLabel:
          row.direction === "RECEIVED" ? "Fund received" : "Fund paid",
        doPurchaseOrderId: purchaseOrderId,
        doPurchaseOrderLabel: purchaseOrderLabel,
        doVesselId: row.doVesselId,
        doVesselName: row.doVessel?.vesselName ?? null,
        doStatus: row.doStatus,
        needsPurchaseOrder,
        purchaseOrders: options,
      };
    });

  if (links.length > 0) {
    await prisma.$transaction(
      links.map((link) =>
        prisma.payment.update({
          where: { id: link.id },
          data: { doPurchaseOrderId: link.purchaseOrderId },
        }),
      ),
    );
  }

  mapped.sort((a, b) => {
    if (a.needsPurchaseOrder !== b.needsPurchaseOrder) {
      return a.needsPurchaseOrder ? -1 : 1;
    }
    return b.dateIso.localeCompare(a.dateIso);
  });

  return mapped;
}

export async function updateDoInHandPurchaseOrder(input: {
  paymentId: string;
  purchaseOrderId: string | null;
}): Promise<DoInHandFundRow> {
  await requirePage(PAGE_KEY);

  const paymentId = input.paymentId.trim();
  if (!paymentId) throw new Error("Payment not found");

  const payment = await prisma.payment.findUnique({
    where: { id: paymentId },
    select: { id: true, customerId: true },
  });
  if (!payment?.customerId) throw new Error("Payment not found");

  const purchaseOrderId = input.purchaseOrderId?.trim() || null;
  if (purchaseOrderId) {
    const openOrders = await openBalancePurchaseOrders();
    const purchaseOrder = openOrders.find((row) => row.id === purchaseOrderId);
    if (!purchaseOrder) {
      throw new Error("Choose a purchase order that still has a balance");
    }
    if (purchaseOrder.importerId !== payment.customerId) {
      throw new Error("Choose a purchase order for this vendor");
    }
    await prisma.payment.update({
      where: { id: paymentId },
      data: {
        doPurchaseOrderId: purchaseOrder.id,
        doVesselId: purchaseOrder.vesselId,
      },
    });
  } else {
    // Null purchase order = Non-Vessel Adjustment.
    await prisma.payment.update({
      where: { id: paymentId },
      data: { doPurchaseOrderId: null, doVesselId: null },
    });
  }

  revalidatePath(PAGE_PATH);
  const rows = await listDoInHandFunds();
  const updated = rows.find((row) => row.id === paymentId);
  if (!updated) throw new Error("Payment not found on DO in Hand list");
  return updated;
}

export async function updateDoInHandStatus(input: {
  paymentId: string;
  status: "PENDING" | "COMPLETED";
}): Promise<DoInHandFundRow> {
  await requirePage(PAGE_KEY);

  const paymentId = input.paymentId.trim();
  if (!paymentId) throw new Error("Payment not found");
  if (input.status !== "PENDING" && input.status !== "COMPLETED") {
    throw new Error("Invalid DO status");
  }

  const payment = await prisma.payment.findUnique({
    where: { id: paymentId },
    select: { id: true },
  });
  if (!payment) throw new Error("Payment not found");
  // COMPLETED with no vessel is allowed for Non-Vessel Adjustment.

  await prisma.payment.update({
    where: { id: paymentId },
    data: { doStatus: input.status },
  });

  revalidatePath(PAGE_PATH);
  const rows = await listDoInHandFunds();
  const updated = rows.find((row) => row.id === paymentId);
  if (!updated) throw new Error("Payment not found on DO in Hand list");
  return updated;
}
