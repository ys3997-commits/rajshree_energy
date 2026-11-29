"use server";

import { type Prisma } from "@/generated/prisma";
import { Decimal } from "@prisma/client/runtime/library";
import { revalidatePath } from "next/cache";
import { requirePage, type Access } from "@/lib/auth/access";
import {
  assertCanModifySameDayEntry,
  canModifySameDayEntry,
} from "@/lib/auth/sameDayEntryModify";
import { toDecimal } from "@/lib/domain/computations";
import { utcDayRange } from "@/lib/domain/dateRange";
import { capitalizeName } from "@/lib/domain/format";
import {
  commissionAmount,
  displayExecutiveName,
  normalizeExecutiveKey,
} from "@/lib/domain/salesCommission";
import { forgetMemo } from "@/lib/memoryCache";
import { prisma } from "@/lib/prisma";

const SALES_COMMISSION_PAGE_KEY = "reports-sales-commission";

export type SalesCommissionProductFilter = "domestic" | "imported" | "";

export type SalesCommissionFilter = {
  dateFrom?: string;
  dateTo?: string;
  saleExecutive?: string;
  product?: SalesCommissionProductFilter;
};

export type SalesCommissionDispatchRow = {
  id: string;
  dispatchDate: string;
  dispatchNumber: string | null;
  poNumber: string;
  customerName: string;
  saleExecutive: string;
  quantity: string;
  saleRate: string | null;
  saleValue: string;
  commissionPerMt: string;
  commission: string;
};

export type SalesCommissionExecutiveRow = {
  saleExecutive: string;
  optionId: string | null;
  commissionPerMt: string;
  soldMt: string;
  saleValue: string;
  earned: string;
  paid: string;
  balance: string;
  dispatchCount: number;
};

export type SalesCommissionPaymentRow = {
  id: string;
  date: string;
  saleExecutive: string;
  amount: string;
  remarks: string;
  canEdit: boolean;
  canDelete: boolean;
};

export type SalesCommissionReport = {
  executives: SalesCommissionExecutiveRow[];
  dispatches: SalesCommissionDispatchRow[];
  payments: SalesCommissionPaymentRow[];
  totals: {
    soldMt: string;
    saleValue: string;
    earned: string;
    paid: string;
    balance: string;
    dispatchCount: number;
  };
  executiveOptions: { id: string; name: string; commissionPerMt: string }[];
};

export type SalesCommissionPaymentInput = {
  date: string;
  saleExecutive: string;
  amount: string | number;
  remarks?: string;
};

