"use server";

import { PaymentDirection } from "@/generated/prisma";
import { requirePage } from "@/lib/auth/access";
import { toDecimal } from "@/lib/domain/computations";
import { todayIsoDayIst, utcDayRange } from "@/lib/domain/dateRange";
import { formatBankAccountLabel } from "@/lib/domain/format";
import { prisma } from "@/lib/prisma";

const PAGE_KEY = "reports-expenses-analysis";

export type ExpensesAnalysisFilters = {
  dateFrom?: string;
  dateTo?: string;
};

export type ExpensesAnalysisSummaryRow = {
  id: string;
  name: string;
  amount: string;
  /** Amount ÷ filtered sale quantity (₹/MT); null when sale qty is 0. */
  amountPerSaleMt: string | null;
  /**
   * Average Expenses = lifetime expense (app start → today) ÷ lifetime sale qty.
   * Null when lifetime sale qty is 0.
   */
  averageExpenses: string | null;
  entryCount: number;
};

export type ExpensesAnalysisSummary = {
  rows: ExpensesAnalysisSummaryRow[];
  totalAmount: string;
  saleQuantity: string;
  /** Lifetime sale quantity (app start → today). */
  lifetimeSaleQuantity: string;
  /** Total filtered expenses ÷ filtered sale quantity. */
  totalExpensesPerSaleMt: string | null;
  /** Total lifetime expenses ÷ lifetime sale quantity. */
  averageExpenses: string | null;
};

export type ExpensesAnalysisDetailRow = {
  id: string;
  date: string;
  expenseName: string;
  amount: string;
  particular: string;
  paidAccountName: string;
  direction: "RECEIVED" | "SENT";
};

export type ExpensesAnalysisDetail = {
  expense: { id: string; name: string };
  rows: ExpensesAnalysisDetailRow[];
  totalAmount: string;
  saleQuantity: string;
  /** This expense total ÷ filtered sale quantity. */
  expensesPerSaleMt: string | null;
};

type DecimalValue = ReturnType<typeof toDecimal>;

function signedAmount(
  amount: { toString(): string },
  direction: PaymentDirection,
) {
  const value = toDecimal(amount);
  return direction === PaymentDirection.RECEIVED ? value.negated() : value;
}

function dateWhere(filters: ExpensesAnalysisFilters) {
  return utcDayRange(filters.dateFrom, filters.dateTo);
}

function isoDay(value: Date): string {
  return value.toISOString().slice(0, 10);
}

/** expenses ÷ sales quantity */
function divBySales(
  amount: DecimalValue,
  saleQuantity: DecimalValue,
): string | null {
  if (!saleQuantity.isFinite() || saleQuantity.lte(0)) return null;
  return amount.div(saleQuantity).toDecimalPlaces(2).toFixed(2);
}

async function saleQuantityInRange(
  filters: ExpensesAnalysisFilters,
): Promise<DecimalValue> {
  const date = dateWhere(filters);
  const agg = await prisma.dispatch.aggregate({
    where: date ? { dispatchDate: date } : undefined,
    _sum: { dispatchedQuantity: true },
  });
  return toDecimal(agg._sum.dispatchedQuantity ?? 0);
}

/**
 * App start = earliest dispatch or book-expense date; end = today (IST).
 */
async function appLifetimeFilters(): Promise<ExpensesAnalysisFilters> {
  const today = todayIsoDayIst();
  const [earliestDispatch, earliestExpense] = await Promise.all([
    prisma.dispatch.findFirst({
      orderBy: { dispatchDate: "asc" },
      select: { dispatchDate: true },
    }),
    prisma.bookExpense.findFirst({
      orderBy: { date: "asc" },
      select: { date: true },
    }),
  ]);

  let start = today;
  if (earliestDispatch) {
    const day = isoDay(earliestDispatch.dispatchDate);
    if (day < start) start = day;
  }
  if (earliestExpense) {
    const day = isoDay(earliestExpense.date);
    if (day < start) start = day;
  }

  return { dateFrom: start, dateTo: today };
}

