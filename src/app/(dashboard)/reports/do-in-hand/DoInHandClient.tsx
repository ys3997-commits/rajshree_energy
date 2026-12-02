"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  updateDoInHandPurchaseOrder,
  updateDoInHandStatus,
  type DoInHandFundRow,
  type DoInHandPurchaseOrderOption,
  type DoInHandPurchaseOrderRow,
} from "@/lib/actions/doInHand";
import { TableDownloadButtons } from "@/components/TableDownloadButtons";

type Props = {
  purchaseOrders: DoInHandPurchaseOrderRow[];
  funds: DoInHandFundRow[];
};

type FundSortKey =
  | "date"
  | "vendorName"
  | "accountName"
  | "amount"
  | "doVesselName";

type PoSortKey =
  | "date"
  | "vendor"
  | "vessel"
  | "qualityClass"
  | "quantity"
  | "dispatched"
  | "balance"
  | "totalAmount"
  | "fundPaid"
  | "blockAmount"
  | "balanceAmountToPay"
  | "deliveryOrder";

type SortDir = "asc" | "desc";

const FUND_AMOUNT_KEYS = new Set<FundSortKey>(["amount"]);
const PO_AMOUNT_KEYS = new Set<PoSortKey>([
  "quantity",
  "dispatched",
  "balance",
  "totalAmount",
  "fundPaid",
  "blockAmount",
  "balanceAmountToPay",
  "deliveryOrder",
]);

