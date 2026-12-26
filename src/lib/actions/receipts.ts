"use server";

import { DispatchTerms, ReceiptStatus, type Prisma } from "@/generated/prisma";
import { prisma } from "@/lib/prisma";
import {
  diffInQuantity,
  lineProfit,
  toDecimal,
} from "@/lib/domain/computations";
import { purchasePricingOnDate } from "@/lib/domain/purchaseTcsAtDate";
import { ensureDispatchNumbers } from "@/lib/actions/dispatch";
import { getCurrentAccess, requireSignedIn, requirePage } from "@/lib/auth/access";
import {
  canEditPurchaseChecklist,
  canEditReconciliationChecklist,
  canEditSaleChecklist,
} from "@/lib/auth/checklistEditAccess";
import {
  DISPATCH_STAFF_EDIT_EXTRA_CALENDAR_DAYS,
  sameDayEntryPermissions,
} from "@/lib/auth/sameDayEntryModify";

const qualityClassInclude = {
  origin: { select: { id: true, name: true } },
  qualityOption: { select: { id: true, name: true } },
} as const;

export type DispatchFilters = {
  receiptStatus?: ReceiptStatus | "";
  purchaseUpdateStatus?: "INVOICE" | "TALLY" | "";
  saleUpdateStatus?: "PENDING" | "RECEIVED" | "";
  receivedQtyStatus?: "INVOICE" | "WEIGHT" | "";
  reconciliationStatus?: "PENDING" | "RECONCILED" | "";
  dispatchNumber?: string;
  poNumber?: string;
  purchasePoNumber?: string;
  vesselId?: string;
  vendorId?: string;
  customerId?: string;
  transporterId?: string;
  dispatchTerms?: DispatchTerms | "";
  dispatchDate?: string;
  dispatchDateStart?: string;
  dispatchDateEnd?: string;
  /** Filter by coal origin: domestic / imported (quality class). */
  coalOrigin?: "domestic" | "imported" | "";
  portId?: string;
};

function appendWhereAnd(
  where: Prisma.DispatchWhereInput,
  clause: Prisma.DispatchWhereInput,
) {
  const existing = where.AND;
  if (!existing) {
    where.AND = [clause];
  } else if (Array.isArray(existing)) {
    where.AND = [...existing, clause];
  } else {
    where.AND = [existing, clause];
  }
}

