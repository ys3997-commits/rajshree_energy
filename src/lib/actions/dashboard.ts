"use server";

import {
  CoalOrigin,
  CustomerCategory,
  DispatchTerms,
} from "@/generated/prisma";
import { Decimal } from "@prisma/client/runtime/library";
import { prisma } from "@/lib/prisma";
import { lineProfit, toDecimal } from "@/lib/domain/computations";
import { purchaseFinalFromLoadedDispatch } from "@/lib/domain/purchaseTcsAtDate";
import {
  computeOverdue,
  computeVendorOverdue,
  discountDueDelta,
  dispatchedAmount,
  OPENING_DUE_DATE,
  paymentDueDelta,
  purchaseDispatchDueDelta,
  saleDispatchDueDelta,
  sumSalesSuppliedInCreditWindow,
  vendorOpeningPayable,
  vendorPayableDue,
} from "@/lib/domain/customerDue";
import { amountRoundsToZero } from "@/lib/domain/format";
import {
  splitUnpaidDueByOrigin,
  unpaidDueByDate,
  type AgeingMovement,
  type DueOrigin,
} from "@/lib/domain/ageing";
import { cache } from "react";
import {
  listQualityReport,
  listVesselSuppliedReport,
} from "@/lib/actions/reports";
import { memoize } from "@/lib/memoryCache";
import { requireSignedIn } from "@/lib/auth/access";

const HOME_CACHE_TTL_MS = 20_000;

function startOfLocalDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function startOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

function addDays(d: Date, n: number): Date {
  const next = new Date(d);
  next.setDate(next.getDate() + n);
  return next;
}

function addMonths(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth() + n, 1);
}

function monthKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

const BUSINESS_TIME_ZONE = "Asia/Kolkata";

/** Calendar day in India, YYYY-MM-DD. Matches how dispatch/payment dates are stored (UTC midnight). */
function homeBusinessDayKey(d = new Date()): string {
  return d.toLocaleDateString("en-CA", { timeZone: BUSINESS_TIME_ZONE });
}

function utcDayRange(isoDay: string): { gte: Date; lte: Date } {
  return {
    gte: new Date(`${isoDay}T00:00:00.000Z`),
    lte: new Date(`${isoDay}T23:59:59.999Z`),
  };
}

function utcDayKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function addCalendarDays(isoDay: string, days: number): string {
  const [y, m, d] = isoDay.split("-").map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + days));
  return next.toISOString().slice(0, 10);
}

export type HomeTodayKpis = {
  date: string;
  todayDate: string;
  dispatchedQuantity: string;
  profit: string;
  fundReceived: string;
};

/**
 * Yesterday's KPIs for the Home strip. "Yesterday" is the previous India
 * calendar day; dispatch/payment rows use that UTC date (same window as reports).
 * Fund received is Debtors & Creditors customer receipts only (excludes
 * transporter / investment). `todayDate` is India today (overdue tile).
 */
export async function getHomeTodayKpis(): Promise<HomeTodayKpis> {
  await requireSignedIn();
  const todayDate = homeBusinessDayKey();
  return memoize(`home:today-kpis:${todayDate}`, HOME_CACHE_TTL_MS, async () => {
    const date = addCalendarDays(todayDate, -1);
    const range = utcDayRange(date);

    const [dispatches, fundAgg] = await Promise.all([
      prisma.dispatch.findMany({
        where: { dispatchDate: range },
        select: {
          dispatchedQuantity: true,
          dispatchTerms: true,
          freight: true,
          order: { select: { rate: true } },
          purchaseOrder: { select: { rate: true } },
        },
      }),
      prisma.payment.aggregate({
        where: {
          direction: "RECEIVED",
          customerId: { not: null },
          date: range,
        },
        _sum: { amount: true },
      }),
    ]);

    let dispatchedQuantity = new Decimal(0);
    let profit = new Decimal(0);
    for (const row of dispatches) {
      dispatchedQuantity = dispatchedQuantity.plus(row.dispatchedQuantity);
      const line = lineProfit({
        saleRate: row.order.rate,
        costRate: row.purchaseOrder.rate,
        quantity: row.dispatchedQuantity,
        dispatchTerms: row.dispatchTerms,
        freight: row.freight,
      });
      if (line != null) profit = profit.plus(line);
    }

    return {
      date,
      todayDate,
      dispatchedQuantity: dispatchedQuantity.toString(),
      profit: profit.toDecimalPlaces(2).toString(),
      fundReceived: (fundAgg._sum.amount ?? new Decimal(0)).toString(),
    };
  });
}

export type HomePendingBillOwner = {
  name: string;
  pending: number;
};

/** Pending bills grouped by approver (owner option name). */
export async function getHomePendingBillsByOwner(): Promise<
  HomePendingBillOwner[]
