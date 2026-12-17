"use server";

import { DispatchTerms } from "@/generated/prisma";
import { isoDateOnly } from "@/lib/domain/collectionFollowUps";
import {
  effectiveReceivingQuantity,
  freightBillQuantity,
  toDecimal,
} from "@/lib/domain/computations";
import { resolveGstMethodAsOf, transportFreightFigures } from "@/lib/domain/transportGst";
import {
  freightBilledAmount,
  transportLedgerHeaderBalances,
} from "@/lib/domain/transporterDue";
import { prisma } from "@/lib/prisma";
import { Decimal } from "@prisma/client/runtime/library";
import { requirePage } from "@/lib/auth/access";

export type TransportDueRow = {
  id: string;
  name: string;
  ownerName: string | null;
  ownerContactNumber1: string | null;
  city: string | null;
  state: string | null;
  openingDue: string;
  freightBilled: string;
  paid: string;
  received: string;
  due: string;
  transporterDue: string;
  lastFundPaidDate: string | null;
  lastFundPaidAmount: string | null;
};

export type TransportDueDateRange = {
  dateStart?: string;
  dateEnd?: string;
};

function isoDay(value: Date): string {
  return value.toISOString().slice(0, 10);
}

type ActivityTotals = {
  freight: Decimal;
  gst: Decimal;
  tds: Decimal;
  paid: Decimal;
  received: Decimal;
};

function blankActivity(): ActivityTotals {
  return {
    freight: toDecimal(0),
    gst: toDecimal(0),
    tds: toDecimal(0),
    paid: toDecimal(0),
    received: toDecimal(0),
  };
}

/** Same date split as the transport ledger: before the start date, in range, or after the end date. */
function activitySlot(
  day: string,
  dateStart?: string,
  dateEnd?: string,
): "before" | "in" | "after" {
  if (dateStart && day < dateStart) return "before";
  if (dateEnd && day > dateEnd) return "after";
  return "in";
}

