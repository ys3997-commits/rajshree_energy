"use server";

import { DispatchTerms } from "@/generated/prisma";
import { isoDateOnly } from "@/lib/domain/collectionFollowUps";
import {
  effectiveReceivingQuantity,
  freightBillQuantity,
  toDecimal,
} from "@/lib/domain/computations";
import {
  resolveGstMethodAsOf,
  transportFreightFigures,
} from "@/lib/domain/transportGst";
import {
  freightBilledAmount,
  transportLedgerHeaderBalances,
} from "@/lib/domain/transporterDue";
import { prisma } from "@/lib/prisma";
import { Decimal } from "@prisma/client/runtime/library";
import { requirePage } from "@/lib/auth/access";

export type TransportLedgerTransporterOption = {
  id: string;
  name: string;
};

export type TransportLedgerRow = {
  id: string;
  sortDate: string;
  sortKey: string;
  /** Dispatch date (freight side). */
  date: string | null;
  lorryNumber: string | null;
  /** Dispatched quantity. */
  loadedWeight: string | null;
  /** Receiving quantity. Null when not entered yet. */
  unloadedWeight: string | null;
  unloadedWeightMissing: boolean;
  freightPerMt: string | null;
  freightAmount: string | null;
  /** FCM: 18% of receiving weight × freight PMT. RCM: null with dash. */
  transportGst: string | null;
  transportGstIsDash: boolean;
  /** Freight base + GST (GST is 0 under RCM). */
  totalFreightAmount: string | null;
  /** 1% of freight amount. */
  tdsOnFreight: string | null;
  /** Freight amount + GST on freight − TDS on freight. */
  freightAmountAfterTds: string | null;
  customerName: string | null;
  portName: string | null;
  customerCity: string | null;
  /** Payment / discount date. */
  fundDate: string | null;
  fundType:
    | "Fund paid"
    | "Fund received"
    | "Discount paid"
    | "Discount received"
    | null;
  fundAmount: string | null;
};

export type TransportLedgerRange = {
  dateFrom?: string;
  dateTo?: string;
};

export type TransportLedgerResult = {
  transporter: TransportLedgerTransporterOption;
  /** Balance at the start of the selected range (original opening if no start date). */
  openingDue: string;
  /** Due for the selected range (or full ledger if no dates). Payable is negative. */
  due: string;
  /** Current due after subtracting TDS on freight. Payable is negative. */
  dueAfterTds: string;
  /** GST on freight for trips in the selected range. */
  gstOnFreight: string;
  /** TDS on freight for trips in the selected range. */
  tdsOnFreight: string;
  /** Freight + GST on freight − TDS on freight, for trips in the selected range. */
  netFreight: string;
  rows: TransportLedgerRow[];
};

function isoDate(value: Date): string {
  return value.toISOString().slice(0, 10);
}

function isoDay(value: string | null | undefined): string | null {
  if (!value) return null;
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(value.trim());
  return match ? match[1] : null;
}

function rowDate(row: TransportLedgerRow): string | null {
  return row.date ?? row.fundDate;
}

function amountOrZero(value: string | null | undefined): Decimal {
  if (value == null || value === "") return new Decimal(0);
  const n = toDecimal(value);
  return n.isFinite() ? n : new Decimal(0);
}

function sumFreight(rows: TransportLedgerRow[]): Decimal {
  return rows
    .filter((r) => r.date != null)
    .reduce((sum, r) => sum.plus(amountOrZero(r.freightAmount)), toDecimal(0));
}

function sumGst(rows: TransportLedgerRow[]): Decimal {
  return rows
    .filter((r) => r.date != null)
    .reduce((sum, r) => sum.plus(amountOrZero(r.transportGst)), toDecimal(0));
}

function sumTds(rows: TransportLedgerRow[]): Decimal {
  return rows
    .filter((r) => r.date != null)
    .reduce((sum, r) => sum.plus(amountOrZero(r.tdsOnFreight)), toDecimal(0));
}

function sumPaid(rows: TransportLedgerRow[]): Decimal {
  return rows
    .filter(
      (r) => r.fundType === "Fund paid" || r.fundType === "Discount paid",
    )
    .reduce((sum, r) => sum.plus(amountOrZero(r.fundAmount)), toDecimal(0));
}

function sumReceived(rows: TransportLedgerRow[]): Decimal {
  return rows
    .filter(
      (r) =>
        r.fundType === "Fund received" || r.fundType === "Discount received",
    )
    .reduce((sum, r) => sum.plus(amountOrZero(r.fundAmount)), toDecimal(0));
}

