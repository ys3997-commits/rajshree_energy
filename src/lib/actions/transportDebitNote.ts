"use server";

import { DispatchTerms } from "@/generated/prisma";
import {
  effectiveReceivingQuantity,
  transportDebitAmounts,
  transporterInvoiceDiffQty,
} from "@/lib/domain/computations";
import { prisma } from "@/lib/prisma";
import { requirePage } from "@/lib/auth/access";
import { isoDateOnly } from "@/lib/domain/collectionFollowUps";

export type TransportDebitNoteRow = {
  id: string;
  dispatchNumber: string | null;
  dispatchDate: string;
  saleInvoiceNumber: string | null;
  lorryNumber: string | null;
  loadingWeight: string;
  receivingWeight: string;
  shortageQty: string | null;
  transporterInvoiceQty: string;
  diffQty: string;
  customerName: string | null;
  coalBasicPrice: string | null;
  portName: string | null;
  transporterName: string | null;
  freightPerTon: string | null;
  debitFreightAmount: string | null;
  debitCoalAmount: string | null;
  debitTotalAmount: string | null;
};

/** FOR dispatches whose transporter invoice qty differs from the lower weight. */
export async function listTransportDebitNoteRows(): Promise<
  TransportDebitNoteRow[]
> {
  await requirePage("reports-transport-debit-note");

  const rows = await prisma.dispatch.findMany({
    where: { dispatchTerms: DispatchTerms.FOR },
    select: {
      id: true,
      dispatchNumber: true,
      dispatchDate: true,
      saleInvoiceNumber: true,
      lorryNumber: true,
      dispatchedQuantity: true,
      receivingQuantity: true,
      dispatchTerms: true,
      freight: true,
      transporterInvoiceQty: true,
      transporter: { select: { name: true } },
      vessel: { select: { port: { select: { name: true } } } },
      order: {
        select: {
          rate: true,
          customer: { select: { name: true } },
          port: { select: { name: true } },
        },
      },
    },
    orderBy: [{ dispatchDate: "desc" }, { createdAt: "desc" }],
  });

  const result: TransportDebitNoteRow[] = [];
  for (const row of rows) {
    const receivingWeight = effectiveReceivingQuantity(row);
    const diff = transporterInvoiceDiffQty(
      row.transporterInvoiceQty,
      row.dispatchedQuantity,
      receivingWeight,
    );
    if (diff == null || diff.isZero() || receivingWeight == null) continue;
    if (row.transporterInvoiceQty == null) continue;

    const freightPerTon = row.freight;
    const basicPrice = row.order?.rate ?? null;
    const shortage =
      row.receivingQuantity == null
        ? null
        : row.dispatchedQuantity.minus(row.receivingQuantity);
    const amounts = transportDebitAmounts({
      diffQty: diff,
      shortageQty: shortage,
      freightPerTon,
      basicPrice,
    });

    result.push({
      id: row.id,
      dispatchNumber: row.dispatchNumber,
      dispatchDate:
        isoDateOnly(row.dispatchDate) ??
        row.dispatchDate.toISOString().slice(0, 10),
      saleInvoiceNumber: row.saleInvoiceNumber,
      lorryNumber: row.lorryNumber,
      loadingWeight: row.dispatchedQuantity.toString(),
      receivingWeight: receivingWeight.toString(),
      shortageQty: shortage?.toString() ?? null,
      transporterInvoiceQty: row.transporterInvoiceQty.toString(),
      diffQty: diff.toString(),
      customerName: row.order?.customer?.name ?? null,
      coalBasicPrice: basicPrice?.toString() ?? null,
      portName: row.order?.port?.name ?? row.vessel?.port?.name ?? null,
      transporterName: row.transporter?.name ?? null,
      freightPerTon: freightPerTon?.toString() ?? null,
      debitFreightAmount: amounts.debitFreightAmount?.toFixed(2) ?? null,
      debitCoalAmount: amounts.debitCoalAmount?.toFixed(2) ?? null,
      debitTotalAmount: amounts.debitTotalAmount?.toFixed(2) ?? null,
    });
  }
  return result;
}