> {
  await requireSignedIn();
  return memoize("home:pending-bills", HOME_CACHE_TTL_MS, async () => {
  const [owners, grouped] = await Promise.all([
    prisma.ownerOption.findMany({
      orderBy: { name: "asc" },
      select: { name: true },
    }),
    prisma.bill.groupBy({
      by: ["approverName"],
      where: { status: "PENDING" },
      _count: { _all: true },
    }),
  ]);

  const counts = new Map(
    grouped.map((row) => [row.approverName, row._count._all]),
  );
  const names = owners.map((owner) => owner.name);
  for (const row of grouped) {
    if (row.approverName && !names.includes(row.approverName)) {
      names.push(row.approverName);
    }
  }
  names.sort((a, b) => a.localeCompare(b));
  return names.map((name) => ({
    name,
    pending: counts.get(name) ?? 0,
  }));
  });
}

export type HomeLatestActivity = {
  purchaseSalesDate: string | null;
  paymentDate: string | null;
  tallyEntryDate: string | null;
  discountDate: string | null;
};

/** Latest calendar dates entered for dispatch, bank, tally, and discount. */
export async function getHomeLatestActivity(): Promise<HomeLatestActivity> {
  await requireSignedIn();
  return memoize("home:latest-activity", HOME_CACHE_TTL_MS, async () => {
    const [dispatchAgg, paymentAgg, tallyDateRow, discountAgg] =
      await Promise.all([
        prisma.dispatch.aggregate({ _max: { dispatchDate: true } }),
        prisma.payment.aggregate({ _max: { date: true } }),
        prisma.tallyEntryDateSetting.findUnique({
          where: { id: 1 },
          select: { date: true },
        }),
        prisma.discount.aggregate({ _max: { date: true } }),
      ]);

    return {
      purchaseSalesDate: dispatchAgg._max.dispatchDate
        ? utcDayKey(dispatchAgg._max.dispatchDate)
        : null,
      paymentDate: paymentAgg._max.date ? utcDayKey(paymentAgg._max.date) : null,
      tallyEntryDate: tallyDateRow ? utcDayKey(tallyDateRow.date) : null,
      discountDate: discountAgg._max.date
        ? utcDayKey(discountAgg._max.date)
        : null,
    };
  });
}

function formatUtcDayLabel(isoDay: string): string {
  const d = new Date(`${isoDay}T00:00:00.000Z`);
  const weekday = d.toLocaleDateString("en-GB", {
    weekday: "short",
    timeZone: "UTC",
  });
  const month = d.toLocaleDateString("en-GB", {
    month: "short",
    timeZone: "UTC",
  });
  return `${weekday}, ${Number(isoDay.slice(8, 10))} ${month}`;
}

function formatMonthLabel(d: Date): string {
  const month = d.toLocaleDateString("en-GB", { month: "short" });
  return `${month} ${String(d.getFullYear()).slice(-2)}`;
}

type QualityDomestic = { domestic: boolean } | null | undefined;

type DispatchSplitRow = {
  dispatchDate: Date;
  dispatchedQuantity: Decimal;
  dispatchTerms: DispatchTerms;
  freight: Decimal | null;
  purchaseOrder: {
    rate: Decimal | null;
    qualityClass: QualityDomestic;
  };
  vessel: { qualityClass: QualityDomestic };
  order: {
    rate: Decimal | null;
    qualityClass: QualityDomestic;
  };
};

function resolveDomestic(row: DispatchSplitRow): boolean {
  return isDomesticQuality(
    row.purchaseOrder.qualityClass,
    row.vessel.qualityClass,
    row.order.qualityClass,
  );
}

function isDomesticQuality(
  purchaseQc: QualityDomestic,
  vesselQc: QualityDomestic,
  orderQc: QualityDomestic,
): boolean {
  return (purchaseQc ?? vesselQc ?? orderQc)?.domestic === true;
}

const dispatchSplitSelect = {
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
} as const;

export type DispatchSplitBucket = {
  key: string;
  label: string;
  domestic: string;
  imported: string;
  total: string;
  isCurrent: boolean;
};

type SplitTotals = { domestic: Decimal; imported: Decimal };

export type ProfitDiscountSplit = {
  domestic: string;
  imported: string;
};

function emptySplit(): SplitTotals {
  return { domestic: new Decimal(0), imported: new Decimal(0) };
}

function sumSplit(
  map: Map<string, SplitTotals>,
  keys: { key: string }[],
): ProfitDiscountSplit {
  let domestic = new Decimal(0);
  let imported = new Decimal(0);
  for (const { key } of keys) {
    const totals = map.get(key) ?? emptySplit();
    domestic = domestic.plus(totals.domestic);
    imported = imported.plus(totals.imported);
  }
  return {
    domestic: domestic.toString(),
    imported: imported.toString(),
  };
}