/** Transporters with a non-zero net due, largest payable (most negative) first. */
export async function listTransportDueRows(
  range: TransportDueDateRange = {},
): Promise<TransportDueRow[]> {
  await requirePage("reports-transport-due");
  const dateStart = range.dateStart?.trim() || undefined;
  const dateEnd = range.dateEnd?.trim() || undefined;

  const [transporters, dispatches, payments, discounts] = await Promise.all([
    prisma.transporter.findMany({
      select: {
        id: true,
        name: true,
        ownerName: true,
        ownerContactNumber1: true,
        city: true,
        state: true,
        openingDue: true,
        gstMethod: true,
        gstMethodHistory: {
          orderBy: { effectiveFrom: "desc" },
          select: { gstMethod: true, effectiveFrom: true },
        },
      },
      orderBy: { name: "asc" },
    }),
    prisma.dispatch.findMany({
      where: {
        transporterId: { not: null },
        dispatchTerms: DispatchTerms.FOR,
        freight: { not: null },
      },
      select: {
        transporterId: true,
        freight: true,
        dispatchedQuantity: true,
        receivingQuantity: true,
        dispatchTerms: true,
        dispatchDate: true,
      },
    }),
    prisma.payment.findMany({
      where: { transporterId: { not: null } },
      select: {
        transporterId: true,
        direction: true,
        amount: true,
        date: true,
        createdAt: true,
      },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    }),
    prisma.discount.findMany({
      where: { transporterId: { not: null } },
      select: {
        transporterId: true,
        status: true,
        amount: true,
        date: true,
      },
    }),
  ]);

  const gstPeriodsByTransporter = new Map<
    string,
    { gstMethod: "RCM" | "FCM"; effectiveFrom: string }[]
  >();
  const gstFallbackByTransporter = new Map<string, string>();
  for (const transporter of transporters) {
    gstFallbackByTransporter.set(transporter.id, transporter.gstMethod);
    gstPeriodsByTransporter.set(
      transporter.id,
      transporter.gstMethodHistory.map((period) => ({
        gstMethod: period.gstMethod,
        effectiveFrom: isoDateOnly(period.effectiveFrom) ?? "",
      })),
    );
  }

  const beforeByTransporter = new Map<string, ActivityTotals>();
  const inRangeByTransporter = new Map<string, ActivityTotals>();

  function totalsFor(
    map: Map<string, ActivityTotals>,
    transporterId: string,
  ): ActivityTotals {
    const existing = map.get(transporterId);
    if (existing) return existing;
    const created = blankActivity();
    map.set(transporterId, created);
    return created;
  }

  for (const row of dispatches) {
    if (!row.transporterId) continue;
    const slot = activitySlot(isoDay(row.dispatchDate), dateStart, dateEnd);
    if (slot === "after") continue;
    const billed = freightBilledAmount(
      row.freight,
      freightBillQuantity(row.dispatchedQuantity, row.receivingQuantity),
    ).toDecimalPlaces(2);
    const tds = billed.mul("0.01").toDecimalPlaces(2);
    const day = isoDay(row.dispatchDate);
    const gstMethod = resolveGstMethodAsOf(
      gstPeriodsByTransporter.get(row.transporterId),
      day,
      gstFallbackByTransporter.get(row.transporterId),
    );
    const billWeight =
      effectiveReceivingQuantity(row) ?? row.dispatchedQuantity;
    const gst =
      transportFreightFigures({
        gstMethod,
        receivingWeight: billWeight,
        freightPerTon: row.freight,
      }).transportGst ?? toDecimal(0);
    const bucket =
      slot === "before" ? beforeByTransporter : inRangeByTransporter;
    const totals = totalsFor(bucket, row.transporterId);
    totals.freight = totals.freight.plus(billed);
    totals.gst = totals.gst.plus(gst);
    totals.tds = totals.tds.plus(tds);
  }

  const lastFundPaidByTransporter = new Map<
    string,
    { date: Date; amount: Decimal }
  >();
  for (const payment of payments) {
    if (!payment.transporterId) continue;
    const slot = activitySlot(isoDay(payment.date), dateStart, dateEnd);
    if (slot === "after") continue;
    const bucket =
      slot === "before" ? beforeByTransporter : inRangeByTransporter;
    const totals = totalsFor(bucket, payment.transporterId);
    if (payment.direction === "SENT") {
      totals.paid = totals.paid.plus(payment.amount);
      if (slot === "in" && !lastFundPaidByTransporter.has(payment.transporterId)) {
        lastFundPaidByTransporter.set(payment.transporterId, {
          date: payment.date,
          amount: payment.amount,
        });
      }
    } else {
      totals.received = totals.received.plus(payment.amount);
    }
  }

  for (const discount of discounts) {
    if (!discount.transporterId) continue;
    const slot = activitySlot(isoDay(discount.date), dateStart, dateEnd);
    if (slot === "after") continue;
    const bucket =
      slot === "before" ? beforeByTransporter : inRangeByTransporter;
    const totals = totalsFor(bucket, discount.transporterId);
    if (discount.status === "PAID") {
      totals.paid = totals.paid.plus(discount.amount);
    } else {
      totals.received = totals.received.plus(discount.amount);
    }
  }

  const rows: TransportDueRow[] = [];

  for (const transporter of transporters) {
    const before = beforeByTransporter.get(transporter.id) ?? blankActivity();
    const inRange = inRangeByTransporter.get(transporter.id) ?? blankActivity();
    const balances = transportLedgerHeaderBalances({
      openingDue: transporter.openingDue,
      hasStartDate: Boolean(dateStart),
      freightBefore: before.freight,
      gstBefore: before.gst,
      tdsBefore: before.tds,
      paidBefore: before.paid,
      receivedBefore: before.received,
      freight: inRange.freight,
      gst: inRange.gst,
      tds: inRange.tds,
      paid: inRange.paid,
      received: inRange.received,
    });

    if (balances.currentDue.isZero() && balances.dueAfterTds.isZero()) continue;

    const lastFundPaid = lastFundPaidByTransporter.get(transporter.id) ?? null;

    rows.push({
      id: transporter.id,
      name: transporter.name,
      ownerName: transporter.ownerName,
      ownerContactNumber1: transporter.ownerContactNumber1,
      city: transporter.city,
      state: transporter.state,
      openingDue: transporter.openingDue.toDecimalPlaces(2).toString(),
      freightBilled: inRange.freight.toDecimalPlaces(2).toString(),
      paid: inRange.paid.toDecimalPlaces(2).toString(),
      received: inRange.received.toDecimalPlaces(2).toString(),
      due: balances.currentDue.toString(),
      transporterDue: balances.dueAfterTds.toString(),
      lastFundPaidDate: lastFundPaid
        ? lastFundPaid.date.toISOString().slice(0, 10)
        : null,
      lastFundPaidAmount: lastFundPaid ? lastFundPaid.amount.toString() : null,
    });
  }

  rows.sort((a, b) => Number(a.due) - Number(b.due));
  return rows;
}
