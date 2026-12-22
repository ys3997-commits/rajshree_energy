"use client";

import { useMemo, useState } from "react";
import { TableDownloadButtons } from "@/components/TableDownloadButtons";
import type { TransportDebitNoteRow } from "@/lib/actions/transportDebitNote";
import {
  capitalizeName,
  formatAmount,
  formatBankAmount,
  formatDateDdMmYyyy,
  formatDispatchMt,
  formatLorryNumber,
} from "@/lib/domain/format";
import { displayDispatchNumber } from "@/lib/domain/dispatchNumbers";

function distinctTrimmed(values: Array<string | null | undefined>): string[] {
  const names = new Set<string>();
  for (const value of values) {
    if (value?.trim()) names.add(value.trim());
  }
  return [...names].sort((a, b) => a.localeCompare(b));
}

function amountText(value: string | null): string {
  return value != null ? formatBankAmount(value) : "—";
}

function sumValues(values: Array<string | null>): number | null {
  let total = 0;
  let any = false;
  for (const value of values) {
    if (value == null || value === "") continue;
    const amount = Number(value);
    if (!Number.isFinite(amount)) continue;
    total += amount;
    any = true;
  }
  return any ? total : null;
}

export function TransportDebitNoteClient({
  initialRows,
}: {
  initialRows: TransportDebitNoteRow[];
}) {
  const [customerFilter, setCustomerFilter] = useState("");
  const [transporterFilter, setTransporterFilter] = useState("");
  const [dateStart, setDateStart] = useState("");
  const [dateEnd, setDateEnd] = useState("");

  const customerOptions = useMemo(
    () => distinctTrimmed(initialRows.map((row) => row.customerName)),
    [initialRows],
  );
  const transporterOptions = useMemo(
    () => distinctTrimmed(initialRows.map((row) => row.transporterName)),
    [initialRows],
  );

  const hasActiveFilters = Boolean(
    customerFilter || transporterFilter || dateStart || dateEnd,
  );

  const filtered = useMemo(() => {
    return initialRows.filter((row) => {
      if (
        customerFilter &&
        (row.customerName?.trim() ?? "") !== customerFilter
      ) {
        return false;
      }
      if (
        transporterFilter &&
        (row.transporterName?.trim() ?? "") !== transporterFilter
      ) {
        return false;
      }
      if (dateStart && row.dispatchDate < dateStart) return false;
      if (dateEnd && row.dispatchDate > dateEnd) return false;
      return true;
    });
  }, [initialRows, customerFilter, transporterFilter, dateStart, dateEnd]);

  const totals = useMemo(() => {
    return {
      diffQty: sumValues(filtered.map((row) => row.diffQty)),
      debitFreightAmount: sumValues(
        filtered.map((row) => row.debitFreightAmount),
      ),
      debitCoalAmount: sumValues(filtered.map((row) => row.debitCoalAmount)),
      debitTotalAmount: sumValues(filtered.map((row) => row.debitTotalAmount)),
    };
  }, [filtered]);

  const exportColumns = [
    { key: "dispatchNumber", header: "Dispatch No" },
    { key: "date", header: "Date" },
    { key: "saleInvoice", header: "Sale Invoice" },
    { key: "customer", header: "Customer Name" },
    { key: "portName", header: "Loading Place" },
    { key: "transporter", header: "Transporter Name" },
    { key: "freightPerTon", header: "Freight PMT", align: "right" as const },
    { key: "lorryNumber", header: "Lorry Number" },
    { key: "loadingWeight", header: "Loaded Qty", align: "right" as const },
    { key: "receivingWeight", header: "Unloaded Qty", align: "right" as const },
    { key: "shortageQty", header: "Shortage Qty", align: "right" as const },
    {
      key: "transporterInvoiceQty",
      header: "Transporter Invoice Qty",
      align: "right" as const,
    },
    { key: "diffQty", header: "Diff Qty", align: "right" as const },
    {
      key: "debitFreightAmount",
      header: "Debit Freight Amount",
      align: "right" as const,
    },
    {
      key: "debitCoalAmount",
      header: "Debit Coal Amount",
      align: "right" as const,
    },
    {
      key: "debitTotalAmount",
      header: "Debit Total Amount",
      align: "right" as const,
    },
  ];

  const exportRows = filtered.map((row) => ({
    dispatchNumber: displayDispatchNumber(row.dispatchNumber),
    date: formatDateDdMmYyyy(row.dispatchDate),
    saleInvoice: row.saleInvoiceNumber ?? "—",
    lorryNumber: formatLorryNumber(row.lorryNumber) ?? "—",
    loadingWeight: formatDispatchMt(row.loadingWeight),
    receivingWeight: formatDispatchMt(row.receivingWeight),
    shortageQty: formatDispatchMt(row.shortageQty),
    transporterInvoiceQty: formatDispatchMt(row.transporterInvoiceQty),
    diffQty: formatDispatchMt(row.diffQty),
    customer: row.customerName
      ? (capitalizeName(row.customerName) ?? row.customerName)
      : "—",
    portName: row.portName ?? "—",
    transporter: row.transporterName
      ? (capitalizeName(row.transporterName) ?? row.transporterName)
      : "—",
    freightPerTon:
      row.freightPerTon != null ? formatAmount(row.freightPerTon) : "—",
    debitFreightAmount: amountText(row.debitFreightAmount),
    debitCoalAmount: amountText(row.debitCoalAmount),
    debitTotalAmount: amountText(row.debitTotalAmount),
  }));

  return (
    <div>
      <form className="filters" onSubmit={(e) => e.preventDefault()}>
        <label>
          Customer
          <select
            value={customerFilter}
            onChange={(e) => setCustomerFilter(e.target.value)}
          >
            <option value="">All</option>
            {customerOptions.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Transporter Name
          <select
            value={transporterFilter}
            onChange={(e) => setTransporterFilter(e.target.value)}
          >
            <option value="">All</option>
            {transporterOptions.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Date Start
          <input
            type="date"
            lang="en-GB"
            className="field-input"
            value={dateStart}
            max={dateEnd || undefined}
            onChange={(e) => setDateStart(e.target.value)}
          />
        </label>
        <label>
          Date End
          <input
            type="date"
            lang="en-GB"
            className="field-input"
            value={dateEnd}
            min={dateStart || undefined}
            onChange={(e) => setDateEnd(e.target.value)}
          />
        </label>
        {hasActiveFilters ? (
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              setCustomerFilter("");
              setTransporterFilter("");
              setDateStart("");
              setDateEnd("");
            }}
          >
            Clear
          </button>
        ) : null}
        <TableDownloadButtons
          title="Transport Debit Note"
          filenameBase="transport-debit-note"
          columns={exportColumns}
          rows={exportRows}
        />
      </form>

      {filtered.length > 0 ? (
        <div className="detail-stat-row transport-due-totals">
          <div className="detail-stat">
            <span className="detail-stat-label">Diff Qty</span>
            <span className="detail-stat-value">
              {formatDispatchMt(totals.diffQty)}
            </span>
          </div>
          <div className="detail-stat">
            <span className="detail-stat-label">Debit Freight Amount</span>
            <span className="detail-stat-value">
              {amountText(
                totals.debitFreightAmount == null
                  ? null
                  : String(totals.debitFreightAmount),
              )}
            </span>
          </div>
          <div className="detail-stat">
            <span className="detail-stat-label">Debit Coal Amount</span>
            <span className="detail-stat-value">
              {amountText(
                totals.debitCoalAmount == null
                  ? null
                  : String(totals.debitCoalAmount),
              )}
            </span>
          </div>
          <div className="detail-stat">
            <span className="detail-stat-label">Debit Total Amount</span>
            <span className="detail-stat-value">
              {amountText(
                totals.debitTotalAmount == null
                  ? null
                  : String(totals.debitTotalAmount),
              )}
            </span>
          </div>
        </div>
      ) : null}

      <div className="table-wrap">
        <table className="data transport-debit-note-table">
          <colgroup>
            <col />
            <col />
            <col />
            <col />
            <col />
            <col />
            <col />
            <col />
            <col className="debit-note-qty" />
            <col className="debit-note-qty" />
            <col className="debit-note-qty" />
            <col className="debit-note-qty" />
            <col className="debit-note-qty" />
            <col />
            <col />
            <col />
          </colgroup>
          <thead>
            <tr>
              <th>Dispatch No</th>
              <th>Date</th>
              <th>Sale Invoice</th>
              <th>Customer Name</th>
              <th>Loading Place</th>
              <th>Transporter Name</th>
              <th className="cell-num">Freight PMT</th>
              <th>Lorry Number</th>
              <th className="cell-num">Loaded Qty</th>
              <th className="cell-num">Unloaded Qty</th>
              <th className="cell-num debit-note-qty">Shortage Qty</th>
              <th className="cell-num debit-note-invoice-qty">
                Transporter
                <br />
                Invoice Qty
              </th>
              <th className="cell-num">Diff Qty</th>
              <th className="cell-num">Debit Freight Amount</th>
              <th className="cell-num">Debit Coal Amount</th>
              <th className="cell-num">Debit Total Amount</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((row) => {
              const lorry = formatLorryNumber(row.lorryNumber);
              return (
                <tr key={row.id}>
                  <td>{displayDispatchNumber(row.dispatchNumber)}</td>
                  <td>{formatDateDdMmYyyy(row.dispatchDate)}</td>
                  <td className={row.saleInvoiceNumber ? undefined : "cell-center"}>
                    {row.saleInvoiceNumber ?? "—"}
                  </td>
                  <td
                    className={row.customerName ? undefined : "cell-center"}
                    title={row.customerName ?? undefined}
                  >
                    {row.customerName
                      ? (capitalizeName(row.customerName) ?? row.customerName)
                      : "—"}
                  </td>
                  <td className={row.portName ? undefined : "cell-center"}>
                    {row.portName ?? "—"}
                  </td>
                  <td
                    className={row.transporterName ? undefined : "cell-center"}
                    title={row.transporterName ?? undefined}
                  >
                    {row.transporterName
                      ? (capitalizeName(row.transporterName) ??
                        row.transporterName)
                      : "—"}
                  </td>
                  <td className="cell-num">
                    {row.freightPerTon != null
                      ? formatAmount(row.freightPerTon)
                      : "—"}
                  </td>
                  <td className={lorry ? undefined : "cell-center"}>
                    {lorry ?? "—"}
                  </td>
                  <td className="cell-num">
                    {formatDispatchMt(row.loadingWeight)}
                  </td>
                  <td className="cell-num">
                    {formatDispatchMt(row.receivingWeight)}
                  </td>
                  <td
                    className={
                      row.shortageQty != null
                        ? "cell-num debit-note-qty"
                        : "cell-center debit-note-qty"
                    }
                  >
                    {formatDispatchMt(row.shortageQty)}
                  </td>
                  <td className="cell-num debit-note-qty">
                    {formatDispatchMt(row.transporterInvoiceQty)}
                  </td>
                  <td className="cell-num">{formatDispatchMt(row.diffQty)}</td>
                  <td
                    className={
                      row.debitFreightAmount != null ? "cell-num" : "cell-center"
                    }
                  >
                    {amountText(row.debitFreightAmount)}
                  </td>
                  <td
                    className={
                      row.debitCoalAmount != null ? "cell-num" : "cell-center"
                    }
                  >
                    {amountText(row.debitCoalAmount)}
                  </td>
                  <td
                    className={
                      row.debitTotalAmount != null ? "cell-num" : "cell-center"
                    }
                  >
                    {amountText(row.debitTotalAmount)}
                  </td>
                </tr>
              );
            })}
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={16}>
                  {initialRows.length === 0
                    ? "No debit note rows."
                    : "No rows match these filters."}
                </td>
              </tr>
            ) : null}
          </tbody>
          {filtered.length > 0 ? (
            <tfoot>
              <tr>
                <td>Total</td>
                <td colSpan={11} />
                <td className="cell-num">{formatDispatchMt(totals.diffQty)}</td>
                <td className="cell-num">
                  {amountText(
                    totals.debitFreightAmount == null
                      ? null
                      : String(totals.debitFreightAmount),
                  )}
                </td>
                <td className="cell-num">
                  {amountText(
                    totals.debitCoalAmount == null
                      ? null
                      : String(totals.debitCoalAmount),
                  )}
                </td>
                <td className="cell-num">
                  {amountText(
                    totals.debitTotalAmount == null
                      ? null
                      : String(totals.debitTotalAmount),
                  )}
                </td>
              </tr>
            </tfoot>
          ) : null}
        </table>
      </div>
    </div>
  );
}