function toBucket(
  key: string,
  label: string,
  totals: SplitTotals,
  isCurrent: boolean,
): DispatchSplitBucket {
  const total = totals.domestic.plus(totals.imported);
  return {
    key,
    label,
    domestic: totals.domestic.toString(),
    imported: totals.imported.toString(),
    total: total.toString(),
    isCurrent,
  };
}

function addToSplit(
  map: Map<string, SplitTotals>,
  key: string,
  qty: Decimal,
  domestic: boolean,
) {
  const bucket = map.get(key);
  if (!bucket) return;
  if (domestic) {
    bucket.domestic = bucket.domestic.plus(qty);
  } else {
    bucket.imported = bucket.imported.plus(qty);
  }
}

function buildBuckets(
  map: Map<string, SplitTotals>,
  keys: { key: string; label: string; isCurrent: boolean }[],
): DispatchSplitBucket[] {
  return keys.map(({ key, label, isCurrent }) =>
    toBucket(key, label, map.get(key) ?? emptySplit(), isCurrent),
  );
}

/**
 * One query for home charts: last 6 months + last 7 days, each split into
 * domestic / imported for both dispatch volume (MT) and basic-rate profit (Rs).
 * Profit bars are dispatch margin only. Discount received/paid is returned
 * separately so the header can show profit, net discount, then net profit.
 */
export async function getHomeDispatchCharts(): Promise<{
  months: DispatchSplitBucket[];
  days: DispatchSplitBucket[];
  profitMonths: DispatchSplitBucket[];
  /** Per month: basic-rate profit + discount (net profit). */
  profitMonthsNet: DispatchSplitBucket[];
  profitDays: DispatchSplitBucket[];
  profitMonthDiscount: ProfitDiscountSplit;
  profitCurrentMonthDiscount: ProfitDiscountSplit;
  profitDayDiscount: ProfitDiscountSplit;
}> {
  await requireSignedIn();
  const todayKey = homeBusinessDayKey();
  return memoize(`home:dispatch-charts:${todayKey}`, HOME_CACHE_TTL_MS, async () => {
  const today = startOfLocalDay(new Date());
  const monthStart = startOfMonth(addMonths(today, -5));
  const monthEnd = startOfMonth(addMonths(today, 1));
  const currentMonthKey = monthKey(today);

  const [rows, discounts] = await Promise.all([
    prisma.dispatch.findMany({
      where: {
        dispatchDate: {
          gte: monthStart,
          lt: monthEnd,
        },
      },
      select: dispatchSplitSelect,
    }),
    prisma.discount.findMany({
      where: {
        date: {
          gte: monthStart,
          lt: monthEnd,
        },
        coalOrigin: { not: null },
      },
      select: {
        date: true,
        amount: true,
        status: true,
        coalOrigin: true,
      },
    }),
  ]);

  const monthQty = new Map<string, SplitTotals>();
  const monthProfit = new Map<string, SplitTotals>();
  const monthDiscount = new Map<string, SplitTotals>();
  for (let i = 0; i < 6; i++) {
    const key = monthKey(addMonths(monthStart, i));
    monthQty.set(key, emptySplit());
    monthProfit.set(key, emptySplit());
    monthDiscount.set(key, emptySplit());
  }

  const dayQty = new Map<string, SplitTotals>();
  const dayProfit = new Map<string, SplitTotals>();
  const dayDiscount = new Map<string, SplitTotals>();
  for (let i = 0; i < 7; i++) {
    const key = addCalendarDays(todayKey, i - 6);
    dayQty.set(key, emptySplit());
    dayProfit.set(key, emptySplit());
    dayDiscount.set(key, emptySplit());
  }

  for (const row of rows) {
    const local = startOfLocalDay(row.dispatchDate);
    const domestic = resolveDomestic(row);
    const mk = monthKey(local);
    const dk = utcDayKey(row.dispatchDate);

    addToSplit(monthQty, mk, row.dispatchedQuantity, domestic);
    addToSplit(dayQty, dk, row.dispatchedQuantity, domestic);

    const profit = lineProfit({
      saleRate: row.order.rate,
      costRate: row.purchaseOrder.rate,
      quantity: row.dispatchedQuantity,
      dispatchTerms: row.dispatchTerms,
      freight: row.freight,
    });
    if (profit != null) {
      addToSplit(monthProfit, mk, profit, domestic);
      addToSplit(dayProfit, dk, profit, domestic);
    }
  }

  for (const discount of discounts) {
    if (discount.coalOrigin == null) continue;
    const delta = discountDueDelta(discount.status, discount.amount);
    if (delta.isZero()) continue;
    const domestic = discount.coalOrigin === CoalOrigin.DOMESTIC;
    const local = startOfLocalDay(discount.date);
    addToSplit(monthDiscount, monthKey(local), delta, domestic);
    addToSplit(dayDiscount, utcDayKey(discount.date), delta, domestic);
  }

  const monthKeys = Array.from({ length: 6 }, (_, i) => {
    const month = addMonths(monthStart, i);
    const key = monthKey(month);
    return {
      key,
      label: formatMonthLabel(month),
      isCurrent: key === currentMonthKey,
    };
  });

  const dayKeys = Array.from({ length: 7 }, (_, i) => {
    const key = addCalendarDays(todayKey, i - 6);
    return {
      key,
      label: formatUtcDayLabel(key),
      isCurrent: key === todayKey,
    };
  });

  const currentMonthKeys = monthKeys.filter((k) => k.isCurrent);

  const monthNetProfit = new Map<string, SplitTotals>();
  for (const [key, profit] of monthProfit) {
    const discount = monthDiscount.get(key) ?? emptySplit();
    monthNetProfit.set(key, {
      domestic: profit.domestic.plus(discount.domestic),
      imported: profit.imported.plus(discount.imported),
    });
  }

  return {
    months: buildBuckets(monthQty, monthKeys),
    days: buildBuckets(dayQty, dayKeys),
    profitMonths: buildBuckets(monthProfit, monthKeys),
    profitMonthsNet: buildBuckets(monthNetProfit, monthKeys),
    profitDays: buildBuckets(dayProfit, dayKeys),
    profitMonthDiscount: sumSplit(monthDiscount, monthKeys),
    profitCurrentMonthDiscount: sumSplit(monthDiscount, currentMonthKeys),
    profitDayDiscount: sumSplit(dayDiscount, dayKeys),
  };
  });
}

