"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { CustomerCategory } from "@/generated/prisma";
import { updatePlannedCollectionCall } from "@/lib/actions/collection";
import type { CustomerDueRow } from "@/lib/actions/customers";
import { applyPlannedCollectionCallChange } from "@/lib/domain/collectionFollowUps";
import {
  amountRoundsToZero,
  capitalizeName,
  formatCreditPeriod,
  formatCustomerCategory,
  formatAmount,
} from "@/lib/domain/format";
import {
  collectionWhatsAppDisabledReason,
  collectionWhatsAppLinks,
  type CollectionWhatsAppInput,
} from "@/lib/domain/collectionWhatsApp";
import { openWhatsAppMessage } from "@/lib/domain/whatsappWeb";
import { Modal } from "@/components/Modal";
import { UpdateTableInteraction } from "@/components/UpdateTableInteraction";
import type { ExecScopeFilter } from "@/lib/auth/report-exec-access";

type PlannedCallFilter =
  | ""
  | "today"
  | "tomorrow"
  | "older"
  | "future"
  | "none";
type CollectionSortKey =
  | "name"
  | "saleExecutive"
  | "dealingCompany"
  | "due"
  | "overdue"
  | "lastPaymentDate"
  | "plannedCollectionCallDate";
type SortDir = "asc" | "desc";

const AMOUNT_SORT_KEYS = new Set<CollectionSortKey>(["due", "overdue"]);

const BUYER_CATEGORIES = new Set<CustomerCategory>([
  CustomerCategory.INDUSTRY,
  CustomerCategory.TRADER,
]);