function numericValue(value: string | null | undefined): number {
  if (value == null || value === "" || value === "—") return 0;
  const cleaned = value.replace(/,/g, "").replace(/[^\d.-]/g, "");
  const n = Number(cleaned);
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

function fundVesselLabel(row: DoInHandFundRow): string {
  if (row.doPurchaseOrderLabel) return row.doPurchaseOrderLabel;
  if (row.doPurchaseOrderId) {
    const match = row.purchaseOrders.find(
      (order) => order.id === row.doPurchaseOrderId,
    );
    if (match) return match.label;
  }
  return "";
}

function ordersForVendor(
  orders: DoInHandPurchaseOrderOption[],
  vendorId: string,
): DoInHandPurchaseOrderOption[] {
  return orders.filter((order) => order.vendorId === vendorId);
}

export function DoInHandClient({ purchaseOrders, funds }: Props) {
  const router = useRouter();
  const [rows, setRows] = useState(funds);
  const [unlockedIds, setUnlockedIds] = useState<Record<string, boolean>>({});
  const [draftVessel, setDraftVessel] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const [fundSortKey, setFundSortKey] = useState<FundSortKey | null>(null);
  const [fundSortDir, setFundSortDir] = useState<SortDir>("desc");
  const [vendorFilter, setVendorFilter] = useState("");
  const [purchaseOrderFilter, setPurchaseOrderFilter] = useState("");
  const [poVendorFilter, setPoVendorFilter] = useState("");
  const [poVesselFilter, setPoVesselFilter] = useState("");
  const [poSortKey, setPoSortKey] = useState<PoSortKey | null>(null);
  const [poSortDir, setPoSortDir] = useState<SortDir>("desc");

  useEffect(() => {
    setRows(funds);
  }, [funds]);

  function toggleFundSort(key: FundSortKey) {
    if (fundSortKey === key) {
      setFundSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
      return;
    }
    setFundSortKey(key);
    setFundSortDir(key === "date" || key === "amount" ? "desc" : "asc");
  }

  function togglePoSort(key: PoSortKey) {
    if (poSortKey === key) {
      setPoSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
      return;
    }
    setPoSortKey(key);
    setPoSortDir(
      key === "date" || PO_AMOUNT_KEYS.has(key) ? "desc" : "asc",
    );
  }

  const vendorOptions = useMemo(() => {
    const byId = new Map<string, string>();
    for (const row of rows) {
      if (!byId.has(row.vendorId)) byId.set(row.vendorId, row.vendorName);
    }
    return [...byId.entries()]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => compareText(a.name, b.name));
  }, [rows]);

  const purchaseOrderOptions = useMemo(() => {
    const byId = new Map<string, DoInHandPurchaseOrderOption>();
    for (const row of rows) {
      if (vendorFilter && row.vendorId !== vendorFilter) continue;
      for (const order of ordersForVendor(row.purchaseOrders, row.vendorId)) {
        if (!byId.has(order.id)) byId.set(order.id, order);
      }
    }
    return [...byId.values()].sort((a, b) => {
      const byDate = b.dateIso.localeCompare(a.dateIso);
      if (byDate !== 0) return byDate;
      return compareText(a.label, b.label);
    });
  }, [rows, vendorFilter]);

  const sortedRows = useMemo(() => {
    const next = rows.filter((row) => {
      if (vendorFilter && row.vendorId !== vendorFilter) return false;
      if (
        purchaseOrderFilter &&
        row.doPurchaseOrderId !== purchaseOrderFilter
      ) {
        return false;
      }
      return true;
    });
    if (!fundSortKey) {
      return next.sort((a, b) => {
        if (a.needsPurchaseOrder !== b.needsPurchaseOrder) {
          return a.needsPurchaseOrder ? -1 : 1;
        }
        return b.dateIso.localeCompare(a.dateIso);
      });
    }

    const dir = fundSortDir === "asc" ? 1 : -1;
    return next.sort((a, b) => {
      if (fundSortKey === "date") {
        return a.dateIso.localeCompare(b.dateIso) * dir;
      }
      if (FUND_AMOUNT_KEYS.has(fundSortKey)) {
        return (numericValue(a.amount) - numericValue(b.amount)) * dir;
      }
      if (fundSortKey === "doVesselName") {
        return compareText(fundVesselLabel(a), fundVesselLabel(b)) * dir;
      }
      return compareText(a[fundSortKey], b[fundSortKey]) * dir;
    });
  }, [rows, fundSortKey, fundSortDir, vendorFilter, purchaseOrderFilter]);

  const poVendorOptions = useMemo(() => {
    return [...new Set(purchaseOrders.map((row) => row.vendor))].sort((a, b) =>
      compareText(a, b),
    );
  }, [purchaseOrders]);

  const poVesselOptions = useMemo(() => {
    const source = poVendorFilter
      ? purchaseOrders.filter((row) => row.vendor === poVendorFilter)
      : purchaseOrders;
    return [...new Set(source.map((row) => row.vessel))].sort((a, b) =>
      compareText(a, b),
    );
  }, [purchaseOrders, poVendorFilter]);

  const sortedPurchaseOrders = useMemo(() => {
    const next = purchaseOrders.filter((row) => {
      if (poVendorFilter && row.vendor !== poVendorFilter) return false;
      if (poVesselFilter && row.vessel !== poVesselFilter) return false;
      return true;
    });
    if (!poSortKey) return next;
    const dir = poSortDir === "asc" ? 1 : -1;
    return [...next].sort((a, b) => {
      if (poSortKey === "date") {
        return a.dateIso.localeCompare(b.dateIso) * dir;
      }
      if (PO_AMOUNT_KEYS.has(poSortKey)) {
        return (
          (numericValue(a[poSortKey]) - numericValue(b[poSortKey])) * dir
        );
      }
      return compareText(a[poSortKey], b[poSortKey]) * dir;
    });
  }, [purchaseOrders, poSortKey, poSortDir, poVendorFilter, poVesselFilter]);

  const poExportColumns = [
    { key: "date", header: "Date" },
    { key: "vendor", header: "Vendor" },
    { key: "vessel", header: "Vessel : PO date" },
    { key: "qualityClass", header: "Quality class" },
    { key: "quantity", header: "Quantity", align: "right" as const },
    { key: "dispatched", header: "Dispatched", align: "right" as const },
    { key: "balance", header: "Balance", align: "right" as const },
    { key: "totalAmount", header: "Total Amount", align: "right" as const },
    { key: "fundPaid", header: "Fund Paid", align: "right" as const },
    { key: "blockAmount", header: "Block Amount", align: "right" as const },
    {
      key: "balanceAmountToPay",
      header: "Bal Amt to pay",
      align: "right" as const,
    },
    { key: "deliveryOrder", header: "Delivery Order", align: "right" as const },
  ];

  const fundExportColumns = [
    { key: "date", header: "Date" },
    { key: "vendorName", header: "Vendor Name" },
    { key: "accountName", header: "Our current a/c" },
    { key: "amount", header: "Amount", align: "right" as const },
    { key: "directionLabel", header: "Type" },
    { key: "doVesselName", header: "Purchase order" },
    { key: "doStatus", header: "Status" },
  ];

  const fundExportRows = sortedRows.map((row) => ({
    date: row.date,
    vendorName: row.vendorName,
    accountName: row.accountName,
    amount: row.amount,
    directionLabel: row.directionLabel,
    doVesselName: fundVesselLabel(row),
    doStatus: row.doStatus === "PENDING" ? "Pending" : "Completed",
  }));

  function replaceRow(updated: DoInHandFundRow) {
    setRows((prev) => prev.map((row) => (row.id === updated.id ? updated : row)));
  }

  function selectedPurchaseOrderId(row: DoInHandFundRow): string {
    if (draftVessel[row.id] !== undefined) return draftVessel[row.id];
    if (row.doPurchaseOrderId) return row.doPurchaseOrderId;
    return "";
  }

  function vesselEditable(row: DoInHandFundRow): boolean {
    return (
      row.doStatus === "PENDING" ||
      row.needsPurchaseOrder ||
      !!unlockedIds[row.id]
    );
  }

  function beginEdit(row: DoInHandFundRow) {
    setError(null);
    setUnlockedIds((prev) => ({ ...prev, [row.id]: true }));
    setDraftVessel((prev) => ({
      ...prev,
      [row.id]: row.doPurchaseOrderId ?? "",
    }));
  }

  function cancelEdit(row: DoInHandFundRow) {
    setUnlockedIds((prev) => {
      const next = { ...prev };
      delete next[row.id];
      return next;
    });
    setDraftVessel((prev) => {
      const next = { ...prev };
      delete next[row.id];
      return next;
    });
  }

  function onSave(row: DoInHandFundRow) {
    setError(null);

    if (
      row.doStatus === "COMPLETED" &&
      !unlockedIds[row.id] &&
      !row.needsPurchaseOrder
    ) {
      setBusyId(row.id);
      startTransition(async () => {
        try {
          const updated = await updateDoInHandStatus({
            paymentId: row.id,
            status: "PENDING",
          });
          replaceRow(updated);
          router.refresh();
        } catch (err) {
          setError(err instanceof Error ? err.message : "Could not update");
        } finally {
          setBusyId(null);
        }
      });
      return;
    }

    const rawSelection = selectedPurchaseOrderId(row).trim();
    if (!rawSelection) {
      setError("Select the purchase order for this payment");
      return;
    }

    const purchaseOrderId = rawSelection;

    setBusyId(row.id);
    startTransition(async () => {
      try {
        let updated = row;
        if (purchaseOrderId !== row.doPurchaseOrderId) {
          updated = await updateDoInHandPurchaseOrder({
            paymentId: row.id,
            purchaseOrderId,
          });
        }
        if (updated.doStatus !== "COMPLETED") {
          updated = await updateDoInHandStatus({
            paymentId: row.id,
            status: "COMPLETED",
          });
        }
        replaceRow(updated);
        setUnlockedIds((prev) => {
          const next = { ...prev };
          delete next[row.id];
          return next;
        });
        setDraftVessel((prev) => {
          const next = { ...prev };
          delete next[row.id];
          return next;
        });
        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not save");
      } finally {
        setBusyId(null);
      }
    });
  }

  return (
    <div className="do-in-hand-page">
      <section className="do-in-hand-panel">
        <div className="do-in-hand-panel-head">
          <h2 className="do-in-hand-panel-title">Running purchase orders</h2>
          <div className="do-in-hand-filters">
            <label>
              Vendor
              <select
                className="field-input"
                value={poVendorFilter}
                onChange={(e) => {
                  const nextVendor = e.target.value;
                  setPoVendorFilter(nextVendor);
                  if (!nextVendor || !poVesselFilter) return;
                  const stillListed = purchaseOrders.some(
                    (row) =>
                      row.vendor === nextVendor && row.vessel === poVesselFilter,
                  );
                  if (!stillListed) setPoVesselFilter("");
                }}
              >
                <option value="">All</option>
                {poVendorOptions.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Vessel : PO date
              <select
                className="field-input"
                value={poVesselFilter}
                onChange={(e) => setPoVesselFilter(e.target.value)}
              >
                <option value="">All</option>
                {poVesselOptions.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <TableDownloadButtons
            title="Running purchase orders"
            filenameBase="do-in-hand-running-pos"
            columns={poExportColumns}
            rows={sortedPurchaseOrders}
          />
        </div>
        <div className="do-in-hand-table-wrap">
          <table className="data do-in-hand-po-table">
            <thead>
              <tr>
                <th>
                  <button
                    type="button"
                    className="th-sort"
                    onClick={() => togglePoSort("date")}
                  >
                    Date
                    {sortIndicator(poSortKey === "date", poSortDir)}
                  </button>
                </th>
                <th>
                  <button
                    type="button"
                    className="th-sort"
                    onClick={() => togglePoSort("vendor")}
                  >
                    Vendor
                    {sortIndicator(poSortKey === "vendor", poSortDir)}
                  </button>
                </th>
                <th>
                  <button
                    type="button"
                    className="th-sort"
                    onClick={() => togglePoSort("vessel")}
                  >
                    Vessel : PO date
                    {sortIndicator(poSortKey === "vessel", poSortDir)}
                  </button>
                </th>
                <th>
                  <button
                    type="button"
                    className="th-sort"
                    onClick={() => togglePoSort("qualityClass")}
                  >
                    Quality class
                    {sortIndicator(poSortKey === "qualityClass", poSortDir)}
                  </button>
                </th>
                <th className="num">
                  <button
                    type="button"
                    className="th-sort"
                    onClick={() => togglePoSort("quantity")}
                  >
                    Quantity
                    {sortIndicator(poSortKey === "quantity", poSortDir)}
                  </button>
                </th>
                <th className="num">
                  <button
                    type="button"
                    className="th-sort"
                    onClick={() => togglePoSort("dispatched")}
                  >
                    Dispatched
                    {sortIndicator(poSortKey === "dispatched", poSortDir)}
                  </button>
                </th>
                <th className="num">
                  <button
                    type="button"
                    className="th-sort"
                    onClick={() => togglePoSort("balance")}
                  >
                    Balance
                    {sortIndicator(poSortKey === "balance", poSortDir)}
                  </button>
                </th>
                <th className="num">
                  <button
                    type="button"
                    className="th-sort"
                    onClick={() => togglePoSort("totalAmount")}
                  >
                    Total Amount
                    {sortIndicator(poSortKey === "totalAmount", poSortDir)}
                  </button>
                </th>
                <th className="num">
                  <button
                    type="button"
                    className="th-sort"
                    onClick={() => togglePoSort("fundPaid")}
                  >
                    Fund Paid
                    {sortIndicator(poSortKey === "fundPaid", poSortDir)}
                  </button>
                </th>
                <th className="num">
                  <button
                    type="button"
                    className="th-sort"
                    onClick={() => togglePoSort("blockAmount")}
                  >
                    Block Amount
                    {sortIndicator(poSortKey === "blockAmount", poSortDir)}
                  </button>
                </th>
                <th className="num">
                  <button
                    type="button"
                    className="th-sort"
                    onClick={() => togglePoSort("balanceAmountToPay")}
                  >
                    Bal Amt to pay
                    {sortIndicator(
                      poSortKey === "balanceAmountToPay",
                      poSortDir,
                    )}
                  </button>
                </th>
                <th className="num">
                  <button
                    type="button"
                    className="th-sort"
                    onClick={() => togglePoSort("deliveryOrder")}
                  >
                    Delivery Order
                    {sortIndicator(poSortKey === "deliveryOrder", poSortDir)}
                  </button>
                </th>
              </tr>
            </thead>
            <tbody>
              {sortedPurchaseOrders.length === 0 ? (
                <tr>
                  <td colSpan={12}>
                    {purchaseOrders.length === 0
                      ? "No purchase orders with balance."
                      : "No purchase orders match these filters."}
                  </td>
                </tr>
              ) : (
                sortedPurchaseOrders.map((row) => (
                  <tr key={row.id}>
                    <td className="cell-date">{row.date}</td>
                    <td>{row.vendor}</td>
                    <td>{row.vessel}</td>
                    <td>{row.qualityClass}</td>
                    <td className="num">{row.quantity}</td>
                    <td className="num">{row.dispatched}</td>
                    <td className="num">{row.balance}</td>
                    <td className="num">{row.totalAmount}</td>
                    <td className="num">{row.fundPaid}</td>
                    <td className="num">{row.blockAmount}</td>
                    <td className="num">{row.balanceAmountToPay}</td>
                    <td className="num">{row.deliveryOrder}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="do-in-hand-panel">
        <div className="do-in-hand-panel-head">
          <h2 className="do-in-hand-panel-title">Vendor funds</h2>
          <div className="do-in-hand-filters">
            <label>
              Vendor name
              <select
                className="field-input"
                value={vendorFilter}
                onChange={(e) => {
                  const nextVendor = e.target.value;
                  setVendorFilter(nextVendor);
                  if (!nextVendor || !purchaseOrderFilter) return;
                  const belongsToVendor = rows.some(
                    (row) =>
                      row.vendorId === nextVendor &&
                      row.purchaseOrders.some(
                        (order) => order.id === purchaseOrderFilter,
                      ),
                  );
                  if (!belongsToVendor) setPurchaseOrderFilter("");
                }}
              >
                <option value="">All</option>
                {vendorOptions.map((vendor) => (
                  <option key={vendor.id} value={vendor.id}>
                    {vendor.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Purchase order
              <select
                className="field-input"
                value={purchaseOrderFilter}
                onChange={(e) => setPurchaseOrderFilter(e.target.value)}
              >
                <option value="">All</option>
                {purchaseOrderOptions.map((order) => (
                  <option key={order.id} value={order.id}>
                    {order.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <TableDownloadButtons
            title="Vendor funds"
            filenameBase="do-in-hand-funds"
            columns={fundExportColumns}
            rows={fundExportRows}
          />
        </div>

        {error ? <div className="error-box do-in-hand-error">{error}</div> : null}

        <div className="do-in-hand-table-wrap">
          <table className="data do-in-hand-fund-table">
            <thead>
              <tr>
                <th>
                  <button
                    type="button"
                    className="th-sort"
                    onClick={() => toggleFundSort("date")}
                  >
                    Date
                    {sortIndicator(fundSortKey === "date", fundSortDir)}
                  </button>
                </th>
                <th>
                  <button
                    type="button"
                    className="th-sort"
                    onClick={() => toggleFundSort("vendorName")}
                  >
                    Vendor Name
                    {sortIndicator(fundSortKey === "vendorName", fundSortDir)}
                  </button>
                </th>
                <th>
                  <button
                    type="button"
                    className="th-sort"
                    onClick={() => toggleFundSort("accountName")}
                  >
                    Our current a/c
                    {sortIndicator(fundSortKey === "accountName", fundSortDir)}
                  </button>
                </th>
                <th className="num">
                  <button
                    type="button"
                    className="th-sort"
                    onClick={() => toggleFundSort("amount")}
                  >
                    Amount
                    {sortIndicator(fundSortKey === "amount", fundSortDir)}
                  </button>
                </th>
                <th>
                  <button
                    type="button"
                    className="th-sort"
                    onClick={() => toggleFundSort("doVesselName")}
                  >
                    Purchase order
                    {sortIndicator(fundSortKey === "doVesselName", fundSortDir)}
                  </button>
                </th>
                <th className="cell-center">Save</th>
                <th className="cell-center">Edit</th>
              </tr>
            </thead>
            <tbody>
              {sortedRows.length === 0 ? (
                <tr>
                  <td colSpan={7}>
                    {rows.length === 0
                      ? "No fund paid or fund received for vendors with open balance purchase orders."
                      : "No vendor funds match these filters."}
                  </td>
                </tr>
              ) : (
                sortedRows.map((row) => {
                  const busy = pending && busyId === row.id;
                  const editable = vesselEditable(row);
                  const pendingDo = row.doStatus === "PENDING";
                  const unlocked = !!unlockedIds[row.id];
                  const needsChoice = row.needsPurchaseOrder;
                  const sameVendorOrders = ordersForVendor(
                    row.purchaseOrders,
                    row.vendorId,
                  );
                  return (
                    <tr
                      key={row.id}
                      className={
                        pendingDo || needsChoice
                          ? "do-in-hand-row-pending"
                          : "do-in-hand-row-completed"
                      }
                    >
                      <td className="cell-date">{row.date}</td>
                      <td>
                        <div className="do-in-hand-vendor-cell">
                          <span>{row.vendorName}</span>
                          <span
                            className={
                              row.direction === "RECEIVED"
                                ? "fund-type-in"
                                : "fund-type-out"
                            }
                          >
                            {row.directionLabel}
                          </span>
                        </div>
                      </td>
                      <td>{row.accountName}</td>
                      <td className="num">{row.amount}</td>
                      <td>
                        <select
                          className="do-in-hand-vessel-select"
                          value={selectedPurchaseOrderId(row)}
                          onChange={(e) =>
                            setDraftVessel((prev) => ({
                              ...prev,
                              [row.id]: e.target.value,
                            }))
                          }
                          disabled={busy || !editable}
                          aria-label={`Purchase order for ${row.vendorName}`}
                          title={fundVesselLabel(row) || "Select a purchase order"}
                        >
                          <option value="">Select purchase order</option>
                          {sameVendorOrders.map((order) => (
                            <option key={order.id} value={order.id}>
                              {order.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="cell-center">
                        <button
                          type="button"
                          className={
                            pendingDo || unlocked || needsChoice
                              ? "btn btn-sm btn-checklist-pending"
                              : "btn btn-sm btn-checklist-complete"
                          }
                          onClick={() => onSave(row)}
                          disabled={busy}
                          title={
                            pendingDo || unlocked || needsChoice
                              ? "Save this purchase order and mark completed"
                              : "Mark pending again"
                          }
                        >
                          {busy
                            ? "…"
                            : pendingDo || unlocked || needsChoice
                              ? "Save"
                              : "Completed"}
                        </button>
                      </td>
                      <td className="cell-center">
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() =>
                            unlocked ? cancelEdit(row) : beginEdit(row)
                          }
                          disabled={busy || pendingDo || needsChoice}
                          title={
                            pendingDo || needsChoice
                              ? "Choose the purchase order, then save"
                              : unlocked
                                ? "Cancel purchase order edit"
                                : "Edit purchase order"
                          }
                        >
                          {unlocked ? "Cancel" : "Edit"}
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
    </div>
  );
}