/**
 * Home fund chart: last 15 days of fund received from Debtors & Creditors
 * (customer parties only — excludes transporter / investment receipts).
 * Bucket field `domestic` holds received amount; `imported` is always 0.
 */
export async function getHomeFundCharts(): Promise<{
  days: DispatchSplitBucket[];
}> {
  await requireSignedIn();
  const todayKey = homeBusinessDayKey();
  return memoize(`home:fund-charts:${todayKey}`, HOME_CACHE_TTL_MS, async () => {
  const dayStartKey = addCalendarDays(todayKey, -14);
  const dayEndKey = addCalendarDays(todayKey, 1);

  const rows = await prisma.payment.findMany({
    where: {
      direction: "RECEIVED",
      customerId: { not: null },
      date: {
        gte: utcDayRange(dayStartKey).gte,
        lt: utcDayRange(dayEndKey).gte,
      },
    },
    select: {
      date: true,
      amount: true,
    },
  });

  const dayTotals = new Map<string, SplitTotals>();
  for (let i = 0; i < 15; i++) {
    dayTotals.set(addCalendarDays(dayStartKey, i), emptySplit());
  }

  for (const row of rows) {
    addToSplit(dayTotals, utcDayKey(row.date), row.amount, true);
  }

  const days = Array.from({ length: 15 }, (_, i) => {
    const key = addCalendarDays(dayStartKey, i);
    return toBucket(
      key,
      formatUtcDayLabel(key),
      dayTotals.get(key) ?? emptySplit(),
      key === todayKey,
    );
  });

  return { days };
  });
}

/**
 * One read of customers, dispatches, payments, and discounts for the home
 * overdue chart and debtor-due split. Both callers share this within a request.
 */
const loadHomeLedger = cache(async () =>
  memoize("home:ledger", HOME_CACHE_TTL_MS, async () => {
    const [customers, dispatches, payments, discounts] = await Promise.all([
      prisma.customer.findMany({
        where: {
          category: {
            in: [CustomerCategory.INDUSTRY, CustomerCategory.TRADER],
          },
        },
        select: { id: true, openingDue: true, creditDays: true, due: true },
      }),
      prisma.dispatch.findMany({
        select: {
          id: true,
          dispatchDate: true,
          dispatchedQuantity: true,
          createdAt: true,
          order: {
            select: {
              customerId: true,
              finalRate: true,
              qualityClass: { select: { domestic: true } },
            },
          },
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
              qualityClass: { select: { domestic: true } },
            },
          },
          vessel: {
            select: { qualityClass: { select: { domestic: true } } },
          },
        },
      }),
      prisma.payment.findMany({
        select: {
          id: true,
          customerId: true,
          date: true,
          amount: true,
          direction: true,
          createdAt: true,
        },
      }),
      prisma.discount.findMany({
        select: {
          id: true,
          customerId: true,
          date: true,
          amount: true,
          status: true,
          coalOrigin: true,
          createdAt: true,
        },
      }),
    ]);
    return { customers, dispatches, payments, discounts };
  }),
);

