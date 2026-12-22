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
import {
  displayDispatchNumber,
  parseDispatchSequence,
} from "@/lib/domain/dispatchNumbers";

type SortKey =
  | "dispatchNumber"
  | "date"
  | "saleInvoice"
  | "lorryNumber"
  | "customer"
  | "coalBasicPrice"
  | "portName"
  | "transporter"
  | "freightPerTon"
  | "loadingWeight"
  | "receivingWeight"
  | "shortageQty"
  | "transporterInvoiceQty"
  | "diffQty"
  | "debitFreightAmount"
  | "debitCoalAmount"
  | "debitTotalAmount";
type SortDir = "asc" | "desc";

const NUMBER_SORT_KEYS = new Set<SortKey>([
  "dispatchNumber",
  "coalBasicPrice",
  "freightPerTon",
  "loadingWeight",
  "receivingWeight",
  "shortageQty",
  "transporterInvoiceQty",
  "diffQty",
  "debitFreightAmount",
  "debitCoalAmount",
  "debitTotalAmount",
]);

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

function sortIndicator(active: boolean, dir: SortDir): string {
  if (!active) return "";
  return dir === "asc" ? " ↑" : " ↓";
}

function compareText(a: string | null | undefined, b: string | null | undefined): number {
  const left = a?.trim() ?? "";
  const right = b?.trim() ?? "";
  if (!left && !right) return 0;
  if (!left) return 1;
  if (!right) return -1;
  return left.localeCompare(right);
}

function compareNumber(
  a: string | number | null | undefined,
  b: string | number | null | undefined,
): number {
  const an = a == null || a === "" ? null : Number(a);
  const bn = b == null || b === "" ? null : Number(b);
  const aValid = an != null && Number.isFinite(an);
  const bValid = bn != null && Number.isFinite(bn);
  if (!aValid && !bValid) return 0;
  if (!aValid) return 1;
  if (!bValid) return -1;
  return an - bn;
}

function sortValue(row: TransportDebitNoteRow, key: SortKey): string | number | null {
  switch (key) {
    case "dispatchNumber":
      return parseDispatchSequence(row.dispatchNumber);
    case "date":
      return row.dispatchDate;
    case "saleInvoice":
      return row.saleInvoiceNumber;
    case "lorryNumber":
      return formatLorryNumber(row.lorryNumber);
    case "customer":
      return row.customerName;
    case "coalBasicPrice":
      return row.coalBasicPrice;
    case "portName":
      return row.portName;
    case "transporter":
      return row.transporterName;
    case "freightPerTon":
      return row.freightPerTon;
    case "loadingWeight":
      return row.loadingWeight;
    case "receivingWeight":
      return row.receivingWeight;
    case "shortageQty":
      return row.shortageQty;
    case "transporterInvoiceQty":
      return row.transporterInvoiceQty;
    case "diffQty":
      return row.diffQty;
    case "debitFreightAmount":
      return row.debitFreightAmount;
    case "debitCoalAmount":
      return row.debitCoalAmount;
    case "debitTotalAmount":
      return row.debitTotalAmount;
  }
}