function aggregateExpensesByCategory(
  rows: {
    amount: { toString(): string };
    direction: PaymentDirection;
    indirectExpense: { id: string; name: string };
  }[],
) {
  const byExpense = new Map<
    string,
    {
      id: string;
      name: string;
      amount: DecimalValue;
      entryCount: number;
    }
  >();

  let totalAmount = toDecimal("0");
  for (const row of rows) {
    const key = row.indirectExpense.id;
    const current = byExpense.get(key) ?? {
      id: row.indirectExpense.id,
      name: row.indirectExpense.name,
      amount: toDecimal("0"),
      entryCount: 0,
    };
    const signed = signedAmount(row.amount, row.direction);
    current.amount = current.amount.plus(signed);
    current.entryCount += 1;
    byExpense.set(key, current);
    totalAmount = totalAmount.plus(signed);
  }

  return { byExpense, totalAmount };
}

export async function listExpensesAnalysis(
  filters: ExpensesAnalysisFilters = {},
): Promise<ExpensesAnalysisSummary> {
  await requirePage(PAGE_KEY);

  const date = dateWhere(filters);
  const lifetimeFilters = await appLifetimeFilters();
  const lifetimeDate = dateWhere(lifetimeFilters);

  const [rows, saleQuantity, lifetimeRows, lifetimeSaleQuantity] =
    await Promise.all([
      prisma.bookExpense.findMany({
        where: date ? { date } : undefined,
        select: {
          amount: true,
          direction: true,
          indirectExpense: { select: { id: true, name: true } },
        },
      }),
      saleQuantityInRange(filters),
      prisma.bookExpense.findMany({
        where: lifetimeDate ? { date: lifetimeDate } : undefined,
        select: {
          amount: true,
          direction: true,
          indirectExpense: { select: { id: true, name: true } },
        },
      }),
      saleQuantityInRange(lifetimeFilters),
    ]);

  const filtered = aggregateExpensesByCategory(rows);
  const lifetime = aggregateExpensesByCategory(lifetimeRows);

  const summaryRows = [...filtered.byExpense.values()]
    .map((row) => {
      const lifetimeAmount =
        lifetime.byExpense.get(row.id)?.amount ?? toDecimal("0");
      return {
        id: row.id,
        name: row.name,
        amount: row.amount.toFixed(2),
        amountPerSaleMt: divBySales(row.amount, saleQuantity),
        averageExpenses: divBySales(lifetimeAmount, lifetimeSaleQuantity),
        entryCount: row.entryCount,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  return {
    rows: summaryRows,
    totalAmount: filtered.totalAmount.toFixed(2),
    saleQuantity: saleQuantity.toFixed(2),
    lifetimeSaleQuantity: lifetimeSaleQuantity.toFixed(2),
    totalExpensesPerSaleMt: divBySales(filtered.totalAmount, saleQuantity),
    averageExpenses: divBySales(lifetime.totalAmount, lifetimeSaleQuantity),
  };
}

export async function getExpensesAnalysisDetail(
  expenseId: string,
  filters: ExpensesAnalysisFilters = {},
): Promise<ExpensesAnalysisDetail | null> {
  await requirePage(PAGE_KEY);

  const id = expenseId.trim();
  if (!id) return null;

  const expense = await prisma.indirectExpenseOption.findUnique({
    where: { id },
    select: { id: true, name: true },
  });
  if (!expense) return null;

  const date = dateWhere(filters);
  const [rows, saleQuantity] = await Promise.all([
    prisma.bookExpense.findMany({
      where: {
        indirectExpenseId: expense.id,
        ...(date ? { date } : {}),
      },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      select: {
        id: true,
        date: true,
        amount: true,
        particular: true,
        direction: true,
        paidAccount: {
          select: { accountName: true, bankName: true },
        },
        indirectExpense: { select: { name: true } },
      },
    }),
    saleQuantityInRange(filters),
  ]);

  let total = toDecimal("0");
  const detailRows: ExpensesAnalysisDetailRow[] = rows.map((row) => {
    const signed = signedAmount(row.amount, row.direction);
    total = total.plus(signed);
    return {
      id: row.id,
      date: row.date.toISOString().slice(0, 10),
      expenseName: row.indirectExpense.name,
      amount: signed.toFixed(2),
      particular: row.particular,
      paidAccountName: formatBankAccountLabel(
        row.paidAccount.accountName,
        row.paidAccount.bankName,
      ),
      direction: row.direction,
    };
  });

  return {
    expense,
    rows: detailRows,
    totalAmount: total.toFixed(2),
    saleQuantity: saleQuantity.toFixed(2),
    expensesPerSaleMt: divBySales(total, saleQuantity),
  };
}
