"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { TableDownloadButtons } from "@/components/TableDownloadButtons";
import type { ExpensesAnalysisDetailRow } from "@/lib/actions/expensesAnalysis";
import {
  formatAmount,
  formatDateDdMmYyyy,
  formatSaleOrderMt,
} from "@/lib/domain/format";
import { ExpensesDateFilters } from "../ExpensesDateFilters";
import { expensesRangeHref } from "../expensesRange";

type SortKey = "date" | "amount";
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

function listHref(dateFrom: string, dateTo: string): string {
  return expensesRangeHref("/reports/expenses-analysis", dateFrom, dateTo);
}

export function ExpensesAnalysisDetail({
  expense,
  rows,
  totalAmount,
  saleQuantity,
  expensesPerSaleMt,
  dateFrom,
  dateTo,
}: {
  expense: { id: string; name: string };
  rows: ExpensesAnalysisDetailRow[];
  totalAmount: string;
  saleQuantity: string;
  expensesPerSaleMt: string | null;
  dateFrom: string;
  dateTo: string;
}) {
  const [sortKey, setSortKey] = useState<SortKey | null>(null);
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
      return;
    }
    setSortKey(key);
    setSortDir("desc");
  }

  const sorted = useMemo(() => {
    if (!sortKey) return rows;
    const dir = sortDir === "asc" ? 1 : -1;
    return [...rows].sort((a, b) => {
      if (sortKey === "date") return a.date.localeCompare(b.date) * dir;
      return (numericValue(a.amount) - numericValue(b.amount)) * dir;
    });
  }, [rows, sortKey, sortDir]);

  const exportColumns = [
    { key: "date", header: "Date" },
    { key: "expenses", header: "Expenses" },
    { key: "amount", header: "Amount", align: "right" as const },
    { key: "particular", header: "Particular" },
    { key: "account", header: "Account" },
  ];

  const exportRows = useMemo(
    () =>
      sorted.map((row) => ({
        date: formatDateDdMmYyyy(row.date),
        expenses: row.expenseName,
        amount: formatAmount(row.amount),
        particular: row.particular,
        account: row.paidAccountName,
      })),
    [sorted],
  );

  return (
    <div className="page-stack">
      <div className="page-header">
        <div>
          <p className="page-eyebrow">
            <Link href={listHref(dateFrom, dateTo)}>Expenses Analysis</Link>
            <span aria-hidden="true"> · </span>
            Detail
          </p>
          <h1 className="page-title">{expense.name}</h1>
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
              {formatAmount(totalAmount)}
            </span>
          </div>
          <div
            className="detail-stat"
            title="This expense total ÷ sale quantity for the date range"
          >
            <span className="detail-stat-label">Expenses PMT</span>
            <span className="detail-stat-value">
              {formatPerMt(expensesPerSaleMt)}
            </span>
          </div>
        </div>
      </div>

      <div className="filters">
        <ExpensesDateFilters
          basePath={`/reports/expenses-analysis/${expense.id}`}
          dateFrom={dateFrom}
          dateTo={dateTo}
        />
        <Link href={listHref(dateFrom, dateTo)} className="btn-link">
          ← All expenses
        </Link>
        <TableDownloadButtons
          title={`Expenses analysis — ${expense.name}`}
          filenameBase={`expenses-analysis-${expense.name}`}
          columns={exportColumns}
          rows={exportRows}
        />
      </div>

      {sorted.length === 0 ? (
        <p className="home-empty">No entries in this date range.</p>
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
                      onClick={() => toggleSort("date")}
                    >
                      Date
                      {sortIndicator(sortKey === "date", sortDir)}
                    </button>
                  </th>
                  <th>Expenses</th>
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
                </tr>
              </thead>
              <tbody>
                {sorted.map((row) => (
                  <tr key={row.id}>
                    <td>{formatDateDdMmYyyy(row.date)}</td>
                    <td title={row.particular || undefined}>
                      <div>{row.expenseName}</div>
                      {row.particular ? (
                        <div className="field-hint">{row.particular}</div>
                      ) : null}
                    </td>
                    <td className="cell-num">{formatAmount(row.amount)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="expenses-total-row">
                  <td colSpan={2}>
                    <strong>Total</strong>
                  </td>
                  <td className="cell-num">
                    <strong>{formatAmount(totalAmount)}</strong>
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
