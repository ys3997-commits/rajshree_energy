"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useMemo, useState, useTransition } from "react";
import { TableDownloadButtons } from "@/components/TableDownloadButtons";
import {
  createSalesCommissionPayment,
  deleteSalesCommissionPayment,
  updateSalesCommissionPayment,
  updateSalesCommissionRate,
  type SalesCommissionExecutiveRow,
  type SalesCommissionPaymentRow,
  type SalesCommissionProductFilter,
  type SalesCommissionReport,
} from "@/lib/actions/salesCommission";
import {
  capitalizeName,
  formatIndianAmountTyping,
  formatMt,
  formatRs,
  parseAmountInput,
} from "@/lib/domain/format";

type ViewTab = "executives" | "dispatches" | "payments";

type PaymentForm = {
  date: string;
  saleExecutive: string;
  amount: string;
  remarks: string;
};

function todayLocal(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function emptyPaymentForm(saleExecutive = ""): PaymentForm {
  return {
    date: todayLocal(),
    saleExecutive,
    amount: "",
    remarks: "",
  };
}

function formatDateDdMmYyyy(value: string | null | undefined): string {
  if (!value) return "—";
  const datePart = value.trim().slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(datePart);
  if (!match) return value;
  const [, year, month, day] = match;
  return `${day}/${month}/${year}`;
}

function commissionHref(params: {
  dateFrom: string;
  dateTo: string;
  exec?: string;
  product?: string;
}): string {
  const q = new URLSearchParams();
  if (params.dateFrom) q.set("dateFrom", params.dateFrom);
  if (params.dateTo) q.set("dateTo", params.dateTo);
  if (params.exec) q.set("exec", params.exec);
  if (params.product) q.set("product", params.product);
  const qs = q.toString();
  return qs ? `/reports/sales/commission?${qs}` : "/reports/sales/commission";
}

function numeric(value: string): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

export function SalesCommissionClient({
  report,
  dateFrom,
  dateTo,
  saleExecutive,
  product,
}: {
  report: SalesCommissionReport;
  dateFrom: string;
  dateTo: string;
  saleExecutive: string;
  product: SalesCommissionProductFilter;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<ViewTab>("executives");
  const [filterFrom, setFilterFrom] = useState(dateFrom);
  const [filterTo, setFilterTo] = useState(dateTo);
  const [filterExec, setFilterExec] = useState(saleExecutive);
  const [filterProduct, setFilterProduct] =
    useState<SalesCommissionProductFilter>(product);

  const [rateDrafts, setRateDrafts] = useState<Record<string, string>>(() => {
    const drafts: Record<string, string> = {};
    for (const row of report.executives) {
      if (row.optionId) drafts[row.optionId] = row.commissionPerMt;
    }
    return drafts;
  });
  const [savingRateId, setSavingRateId] = useState<string | null>(null);

  const [paymentForm, setPaymentForm] = useState<PaymentForm>(() =>
    emptyPaymentForm(saleExecutive),
  );
  const [editingPaymentId, setEditingPaymentId] = useState<string | null>(null);
  const [editPaymentForm, setEditPaymentForm] = useState<PaymentForm>(() =>
    emptyPaymentForm(),
  );

  useEffect(() => {
    setFilterFrom(dateFrom);
    setFilterTo(dateTo);
    setFilterExec(saleExecutive);
    setFilterProduct(product);
  }, [dateFrom, dateTo, saleExecutive, product]);

  useEffect(() => {
    const drafts: Record<string, string> = {};
    for (const row of report.executives) {
      if (row.optionId) drafts[row.optionId] = row.commissionPerMt;
    }
    setRateDrafts(drafts);
  }, [report.executives]);

  const execNames = useMemo(() => {
    const names = new Set<string>();
    for (const option of report.executiveOptions) names.add(option.name);
    for (const row of report.executives) {
      if (row.saleExecutive !== "Unassigned") names.add(row.saleExecutive);
    }
    return [...names].sort((a, b) => a.localeCompare(b));
  }, [report.executiveOptions, report.executives]);

  const amountDisplay = useMemo(
    () => formatIndianAmountTyping(paymentForm.amount),
    [paymentForm.amount],
  );
  const editAmountDisplay = useMemo(
    () => formatIndianAmountTyping(editPaymentForm.amount),
    [editPaymentForm.amount],
  );

  const executiveDownload = useMemo(
    () =>
      report.executives.map((row) => ({
        executive: capitalizeName(row.saleExecutive) ?? row.saleExecutive,
        rate: formatRs(row.commissionPerMt),
        soldMt: formatMt(row.soldMt),
        saleValue: formatRs(row.saleValue),
        earned: formatRs(row.earned),
        paid: formatRs(row.paid),
        balance: formatRs(row.balance),
        dispatches: String(row.dispatchCount),
      })),
    [report.executives],
  );

  const customerDispatchRows = useMemo(() => {
    type Agg = {
      customerName: string;
      quantity: number;
      commissionPerMt: string;
      commission: number;
    };
    const byCustomer = new Map<string, Agg>();
    for (const row of report.dispatches) {
      const key = row.customerName.trim().toLowerCase();
      const existing = byCustomer.get(key);
      if (existing) {
        existing.quantity += numeric(row.quantity);
        existing.commission += numeric(row.commission);
      } else {
        byCustomer.set(key, {
          customerName: row.customerName,
          quantity: numeric(row.quantity),
          commissionPerMt: row.commissionPerMt,
          commission: numeric(row.commission),
        });
      }
    }
    return [...byCustomer.values()].sort((a, b) =>
      a.customerName.localeCompare(b.customerName),
    );
  }, [report.dispatches]);

  const dispatchDownload = useMemo(
    () =>
      customerDispatchRows.map((row) => ({
        customer: capitalizeName(row.customerName) ?? row.customerName,
        qty: formatMt(row.quantity),
        rate: formatRs(row.commissionPerMt),
        commission: formatRs(row.commission),
      })),
    [customerDispatchRows],
  );

  function applyFilters(e: FormEvent) {
    e.preventDefault();
    router.push(
      commissionHref({
        dateFrom: filterFrom,
        dateTo: filterTo,
        exec: filterExec || undefined,
        product: filterProduct || undefined,
      }),
    );
    router.refresh();
  }

  function changeAmount(
    form: PaymentForm,
    value: string,
  ): PaymentForm | null {
    const raw = parseAmountInput(value).replace(/[^\d.]/g, "");
    if (raw === "") return { ...form, amount: "" };
    if (!/^\d*\.?\d{0,2}$/.test(raw)) return null;
    return { ...form, amount: raw };
  }

  function saveRate(row: SalesCommissionExecutiveRow) {
    if (!row.optionId) {
      setError("Add this executive under Options → Sales executives first.");
      return;
    }
    const draft = rateDrafts[row.optionId] ?? row.commissionPerMt;
    const cleaned = parseAmountInput(draft).replace(/[^\d.]/g, "");
    if (cleaned === "" || Number(cleaned) < 0) {
      setError("Commission rate must be zero or greater");
      return;
    }
    setError(null);
    setSavingRateId(row.optionId);
    startTransition(async () => {
      try {
        await updateSalesCommissionRate(row.optionId!, cleaned);
        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not save rate");
      } finally {
        setSavingRateId(null);
      }
    });
  }

  function validatePayment(form: PaymentForm): string | null {
    if (!form.saleExecutive.trim()) return "Sales executive is required";
    if (!form.amount || Number(form.amount) <= 0) {
      return "Amount must be greater than zero";
    }
    return null;
  }

  function onAddPayment(e: FormEvent) {
    e.preventDefault();
    const message = validatePayment(paymentForm);
    if (message) {
      setError(message);
      return;
    }
    setError(null);
    startTransition(async () => {
      try {
        await createSalesCommissionPayment(paymentForm);
        setPaymentForm((prev) => ({ ...prev, amount: "", remarks: "" }));
        setTab("payments");
        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Save failed");
      }
    });
  }

  function startEditPayment(row: SalesCommissionPaymentRow) {
    window.setTimeout(() => {
      setEditingPaymentId(row.id);
      setEditPaymentForm({
        date: row.date,
        saleExecutive: row.saleExecutive,
        amount: row.amount,
        remarks: row.remarks,
      });
      setError(null);
    }, 0);
  }

  function saveEditPayment() {
    if (!editingPaymentId) return;
    const message = validatePayment(editPaymentForm);
    if (message) {
      setError(message);
      return;
    }
    setError(null);
    startTransition(async () => {
      try {
        await updateSalesCommissionPayment(editingPaymentId, editPaymentForm);
        setEditingPaymentId(null);
        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Update failed");
      }
    });
  }

  function removePayment(id: string) {
    if (!window.confirm("Delete this commission payment?")) return;
    setError(null);
    startTransition(async () => {
      try {
        await deleteSalesCommissionPayment(id);
        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Delete failed");
      }
    });
  }

  const balancePositive = numeric(report.totals.balance) > 0;

  return (
    <div className="sales-commission">
      <div className="sales-commission-summary" aria-label="Commission totals">
        <div className="sales-commission-stat">
          <span className="sales-commission-stat-label">Sold</span>
          <span className="sales-commission-stat-value">
            {formatMt(report.totals.soldMt)}
          </span>
          <span className="sales-commission-stat-hint">
            {report.totals.dispatchCount} dispatch
            {report.totals.dispatchCount === 1 ? "" : "es"}
          </span>
        </div>
        <div className="sales-commission-stat">
          <span className="sales-commission-stat-label">Sale value</span>
          <span className="sales-commission-stat-value">
            {formatRs(report.totals.saleValue)}
          </span>
        </div>
        <div className="sales-commission-stat sales-commission-stat-accent">
          <span className="sales-commission-stat-label">Earned</span>
          <span className="sales-commission-stat-value">
            {formatRs(report.totals.earned)}
          </span>
        </div>
        <div className="sales-commission-stat">
          <span className="sales-commission-stat-label">Paid out</span>
          <span className="sales-commission-stat-value">
            {formatRs(report.totals.paid)}
          </span>
        </div>
        <div
          className={`sales-commission-stat ${
            balancePositive ? "sales-commission-stat-warn" : ""
          }`}
        >
          <span className="sales-commission-stat-label">Balance</span>
          <span className="sales-commission-stat-value">
            {formatRs(report.totals.balance)}
          </span>
          <span className="sales-commission-stat-hint">
            {balancePositive ? "Still payable" : "Settled"}
          </span>
        </div>
      </div>

      <form className="filters sales-commission-filters" onSubmit={applyFilters}>
        <label>
          From
          <input
            type="date"
            value={filterFrom}
            onChange={(e) => setFilterFrom(e.target.value)}
          />
        </label>
        <label>
          To
          <input
            type="date"
            value={filterTo}
            onChange={(e) => setFilterTo(e.target.value)}
          />
        </label>
        <label>
          Sales executive
          <select
            value={filterExec}
            onChange={(e) => setFilterExec(e.target.value)}
          >
            <option value="">All</option>
            {execNames.map((name) => (
              <option key={name} value={name}>
                {capitalizeName(name) ?? name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Product
          <select
            value={filterProduct}
            onChange={(e) =>
              setFilterProduct(e.target.value as SalesCommissionProductFilter)
            }
          >
            <option value="">All</option>
            <option value="domestic">Domestic Coal</option>
            <option value="imported">Imported Coal</option>
          </select>
        </label>
        <button type="submit" className="btn btn-primary" disabled={pending}>
          Apply
        </button>
        {saleExecutive || product ? (
          <Link
            href={commissionHref({
              dateFrom,
              dateTo,
            })}
            className="btn btn-secondary"
            onClick={() => {
              setFilterExec("");
              setFilterProduct("");
            }}
          >
            Clear filters
          </Link>
        ) : null}
      </form>

      {error ? <div className="error-box">{error}</div> : null}

      <div className="sales-commission-tabs" role="tablist">
        {(
          [
            ["executives", "By executive"],
            ["dispatches", "Dispatches"],
            ["payments", "Payouts"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className={`sales-commission-tab${tab === id ? " is-active" : ""}`}
            onClick={() => setTab(id)}
          >
            {label}
            {id === "executives" ? (
              <span className="sales-commission-tab-count">
                {report.executives.length}
              </span>
            ) : null}
            {id === "dispatches" ? (
              <span className="sales-commission-tab-count">
                {customerDispatchRows.length}
              </span>
            ) : null}
            {id === "payments" ? (
              <span className="sales-commission-tab-count">
                {report.payments.length}
              </span>
            ) : null}
          </button>
        ))}
      </div>

      {tab === "executives" ? (
        <section className="sales-commission-panel">
          <div className="sales-commission-panel-head">
            <div>
              <h2 className="sales-commission-panel-title">
                Executive earnings
              </h2>
            </div>
            <TableDownloadButtons
              title="Commission by executive"
              filenameBase="commission-by-executive"
              columns={[
                { key: "executive", header: "Sales executive" },
                { key: "rate", header: "Rate ₹/MT", align: "right" },
                { key: "soldMt", header: "Sold MT", align: "right" },
                { key: "saleValue", header: "Sale value", align: "right" },
                { key: "earned", header: "Earned", align: "right" },
                { key: "paid", header: "Paid", align: "right" },
                { key: "balance", header: "Balance", align: "right" },
                { key: "dispatches", header: "Dispatches", align: "right" },
              ]}
              rows={executiveDownload}
            />
          </div>

          <div className="table-wrap">
            <table className="data sales-commission-table">
              <thead>
                <tr>
                  <th>Sales executive</th>
                  <th className="cell-num">Rate ₹/MT</th>
                  <th className="cell-num">Sold MT</th>
                  <th className="cell-num">Sale value</th>
                  <th className="cell-num">Earned</th>
                  <th className="cell-num">Paid</th>
                  <th className="cell-num">Balance</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {report.executives.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="empty-cell">
                      No executives or sales in this period. Add sales
                      executives under Options, assign them on customers, then
                      set a ₹/MT rate here.
                    </td>
                  </tr>
                ) : (
                  report.executives.map((row) => {
                    const draft = row.optionId
                      ? (rateDrafts[row.optionId] ?? row.commissionPerMt)
                      : row.commissionPerMt;
                    const rateDirty =
                      row.optionId != null &&
                      parseAmountInput(draft) !==
                        parseAmountInput(row.commissionPerMt);
                    const bal = numeric(row.balance);
                    return (
                      <tr key={row.saleExecutive}>
                        <td>
                          {capitalizeName(row.saleExecutive) ??
                            row.saleExecutive}
                          <span className="sales-commission-muted">
                            {row.dispatchCount} dispatch
                            {row.dispatchCount === 1 ? "" : "es"}
                          </span>
                        </td>
                        <td className="cell-num">
                          {row.optionId ? (
                            <div className="sales-commission-rate-edit">
                              <input
                                type="text"
                                inputMode="decimal"
                                aria-label={`Commission rate for ${row.saleExecutive}`}
                                value={formatIndianAmountTyping(draft, 3)}
                                onChange={(e) => {
                                  const raw = parseAmountInput(e.target.value)
                                    .replace(/[^\d.]/g, "");
                                  if (
                                    raw !== "" &&
                                    !/^\d*\.?\d{0,3}$/.test(raw)
                                  ) {
                                    return;
                                  }
                                  setRateDrafts((prev) => ({
                                    ...prev,
                                    [row.optionId!]: raw,
                                  }));
                                }}
                              />
                              <button
                                type="button"
                                className="btn btn-sm"
                                disabled={
                                  pending ||
                                  !rateDirty ||
                                  savingRateId === row.optionId
                                }
                                onClick={() => saveRate(row)}
                              >
                                Save
                              </button>
                            </div>
                          ) : (
                            <span title="Create this name under Options → Sales executives to set a rate">
                              {formatRs(row.commissionPerMt)}
                            </span>
                          )}
                        </td>
                        <td className="cell-num">{formatMt(row.soldMt)}</td>
                        <td className="cell-num">{formatRs(row.saleValue)}</td>
                        <td className="cell-num sales-commission-earned">
                          {formatRs(row.earned)}
                        </td>
                        <td className="cell-num">{formatRs(row.paid)}</td>
                        <td
                          className={`cell-num ${
                            bal > 0 ? "sales-commission-balance-due" : ""
                          }`}
                        >
                          {formatRs(row.balance)}
                        </td>
                        <td className="sales-commission-row-actions">
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => {
                              setPaymentForm(
                                emptyPaymentForm(
                                  row.saleExecutive === "Unassigned"
                                    ? ""
                                    : row.saleExecutive,
                                ),
                              );
                              setTab("payments");
                            }}
                          >
                            Pay
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {tab === "dispatches" ? (
        <section className="sales-commission-panel">
          <div className="sales-commission-panel-head">
            <div>
              <h2 className="sales-commission-panel-title">
                Dispatch commission
              </h2>
            </div>
            <TableDownloadButtons
              title="Commission dispatches"
              filenameBase="commission-dispatches"
              columns={[
                { key: "customer", header: "Customer" },
                { key: "qty", header: "Qty MT", align: "right" },
                { key: "rate", header: "Rate ₹/MT", align: "right" },
                { key: "commission", header: "Commission", align: "right" },
              ]}
              rows={dispatchDownload}
            />
          </div>
          <div className="table-wrap">
            <table className="data sales-commission-table">
              <thead>
                <tr>
                  <th>Customer</th>
                  <th className="cell-num">Qty MT</th>
                  <th className="cell-num">Rate ₹/MT</th>
                  <th className="cell-num">Commission</th>
                </tr>
              </thead>
              <tbody>
                {customerDispatchRows.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="empty-cell">
                      No dispatches in this period
                      {saleExecutive
                        ? ` for ${capitalizeName(saleExecutive) ?? saleExecutive}`
                        : ""}
                      .
                    </td>
                  </tr>
                ) : (
                  customerDispatchRows.map((row) => (
                    <tr key={row.customerName}>
                      <td>
                        {capitalizeName(row.customerName) ?? row.customerName}
                      </td>
                      <td className="cell-num">{formatMt(row.quantity)}</td>
                      <td className="cell-num">
                        {formatRs(row.commissionPerMt)}
                      </td>
                      <td className="cell-num sales-commission-earned">
                        {formatRs(row.commission)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {tab === "payments" ? (
        <section className="sales-commission-panel">
          <div className="sales-commission-panel-head">
            <div>
              <h2 className="sales-commission-panel-title">
                Record commission payout
              </h2>
            </div>
          </div>

          <form className="sales-commission-pay-form" onSubmit={onAddPayment}>
            <label>
              Date
              <input
                type="date"
                value={paymentForm.date}
                onChange={(e) =>
                  setPaymentForm((prev) => ({ ...prev, date: e.target.value }))
                }
                required
              />
            </label>
            <label>
              Sales executive
              <select
                value={paymentForm.saleExecutive}
                onChange={(e) =>
                  setPaymentForm((prev) => ({
                    ...prev,
                    saleExecutive: e.target.value,
                  }))
                }
                required
              >
                <option value="">Select</option>
                {execNames.map((name) => (
                  <option key={name} value={name}>
                    {capitalizeName(name) ?? name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Amount
              <input
                type="text"
                inputMode="decimal"
                value={amountDisplay}
                onChange={(e) => {
                  const next = changeAmount(paymentForm, e.target.value);
                  if (next) setPaymentForm(next);
                }}
                placeholder="0.00"
                required
              />
            </label>
            <label className="sales-commission-remarks">
              Remarks
              <input
                type="text"
                value={paymentForm.remarks}
                onChange={(e) =>
                  setPaymentForm((prev) => ({
                    ...prev,
                    remarks: e.target.value,
                  }))
                }
                placeholder="Optional"
              />
            </label>
            <button type="submit" className="btn btn-primary" disabled={pending}>
              Save payout
            </button>
          </form>

          <div className="table-wrap">
            <table className="data sales-commission-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Sales executive</th>
                  <th className="cell-num">Amount</th>
                  <th>Remarks</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {report.payments.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="empty-cell">
                      No payouts recorded in this period.
                    </td>
                  </tr>
                ) : (
                  report.payments.map((row) =>
                    editingPaymentId === row.id ? (
                      <tr key={row.id} className="payment-editing-row">
                        <td>
                          <input
                            type="date"
                            value={editPaymentForm.date}
                            onChange={(e) =>
                              setEditPaymentForm((prev) => ({
                                ...prev,
                                date: e.target.value,
                              }))
                            }
                          />
                        </td>
                        <td>
                          <select
                            value={editPaymentForm.saleExecutive}
                            onChange={(e) =>
                              setEditPaymentForm((prev) => ({
                                ...prev,
                                saleExecutive: e.target.value,
                              }))
                            }
                          >
                            {execNames.map((name) => (
                              <option key={name} value={name}>
                                {capitalizeName(name) ?? name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="cell-num">
                          <input
                            type="text"
                            inputMode="decimal"
                            value={editAmountDisplay}
                            onChange={(e) => {
                              const next = changeAmount(
                                editPaymentForm,
                                e.target.value,
                              );
                              if (next) setEditPaymentForm(next);
                            }}
                          />
                        </td>
                        <td>
                          <input
                            type="text"
                            value={editPaymentForm.remarks}
                            onChange={(e) =>
                              setEditPaymentForm((prev) => ({
                                ...prev,
                                remarks: e.target.value,
                              }))
                            }
                          />
                        </td>
                        <td className="sales-commission-row-actions">
                          <button
                            type="button"
                            className="btn btn-sm btn-primary"
                            disabled={pending}
                            onClick={saveEditPayment}
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => setEditingPaymentId(null)}
                          >
                            Cancel
                          </button>
                        </td>
                      </tr>
                    ) : (
                      <tr key={row.id}>
                        <td>{formatDateDdMmYyyy(row.date)}</td>
                        <td>
                          {capitalizeName(row.saleExecutive) ??
                            row.saleExecutive}
                        </td>
                        <td className="cell-num">{formatRs(row.amount)}</td>
                        <td>{row.remarks || "—"}</td>
                        <td className="sales-commission-row-actions">
                          {row.canEdit ? (
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => startEditPayment(row)}
                            >
                              Edit
                            </button>
                          ) : null}
                          {row.canDelete ? (
                            <button
                              type="button"
                              className="btn btn-sm btn-danger"
                              onClick={() => removePayment(row.id)}
                            >
                              Delete
                            </button>
                          ) : null}
                        </td>
                      </tr>
                    ),
                  )
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  );
}