/**
 * Home overdue chart: total overdue for Industry + Trader customers (excludes Vendor)
 * for each of the last 15 days. Due is reconstructed from opening + dated events;
 * credit window uses end of that day as asOf.
 * Bucket field `domestic` holds overdue amount; `imported` is always 0.
 */
export async function getHomeOverdueCharts(): Promise<{
  days: DispatchSplitBucket[];
}> {
  await requireSignedIn();
  const todayKey = homeBusinessDayKey();
  const dayStartKey = addCalendarDays(todayKey, -14);

  const { customers, dispatches, payments, discounts } = await loadHomeLedger();

  type DueEvent = { day: string; delta: Decimal };
  type SupplyLine = { day: string; amount: Decimal; supplyDate: Date };

  const dueEventsByCustomer = new Map<string, DueEvent[]>();
  const supplyByCustomer = new Map<string, SupplyLine[]>();

  function pushDue(customerId: string, date: Date, delta: Decimal) {
    if (delta.isZero()) return;
    const list = dueEventsByCustomer.get(customerId) ?? [];
    list.push({ day: utcDayKey(date), delta });
    dueEventsByCustomer.set(customerId, list);
  }

  for (const row of dispatches) {
    if (row.order) {
      const delta = saleDispatchDueDelta(
        row.order.finalRate,
        row.dispatchedQuantity,
      );
      pushDue(row.order.customerId, row.dispatchDate, delta);
      if (delta.gt(0)) {
        const list = supplyByCustomer.get(row.order.customerId) ?? [];
        list.push({
          day: utcDayKey(row.dispatchDate),
          amount: delta,
          supplyDate: row.dispatchDate,
        });
        supplyByCustomer.set(row.order.customerId, list);
      }
    }
    if (row.purchaseOrder) {
      pushDue(
        row.purchaseOrder.importerId,
        row.dispatchDate,
        purchaseDispatchDueDelta(
          purchaseFinalFromLoadedDispatch(row),
          row.dispatchedQuantity,
        ),
      );
    }
  }

  for (const payment of payments) {
    if (!payment.customerId) continue;
    pushDue(
      payment.customerId,
      payment.date,
      paymentDueDelta(payment.direction, payment.amount),
    );
  }

  for (const discount of discounts) {
    if (!discount.customerId) continue;
    pushDue(
      discount.customerId,
      discount.date,
      discountDueDelta(discount.status, discount.amount),
    );
  }

  for (const list of dueEventsByCustomer.values()) {
    list.sort((a, b) => a.day.localeCompare(b.day));
  }

  const dayTotals = new Map<string, SplitTotals>();
  for (let i = 0; i < 15; i++) {
    dayTotals.set(addCalendarDays(dayStartKey, i), emptySplit());
  }

  for (const customer of customers) {
    let due = new Decimal(customer.openingDue);
    const events = dueEventsByCustomer.get(customer.id) ?? [];
    let eventIdx = 0;
    const allSupply = supplyByCustomer.get(customer.id) ?? [];

    for (let i = 0; i < 15; i++) {
      const key = addCalendarDays(dayStartKey, i);

      while (eventIdx < events.length && events[eventIdx]!.day <= key) {
        due = due.plus(events[eventIdx]!.delta);
        eventIdx += 1;
      }

      const supplyLines = allSupply
        .filter((s) => s.day <= key)
        .map((s) => ({ amount: s.amount, supplyDate: s.supplyDate }));

      const asOf = new Date(`${key}T23:59:59.999Z`);

      const inWindow = sumSalesSuppliedInCreditWindow(
        supplyLines,
        customer.creditDays ?? 0,
        asOf,
        customer.openingDue,
      );

      const overdue = computeOverdue(due, customer.creditDays, inWindow);
      if (overdue.gt(0)) {
        addToSplit(dayTotals, key, overdue, true);
      }
    }
  }

  const days = Array.from({ length: 15 }, (_, i) => {
    const key = addCalendarDays(dayStartKey, i);
    return toBucket(
      key,
      formatUtcDayLabel(key),
      dayTotals.get(key) ?? emptySplit(),
      key === todayKey,
    );
  });

  return { days };
}

export type HomeDebtorDueByCoal = {
  domestic: string;
  imported: string;
  total: string;
  domesticPercent: string;
  importedPercent: string;
};

function addDueMovement(
  byCustomer: Map<string, AgeingMovement[]>,
  customerId: string,
  movement: AgeingMovement,
) {
  const amount = toDecimal(movement.amount);
  if (!amount.isFinite() || amount.isZero()) return;
  const list = byCustomer.get(customerId) ?? [];
  list.push(movement);
  byCustomer.set(customerId, list);
}