/** Transporters for the ledger dropdown (name ascending). */
export async function listTransportLedgerTransporters(): Promise<
  TransportLedgerTransporterOption[]
> {
  await requirePage("reports-transport-ledger");
  const rows = await prisma.transporter.findMany({
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });
  return rows.map((row) => ({ id: row.id, name: row.name }));
}

/** Chronological transport ledger: FOR freight trips + payments + discounts. */
export async function getTransportLedger(
  transporterId: string,
  range: TransportLedgerRange = {},
): Promise<TransportLedgerResult | null> {
  await requirePage("reports-transport-ledger");
  if (!transporterId) return null;

  const transporter = await prisma.transporter.findUnique({
    where: { id: transporterId },
    select: {
      id: true,
      name: true,
      openingDue: true,
      gstMethod: true,
      gstMethodHistory: {
        orderBy: { effectiveFrom: "desc" },
        select: { gstMethod: true, effectiveFrom: true },
      },
    },
  });
  if (!transporter) return null;

  const gstMethodPeriods = transporter.gstMethodHistory.map((period) => ({
    gstMethod: period.gstMethod,
    effectiveFrom: isoDateOnly(period.effectiveFrom) ?? "",
  }));

  const [dispatches, payments, discounts] = await Promise.all([
    prisma.dispatch.findMany({
      where: {
        transporterId,
        dispatchTerms: DispatchTerms.FOR,
        freight: { not: null },
      },
      select: {
        id: true,
        dispatchDate: true,
        lorryNumber: true,
        dispatchedQuantity: true,
        receivingQuantity: true,
        dispatchTerms: true,
        freight: true,
        createdAt: true,
        order: {
          select: {
            customer: { select: { name: true, city: true } },
            port: { select: { name: true } },
          },
        },
        vessel: { select: { port: { select: { name: true } } } },
      },
      orderBy: [{ dispatchDate: "asc" }, { createdAt: "asc" }],
    }),
    prisma.payment.findMany({
      where: { transporterId },
      select: {
        id: true,
        date: true,
        direction: true,
        amount: true,
        createdAt: true,
      },
      orderBy: [{ date: "asc" }, { createdAt: "asc" }],
    }),
    prisma.discount.findMany({
      where: { transporterId },
      select: {
        id: true,
        date: true,
        status: true,
        amount: true,
        createdAt: true,
      },
      orderBy: [{ date: "asc" }, { createdAt: "asc" }],
    }),
  ]);

  const rows: TransportLedgerRow[] = [];

  for (const d of dispatches) {
    const freightWeight = freightBillQuantity(
      d.dispatchedQuantity,
      d.receivingQuantity,
    );
    const freightAmount = freightBilledAmount(
      d.freight,
      freightWeight,
    ).toDecimalPlaces(2);
    const tdsOnFreight = freightAmount.mul("0.01").toDecimalPlaces(2);
    const date = isoDate(d.dispatchDate);
    const gstMethod = resolveGstMethodAsOf(
      gstMethodPeriods,
      date,
      transporter.gstMethod,
    );
    // Billable weight: unloaded when present, otherwise loaded (same as Transport Engine).
    const freightBillWeight =
      effectiveReceivingQuantity(d) ?? d.dispatchedQuantity;
    const gstFigures = transportFreightFigures({
      gstMethod,
      receivingWeight: freightBillWeight,
      freightPerTon: d.freight,
    });
    const totalFreightAmount = gstFigures.freightAmount;
    const gstOnFreight = gstFigures.transportGst ?? new Decimal(0);
    const freightAmountAfterTds = freightAmount
      .plus(gstOnFreight)
      .minus(tdsOnFreight)
      .toDecimalPlaces(2);
    rows.push({
      id: `dispatch-${d.id}`,
      sortDate: date,
      sortKey: `${date}T${d.createdAt.toISOString()}|d|${d.id}`,
      date,
      lorryNumber: d.lorryNumber,
      loadedWeight: d.dispatchedQuantity.toString(),
      unloadedWeight: d.receivingQuantity?.toString() ?? null,
      unloadedWeightMissing: d.receivingQuantity == null,
      freightPerMt: d.freight?.toString() ?? null,
      freightAmount: freightAmount.toString(),
      transportGst: gstFigures.transportGst?.toFixed(2) ?? null,
      transportGstIsDash: gstFigures.rcmDash,
      totalFreightAmount: totalFreightAmount?.toFixed(2) ?? null,
      tdsOnFreight: tdsOnFreight.toString(),
      freightAmountAfterTds: freightAmountAfterTds.toString(),
      customerName: d.order?.customer?.name ?? null,
      portName: d.order?.port?.name ?? d.vessel?.port?.name ?? null,
      customerCity: d.order?.customer?.city ?? null,
      fundDate: null,
      fundType: null,
      fundAmount: null,
    });
  }

  for (const p of payments) {
    const date = isoDate(p.date);
    rows.push({
      id: `payment-${p.id}`,
      sortDate: date,
      sortKey: `${date}T${p.createdAt.toISOString()}|p|${p.id}`,
      date: null,
      lorryNumber: null,
      loadedWeight: null,
      unloadedWeight: null,
      unloadedWeightMissing: false,
      freightPerMt: null,
      freightAmount: null,
      transportGst: null,
      transportGstIsDash: false,
      totalFreightAmount: null,
      tdsOnFreight: null,
      freightAmountAfterTds: null,
      customerName: null,
      portName: null,
      customerCity: null,
      fundDate: date,
      fundType: p.direction === "RECEIVED" ? "Fund received" : "Fund paid",
      fundAmount: p.amount.toString(),
    });
  }

  for (const d of discounts) {
    const date = isoDate(d.date);
    rows.push({
      id: `discount-${d.id}`,
      sortDate: date,
      sortKey: `${date}T${d.createdAt.toISOString()}|c|${d.id}`,
      date: null,
      lorryNumber: null,
      loadedWeight: null,
      unloadedWeight: null,
      unloadedWeightMissing: false,
      freightPerMt: null,
      freightAmount: null,
      transportGst: null,
      transportGstIsDash: false,
      totalFreightAmount: null,
      tdsOnFreight: null,
      freightAmountAfterTds: null,
      customerName: null,
      portName: null,
      customerCity: null,
      fundDate: date,
      fundType:
        d.status === "RECEIVED" ? "Discount received" : "Discount paid",
      fundAmount: d.amount.toString(),
    });
  }

  rows.sort((a, b) => a.sortKey.localeCompare(b.sortKey));

  const dateFrom = isoDay(range.dateFrom);
  const dateTo = isoDay(range.dateTo);
  const baseOpening = toDecimal(transporter.openingDue);

  let freightBefore = toDecimal(0);
  let gstBefore = toDecimal(0);
  let tdsBefore = toDecimal(0);
  let paidBefore = toDecimal(0);
  let receivedBefore = toDecimal(0);
  for (const row of rows) {
    const date = rowDate(row);
    if (!dateFrom || !date || date >= dateFrom) continue;
    if (row.date != null) {
      freightBefore = freightBefore.plus(amountOrZero(row.freightAmount));
      gstBefore = gstBefore.plus(amountOrZero(row.transportGst));
      tdsBefore = tdsBefore.plus(amountOrZero(row.tdsOnFreight));
    } else if (
      row.fundType === "Fund paid" ||
      row.fundType === "Discount paid"
    ) {
      paidBefore = paidBefore.plus(amountOrZero(row.fundAmount));
    } else if (
      row.fundType === "Fund received" ||
      row.fundType === "Discount received"
    ) {
      receivedBefore = receivedBefore.plus(amountOrZero(row.fundAmount));
    }
  }

  const filtered = rows.filter((row) => {
    const date = rowDate(row);
    if (!date) return false;
    if (dateFrom && date < dateFrom) return false;
    if (dateTo && date > dateTo) return false;
    return true;
  });

  const freightBilled = sumFreight(filtered);
  const gstOnFreight = sumGst(filtered);
  const tdsOnFreight = sumTds(filtered);
  const paid = sumPaid(filtered);
  const received = sumReceived(filtered);
  const netFreight = freightBilled
    .plus(gstOnFreight)
    .minus(tdsOnFreight)
    .toDecimalPlaces(2);

  // Same header math as Report → Transport → Transport Due.
  const balances = transportLedgerHeaderBalances({
    openingDue: baseOpening,
    hasStartDate: Boolean(dateFrom),
    freightBefore,
    gstBefore,
    tdsBefore,
    paidBefore,
    receivedBefore,
    freight: freightBilled,
    gst: gstOnFreight,
    tds: tdsOnFreight,
    paid,
    received,
  });

  return {
    transporter: {
      id: transporter.id,
      name: transporter.name,
    },
    openingDue: balances.openingDue.toString(),
    due: balances.currentDue.toString(),
    dueAfterTds: balances.dueAfterTds.toString(),
    gstOnFreight: gstOnFreight.toDecimalPlaces(2).toString(),
    tdsOnFreight: tdsOnFreight.toDecimalPlaces(2).toString(),
    netFreight: netFreight.toString(),
    rows: filtered,
  };
}
