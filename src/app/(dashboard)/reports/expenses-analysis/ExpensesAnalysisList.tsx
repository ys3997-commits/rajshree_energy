"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { TableDownloadButtons } from "@/components/TableDownloadButtons";
import type { ExpensesAnalysisSummaryRow } from "@/lib/actions/expensesAnalysis";
import { formatAmount, formatSaleOrderMt } from "@/lib/domain/format";
import { ExpensesDateFilters } from "./ExpensesDateFilters";
import { expensesRangeHref } from "./expensesRange";

type SortKey =
  | "name"
  | "amount"
  | "pctOfTotal"
  | "amountPerSaleMt"
  | "averageExpenses";
type SortDir = "asc" | "desc";

function numericValue(value: string | number | null | undefined): number {
  if (value == null || value === "") return 0;
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function sortIndicator(active: boolean, dir: SortDir): string {
  if (!active) return "";
  return dir === "asc" ? " ↑" : " ↓";
}

function formatPerMt(value: string | null): string {
  if (value == null || value === "") return "—";
  return formatAmount(value);
}

function formatPct(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return `${value.toFixed(1)}%`;
}

function detailHref(id: string, dateFrom: string, dateTo: string): string {
  return expensesRangeHref(`/reports/expenses-analysis/${id}`, dateFrom, dateTo);
}

export function ExpensesAnalysisList({
  rows,
  saleQuantity,
  averageExpensesTotal,
  dateFrom,
  dateTo,
}: {
  rows: ExpensesAnalysisSummaryRow[];
  saleQuantity: string;
  /** Lifetime total expenses ÷ lifetime sale qty (app start → today). */
  averageExpensesTotal: string | null;
  dateFrom: string;
  dateTo: string;
}) {
  const [sortKey, setSortKey] = useState<SortKey>("name");
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  const [query, setQuery] = useState("");

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
      return;
    }
    setSortKey(key);
    setSortDir(key === "name" ? "asc" : "desc");
  }

  const matched = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q
      ? rows.filter((row) => row.name.toLowerCase().includes(q))
      : rows;
  }, [rows, query]);

  const filteredTotalAmount = useMemo(
    () =>
      matched
        .reduce((sum, row) => sum + numericValue(row.amount), 0)
        .toFixed(2),
    [matched],
  );

  const filtered = useMemo(() => {
    const total = numericValue(filteredTotalAmount);
    const withPct = matched.map((row) => ({
      ...row,
      pctOfTotal:
        total === 0 ? null : (numericValue(row.amount) / total) * 100,
    }));
    const dir = sortDir === "asc" ? 1 : -1;
    return [...withPct].sort((a, b) => {
      if (sortKey === "name") return a.name.localeCompare(b.name) * dir;
      if (sortKey === "pctOfTotal") {
        return ((a.pctOfTotal ?? 0) - (b.pctOfTotal ?? 0)) * dir;
      }
      if (sortKey === "amountPerSaleMt") {
        return (
          (numericValue(a.amountPerSaleMt) - numericValue(b.amountPerSaleMt)) *
          dir
        );
      }
      if (sortKey === "averageExpenses") {
        return (
          (numericValue(a.averageExpenses) - numericValue(b.averageExpenses)) *
          dir
        );
      }
      return (numericValue(a.amount) - numericValue(b.amount)) * dir;
    });
  }, [matched, filteredTotalAmount, sortKey, sortDir]);

  const filteredExpensesPmt = useMemo(() => {
    const qty = numericValue(saleQuantity);
    if (qty <= 0) return null;
    return (numericValue(filteredTotalAmount) / qty).toFixed(2);
  }, [filteredTotalAmount, saleQuantity]);

  const exportColumns = [
    { key: "expenses", header: "Expenses" },
    { key: "amount", header: "Amount", align: "right" as const },
    { key: "pctOfTotal", header: "% of total", align: "right" as const },
    {
      key: "amountPerSaleMt",
      header: "Expenses PMT",
      align: "right" as const,
    },
    {
      key: "averageExpenses",
      header: "Average Expenses",
      align: "right" as const,
    },
  ];

  const exportRows = useMemo(
    () =>
      filtered.map((row) => ({
        expenses: row.name,
        amount: formatAmount(row.amount),
        pctOfTotal: formatPct(row.pctOfTotal),
        amountPerSaleMt: formatPerMt(row.amountPerSaleMt),
        averageExpenses: formatPerMt(row.averageExpenses),
      })),
    [filtered],
  );

  return (
    <div className="page-stack">
      <div className="page-header">
        <div>
          <p className="page-eyebrow">
            <Link href="/reports">Report</Link>
            <span aria-hidden="true"> · </span>
            Analysis
          </p>
          <h1 className="page-title">Expenses Analysis</h1>
        </div>
        <div className="detail-stat-row">
          <div className="detail-stat">
            <span className="detail-stat-label">Sale quantity</span>
            <span className="detail-stat-value">
              {formatSaleOrderMt(saleQuantity)}
            </span>
          </div>
          <div className="detail-stat">
            <span className="detail-stat-label">Total amount</span>
            <span className="detail-stat-value">
              {formatAmount(filteredTotalAmount)}
            </span>
          </div>
          <div
            className="detail-stat"
            title="Total expenses ÷ sale quantity for the date range"
          >
            <span className="detail-stat-label">Total Expenses PMT</span>
            <span className="detail-stat-value">
              {formatPerMt(filteredExpensesPmt)}
            </span>
          </div>
        </div>
      </div>

      <div className="filters">
        <ExpensesDateFilters
          basePath="/reports/expenses-analysis"
          dateFrom={dateFrom}
          dateTo={dateTo}
        />
        <label>
          Search
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Expense name"
            aria-label="Search expenses"
          />
        </label>
        <TableDownloadButtons
          title="Expenses analysis"
          filenameBase="expenses-analysis"
          columns={exportColumns}
          rows={exportRows}
        />
      </div>

      {filtered.length === 0 ? (
        <p className="home-empty">
          {rows.length === 0
            ? "No expenses in this date range."
            : "No expenses match your search."}
        </p>
      ) : (
        <div className="table-wrap">
          <div className="table-h-scroll">
            <table className="data expenses-analysis-table">
              <thead>
                <tr>
                  <th>
                    <button
                      type="button"
                      className="th-sort"
                      onClick={() => toggleSort("name")}
                    >
                      Expenses
                      {sortIndicator(sortKey === "name", sortDir)}
                    </button>
                  </th>
                  <th className="cell-num">
                    <button
                      type="button"
                      className="th-sort"
                      onClick={() => toggleSort("amount")}
                    >
                      Amount
                      {sortIndicator(sortKey === "amount", sortDir)}
                    </button>
                  </th>
                  <th className="cell-num">
                    <button
                      type="button"
                      className="th-sort"
                      onClick={() => toggleSort("pctOfTotal")}
                    >
                      % of total
                      {sortIndicator(sortKey === "pctOfTotal", sortDir)}
                    </button>
                  </th>
                  <th
                    className="cell-num"
                    title="Expense amount ÷ sale quantity"
                  >
                    <button
                      type="button"
                      className="th-sort"
                      onClick={() => toggleSort("amountPerSaleMt")}
                    >
                      Expenses PMT
                      {sortIndicator(sortKey === "amountPerSaleMt", sortDir)}
                    </button>
                  </th>
                  <th
                    className="cell-num"
                    title="Lifetime expense (app start → today) ÷ lifetime sale quantity"
                  >
                    <button
                      type="button"
                      className="th-sort"
                      onClick={() => toggleSort("averageExpenses")}
                    >
                      Average Expenses
                      {sortIndicator(sortKey === "averageExpenses", sortDir)}
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <Link
                        href={detailHref(row.id, dateFrom, dateTo)}
                        className="btn-link"
                      >
                        {row.name}
                      </Link>
                    </td>
                    <td className="cell-num">{formatAmount(row.amount)}</td>
                    <td className="cell-num">{formatPct(row.pctOfTotal)}</td>
                    <td className="cell-num">
                      {formatPerMt(row.amountPerSaleMt)}
                    </td>
                    <td className="cell-num">
                      {formatPerMt(row.averageExpenses)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="expenses-total-row">
                  <td>
                    <strong>Total</strong>
                  </td>
                  <td className="cell-num">
                    <strong>{formatAmount(filteredTotalAmount)}</strong>
                  </td>
                  <td className="cell-num">
                    <strong>100%</strong>
                  </td>
                  <td className="cell-num">
                    <strong>{formatPerMt(filteredExpensesPmt)}</strong>
                  </td>
                  <td className="cell-num">
                    <strong>{formatPerMt(averageExpensesTotal)}</strong>
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