function saleCoalOrigin(
  purchaseQc: QualityDomestic,
  vesselQc: QualityDomestic,
  orderQc: QualityDomestic,
): DueOrigin {
  return isDomesticQuality(purchaseQc, vesselQc, orderQc)
    ? "DOMESTIC"
    : "IMPORTED";
}

/**
 * Home debtor due: Industry + Trader unpaid due (same FIFO as Ageing),
 * split by domestic vs imported coal. Opening due counts as imported.
 */
export async function getHomeDebtorDueByCoal(): Promise<HomeDebtorDueByCoal> {
  await requireSignedIn();
  const empty: HomeDebtorDueByCoal = {
    domestic: "0",
    imported: "0",
    total: "0",
    domesticPercent: "0",
    importedPercent: "0",
  };

  const ledger = await loadHomeLedger();
  const customers = ledger.customers.filter((customer) => customer.due.gt(0));

  if (customers.length === 0) return empty;

  const { dispatches, payments, discounts } = ledger;

  const movementsByCustomer = new Map<string, AgeingMovement[]>();

  for (const customer of customers) {
    addDueMovement(movementsByCustomer, customer.id, {
      date: OPENING_DUE_DATE,
      amount: customer.openingDue,
      sortKey: `0|opening|${customer.id}`,
      origin: "IMPORTED",
    });
  }

  for (const row of dispatches) {
    if (row.order) {
      const amount = saleDispatchDueDelta(
        row.order.finalRate,
        row.dispatchedQuantity,
      );
      addDueMovement(movementsByCustomer, row.order.customerId, {
        date: row.dispatchDate,
        amount,
        sortKey: `1|sale|${row.createdAt.toISOString()}|${row.id}`,
        origin: saleCoalOrigin(
          row.purchaseOrder.qualityClass,
          row.vessel.qualityClass,
          row.order.qualityClass,
        ),
      });
    }
    if (row.purchaseOrder) {
      addDueMovement(movementsByCustomer, row.purchaseOrder.importerId, {
        date: row.dispatchDate,
        amount: purchaseDispatchDueDelta(
          purchaseFinalFromLoadedDispatch(row),
          row.dispatchedQuantity,
        ),
        sortKey: `2|purchase|${row.createdAt.toISOString()}|${row.id}`,
      });
    }
  }

  for (const payment of payments) {
    if (!payment.customerId) continue;
    const amount = paymentDueDelta(payment.direction, payment.amount);
    addDueMovement(movementsByCustomer, payment.customerId, {
      date: payment.date,
      amount,
      sortKey: `3|payment|${payment.createdAt.toISOString()}|${payment.id}`,
      origin: amount.gt(0) ? "IMPORTED" : undefined,
    });
  }

  for (const discount of discounts) {
    if (!discount.customerId) continue;
    const amount = discountDueDelta(discount.status, discount.amount);
    const origin: DueOrigin | undefined = amount.gt(0)
      ? discount.coalOrigin === CoalOrigin.DOMESTIC
        ? "DOMESTIC"
        : "IMPORTED"
      : undefined;
    addDueMovement(movementsByCustomer, discount.customerId, {
      date: discount.date,
      amount,
      sortKey: `4|discount|${discount.createdAt.toISOString()}|${discount.id}`,
      origin,
    });
  }

  const asOf = new Date();
  const unpaid: { date: Date; amount: Decimal; origin?: DueOrigin }[] = [];
  for (const customer of customers) {
    unpaid.push(
      ...unpaidDueByDate(movementsByCustomer.get(customer.id) ?? [], asOf),
    );
  }

  const split = splitUnpaidDueByOrigin(unpaid);
  return {
    domestic: split.domestic.toString(),
    imported: split.imported.toString(),
    total: split.total.toString(),
    domesticPercent: split.domesticPercent,
    importedPercent: split.importedPercent,
  };
}

export type TopCustomerVolume = {
  id: string;
  name: string;
  volume: string;
};

type CustomerVolumeAgg = { id: string; name: string; volume: Decimal };

function toTopCustomerVolumes(
  map: Map<string, CustomerVolumeAgg>,
  limit: number,
): TopCustomerVolume[] {
  return Array.from(map.values())
    .sort((a, b) => b.volume.comparedTo(a.volume))
    .slice(0, limit)
    .map((c) => ({
      id: c.id,
      name: c.name,
      volume: c.volume.toString(),
    }));
}

function addCustomerVolume(
  map: Map<string, CustomerVolumeAgg>,
  customer: { id: string; name: string },
  qty: Decimal,
) {
  const existing = map.get(customer.id);
  if (existing) {
    existing.volume = existing.volume.plus(qty);
  } else {
    map.set(customer.id, {
      id: customer.id,
      name: customer.name,
      volume: new Decimal(qty),
    });
  }
}