function parseDate(value: string): Date {
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    throw new Error("Date is required");
  }
  const date = new Date(`${trimmed}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) throw new Error("Invalid date");
  return date;
}

function revalidateCommissionPaths() {
  revalidatePath("/reports/sales/commission");
  revalidatePath("/reports/sales");
  forgetMemo("opts:sale-executives");
}

function staffCreatorId(access: Exclude<Access, { kind: "none" }>) {
  return access.kind === "staff" ? access.id : null;
}

function decimalString(value: Decimal): string {
  return value.toFixed();
}

function moneyString(value: Decimal): string {
  return value.toDecimalPlaces(2).toFixed(2);
}

export async function getSalesCommissionReport(
  filter: SalesCommissionFilter = {},
): Promise<SalesCommissionReport> {
  const access = await requirePage(SALES_COMMISSION_PAGE_KEY);

  const dateFrom = filter.dateFrom?.trim() || undefined;
  const dateTo = filter.dateTo?.trim() || undefined;
  const executiveFilter = filter.saleExecutive?.trim() || "";
  const productFilter =
    filter.product === "domestic" || filter.product === "imported"
      ? filter.product
      : "";
  const dateRange = utcDayRange(dateFrom, dateTo);

  const dispatchWhere: Prisma.DispatchWhereInput = {};
  if (dateRange) dispatchWhere.dispatchDate = dateRange;

  const orderWhere: Prisma.OrderWhereInput = {};
  if (executiveFilter) {
    orderWhere.customer = {
      saleExecutive: { equals: executiveFilter, mode: "insensitive" },
    };
  }
  if (productFilter === "domestic") {
    orderWhere.qualityClass = { domestic: true };
  } else if (productFilter === "imported") {
    orderWhere.qualityClass = { domestic: false };
  }
  if (Object.keys(orderWhere).length > 0) {
    dispatchWhere.order = orderWhere;
  }

  const paymentWhere: Prisma.SalesCommissionPaymentWhereInput = {};
  if (dateRange) paymentWhere.date = dateRange;
  if (executiveFilter) {
    paymentWhere.saleExecutive = {
      equals: executiveFilter,
      mode: "insensitive",
    };
  }

  const [dispatches, payments, options] = await Promise.all([
    prisma.dispatch.findMany({
      where: dispatchWhere,
      select: {
        id: true,
        dispatchDate: true,
        dispatchNumber: true,
        poNumber: true,
        dispatchedQuantity: true,
        order: {
          select: {
            finalRate: true,
            rate: true,
            customer: {
              select: { name: true, saleExecutive: true },
            },
          },
        },
      },
      orderBy: [{ dispatchDate: "desc" }, { createdAt: "desc" }],
    }),
    prisma.salesCommissionPayment.findMany({
      where: paymentWhere,
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    }),
    prisma.saleExecutiveOption.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, commissionPerMt: true },
    }),
  ]);

  const rateByExec = new Map<string, { id: string; rate: Decimal; name: string }>();
  for (const option of options) {
    rateByExec.set(normalizeExecutiveKey(option.name), {
      id: option.id,
      rate: option.commissionPerMt,
      name: option.name,
    });
  }

  type Agg = {
    saleExecutive: string;
    optionId: string | null;
    commissionPerMt: Decimal;
    soldMt: Decimal;
    saleValue: Decimal;
    earned: Decimal;
    paid: Decimal;
    dispatchCount: number;
  };

  const byExec = new Map<string, Agg>();

  function ensureExec(rawName: string | null | undefined): Agg {
    const display = displayExecutiveName(rawName);
    const key = normalizeExecutiveKey(rawName) || "__unassigned__";
    const existing = byExec.get(key);
    if (existing) return existing;
    const option = rateByExec.get(normalizeExecutiveKey(rawName));
    const created: Agg = {
      saleExecutive: option?.name ?? display,
      optionId: option?.id ?? null,
      commissionPerMt: option?.rate ?? new Decimal(0),
      soldMt: new Decimal(0),
      saleValue: new Decimal(0),
      earned: new Decimal(0),
      paid: new Decimal(0),
      dispatchCount: 0,
    };
    byExec.set(key, created);
    return created;
  }

  // Seed configured executives so rates show even with no dispatches in range.
  for (const option of options) {
    if (
      executiveFilter &&
      normalizeExecutiveKey(option.name) !== normalizeExecutiveKey(executiveFilter)
    ) {
      continue;
    }
    ensureExec(option.name);
  }

  const dispatchRows: SalesCommissionDispatchRow[] = [];

  for (const row of dispatches) {
    const saleExecutive = row.order.customer.saleExecutive;
    const agg = ensureExec(saleExecutive);
    const qty = row.dispatchedQuantity;
    const saleRate = row.order.finalRate ?? row.order.rate;
    const saleValue =
      saleRate != null ? qty.mul(saleRate).toDecimalPlaces(2) : new Decimal(0);
    const commission = commissionAmount(qty, agg.commissionPerMt);

    agg.soldMt = agg.soldMt.plus(qty);
    agg.saleValue = agg.saleValue.plus(saleValue);
    agg.earned = agg.earned.plus(commission);
    agg.dispatchCount += 1;

    dispatchRows.push({
      id: row.id,
      dispatchDate: row.dispatchDate.toISOString().slice(0, 10),
      dispatchNumber: row.dispatchNumber,
      poNumber: row.poNumber,
      customerName: row.order.customer.name,
      saleExecutive: agg.saleExecutive,
      quantity: decimalString(qty),
      saleRate: saleRate != null ? decimalString(saleRate) : null,
      saleValue: moneyString(saleValue),
      commissionPerMt: decimalString(agg.commissionPerMt),
      commission: moneyString(commission),
    });
  }

  for (const payment of payments) {
    const agg = ensureExec(payment.saleExecutive);
    agg.paid = agg.paid.plus(payment.amount);
  }

  const executives: SalesCommissionExecutiveRow[] = [...byExec.values()]
    .map((agg) => ({
      saleExecutive: agg.saleExecutive,
      optionId: agg.optionId,
      commissionPerMt: decimalString(agg.commissionPerMt),
      soldMt: decimalString(agg.soldMt),
      saleValue: moneyString(agg.saleValue),
      earned: moneyString(agg.earned),
      paid: moneyString(agg.paid),
      balance: moneyString(agg.earned.minus(agg.paid)),
      dispatchCount: agg.dispatchCount,
    }))
    .sort((a, b) => {
      const earnedDiff = Number(b.earned) - Number(a.earned);
      if (earnedDiff !== 0) return earnedDiff;
      return a.saleExecutive.localeCompare(b.saleExecutive);
    });

  const totals = executives.reduce(
    (acc, row) => {
      acc.soldMt = acc.soldMt.plus(row.soldMt);
      acc.saleValue = acc.saleValue.plus(row.saleValue);
      acc.earned = acc.earned.plus(row.earned);
      acc.paid = acc.paid.plus(row.paid);
      acc.dispatchCount += row.dispatchCount;
      return acc;
    },
    {
      soldMt: new Decimal(0),
      saleValue: new Decimal(0),
      earned: new Decimal(0),
      paid: new Decimal(0),
      dispatchCount: 0,
    },
  );

  const paymentRows: SalesCommissionPaymentRow[] = payments.map((row) => {
    const canModify = canModifySameDayEntry(access, row);
    return {
      id: row.id,
      date: row.date.toISOString().slice(0, 10),
      saleExecutive: row.saleExecutive,
      amount: moneyString(row.amount),
      remarks: row.remarks,
      canEdit: canModify,
      canDelete: canModify,
    };
  });

  return {
    executives,
    dispatches: dispatchRows,
    payments: paymentRows,
    totals: {
      soldMt: decimalString(totals.soldMt),
      saleValue: moneyString(totals.saleValue),
      earned: moneyString(totals.earned),
      paid: moneyString(totals.paid),
      balance: moneyString(totals.earned.minus(totals.paid)),
      dispatchCount: totals.dispatchCount,
    },
    executiveOptions: options.map((option) => ({
      id: option.id,
      name: option.name,
      commissionPerMt: decimalString(option.commissionPerMt),
    })),
  };
}

export async function updateSalesCommissionRate(
  optionId: string,
  commissionPerMt: string | number,
) {
  await requirePage(SALES_COMMISSION_PAGE_KEY);
  const id = optionId.trim();
  if (!id) throw new Error("Sales executive is required");

  const rate = toDecimal(commissionPerMt);
  if (!rate.isFinite() || rate.lt(0)) {
    throw new Error("Commission rate must be zero or greater");
  }

  await prisma.saleExecutiveOption.update({
    where: { id },
    data: { commissionPerMt: rate.toDecimalPlaces(3) },
  });

  revalidateCommissionPaths();
  return { ok: true as const };
}

function validatePaymentInput(input: SalesCommissionPaymentInput) {
  const saleExecutive =
    capitalizeName(input.saleExecutive) ?? input.saleExecutive.trim();
  if (!saleExecutive) throw new Error("Sales executive is required");
  const amount = toDecimal(input.amount);
  if (!amount.isFinite() || amount.lte(0)) {
    throw new Error("Amount must be greater than zero");
  }
  return {
    date: parseDate(input.date),
    saleExecutive,
    amount: amount.toDecimalPlaces(2),
    remarks: (input.remarks ?? "").trim(),
  };
}

export async function createSalesCommissionPayment(
  input: SalesCommissionPaymentInput,
) {
  const access = await requirePage(SALES_COMMISSION_PAGE_KEY);
  const data = validatePaymentInput(input);

  const row = await prisma.salesCommissionPayment.create({
    data: {
      ...data,
      createdByStaffId: staffCreatorId(access),
    },
  });

  revalidateCommissionPaths();
  return { id: row.id };
}

export async function updateSalesCommissionPayment(
  id: string,
  input: SalesCommissionPaymentInput,
) {
  const access = await requirePage(SALES_COMMISSION_PAGE_KEY);
  const existing = await prisma.salesCommissionPayment.findUnique({
    where: { id },
  });
  if (!existing) throw new Error("Payment not found");
  assertCanModifySameDayEntry(access, existing, "edit", "commission payment");

  const data = validatePaymentInput(input);
  await prisma.salesCommissionPayment.update({
    where: { id },
    data,
  });

  revalidateCommissionPaths();
  return { id };
}

export async function deleteSalesCommissionPayment(id: string) {
  const access = await requirePage(SALES_COMMISSION_PAGE_KEY);
  const existing = await prisma.salesCommissionPayment.findUnique({
    where: { id },
  });
  if (!existing) throw new Error("Payment not found");
  assertCanModifySameDayEntry(access, existing, "delete", "commission payment");

  await prisma.salesCommissionPayment.delete({ where: { id } });
  revalidateCommissionPaths();
  return { ok: true as const };
}