export async function listDispatches(filters: DispatchFilters = {}) {
  await requireSignedIn();
  await ensureDispatchNumbers();
  const access = await getCurrentAccess();
  if (access.kind === "none") return [];

  const where: Prisma.DispatchWhereInput = {};
  if (filters.receiptStatus) where.receiptStatus = filters.receiptStatus;
  if (filters.purchaseUpdateStatus === "INVOICE") {
    appendWhereAnd(where, {
      OR: [
        { purchaseInvoiceNumber: null },
        { purchaseInvoiceNumber: "" },
      ],
    });
  } else if (filters.purchaseUpdateStatus === "TALLY") {
    where.entryInTally = false;
  }
  if (filters.saleUpdateStatus === "RECEIVED") {
    appendWhereAnd(where, {
      saleInvoiceNumber: { not: null },
      NOT: { saleInvoiceNumber: "" },
      receivingQuantity: { not: null },
    });
  } else if (filters.saleUpdateStatus === "PENDING") {
    appendWhereAnd(where, {
      OR: [
        { saleInvoiceNumber: null },
        { saleInvoiceNumber: "" },
        { receivingQuantity: null },
      ],
    });
  }
  if (filters.receivedQtyStatus === "INVOICE") {
    appendWhereAnd(where, {
      OR: [{ saleInvoiceNumber: null }, { saleInvoiceNumber: "" }],
    });
  } else if (filters.receivedQtyStatus === "WEIGHT") {
    appendWhereAnd(where, {
      receivingQuantity: null,
      NOT: { dispatchTerms: DispatchTerms.EX_PORT },
    });
  }
  if (filters.dispatchNumber) {
    where.dispatchNumber = {
      contains: filters.dispatchNumber,
      mode: "insensitive",
    };
  }
  if (filters.poNumber) {
    where.poNumber = { contains: filters.poNumber, mode: "insensitive" };
  }
  if (filters.purchasePoNumber) {
    where.purchasePoNumber = {
      contains: filters.purchasePoNumber,
      mode: "insensitive",
    };
  }
  if (filters.vesselId) where.vesselId = filters.vesselId;
  if (filters.vendorId) where.importerId = filters.vendorId;
  if (filters.customerId) {
    where.order = { customerId: filters.customerId };
  }
  if (filters.transporterId) where.transporterId = filters.transporterId;
  if (filters.portId) {
    appendWhereAnd(where, {
      OR: [
        { vessel: { portId: filters.portId } },
        { order: { portId: filters.portId } },
      ],
    });
  }
  if (filters.dispatchTerms) {
    where.dispatchTerms = filters.dispatchTerms;
  }
  if (filters.reconciliationStatus === "RECONCILED") {
    where.reconciled = true;
  } else if (filters.reconciliationStatus === "PENDING") {
    where.reconciled = false;
  }
  if (filters.dispatchDateStart || filters.dispatchDateEnd) {
    where.dispatchDate = {};
    if (filters.dispatchDateStart) {
      where.dispatchDate.gte = new Date(
        `${filters.dispatchDateStart}T00:00:00.000Z`,
      );
    }
    if (filters.dispatchDateEnd) {
      where.dispatchDate.lte = new Date(
        `${filters.dispatchDateEnd}T23:59:59.999Z`,
      );
    }
  } else if (filters.dispatchDate) {
    where.dispatchDate = {
      gte: new Date(`${filters.dispatchDate}T00:00:00.000Z`),
      lte: new Date(`${filters.dispatchDate}T23:59:59.999Z`),
    };
  }

  const rows = await prisma.dispatch.findMany({
    where,
    select: {
      id: true,
      dispatchNumber: true,
      dispatchDate: true,
      createdAt: true,
      createdByStaffId: true,
      lorryNumber: true,
      dispatchedQuantity: true,
      receivingQuantity: true,
      dispatchTerms: true,
      freight: true,
      transporterId: true,
      purchasePoNumber: true,
      poNumber: true,
      purchaseInvoiceNumber: true,
      saleInvoiceNumber: true,
      softCopyStatus: true,
      entryInTally: true,
      reconciled: true,
      purchaseChecklistCompletedAt: true,
      saleChecklistCompletedAt: true,
      reconciliationCompletedAt: true,
      vessel: {
        select: {
          vesselName: true,
          qualityClass: { include: qualityClassInclude },
          port: { select: { name: true, state: true } },
        },
      },
      transporter: { select: { name: true } },
      order: {
        select: {
          id: true,
          rate: true,
          finalRate: true,
          port: { select: { name: true } },
          customer: {
            select: {
              id: true,
              name: true,
              category: true,
              creditDays: true,
            },
          },
          qualityClass: { include: qualityClassInclude },
        },
      },
      purchaseOrder: {
        select: {
          id: true,
          rate: true,
          tcsCalculationBasis: true,
          importer: {
            select: {
              id: true,
              name: true,
              tcsCalculationBasis: true,
            },
          },
          qualityClass: { include: qualityClassInclude },
        },
      },
    },
    orderBy: [{ dispatchDate: "desc" }, { createdAt: "desc" }],
    relationLoadStrategy: "join",
  });

  const importerIds = [
    ...new Set(
      rows
        .map((row) => row.purchaseOrder?.importer?.id)
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  const historyRows =
    importerIds.length === 0
      ? []
      : await prisma.customerTcsBasisHistory.findMany({
          where: { customerId: { in: importerIds } },
          select: { customerId: true, basis: true, effectiveFrom: true },
        });
  const historyByImporter = new Map<
    string,
    Array<{ basis: string; effectiveFrom: Date }>
  >();
  for (const history of historyRows) {
    const list = historyByImporter.get(history.customerId) ?? [];
    list.push({ basis: history.basis, effectiveFrom: history.effectiveFrom });
    historyByImporter.set(history.customerId, list);
  }

  const filteredRows =
    filters.coalOrigin === "domestic" || filters.coalOrigin === "imported"
      ? rows.filter((row) => {
          const qc =
            row.purchaseOrder?.qualityClass ??
            row.vessel.qualityClass ??
            row.order?.qualityClass ??
            null;
          if (filters.coalOrigin === "domestic") return qc?.domestic === true;
          return qc?.domestic === false;
        })
      : rows;

  return filteredRows.map((row) => {
    const freightAmount =
      row.freight != null
        ? toDecimal(row.freight).mul(row.dispatchedQuantity)
        : null;

    const qualityClass =
      row.purchaseOrder?.qualityClass ??
      row.vessel.qualityClass ??
      row.order?.qualityClass ??
      null;
    const reconciliation = {
      reconciled: row.reconciled,
      reconciliationCompletedAt: row.reconciliationCompletedAt,
    };

    const purchasePricing = row.purchaseOrder
      ? purchasePricingOnDate({
          rate: row.purchaseOrder.rate,
          asOf: row.dispatchDate,
          history: historyByImporter.get(row.purchaseOrder.importer.id) ?? [],
          fallbackBasis:
            row.purchaseOrder.importer.tcsCalculationBasis ??
            row.purchaseOrder.tcsCalculationBasis,
        })
      : null;

    return {
      id: row.id,
      dispatchNumber: row.dispatchNumber,
      dispatchDate: row.dispatchDate,
      createdAt: row.createdAt,
      createdByStaffId: row.createdByStaffId,
      lorryNumber: row.lorryNumber,
      dispatchedQuantity: row.dispatchedQuantity,
      receivingQuantity: row.receivingQuantity,
      diffInQuantity: diffInQuantity(row),
      vesselName: row.vessel.vesselName,
      portName: row.vessel.port?.name ?? row.order?.port?.name ?? null,
      creditDays: row.order?.customer?.creditDays ?? null,
      gstState: row.vessel.port?.state ?? null,
      qualityClass,
      purchasePoNumber: row.purchasePoNumber,
      purchaseOrderId: row.purchaseOrder?.id ?? null,
      vendorName: row.purchaseOrder?.importer?.name ?? null,
      purchaseBasicRate: row.purchaseOrder?.rate ?? null,
      purchaseTcsBasis: purchasePricing?.basis ?? null,
      purchaseTotalRate: purchasePricing?.finalRate ?? null,
      purchaseInvoiceNumber: row.purchaseInvoiceNumber,
      salePoNumber: row.poNumber,
      orderId: row.order?.id ?? null,
      customerName: row.order?.customer?.name ?? null,
      customerCategory: row.order?.customer?.category ?? null,
      saleBasicRate: row.order?.rate ?? null,
      saleTotalRate: row.order?.finalRate ?? null,
      saleInvoiceNumber: row.saleInvoiceNumber,
      dispatchTerms: row.dispatchTerms,
      transporterId: row.transporterId,
      transporterName: row.transporter?.name ?? null,
      freight: row.freight,
      freightAmount,
      softCopyStatus: row.softCopyStatus,
      entryInTally: row.entryInTally,
      reconciled: reconciliation.reconciled,
      reconciliationCompletedAt: reconciliation.reconciliationCompletedAt,
      // Profit uses basic rates only (same as master dispatch report).
      lineProfit: lineProfit({
        saleRate: row.order?.rate ?? null,
        costRate: row.purchaseOrder?.rate ?? null,
        quantity: row.dispatchedQuantity,
        dispatchTerms: row.dispatchTerms,
        freight: row.freight,
      }),
      ...sameDayEntryPermissions(access, row, {
        extraCalendarDays: DISPATCH_STAFF_EDIT_EXTRA_CALENDAR_DAYS,
        editPassPageKeys: ["dispatches-complete"],
      }),
      canEditPurchase: canEditPurchaseChecklist(access, row),
      canEditSale: canEditSaleChecklist(access, row),
      canEditReconciliation: canEditReconciliationChecklist(access, {
        reconciled: reconciliation.reconciled,
        reconciliationCompletedAt: reconciliation.reconciliationCompletedAt,
      }),
    };
  });
}

export async function listPendingReceipts() {
  await requireSignedIn();
  return prisma.dispatch.findMany({
    where: { receiptStatus: ReceiptStatus.PENDING },
    include: {
      vessel: { select: { vesselName: true } },
      importer: { select: { name: true } },
      order: { select: { poNumber: true } },
      purchaseOrder: { select: { poNumber: true } },
    },
    orderBy: { dispatchDate: "asc" },
  });
}

export async function listReconciliation() {
  await requirePage("dispatches-reconciliation");
  const rows = await prisma.dispatch.findMany({
    where: { receiptStatus: ReceiptStatus.RECEIVED },
    include: {
      vessel: { select: { vesselName: true } },
      importer: { select: { name: true } },
      purchaseOrder: { select: { poNumber: true } },
    },
    orderBy: { receiptDate: "desc" },
  });

  return rows
    .map((row) => ({
      ...row,
      diffInQuantity: diffInQuantity(row),
    }))
    .filter(
      (row) => row.diffInQuantity != null && !row.diffInQuantity.isZero(),
    );
}