/**
 * Top customers by dispatch volume in the last 30 days, split by domestic vs
 * imported quality.
 */
export async function getTopCustomersByCoalOrigin(limit = 7): Promise<{
  last30: { domestic: TopCustomerVolume[]; imported: TopCustomerVolume[] };
}> {
  await requireSignedIn();
  return memoize(`home:top-customers:${limit}`, HOME_CACHE_TTL_MS, async () => {
    const since30 = addDays(startOfLocalDay(new Date()), -30);

    const rows = await prisma.dispatch.findMany({
      where: { dispatchDate: { gte: since30 } },
      select: {
        dispatchedQuantity: true,
        purchaseOrder: {
          select: { qualityClass: { select: { domestic: true } } },
        },
        vessel: {
          select: { qualityClass: { select: { domestic: true } } },
        },
        order: {
          select: {
            qualityClass: { select: { domestic: true } },
            customer: { select: { id: true, name: true } },
          },
        },
      },
    });

    const last30Domestic = new Map<string, CustomerVolumeAgg>();
    const last30Imported = new Map<string, CustomerVolumeAgg>();

    for (const row of rows) {
      const customer = row.order.customer;
      const isDomestic = isDomesticQuality(
        row.purchaseOrder.qualityClass,
        row.vessel.qualityClass,
        row.order.qualityClass,
      );
      const last30Map = isDomestic ? last30Domestic : last30Imported;
      addCustomerVolume(last30Map, customer, row.dispatchedQuantity);
    }

    return {
      last30: {
        domestic: toTopCustomerVolumes(last30Domestic, limit),
        imported: toTopCustomerVolumes(last30Imported, limit),
      },
    };
  });
}

export type HomeQualityStockRow = {
  id: string;
  origin: string;
  quality: string;
  stockInHand: string;
  orderInHand: string;
  unsoldQty: string;
};

/**
 * Quality-class stock lists for home: domestic / imported.
 * Hides classes where stock, order in hand, and unsold are all zero.
 */
export async function getHomeQualityStockLists(): Promise<{
  domestic: HomeQualityStockRow[];
  imported: HomeQualityStockRow[];
}> {
  await requireSignedIn();
  return memoize("home:quality-stock", HOME_CACHE_TTL_MS, async () => {
    const rows = await listQualityReport();

    const mapped = rows
      .map((row) => {
        const stock = Number(row.poBalance) || 0;
        const order = Number(row.soBalance) || 0;
        const unsold = Number(row.unsoldQuantity) || 0;
        return {
          id: row.id,
          domestic: row.qualityClass.domestic,
          origin: row.qualityClass.origin.name,
          quality: row.qualityClass.qualityOption.name,
          stockInHand: row.poBalance,
          orderInHand: row.soBalance,
          unsoldQty: row.unsoldQuantity,
          allZero: stock === 0 && order === 0 && unsold === 0,
        };
      })
      .filter((row) => !row.allZero);

    function toList(domestic: boolean): HomeQualityStockRow[] {
      return mapped
        .filter((row) => row.domestic === domestic)
        .map(({ id, origin, quality, stockInHand, orderInHand, unsoldQty }) => ({
          id,
          origin,
          quality,
          stockInHand,
          orderInHand,
          unsoldQty,
        }));
    }

    return {
      domestic: toList(true),
      imported: toList(false),
    };
  });
}

export type HomeVesselStockRow = {
  id: string;
  vesselName: string;
  origin: string;
  quality: string;
  stockInHand: string;
};

/**
 * Vessel stock lists for home: domestic / imported.
 * Hides vessels with zero stock in hand.
 */
export async function getHomeVesselStockLists(): Promise<{
  domestic: HomeVesselStockRow[];
  imported: HomeVesselStockRow[];
}> {
  await requireSignedIn();
  return memoize("home:vessel-stock", HOME_CACHE_TTL_MS, async () => {
    const rows = await listVesselSuppliedReport();

    const mapped = rows
      .filter((row) => row.qualityClass != null)
      .map((row) => {
        const stock = Number(row.stockInHand) || 0;
        const qc = row.qualityClass!;
        return {
          id: row.id,
          vesselName: row.vesselName,
          domestic: qc.domestic === true,
          origin: qc.origin.name,
          quality: qc.qualityOption.name,
          stockInHand: row.stockInHand,
          zero: stock === 0,
        };
      })
      .filter((row) => !row.zero);

    function toList(domestic: boolean): HomeVesselStockRow[] {
      return mapped
        .filter((row) => row.domestic === domestic)
        .map(({ id, vesselName, origin, quality, stockInHand }) => ({
          id,
          vesselName,
          origin,
          quality,
          stockInHand,
        }));
    }

    return {
      domestic: toList(true),
      imported: toList(false),
    };
  });
}