function SortHeader({
  label,
  sortKey,
  activeKey,
  dir,
  numeric,
  onSort,
}: {
  label: [string] | [string, string];
  sortKey: SortKey;
  activeKey: SortKey | null;
  dir: SortDir;
  numeric?: boolean;
  onSort: (key: SortKey) => void;
}) {
  return (
    <th className={numeric ? "cell-num" : undefined}>
      <button
        type="button"
        className="th-sort"
        onClick={() => onSort(sortKey)}
      >
        {label[0]}
        {label[1] ? (
          <>
            <br />
            {label[1]}
          </>
        ) : null}
        {sortIndicator(activeKey === sortKey, dir)}
      </button>
    </th>
  );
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
  const [sortKey, setSortKey] = useState<SortKey | null>(null);
  const [sortDir, setSortDir] = useState<SortDir>("asc");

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

  const displayed = useMemo(() => {
    if (!sortKey) return filtered;
    const dir = sortDir === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      const left = sortValue(a, sortKey);
      const right = sortValue(b, sortKey);
      const cmp = NUMBER_SORT_KEYS.has(sortKey)
        ? compareNumber(left, right)
        : compareText(
            left == null ? null : String(left),
            right == null ? null : String(right),
          );
      if (cmp !== 0) return cmp * dir;
      return a.id.localeCompare(b.id);
    });
  }, [filtered, sortKey, sortDir]);

  const totals = useMemo(() => {
    return {
      diffQty: sumValues(displayed.map((row) => row.diffQty)),
      debitFreightAmount: sumValues(
        displayed.map((row) => row.debitFreightAmount),
      ),
      debitCoalAmount: sumValues(displayed.map((row) => row.debitCoalAmount)),
      debitTotalAmount: sumValues(displayed.map((row) => row.debitTotalAmount)),
    };
  }, [displayed]);

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
      return;
    }
    setSortKey(key);
    setSortDir(NUMBER_SORT_KEYS.has(key) || key === "date" ? "desc" : "asc");
  }

  const exportColumns = [
    { key: "dispatchNumber", header: "Dispatch No" },
    { key: "date", header: "Date" },
    { key: "saleInvoice", header: "Sale Invoice" },
    { key: "lorryNumber", header: "Lorry No" },
    { key: "customer", header: "Customer Name" },
    { key: "coalBasicPrice", header: "Coal Basic Price", align: "right" as const },
    { key: "portName", header: "Loading Place" },
    { key: "transporter", header: "Transporter Name" },
    { key: "freightPerTon", header: "Freight PMT", align: "right" as const },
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

  const exportRows = displayed.map((row) => ({
    dispatchNumber: displayDispatchNumber(row.dispatchNumber),
    date: formatDateDdMmYyyy(row.dispatchDate),
    saleInvoice: row.saleInvoiceNumber ?? "—",
    lorryNumber: formatLorryNumber(row.lorryNumber) ?? "—",
    customer: row.customerName
      ? (capitalizeName(row.customerName) ?? row.customerName)
      : "—",
    coalBasicPrice:
      row.coalBasicPrice != null ? formatAmount(row.coalBasicPrice) : "—",
    portName: row.portName ?? "—",
    transporter: row.transporterName
      ? (capitalizeName(row.transporterName) ?? row.transporterName)
      : "—",
    freightPerTon:
      row.freightPerTon != null ? formatAmount(row.freightPerTon) : "—",
    loadingWeight: formatDispatchMt(row.loadingWeight),
    receivingWeight: formatDispatchMt(row.receivingWeight),
    shortageQty: formatDispatchMt(row.shortageQty),
    transporterInvoiceQty: formatDispatchMt(row.transporterInvoiceQty),
    diffQty: formatDispatchMt(row.diffQty),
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

      {displayed.length > 0 ? (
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
            <col className="debit-note-dispatch" />
            <col className="debit-note-date" />
            <col className="debit-note-invoice" />
            <col className="debit-note-lorry" />
            <col className="debit-note-name" />
            <col className="debit-note-price" />
            <col className="debit-note-place" />
            <col className="debit-note-name" />
            <col className="debit-note-price" />
            <col className="debit-note-qty" />
            <col className="debit-note-qty" />
            <col className="debit-note-qty" />
            <col className="debit-note-qty" />
            <col className="debit-note-qty" />
            <col className="debit-note-amt" />
            <col className="debit-note-amt" />
            <col className="debit-note-amt" />
          </colgroup>
          <thead>
            <tr>
              <SortHeader
                label={["Dispatch", "No"]}
                sortKey="dispatchNumber"
                activeKey={sortKey}
                dir={sortDir}
                onSort={toggleSort}
              />
              <SortHeader
                label={["Date"]}
                sortKey="date"
                activeKey={sortKey}
                dir={sortDir}
                onSort={toggleSort}
              />
              <SortHeader
                label={["Sale", "Invoice"]}
                sortKey="saleInvoice"
                activeKey={sortKey}
                dir={sortDir}
                onSort={toggleSort}
              />
              <SortHeader
                label={["Lorry", "No"]}
                sortKey="lorryNumber"
                activeKey={sortKey}
                dir={sortDir}
                onSort={toggleSort}
              />
              <SortHeader
                label={["Customer", "Name"]}
                sortKey="customer"
                activeKey={sortKey}
                dir={sortDir}
                onSort={toggleSort}
              />
              <SortHeader
                label={["Coal Basic", "Price"]}
                sortKey="coalBasicPrice"
                activeKey={sortKey}
                dir={sortDir}
                numeric
                onSort={toggleSort}
              />
              <SortHeader
                label={["Loading", "Place"]}
                sortKey="portName"
                activeKey={sortKey}
                dir={sortDir}
                onSort={toggleSort}
              />
              <SortHeader
                label={["Transporter", "Name"]}
                sortKey="transporter"
                activeKey={sortKey}
                dir={sortDir}
                onSort={toggleSort}
              />
              <SortHeader
                label={["Freight", "PMT"]}
                sortKey="freightPerTon"
                activeKey={sortKey}
                dir={sortDir}
                numeric
                onSort={toggleSort}
              />
              <SortHeader
                label={["Loaded", "Qty"]}
                sortKey="loadingWeight"
                activeKey={sortKey}
                dir={sortDir}
                numeric
                onSort={toggleSort}
              />
              <SortHeader
                label={["Unloaded", "Qty"]}
                sortKey="receivingWeight"
                activeKey={sortKey}
                dir={sortDir}
                numeric
                onSort={toggleSort}
              />
              <SortHeader
                label={["Shortage", "Qty"]}
                sortKey="shortageQty"
                activeKey={sortKey}
                dir={sortDir}
                numeric
                onSort={toggleSort}
              />
              <SortHeader
                label={["Transporter", "Invoice Qty"]}
                sortKey="transporterInvoiceQty"
                activeKey={sortKey}
                dir={sortDir}
                numeric
                onSort={toggleSort}
              />
              <SortHeader
                label={["Diff", "Qty"]}
                sortKey="diffQty"
                activeKey={sortKey}
                dir={sortDir}
                numeric
                onSort={toggleSort}
              />
              <SortHeader
                label={["Debit Freight", "Amount"]}
                sortKey="debitFreightAmount"
                activeKey={sortKey}
                dir={sortDir}
                numeric
                onSort={toggleSort}
              />
              <SortHeader
                label={["Debit Coal", "Amount"]}
                sortKey="debitCoalAmount"
                activeKey={sortKey}
                dir={sortDir}
                numeric
                onSort={toggleSort}
              />
              <SortHeader
                label={["Debit Total", "Amount"]}
                sortKey="debitTotalAmount"
                activeKey={sortKey}
                dir={sortDir}
                numeric
                onSort={toggleSort}
              />
            </tr>
          </thead>
          <tbody>
            {displayed.map((row) => {
              const lorry = formatLorryNumber(row.lorryNumber);
              const customer = row.customerName
                ? (capitalizeName(row.customerName) ?? row.customerName)
                : null;
              const transporter = row.transporterName
                ? (capitalizeName(row.transporterName) ?? row.transporterName)
                : null;
              return (
                <tr key={row.id}>
                  <td>{displayDispatchNumber(row.dispatchNumber)}</td>
                  <td>{formatDateDdMmYyyy(row.dispatchDate)}</td>
                  <td className={row.saleInvoiceNumber ? undefined : "cell-center"}>
                    {row.saleInvoiceNumber ?? "—"}
                  </td>
                  <td className={lorry ? undefined : "cell-center"}>
                    {lorry ?? "—"}
                  </td>
                  <td
                    className={customer ? "debit-note-clip" : "cell-center"}
                    title={customer ?? undefined}
                  >
                    {customer ?? "—"}
                  </td>
                  <td
                    className={
                      row.coalBasicPrice != null ? "cell-num" : "cell-center"
                    }
                  >
                    {row.coalBasicPrice != null
                      ? formatAmount(row.coalBasicPrice)
                      : "—"}
                  </td>
                  <td
                    className={row.portName ? "debit-note-clip" : "cell-center"}
                    title={row.portName ?? undefined}
                  >
                    {row.portName ?? "—"}
                  </td>
                  <td
                    className={transporter ? "debit-note-clip" : "cell-center"}
                    title={transporter ?? undefined}
                  >
                    {transporter ?? "—"}
                  </td>
                  <td className="cell-num">
                    {row.freightPerTon != null
                      ? formatAmount(row.freightPerTon)
                      : "—"}
                  </td>
                  <td className="cell-num">
                    {formatDispatchMt(row.loadingWeight)}
                  </td>
                  <td className="cell-num">
                    {formatDispatchMt(row.receivingWeight)}
                  </td>
                  <td
                    className={
                      row.shortageQty != null ? "cell-num" : "cell-center"
                    }
                  >
                    {formatDispatchMt(row.shortageQty)}
                  </td>
                  <td className="cell-num">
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
            {displayed.length === 0 ? (
              <tr>
                <td colSpan={17}>
                  {initialRows.length === 0
                    ? "No debit note rows."
                    : "No rows match these filters."}
                </td>
              </tr>
            ) : null}
          </tbody>
          {displayed.length > 0 ? (
            <tfoot>
              <tr>
                <td>Total</td>
                <td colSpan={12} />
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