function todayLocal(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function addLocalDays(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  date.setDate(date.getDate() + days);
  const yy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

function normalizePlannedDate(value: string | null | undefined): string | null {
  if (value == null || value === "") return null;
  return value.trim().slice(0, 10);
}

function matchesPlannedCallFilter(
  plannedDate: string | null,
  filter: PlannedCallFilter,
  today: string,
  tomorrow: string,
): boolean {
  if (!filter) return true;
  const p = normalizePlannedDate(plannedDate);
  if (filter === "none") return !p;
  if (!p) return false;
  if (filter === "today") return p === today;
  if (filter === "tomorrow") return p === tomorrow;
  if (filter === "older") return p < today;
  return p > tomorrow;
}

function rowHighlightClass(planned: string | null, today: string): string {
  const p = normalizePlannedDate(planned);
  if (!p) return "collection-row-call-none";
  if (p === today) return "collection-row-call-today";
  if (p < today) return "collection-row-due-call";
  return "collection-row-call-future";
}

function rowClassName(plannedDate: string | null, today: string): string {
  return rowHighlightClass(plannedDate, today);
}

function distinctTrimmed(values: Array<string | null | undefined>): string[] {
  const names = new Set<string>();
  for (const value of values) {
    if (value?.trim()) names.add(value.trim());
  }
  return [...names].sort((a, b) => a.localeCompare(b));
}

function numericValue(value: string): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function compareText(
  a: string | null | undefined,
  b: string | null | undefined,
): number {
  return (a?.trim() ?? "").localeCompare(b?.trim() ?? "", undefined, {
    sensitivity: "base",
  });
}

function sortIndicator(active: boolean, dir: SortDir): string {
  if (!active) return "";
  return dir === "asc" ? " ↑" : " ↓";
}

function compareOptionalDate(
  a: string | null | undefined,
  b: string | null | undefined,
  dir: number,
): number {
  const left = normalizePlannedDate(a);
  const right = normalizePlannedDate(b);
  if (left === right) return 0;
  if (!left) return 1;
  if (!right) return -1;
  return left.localeCompare(right) * dir;
}

function formatOverdueShare(overdue: number, due: number): string {
  if (!(due > 0)) return "—";
  return `${Math.round((overdue / due) * 100)}%`;
}

function formatDateDdMmYyyy(value: string | null | undefined): string {
  if (!value) return "—";
  const datePart = value.trim().slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(datePart);
  if (!match) return value;
  const [, year, month, day] = match;
  return `${day}/${month}/${year}`;
}

export function CollectionClient({
  initialRows,
  allowedSaleExecutives,
  canMessageOwner,
}: {
  initialRows: CustomerDueRow[];
  allowedSaleExecutives: ExecScopeFilter;
  canMessageOwner: boolean;
}) {
  const router = useRouter();
  const [rows, setRows] = useState(initialRows);

  useEffect(() => {
    setRows(initialRows);
  }, [initialRows]);

  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [query, setQuery] = useState("");
  const [plannedCallFilter, setPlannedCallFilter] =
    useState<PlannedCallFilter>("");
  const [saleExecutiveFilter, setSaleExecutiveFilter] = useState("");
  const [dealingCompanyFilter, setDealingCompanyFilter] = useState("");
  const [approachForFundsFilter, setApproachForFundsFilter] = useState("");
  const [cityFilter, setCityFilter] = useState("");
  const [stateFilter, setStateFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [sectorFilter, setSectorFilter] = useState("");
  const [savingCallId, setSavingCallId] = useState<string | null>(null);
  const [sortKey, setSortKey] = useState<CollectionSortKey>("name");
  const [sortDir, setSortDir] = useState<SortDir>("asc");

  const today = todayLocal();
  const tomorrow = addLocalDays(today, 1);

  const buyerRows = useMemo(
    () =>
      rows.filter(
        (row) =>
          BUYER_CATEGORIES.has(row.category) && !amountRoundsToZero(row.due),
      ),
    [rows],
  );

  function toggleSort(key: CollectionSortKey) {
    if (sortKey === key) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
      return;
    }
    setSortKey(key);
    setSortDir(AMOUNT_SORT_KEYS.has(key) ? "desc" : "asc");
  }

  function togglePlannedFilter(next: PlannedCallFilter) {
    setPlannedCallFilter((current) => (current === next ? "" : next));
  }

  const saleExecutiveOptions = useMemo(() => {
    const fromRows = distinctTrimmed(buyerRows.map((row) => row.saleExecutive));
    if (allowedSaleExecutives === "all") return fromRows;
    const allowed = new Set(
      allowedSaleExecutives.map((name) => name.trim().toLowerCase()),
    );
    return fromRows.filter((name) => allowed.has(name.toLowerCase()));
  }, [buyerRows, allowedSaleExecutives]);
  const showSaleExecutiveFilter =
    allowedSaleExecutives === "all" || allowedSaleExecutives.length > 1;
  const dealingCompanyOptions = useMemo(
    () => distinctTrimmed(buyerRows.map((row) => row.dealingCompany)),
    [buyerRows],
  );
  const approachForFundsOptions = useMemo(
    () => distinctTrimmed(buyerRows.map((row) => row.approachForFunds)),
    [buyerRows],
  );
  const cityOptions = useMemo(
    () => distinctTrimmed(buyerRows.map((row) => row.city)),
    [buyerRows],
  );
  const stateOptions = useMemo(
    () => distinctTrimmed(buyerRows.map((row) => row.state)),
    [buyerRows],
  );
  const sectorOptions = useMemo(
    () => distinctTrimmed(buyerRows.map((row) => row.sector)),
    [buyerRows],
  );
  const categoryOptions = useMemo(
    () =>
      [CustomerCategory.INDUSTRY, CustomerCategory.TRADER].sort((a, b) =>
        formatCustomerCategory(a).localeCompare(formatCustomerCategory(b)),
      ),
    [],
  );

  const hasActiveFilters = Boolean(
    query.trim() ||
      plannedCallFilter ||
      saleExecutiveFilter ||
      dealingCompanyFilter ||
      approachForFundsFilter ||
      cityFilter ||
      stateFilter ||
      categoryFilter ||
      sectorFilter,
  );

  const scopedRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return buyerRows.filter((row) => {
      if (q && !row.name.toLowerCase().includes(q)) return false;
      if (categoryFilter && row.category !== categoryFilter) return false;
      if (
        saleExecutiveFilter &&
        (row.saleExecutive?.trim() ?? "") !== saleExecutiveFilter
      ) {
        return false;
      }
      if (
        dealingCompanyFilter &&
        (row.dealingCompany?.trim() ?? "") !== dealingCompanyFilter
      ) {
        return false;
      }
      if (
        approachForFundsFilter &&
        (row.approachForFunds?.trim() ?? "") !== approachForFundsFilter
      ) {
        return false;
      }
      if (cityFilter && (row.city?.trim() ?? "") !== cityFilter) return false;
      if (stateFilter && (row.state?.trim() ?? "") !== stateFilter) return false;
      if (sectorFilter && (row.sector?.trim() ?? "") !== sectorFilter) {
        return false;
      }
      return true;
    });
  }, [
    buyerRows,
    query,
    saleExecutiveFilter,
    dealingCompanyFilter,
    approachForFundsFilter,
    cityFilter,
    stateFilter,
    categoryFilter,
    sectorFilter,
  ]);

  const callCounts = useMemo(() => {
    let todayCount = 0;
    let tomorrowCount = 0;
    let futureCount = 0;
    let overdueCalls = 0;
    let unplanned = 0;
    for (const row of scopedRows) {
      const planned = normalizePlannedDate(row.plannedCollectionCallDate);
      if (!planned) unplanned += 1;
      else if (planned === today) todayCount += 1;
      else if (planned === tomorrow) tomorrowCount += 1;
      else if (planned > tomorrow) futureCount += 1;
      else if (planned < today) overdueCalls += 1;
    }
    return {
      today: todayCount,
      tomorrow: tomorrowCount,
      future: futureCount,
      overdue: overdueCalls,
      unplanned,
    };
  }, [scopedRows, today, tomorrow]);

  const filteredRows = useMemo(() => {
    const next = scopedRows.filter((row) =>
      matchesPlannedCallFilter(
        row.plannedCollectionCallDate,
        plannedCallFilter,
        today,
        tomorrow,
      ),
    );

    const dir = sortDir === "asc" ? 1 : -1;
    return [...next].sort((a, b) => {
      let primary = 0;
      if (sortKey === "name") primary = compareText(a.name, b.name) * dir;
      else if (sortKey === "saleExecutive") {
        primary = compareText(a.saleExecutive, b.saleExecutive) * dir;
      } else if (sortKey === "dealingCompany") {
        primary = compareText(a.dealingCompany, b.dealingCompany) * dir;
      } else if (sortKey === "lastPaymentDate") {
        primary = compareOptionalDate(a.lastPaymentDate, b.lastPaymentDate, dir);
      } else if (sortKey === "plannedCollectionCallDate") {
        primary = compareOptionalDate(
          a.plannedCollectionCallDate,
          b.plannedCollectionCallDate,
          dir,
        );
      } else {
        primary = (numericValue(a[sortKey]) - numericValue(b[sortKey])) * dir;
      }
      if (primary !== 0) return primary;
      return compareText(a.name, b.name);
    });
  }, [
    scopedRows,
    plannedCallFilter,
    sortKey,
    sortDir,
    today,
    tomorrow,
  ]);

  const totals = useMemo(() => {
    let due = 0;
    let overdue = 0;
    for (const row of filteredRows) {
      due += numericValue(row.due);
      overdue += numericValue(row.overdue);
    }
    return { due, overdue, count: filteredRows.length };
  }, [filteredRows]);

  function onPlannedCallChange(customerId: string, value: string) {
    const nextDate = value.trim() === "" ? null : value;
    if (nextDate && nextDate < today) {
      setError("Planned call date cannot be in the past");
      return;
    }
    setError(null);
    setRows((prev) =>
      prev.map((row) => {
        if (row.id !== customerId) return row;
        const next = applyPlannedCollectionCallChange({
          schedule: {
            plannedCallDate: row.plannedCollectionCallDate,
            followUp1: row.collectionFollowUp1,
            followUp2: row.collectionFollowUp2,
            followUp3: row.collectionFollowUp3,
          },
          nextPlannedCallDate: nextDate,
          changedOn: today,
          lastPaymentDate: row.lastPaymentDate,
        });
        return {
          ...row,
          plannedCollectionCallDate: next.plannedCallDate,
          collectionFollowUp1: next.followUp1,
          collectionFollowUp2: next.followUp2,
          collectionFollowUp3: next.followUp3,
        };
      }),
    );
    setSavingCallId(customerId);
    startTransition(async () => {
      try {
        const result = await updatePlannedCollectionCall(customerId, nextDate);
        setRows((prev) =>
          prev.map((row) =>
            row.id === customerId
              ? {
                  ...row,
                  plannedCollectionCallDate: result.plannedCollectionCallDate,
                  collectionFollowUp1: result.collectionFollowUp1,
                  collectionFollowUp2: result.collectionFollowUp2,
                  collectionFollowUp3: result.collectionFollowUp3,
                }
              : row,
          ),
        );
        router.refresh();
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to save planned call",
        );
        router.refresh();
      } finally {
        setSavingCallId(null);
      }
    });
  }

  return (
    <>
      <Modal
        open={error !== null}
        title="Message"
        onClose={() => setError(null)}
      >
        <p className="mb-4">{error}</p>
        <div className="modal-actions">
          <button type="button" className="btn" onClick={() => setError(null)}>
            OK
          </button>
        </div>
      </Modal>

      <div className="collection-engine-summary">
        <div className="detail-stat-row">
          <div className="detail-stat">
            <span className="detail-stat-label">Customers</span>
            <span className="detail-stat-value">{totals.count}</span>
          </div>
          <div className="detail-stat">
            <span className="detail-stat-label">Total due</span>
            <span className="detail-stat-value">
              {formatAmount(totals.due.toFixed(2))}
            </span>
          </div>
          <div className="detail-stat">
            <span className="detail-stat-label">Overdue</span>
            <span className="detail-stat-value">
              {formatAmount(totals.overdue.toFixed(2))}
            </span>
          </div>
          <div className="detail-stat" title="Overdue as a share of total due">
            <span className="detail-stat-label">Overdue share</span>
            <span className="detail-stat-value">
              {formatOverdueShare(totals.overdue, totals.due)}
            </span>
          </div>
        </div>
        <div className="detail-stat-row">
          <button
            type="button"
            className="detail-stat"
            aria-pressed={plannedCallFilter === "today"}
            onClick={() => togglePlannedFilter("today")}
          >
            <span className="detail-stat-label">Calls today</span>
            <span className="detail-stat-value">{callCounts.today}</span>
          </button>
          <button
            type="button"
            className="detail-stat"
            aria-pressed={plannedCallFilter === "tomorrow"}
            onClick={() => togglePlannedFilter("tomorrow")}
          >
            <span className="detail-stat-label">Call tomorrow</span>
            <span className="detail-stat-value">{callCounts.tomorrow}</span>
          </button>
          <button
            type="button"
            className="detail-stat"
            aria-pressed={plannedCallFilter === "future"}
            onClick={() => togglePlannedFilter("future")}
          >
            <span className="detail-stat-label">Call future</span>
            <span className="detail-stat-value">{callCounts.future}</span>
          </button>
          <button
            type="button"
            className="detail-stat"
            aria-pressed={plannedCallFilter === "older"}
            onClick={() => togglePlannedFilter("older")}
          >
            <span className="detail-stat-label">Overdue calls</span>
            <span className="detail-stat-value">{callCounts.overdue}</span>
          </button>
          <button
            type="button"
            className="detail-stat"
            aria-pressed={plannedCallFilter === "none"}
            onClick={() => togglePlannedFilter("none")}
          >
            <span className="detail-stat-label">Not planned</span>
            <span className="detail-stat-value">{callCounts.unplanned}</span>
          </button>
        </div>
      </div>

      <form className="filters" onSubmit={(e) => e.preventDefault()}>
        <label>
          Customer
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name"
          />
        </label>
        <label>
          Planned Call
          <select
            value={plannedCallFilter}
            onChange={(e) =>
              setPlannedCallFilter(e.target.value as PlannedCallFilter)
            }
          >
            <option value="">All</option>
            <option value="none">Not planned</option>
            <option value="today">Today</option>
            <option value="tomorrow">Tomorrow</option>
            <option value="older">Older</option>
            <option value="future">Future</option>
          </select>
        </label>
        {showSaleExecutiveFilter && (
          <label>
            Sales Executive
            <select
              value={saleExecutiveFilter}
              onChange={(e) => setSaleExecutiveFilter(e.target.value)}
            >
              <option value="">All</option>
              {saleExecutiveOptions.map((name) => (
                <option key={name} value={name}>
                  {capitalizeName(name) ?? name}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          Dealing Company
          <select
            value={dealingCompanyFilter}
            onChange={(e) => setDealingCompanyFilter(e.target.value)}
          >
            <option value="">All</option>
            {dealingCompanyOptions.map((name) => (
              <option key={name} value={name}>
                {capitalizeName(name) ?? name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Approach For Funds
          <select
            value={approachForFundsFilter}
            onChange={(e) => setApproachForFundsFilter(e.target.value)}
          >
            <option value="">All</option>
            {approachForFundsOptions.map((name) => (
              <option key={name} value={name}>
                {capitalizeName(name) ?? name}
              </option>
            ))}
          </select>
        </label>
        <label>
          City
          <select
            value={cityFilter}
            onChange={(e) => setCityFilter(e.target.value)}
          >
            <option value="">All</option>
            {cityOptions.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label>
          State
          <select
            value={stateFilter}
            onChange={(e) => setStateFilter(e.target.value)}
          >
            <option value="">All</option>
            {stateOptions.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Category
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
          >
            <option value="">All</option>
            {categoryOptions.map((category) => (
              <option key={category} value={category}>
                {formatCustomerCategory(category)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Sector
          <select
            value={sectorFilter}
            onChange={(e) => setSectorFilter(e.target.value)}
          >
            <option value="">All</option>
            {sectorOptions.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
        {hasActiveFilters && (
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              setQuery("");
              setPlannedCallFilter("");
              setSaleExecutiveFilter("");
              setDealingCompanyFilter("");
              setApproachForFundsFilter("");
              setCityFilter("");
              setStateFilter("");
              setCategoryFilter("");
              setSectorFilter("");
            }}
          >
            Clear
          </button>
        )}
      </form>

      <div className="table-wrap">
        <div className="table-h-scroll">
        <UpdateTableInteraction className="data collection-engine-table">
          <thead>
            <tr>
              <th className="collection-engine-customer-col">
                <button
                  type="button"
                  className="th-sort"
                  onClick={() => toggleSort("name")}
                >
                  Customer
                  {sortIndicator(sortKey === "name", sortDir)}
                </button>
              </th>
              <th>Payment<br />In Charge</th>
              <th>Contact<br />Number</th>
              <th>Role</th>
              <th>
                <button
                  type="button"
                  className="th-sort"
                  onClick={() => toggleSort("saleExecutive")}
                >
                  Sales
                  <br />
                  Executive
                  {sortIndicator(sortKey === "saleExecutive", sortDir)}
                </button>
              </th>
              <th>
                <button
                  type="button"
                  className="th-sort"
                  onClick={() => toggleSort("dealingCompany")}
                >
                  Dealing
                  <br />
                  Company
                  {sortIndicator(sortKey === "dealingCompany", sortDir)}
                </button>
              </th>
              <th className="cell-num">
                <button
                  type="button"
                  className="th-sort"
                  onClick={() => toggleSort("due")}
                >
                  Total Due
                  {sortIndicator(sortKey === "due", sortDir)}
                </button>
              </th>
              <th className="cell-num">
                <button
                  type="button"
                  className="th-sort"
                  onClick={() => toggleSort("overdue")}
                >
                  Overdue
                  {sortIndicator(sortKey === "overdue", sortDir)}
                </button>
              </th>
              <th>
                <button
                  type="button"
                  className="th-sort"
                  onClick={() => toggleSort("lastPaymentDate")}
                >
                  Last Payment
                  <br />
                  Date
                  {sortIndicator(sortKey === "lastPaymentDate", sortDir)}
                </button>
              </th>
              <th className="cell-num">Last Payment<br />Amount</th>
              <th className="cell-num">Credit<br />Period</th>
              <th className="collection-date-col">
                <button
                  type="button"
                  className="th-sort"
                  onClick={() => toggleSort("plannedCollectionCallDate")}
                >
                  Planned Call
                  <br />
                  Date
                  {sortIndicator(
                    sortKey === "plannedCollectionCallDate",
                    sortDir,
                  )}
                </button>
              </th>
              <th className="collection-followup-col">Follow up 3</th>
              <th className="collection-followup-col">Follow up 2</th>
              <th className="collection-followup-col">Follow up 1</th>
              <th className="collection-whatsapp-col">Payment</th>
              <th className="collection-whatsapp-col">Owner</th>
            </tr>
          </thead>
          <tbody>
            {filteredRows.map((row) => {
              const paymentWaInput: CollectionWhatsAppInput = {
                recipientName: row.paymentInChargeName,
                recipientContact: row.paymentInChargeContact,
                dealingCompany: row.dealingCompany,
                due: row.due,
                overdue: row.overdue,
                recipient: "payment",
              };
              const ownerWaInput: CollectionWhatsAppInput = {
                recipientName: row.ownerName,
                recipientContact: row.ownerContact,
                dealingCompany: row.dealingCompany,
                due: row.due,
                overdue: row.overdue,
                recipient: "owner",
                canMessageOwner,
              };
              const paymentWaDisabledReason =
                collectionWhatsAppDisabledReason(paymentWaInput);
              const paymentWaLinks = collectionWhatsAppLinks(paymentWaInput);
              const ownerWaDisabledReason =
                collectionWhatsAppDisabledReason(ownerWaInput);
              const ownerWaLinks = collectionWhatsAppLinks(ownerWaInput);
              return (
                <tr
                  key={row.id}
                  data-row-id={row.id}
                  className={rowClassName(
                    row.plannedCollectionCallDate,
                    today,
                  )}
                >
                  <td className="collection-engine-customer-col">
                    {capitalizeName(row.name) ?? row.name}
                  </td>
                  <td>
                    {row.paymentInChargeName
                      ? (capitalizeName(row.paymentInChargeName) ??
                        row.paymentInChargeName)
                      : "—"}
                  </td>
                  <td>{row.paymentInChargeContact ?? "—"}</td>
                  <td>
                    {row.paymentInChargeRole
                      ? (capitalizeName(row.paymentInChargeRole) ??
                        row.paymentInChargeRole)
                      : "—"}
                  </td>
                  <td>
                    {row.saleExecutive
                      ? (capitalizeName(row.saleExecutive) ?? row.saleExecutive)
                      : "—"}
                  </td>
                  <td>
                    {row.dealingCompany
                      ? (capitalizeName(row.dealingCompany) ??
                        row.dealingCompany)
                      : "—"}
                  </td>
                  <td className="cell-num">{formatAmount(row.due)}</td>
                  <td className="cell-num">{formatAmount(row.overdue)}</td>
                  <td>{formatDateDdMmYyyy(row.lastPaymentDate)}</td>
                  <td className="cell-num">
                    {row.lastPaymentAmount
                      ? formatAmount(row.lastPaymentAmount)
                      : "—"}
                  </td>
                  <td className="cell-num">
                    {formatCreditPeriod(row.creditDays)}
                  </td>
                  <td className="collection-date-col">
                    <input
                      type="date"
                      lang="en-GB"
                      className="field-input collection-date-input"
                      aria-label={`Planned call for ${row.name}`}
                      min={today}
                      value={row.plannedCollectionCallDate ?? ""}
                      disabled={savingCallId === row.id || pending}
                      onChange={(e) =>
                        onPlannedCallChange(row.id, e.target.value)
                      }
                    />
                  </td>
                  <td className="collection-followup-col">
                    {formatDateDdMmYyyy(row.collectionFollowUp3)}
                  </td>
                  <td className="collection-followup-col">
                    {formatDateDdMmYyyy(row.collectionFollowUp2)}
                  </td>
                  <td className="collection-followup-col">
                    {formatDateDdMmYyyy(row.collectionFollowUp1)}
                  </td>
                  <td className="collection-whatsapp-col">
                    <CollectionWhatsAppButton
                      links={paymentWaLinks}
                      disabledReason={paymentWaDisabledReason}
                      ariaLabel={
                        paymentWaLinks
                          ? `WhatsApp ${row.paymentInChargeName ?? row.name}`
                          : (paymentWaDisabledReason ?? "WhatsApp unavailable")
                      }
                      title={
                        paymentWaLinks
                          ? "Open WhatsApp with collection message for payment in-charge"
                          : (paymentWaDisabledReason ?? "WhatsApp unavailable")
                      }
                      onError={setError}
                    />
                  </td>
                  <td className="collection-whatsapp-col">
                    <CollectionWhatsAppButton
                      links={ownerWaLinks}
                      disabledReason={ownerWaDisabledReason}
                      ariaLabel={
                        ownerWaLinks
                          ? `WhatsApp ${row.ownerName ?? row.name}`
                          : (ownerWaDisabledReason ?? "WhatsApp unavailable")
                      }
                      title={
                        ownerWaLinks
                          ? "Open WhatsApp with collection message for owner"
                          : (ownerWaDisabledReason ?? "WhatsApp unavailable")
                      }
                      onError={setError}
                    />
                  </td>
                </tr>
              );
            })}
            {filteredRows.length === 0 && (
              <tr>
                <td colSpan={17}>
                  {buyerRows.length === 0
                    ? "No outstanding dues."
                    : "No customers match these filters."}
                </td>
              </tr>
            )}
          </tbody>
          {filteredRows.length > 0 && (
            <tfoot>
              <tr>
                <td className="collection-engine-customer-col">
                  Total ({totals.count})
                </td>
                <td />
                <td />
                <td />
                <td />
                <td />
                <td className="cell-num">{formatAmount(totals.due.toFixed(2))}</td>
                <td className="cell-num">
                  {formatAmount(totals.overdue.toFixed(2))}
                </td>
                <td />
                <td />
                <td />
                <td />
                <td />
                <td />
                <td />
                <td className="collection-whatsapp-col" aria-hidden="true" />
                <td className="collection-whatsapp-col" aria-hidden="true" />
              </tr>
            </tfoot>
          )}
        </UpdateTableInteraction>
        </div>
      </div>
    </>
  );
}

function CollectionWhatsAppButton({
  links,
  disabledReason,
  ariaLabel,
  title,
  onError,
}: {
  links: { app: string; web: string } | null;
  disabledReason: string | null;
  ariaLabel: string;
  title: string;
  onError: (message: string) => void;
}) {
  return (
    <a
      className={`btn-whatsapp-icon${links ? "" : " disabled"}`}
      href={links?.web}
      rel="noopener noreferrer"
      aria-disabled={!links}
      aria-label={ariaLabel}
      tabIndex={links ? undefined : -1}
      onClick={(e) => {
        e.preventDefault();
        if (!links) {
          onError(disabledReason ?? "WhatsApp is unavailable for this row.");
          return;
        }
        const opened = openWhatsAppMessage(links);
        if (!opened) {
          onError("Open WhatsApp First");
        }
      }}
      title={title}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path
          fill="currentColor"
          d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.435 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"
        />
      </svg>
    </a>
  );
}