export type HomeVendorBalanceRow = {
  id: string;
  name: string;
  /** Absolute amount for display (payable or advance). */
  due: string;
  /** Absolute overdue for payable vendors; omitted for advance. */
  overdue?: string;
};

export type HomeVendorBalances = {
  payable: HomeVendorBalanceRow[];
  advance: HomeVendorBalanceRow[];
  payableTotal: string;
  payableOverdueTotal: string;
  advanceTotal: string;
};

/**
 * SUPPLIER balances for the home dashboard:
 * - payable: due < 0 (we owe the vendor)
 * - advance: due > 0 (paid ahead / vendor owes us)
 */
export async function getHomeVendorBalances(): Promise<HomeVendorBalances> {
  await requireSignedIn();
  return memoize("home:vendor-balances", HOME_CACHE_TTL_MS, async () => {
    const empty: HomeVendorBalances = {
      payable: [],
      advance: [],
      payableTotal: "0",
      payableOverdueTotal: "0",
      advanceTotal: "0",
    };

    const vendors = await prisma.customer.findMany({
      where: {
        category: CustomerCategory.SUPPLIER,
        OR: [{ due: { gte: "0.5" } }, { due: { lt: "-0.5" } }],
      },
      select: {
        id: true,
        name: true,
        due: true,
        openingDue: true,
        creditDays: true,
      },
      orderBy: { due: "asc" },
    });

    if (vendors.length === 0) return empty;

    const payableVendors = vendors.filter(
      (v) => !amountRoundsToZero(v.due) && toDecimal(v.due).lt(0),
    );
    const advanceVendors = vendors.filter(
      (v) => !amountRoundsToZero(v.due) && toDecimal(v.due).gt(0),
    );

    const payableIds = payableVendors.map((v) => v.id);
    const purchaseSupplyByVendor = new Map<
      string,
      { amount: Decimal; supplyDate: Date }[]
    >();

    if (payableIds.length > 0) {
      const purchaseDispatches = await prisma.dispatch.findMany({
        where: { purchaseOrder: { importerId: { in: payableIds } } },
        select: {
          dispatchDate: true,
          dispatchedQuantity: true,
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
      });

      for (const row of purchaseDispatches) {
        const vendorId = row.purchaseOrder.importerId;
        const amount = dispatchedAmount(
          purchaseFinalFromLoadedDispatch(row),
          row.dispatchedQuantity,
        );
        if (amount.lte(0)) continue;
        const list = purchaseSupplyByVendor.get(vendorId) ?? [];
        list.push({ amount, supplyDate: row.dispatchDate });
        purchaseSupplyByVendor.set(vendorId, list);
      }
    }

    const asOf = new Date();
    let payableTotal = new Decimal(0);
    let payableOverdueTotal = new Decimal(0);
    const payable: HomeVendorBalanceRow[] = [];

    for (const vendor of payableVendors) {
      const dueAbs = vendorPayableDue(vendor.due);
      if (dueAbs.lte(0)) continue;
      const creditDays = vendor.creditDays ?? 0;
      const overdue = computeVendorOverdue(
        vendor.due,
        vendor.creditDays,
        sumSalesSuppliedInCreditWindow(
          purchaseSupplyByVendor.get(vendor.id) ?? [],
          creditDays,
          asOf,
          vendorOpeningPayable(vendor.openingDue),
        ),
      );
      const overdueAbs = overdue.abs();
      payableTotal = payableTotal.plus(dueAbs);
      payableOverdueTotal = payableOverdueTotal.plus(overdueAbs);
      payable.push({
        id: vendor.id,
        name: vendor.name,
        due: dueAbs.toDecimalPlaces(2).toString(),
        overdue: overdueAbs.toDecimalPlaces(2).toString(),
      });
    }

    payable.sort((a, b) => Number(b.due) - Number(a.due));

    let advanceTotal = new Decimal(0);
    const advance: HomeVendorBalanceRow[] = [];
    for (const vendor of advanceVendors) {
      const due = toDecimal(vendor.due);
      if (!due.isFinite() || due.lte(0)) continue;
      advanceTotal = advanceTotal.plus(due);
      advance.push({
        id: vendor.id,
        name: vendor.name,
        due: due.toDecimalPlaces(2).toString(),
      });
    }
    advance.sort((a, b) => Number(b.due) - Number(a.due));

    return {
      payable,
      advance,
      payableTotal: payableTotal.toDecimalPlaces(2).toString(),
      payableOverdueTotal: payableOverdueTotal.toDecimalPlaces(2).toString(),
      advanceTotal: advanceTotal.toDecimalPlaces(2).toString(),
    };
  });
}
