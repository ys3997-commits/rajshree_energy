"use server";

import { DispatchTerms } from "@/generated/prisma";
import { revalidatePath } from "next/cache";
import {
  diffInQuantity,
  effectiveReceivingQuantity,
  toDecimal,
  transporterInvoiceDiffQty,
} from "@/lib/domain/computations";
import {
  isTransportChecklistComplete,
  nextChecklistCompletedAt,
} from "@/lib/domain/dispatchChecklist";
import { prisma } from "@/lib/prisma";
import { requireSignedIn } from "@/lib/auth/access";
import { staffHasPageKey } from "@/lib/auth/pages";
import { hasFullPower } from "@/lib/auth/fullPower";
import { AccessDeniedError } from "@/lib/auth/errors";
import {
  assertCanEditTransportChecklist,
  canEditTransportChecklist,
} from "@/lib/auth/checklistEditAccess";
import { isoDateOnly } from "@/lib/domain/collectionFollowUps";
import {
  resolveGstMethodAsOf,
  transportFreightFigures,
  type GstMethodCode,
} from "@/lib/domain/transportGst";

export type TransportEngineRow = {
  id: string;
  dispatchNumber: string | null;
  dispatchDate: string;
  saleInvoiceNumber: string | null;
  lorryNumber: string | null;
  loadingWeight: string;
  receivingWeight: string | null;
  diffInWeight: string | null;
  transporterInvoiceQty: string | null;
  /** Transporter Invoice Qty minus the lower of Loaded Qty and Unloaded Qty. */
  invoiceDiffQty: string | null;
  customerName: string | null;
  customerCity: string | null;
  portName: string | null;
  transporterName: string | null;
  gstMethod: GstMethodCode | null;
  dispatchTerms: DispatchTerms;
  freightPerTon: string | null;
  freightAmount: string | null;
  /**
   * Unloaded weight × freight (before GST); falls back to loaded weight × freight
   * when unloaded is missing. Two decimals.
   */
  freightBaseAmount: string | null;
  /** FCM only: 18% GST, two decimals. Null under RCM or when not computable. */
  transportGst: string | null;
  /** True when GST Method is RCM and freight is computable (show "-"). */
  transportGstIsDash: boolean;
  /** Freight base + Transport GST, two decimals. */
  reportFreightAmount: string | null;
  biltyHardCopy: boolean;
  transportInvoiceNo: string | null;
  invoiceHardCopy: boolean;
  softCopyStatus: boolean;
  transportEntryInTally: boolean;
  canEdit: boolean;
};

export type TransportChecklistInput = {
  biltyHardCopy: boolean;
  transportInvoiceNo: string | null;
  transporterInvoiceQty: string | null;
  invoiceHardCopy: boolean;
  softCopyStatus: boolean;
  transportEntryInTally: boolean;
};

export type TransportChecklistUpdate = TransportChecklistInput & {
  invoiceDiffQty: string | null;
};

function parseTransporterInvoiceQty(value: string | null | undefined) {
  if (value == null || value.trim() === "") return null;
  let qty;
  try {
    qty = toDecimal(value.trim());
  } catch {
    throw new Error("Transporter Invoice Qty must be a number");
  }
  if (!qty.isFinite() || qty.lt(0)) {
    throw new Error("Transporter Invoice Qty must be non-negative");
  }
  return qty;
}

/** Dispatch-wise rows for the transport checklist / freight report. */
export async function listTransportEngineRows(): Promise<TransportEngineRow[]> {
  const access = await requireSignedIn();
  const canReadTransport =
    hasFullPower(access) ||
    access.pageKeys === "all" ||
    staffHasPageKey(access.pageKeys, "update-transport") ||
    staffHasPageKey(access.pageKeys, "reports-transport-engine");
  if (!canReadTransport) throw new AccessDeniedError();

  const rows = await prisma.dispatch.findMany({
    select: {
      id: true,
      dispatchNumber: true,
      dispatchDate: true,
      createdAt: true,
      createdByStaffId: true,
      saleInvoiceNumber: true,
      lorryNumber: true,
      dispatchedQuantity: true,
      receivingQuantity: true,
      dispatchTerms: true,
      freight: true,
      biltyHardCopy: true,
      transportInvoiceNo: true,
      transporterInvoiceQty: true,
      invoiceHardCopy: true,
      softCopyStatus: true,
      transportEntryInTally: true,
      transportChecklistCompletedAt: true,
      transporter: {
        select: {
          name: true,
          gstMethod: true,
          gstMethodHistory: {
            orderBy: { effectiveFrom: "desc" },
            select: { gstMethod: true, effectiveFrom: true },
          },
        },
      },
      vessel: {
        select: {
          port: { select: { name: true } },
        },
      },
      order: {
        select: {
          customer: { select: { name: true, city: true } },
          port: { select: { name: true } },
        },
      },
    },
    orderBy: [{ dispatchDate: "desc" }, { createdAt: "desc" }],
  });

  return rows.map((row) => {
    const isFor = row.dispatchTerms === DispatchTerms.FOR;
    const freightPerTon = isFor && row.freight != null ? row.freight : null;
    const receivingWeight = effectiveReceivingQuantity(row);
    // Freight amount: unloaded × freight; if unloaded missing, loaded × freight.
    const freightBillWeight = receivingWeight ?? row.dispatchedQuantity;
    const freightAmount =
      freightPerTon != null
        ? toDecimal(freightPerTon).mul(toDecimal(freightBillWeight))
        : null;
    const diff = diffInQuantity(row);
    const invoiceDiff = transporterInvoiceDiffQty(
      row.transporterInvoiceQty,
      row.dispatchedQuantity,
      receivingWeight,
    );
    const dispatchDay =
      isoDateOnly(row.dispatchDate) ??
      row.dispatchDate.toISOString().slice(0, 10);
    const gstMethod = row.transporter
      ? resolveGstMethodAsOf(
          row.transporter.gstMethodHistory.map((period) => ({
            gstMethod: period.gstMethod,
            effectiveFrom: isoDateOnly(period.effectiveFrom) ?? "",
          })),
          dispatchDay,
          row.transporter.gstMethod,
        )
      : null;
    const gstFigures = transportFreightFigures({
      gstMethod,
      receivingWeight: freightBillWeight,
      freightPerTon,
    });

    return {
      id: row.id,
      dispatchNumber: row.dispatchNumber,
      dispatchDate: dispatchDay,
      saleInvoiceNumber: row.saleInvoiceNumber,
      lorryNumber: row.lorryNumber,
      loadingWeight: row.dispatchedQuantity.toString(),
      receivingWeight: receivingWeight?.toString() ?? null,
      diffInWeight: diff?.toString() ?? null,
      transporterInvoiceQty: row.transporterInvoiceQty?.toString() ?? null,
      invoiceDiffQty: invoiceDiff?.toString() ?? null,
      customerName: row.order?.customer?.name ?? null,
      customerCity: row.order?.customer?.city ?? null,
      portName: row.order?.port?.name ?? row.vessel?.port?.name ?? null,
      transporterName: row.transporter?.name ?? null,
      gstMethod,
      dispatchTerms: row.dispatchTerms,
      freightPerTon: freightPerTon?.toString() ?? null,
      freightAmount: freightAmount?.toString() ?? null,
      freightBaseAmount: gstFigures.baseAmount?.toFixed(2) ?? null,
      transportGst: gstFigures.transportGst?.toFixed(2) ?? null,
      transportGstIsDash: gstFigures.rcmDash,
      reportFreightAmount: gstFigures.freightAmount?.toFixed(2) ?? null,
      biltyHardCopy: row.biltyHardCopy,
      transportInvoiceNo: row.transportInvoiceNo,
      invoiceHardCopy: row.invoiceHardCopy,
      softCopyStatus: row.softCopyStatus,
      transportEntryInTally: row.transportEntryInTally,
      canEdit: canEditTransportChecklist(access, row),
    };
  });
}

/** Update transport checklist fields on a dispatch. */
export async function updateTransportChecklist(
  dispatchId: string,
  input: TransportChecklistInput,
): Promise<TransportChecklistUpdate> {
  if (!dispatchId) throw new Error("Dispatch is required");

  const access = await requireSignedIn();
  const existing = await prisma.dispatch.findUnique({
    where: { id: dispatchId },
    select: {
      id: true,
      dispatchedQuantity: true,
      receivingQuantity: true,
      dispatchTerms: true,
      biltyHardCopy: true,
      transportInvoiceNo: true,
      transporterInvoiceQty: true,
      invoiceHardCopy: true,
      softCopyStatus: true,
      transportEntryInTally: true,
      transportChecklistCompletedAt: true,
    },
  });
  if (!existing) throw new Error("Dispatch not found");
  assertCanEditTransportChecklist(access, existing);

  const transportInvoiceNo =
    input.transportInvoiceNo == null || input.transportInvoiceNo.trim() === ""
      ? null
      : input.transportInvoiceNo.trim().toUpperCase();
  const transporterInvoiceQty = parseTransporterInvoiceQty(
    input.transporterInvoiceQty,
  );

  const nextTransportComplete = isTransportChecklistComplete({
    biltyHardCopy: Boolean(input.biltyHardCopy),
    transportInvoiceNo,
    invoiceHardCopy: Boolean(input.invoiceHardCopy),
    transportEntryInTally: Boolean(input.transportEntryInTally),
  });

  const row = await prisma.dispatch.update({
    where: { id: dispatchId },
    data: {
      biltyHardCopy: Boolean(input.biltyHardCopy),
      transportInvoiceNo,
      transporterInvoiceQty,
      invoiceHardCopy: Boolean(input.invoiceHardCopy),
      softCopyStatus: Boolean(input.softCopyStatus),
      transportEntryInTally: Boolean(input.transportEntryInTally),
      transportChecklistCompletedAt: nextChecklistCompletedAt(
        isTransportChecklistComplete(existing),
        nextTransportComplete,
        existing.transportChecklistCompletedAt,
      ),
    },
    select: {
      biltyHardCopy: true,
      transportInvoiceNo: true,
      transporterInvoiceQty: true,
      invoiceHardCopy: true,
      softCopyStatus: true,
      transportEntryInTally: true,
    },
  });

  revalidatePath("/reports/transport");
  revalidatePath("/update/transport");
  revalidatePath("/dispatches");
  revalidatePath("/update/purchase");
  revalidatePath("/update/sale");
  revalidatePath("/");

  return {
    biltyHardCopy: row.biltyHardCopy,
    transportInvoiceNo: row.transportInvoiceNo,
    transporterInvoiceQty: row.transporterInvoiceQty?.toString() ?? null,
    invoiceDiffQty:
      transporterInvoiceDiffQty(
        row.transporterInvoiceQty,
        existing.dispatchedQuantity,
        effectiveReceivingQuantity(existing),
      )?.toString() ?? null,
    invoiceHardCopy: row.invoiceHardCopy,
    softCopyStatus: row.softCopyStatus,
    transportEntryInTally: row.transportEntryInTally,
  };
}
