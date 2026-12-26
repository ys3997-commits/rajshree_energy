"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { TableDownloadButtons } from "@/components/TableDownloadButtons";
import type { CustomerCategory } from "@/generated/prisma";
import type {
  CustomerAnalysisDispatchRow,
  CustomerAnalysisPurchaseOrderRow,
  CustomerAnalysisSaleOrderRow,
  CustomerSideMetrics,
} from "@/lib/actions/reports";
import {
  capitalizeName,
  displayOrderBalance,
  displayOrderQuantity,
  formatAmount,
  formatCreditPeriod,
  formatCustomerCategory,
  formatDateDdMmYyyy,
  formatDispatchMt,
  formatIndianNumber,
  formatMt,
  formatOrderType,
  formatRs,
  formatSaleOrderMt,
} from "@/lib/domain/format";

type CustomerProfile = {
  id: string;
  name: string;
  category: CustomerCategory;
  active: boolean;
  due: string;
  city: string | null;
  state: string | null;
  creditDays: number | null;
  saleExecutive: string | null;
  ownerName: string | null;
  ownerContact: string | null;
  sector: string | null;
  email: string | null;
};

type AnalysisVariant = "customer" | "vendor";

type Props = {
  customer: CustomerProfile;
  saleSide: CustomerSideMetrics;
  purchaseSide: CustomerSideMetrics;
  saleOrders: CustomerAnalysisSaleOrderRow[];
  purchaseOrders: CustomerAnalysisPurchaseOrderRow[];
  dispatches: CustomerAnalysisDispatchRow[];
  filters: { dateFrom: string; dateTo: string };
  variant?: AnalysisVariant;
};

const VARIANT_COPY: Record<
  AnalysisVariant,
  {
    listHref: string;
    listLabel: string;
    backLabel: string;
    filenamePrefix: string;
    masterDispatchParam: "customerId" | "vendorId";
    tabsAria: string;
    partyNoun: string;
  }
> = {
  customer: {
    listHref: "/reports/customer-analysis",
    listLabel: "Customer analysis",
    backLabel: "← All customers",
    filenamePrefix: "customer-analysis",
    masterDispatchParam: "customerId",
    tabsAria: "Customer sections",
    partyNoun: "customer",
  },
  vendor: {
    listHref: "/reports/vendor-analysis",
    listLabel: "Vendor analysis",
    backLabel: "← All vendors",
    filenamePrefix: "vendor-analysis",
    masterDispatchParam: "vendorId",
    tabsAria: "Vendor sections",
    partyNoun: "vendor",
  },
};

type Tab = "overview" | "sale-orders" | "purchase-orders" | "dispatches";

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatBalance(value: string | null): string {
  if (value == null) return "—";
  return formatSaleOrderMt(value);
}

function formatVolume(value: string): string {
  const n = Number(value);
  if (!Number.isFinite(n) || n === 0) return "—";
  return formatSaleOrderMt(value);
}

function formatMargin(value: string | null): string {
  if (value == null || value === "") return "—";
  return `${value}%`;
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="ca-kpi">
      <span className="ca-kpi-label">{label}</span>
      <span className="ca-kpi-value">{value}</span>
    </div>
  );
}

function SideBlock({
  title,
  emptyLabel,
  metrics,
}: {
  title: string;
  emptyLabel: string;
  metrics: CustomerSideMetrics;
}) {
  const empty =
    metrics.orderCount === 0 && Number(metrics.dispatchedVolume) === 0;

  if (empty) {
    return (
      <section className="ca-side">
        <h2 className="ca-side-title">{title}</h2>
        <p className="ca-side-empty">{emptyLabel}</p>
      </section>
    );
  }

  return (
    <section className="ca-side">
      <h2 className="ca-side-title">{title}</h2>
      <div className="ca-kpi-grid">
        <Kpi label="Orders" value={String(metrics.orderCount)} />
        <Kpi label="Balance order" value={formatBalance(metrics.balanceOrder)} />
        <Kpi
          label="Dispatched"
          value={formatVolume(metrics.dispatchedVolume)}
        />
        <Kpi label="Total profit" value={formatAmount(metrics.totalProfit)} />
        <Kpi label="Avg profit / MT" value={formatAmount(metrics.avgProfitPerMt)} />
        <Kpi label="Margin" value={formatMargin(metrics.marginPercent)} />
        <Kpi
          label="Last dispatch"
          value={formatDate(metrics.lastDispatchDate)}
        />
      </div>
    </section>
  );
}

function EmptyOrders({
  kind,
  partyNoun,
}: {
  kind: "sale" | "purchase";
  partyNoun: string;
}) {
  return (
    <div className="table-wrap">
      <div className="table-h-scroll">
        <p className="empty-state">
          No {kind === "sale" ? "sale" : "purchase"} orders for this {partyNoun}.
        </p>
      </div>
    </div>
  );
}

function SaleOrdersTable({
  rows,
  partyNoun,
}: {
  rows: CustomerAnalysisSaleOrderRow[];
  partyNoun: string;
}) {
  if (rows.length === 0) {
    return <EmptyOrders kind="sale" partyNoun={partyNoun} />;
  }

  return (
    <div className="table-wrap table-wrap-scroll">
      <div className="table-h-scroll">
        <table className="data">
          <thead>
            <tr>
              <th>Sale Orders</th>
              <th>Date</th>
              <th>Quality Class</th>
              <th className="cell-num">Number of Lorries</th>
              <th className="cell-num">Order Qty</th>
              <th className="cell-num">Dispatched Qty</th>
              <th className="cell-num">Closing Qty</th>
              <th className="cell-num">Balance</th>
              <th className="cell-num">Trucks Dispatch</th>
              <th className="cell-num">Basic Rate</th>
              <th>Delivery Term</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((o) => (
              <tr key={o.id}>
                <td>
                  <Link href={`/orders/${o.id}`}>{o.poNumber}</Link>
                </td>
                <td className="cell-date">{formatDateDdMmYyyy(o.orderDate)}</td>
                <td>{o.qualityClass}</td>
                <td className="cell-num">
                  {formatIndianNumber(o.numberOfLorries)}
                </td>
                <td className="cell-num">
                  {formatSaleOrderMt(displayOrderQuantity(o))}
                </td>
                <td className="cell-num">
                  {formatSaleOrderMt(o.dispatchedOrder)}
                </td>
                <td className="cell-num">
                  {formatSaleOrderMt(o.closingQuantity)}
                </td>
                <td className="cell-num">
                  {formatSaleOrderMt(displayOrderBalance(o))}
                </td>
                <td className="cell-num">
                  {formatIndianNumber(o.trucksDispatch)}
                </td>
                <td className="cell-num">{formatRs(o.rate)}</td>
                <td>{o.deliveryTerms}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function PurchaseOrdersTable({
  rows,
  partyNoun,
}: {
  rows: CustomerAnalysisPurchaseOrderRow[];
  partyNoun: string;
}) {
  if (rows.length === 0) {
    return <EmptyOrders kind="purchase" partyNoun={partyNoun} />;
  }

  return (
    <div className="table-wrap table-wrap-scroll">
      <div className="table-h-scroll">
        <table className="data">
          <thead>
            <tr>
              <th>Purchase PO</th>
              <th>Date</th>
              <th>Vendor</th>
              <th>Vessel</th>
              <th>Type</th>
              <th>Quality class</th>
              <th className="cell-num">Quantity</th>
              <th className="cell-num">Dispatched</th>
              <th className="cell-num">Closing</th>
              <th className="cell-num">Balance</th>
              <th className="cell-num">Basic rate</th>
              <th className="cell-num">Final rate</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((o) => (
              <tr key={o.id}>
                <td>
                  <Link href={`/purchase-orders/${o.id}`}>{o.poNumber}</Link>
                </td>
                <td className="cell-date">{formatDateDdMmYyyy(o.orderDate)}</td>
                <td>{capitalizeName(o.vendorName) ?? o.vendorName}</td>
                <td>{o.vesselName}</td>
                <td>{formatOrderType(o.orderType)}</td>
                <td>{o.qualityClass}</td>
                <td className="cell-num">
                  {formatMt(displayOrderQuantity(o))}
                </td>
                <td className="cell-num">{formatMt(o.dispatchedOrder)}</td>
                <td className="cell-num">{formatMt(o.closingQuantity)}</td>
                <td className="cell-num">
                  {formatMt(displayOrderBalance(o))}
                </td>
                <td className="cell-num">{formatRs(o.rate)}</td>
                <td className="cell-num">{formatRs(o.finalRate)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function CustomerAnalysisDetail({
  customer,
  saleSide,
  purchaseSide,
  saleOrders,
  purchaseOrders,
  dispatches,
  filters,
  variant = "customer",
}: Props) {
  const [tab, setTab] = useState<Tab>("overview");
  const copy = VARIANT_COPY[variant];

  const displayName = capitalizeName(customer.name) ?? customer.name;
  const location = [customer.city, customer.state].filter(Boolean).join(", ");
  const filenameBase = `${copy.filenamePrefix}-${displayName.replace(/\s+/g, "-").toLowerCase()}`;

  const masterDispatchHref = useMemo(() => {
    const params = new URLSearchParams();
    params.set(copy.masterDispatchParam, customer.id);
    if (filters.dateFrom) params.set("dateFrom", filters.dateFrom);
    if (filters.dateTo) params.set("dateTo", filters.dateTo);
    return `/reports/master-dispatch?${params.toString()}`;
  }, [copy.masterDispatchParam, customer.id, filters.dateFrom, filters.dateTo]);

  const overviewExport = useMemo(() => {
    const columns = [
      { key: "side", header: "Side" },
      { key: "orders", header: "Orders", align: "right" as const },
      { key: "balance", header: "Balance order" },
      { key: "dispatched", header: "Dispatched" },
      { key: "totalProfit", header: "Total profit" },
      { key: "avgProfit", header: "Avg profit / MT" },
      { key: "margin", header: "Margin" },
      { key: "lastDispatch", header: "Last dispatch" },
    ];
    const rows = [
      {
        side: "Sale",
        orders: String(saleSide.orderCount),
        balance: formatBalance(saleSide.balanceOrder),
        dispatched: formatVolume(saleSide.dispatchedVolume),
        totalProfit: formatAmount(saleSide.totalProfit),
        avgProfit: formatAmount(saleSide.avgProfitPerMt),
        margin: formatMargin(saleSide.marginPercent),
        lastDispatch: formatDate(saleSide.lastDispatchDate),
      },
      {
        side: "Purchase",
        orders: String(purchaseSide.orderCount),
        balance: formatBalance(purchaseSide.balanceOrder),
        dispatched: formatVolume(purchaseSide.dispatchedVolume),
        totalProfit: formatAmount(purchaseSide.totalProfit),
        avgProfit: formatAmount(purchaseSide.avgProfitPerMt),
        margin: formatMargin(purchaseSide.marginPercent),
        lastDispatch: formatDate(purchaseSide.lastDispatchDate),
      },
    ];
    return { columns, rows, title: `${displayName} — overview` };
  }, [displayName, saleSide, purchaseSide]);

  const saleOrdersExport = useMemo(
    () => ({
      columns: [
        { key: "poNumber", header: "Sale Orders" },
        { key: "date", header: "Date" },
        { key: "quality", header: "Quality Class" },
        { key: "lorries", header: "Number of Lorries", align: "right" as const },
        { key: "orderQty", header: "Order Qty", align: "right" as const },
        { key: "dispatched", header: "Dispatched Qty", align: "right" as const },
        { key: "closing", header: "Closing Qty", align: "right" as const },
        { key: "balance", header: "Balance", align: "right" as const },
        { key: "trucks", header: "Trucks Dispatch", align: "right" as const },
        { key: "rate", header: "Basic Rate", align: "right" as const },
        { key: "delivery", header: "Delivery Term" },
      ],
      rows: saleOrders.map((o) => ({
        poNumber: o.poNumber,
        date: formatDateDdMmYyyy(o.orderDate),
        quality: o.qualityClass,
        lorries: formatIndianNumber(o.numberOfLorries),
        orderQty: formatSaleOrderMt(displayOrderQuantity(o)),
        dispatched: formatSaleOrderMt(o.dispatchedOrder),
        closing: formatSaleOrderMt(o.closingQuantity),
        balance: formatSaleOrderMt(displayOrderBalance(o)),
        trucks: formatIndianNumber(o.trucksDispatch),
        rate: formatRs(o.rate),
        delivery: o.deliveryTerms,
      })),
      title: `${displayName} — sale orders`,
    }),
    [displayName, saleOrders],
  );

  const purchaseOrdersExport = useMemo(
    () => ({
      columns: [
        { key: "poNumber", header: "Purchase PO" },
        { key: "date", header: "Date" },
        { key: "vendor", header: "Vendor" },
        { key: "vessel", header: "Vessel" },
        { key: "type", header: "Type" },
        { key: "quality", header: "Quality class" },
        { key: "quantity", header: "Quantity", align: "right" as const },
        { key: "dispatched", header: "Dispatched", align: "right" as const },
        { key: "closing", header: "Closing", align: "right" as const },
        { key: "balance", header: "Balance", align: "right" as const },
        { key: "rate", header: "Basic rate", align: "right" as const },
        { key: "finalRate", header: "Final rate", align: "right" as const },
      ],
      rows: purchaseOrders.map((o) => ({
        poNumber: o.poNumber,
        date: formatDateDdMmYyyy(o.orderDate),
        vendor: capitalizeName(o.vendorName) ?? o.vendorName,
        vessel: o.vesselName,
        type: formatOrderType(o.orderType),
        quality: o.qualityClass,
        quantity: formatMt(displayOrderQuantity(o)),
        dispatched: formatMt(o.dispatchedOrder),
        closing: formatMt(o.closingQuantity),
        balance: formatMt(displayOrderBalance(o)),
        rate: formatRs(o.rate),
        finalRate: formatRs(o.finalRate),
      })),
      title: `${displayName} — purchase orders`,
    }),
    [displayName, purchaseOrders],
  );

  const dispatchesExport = useMemo(
    () => ({
      columns: [
        { key: "date", header: "Date" },
        { key: "side", header: "Side" },
        { key: "vessel", header: "Vessel" },
        { key: "quality", header: "Quality class" },
        { key: "loaded", header: "Loaded Quantity", align: "right" as const },
        { key: "unloaded", header: "Unloaded Quantity", align: "right" as const },
        {
          key: "purchasePrice",
          header: "Basic Purchase Price",
          align: "right" as const,
        },
        { key: "salePrice", header: "Basic Sale Price", align: "right" as const },
        { key: "transporter", header: "Transporter Name" },
        { key: "freight", header: "Freight PMT", align: "right" as const },
        { key: "profitPmt", header: "Profit PMT", align: "right" as const },
        { key: "profitAmount", header: "Profit Amount", align: "right" as const },
      ],
      rows: dispatches.map((d) => ({
        date: formatDateDdMmYyyy(d.dispatchDate),
        side: d.side === "sale" ? "Sale" : "Purchase",
        vessel: d.vesselName,
        quality: d.qualityClass,
        loaded: formatDispatchMt(d.loadedQuantity),
        unloaded: formatDispatchMt(d.unloadedQuantity),
        purchasePrice: formatRs(d.basicPurchasePrice),
        salePrice: formatRs(d.basicSalePrice),
        transporter: d.transporterName
          ? (capitalizeName(d.transporterName) ?? d.transporterName)
          : "—",
        freight: formatRs(d.freightPmt),
        profitPmt: formatRs(d.profitPmt),
        profitAmount: formatAmount(d.profitAmount),
      })),
      title: `${displayName} — dispatches`,
    }),
    [displayName, dispatches],
  );

  const activeExport =
    tab === "overview"
      ? overviewExport
      : tab === "sale-orders"
        ? saleOrdersExport
        : tab === "purchase-orders"
          ? purchaseOrdersExport
          : dispatchesExport;

  const tabs: { id: Tab; label: string; count?: number }[] = [
    { id: "overview", label: "Overview" },
    { id: "sale-orders", label: "Sale orders", count: saleOrders.length },
    {
      id: "purchase-orders",
      label: "Purchase orders",
      count: purchaseOrders.length,
    },
    { id: "dispatches", label: "Dispatches", count: dispatches.length },
  ];

  return (
    <div className="customer-analysis-detail">
      <Link href={copy.listHref} className="back-link">
        {copy.backLabel}
      </Link>

      <div className="page-header">
        <div>
          <p className="page-eyebrow">
            <Link href="/books">Home</Link>
            <span aria-hidden="true"> · </span>
            <Link href={copy.listHref}>{copy.listLabel}</Link>
          </p>
          <h1 className="page-title">{displayName}</h1>
          <p className="page-subtitle">
            {formatCustomerCategory(customer.category)}
            {location ? ` · ${location}` : ""}
            {customer.active ? "" : " · Inactive"}
          </p>
        </div>
        <div className="detail-stat-row">
          <div className="detail-stat">
            <span className="detail-stat-label">Due</span>
            <span className="detail-stat-value">{formatAmount(customer.due)}</span>
          </div>
          <div className="detail-stat">
            <span className="detail-stat-label">Sale balance</span>
            <span className="detail-stat-value">
              {formatSaleOrderMt(saleSide.balanceOrder)}
            </span>
          </div>
          <div className="detail-stat">
            <span className="detail-stat-label">Purchase balance</span>
            <span className="detail-stat-value">
              {formatSaleOrderMt(purchaseSide.balanceOrder)}
            </span>
          </div>
          <div className="detail-stat">
            <span className="detail-stat-label">
              {variant === "vendor" ? "Purchase avg / MT" : "Sale avg / MT"}
            </span>
            <span className="detail-stat-value">
              {formatAmount(
                variant === "vendor"
                  ? purchaseSide.avgProfitPerMt
                  : saleSide.avgProfitPerMt,
              )}
            </span>
          </div>
        </div>
      </div>

      <div className="detail-meta">
        <div className="detail-meta-item">
          <span className="detail-meta-label">Credit</span>
          <span className="detail-meta-value">
            {formatCreditPeriod(customer.creditDays)}
          </span>
        </div>
        <div className="detail-meta-item">
          <span className="detail-meta-label">Sale executive</span>
          <span className="detail-meta-value">
            {customer.saleExecutive
              ? (capitalizeName(customer.saleExecutive) ??
                customer.saleExecutive)
              : "—"}
          </span>
        </div>
        <div className="detail-meta-item">
          <span className="detail-meta-label">Owner</span>
          <span className="detail-meta-value">
            {customer.ownerName
              ? (capitalizeName(customer.ownerName) ?? customer.ownerName)
              : "—"}
            {customer.ownerContact ? ` · ${customer.ownerContact}` : ""}
          </span>
        </div>
        <div className="detail-meta-item">
          <span className="detail-meta-label">Sector</span>
          <span className="detail-meta-value">{customer.sector || "—"}</span>
        </div>
        <div className="detail-meta-item">
          <span className="detail-meta-label">Email</span>
          <span className="detail-meta-value">{customer.email || "—"}</span>
        </div>
        <div className="detail-meta-item">
          <span className="detail-meta-label">Dispatch Register</span>
          <span className="detail-meta-value">
            <Link href={masterDispatchHref}>Open filtered report</Link>
          </span>
        </div>
      </div>

      <form className="filters" method="get">
        <label>
          From
          <input type="date" name="dateFrom" defaultValue={filters.dateFrom} />
        </label>
        <label>
          To
          <input type="date" name="dateTo" defaultValue={filters.dateTo} />
        </label>
        <button type="submit" className="btn">
          Apply dates
        </button>
        {(filters.dateFrom || filters.dateTo) && (
          <Link
            href={`${copy.listHref}/${customer.id}`}
            className="btn-link"
          >
            Clear
          </Link>
        )}
        <TableDownloadButtons
          title={activeExport.title}
          filenameBase={`${filenameBase}-${tab}`}
          columns={activeExport.columns}
          rows={activeExport.rows}
        />
      </form>
      <p className="filter-hint">
        Dates filter dispatched volume, profit, margin, and last dispatch.
        Balance order is always the current open quantity.
      </p>

      <div className="ca-tabs" role="tablist" aria-label={copy.tabsAria}>
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className={tab === t.id ? "ca-tab ca-tab-active" : "ca-tab"}
            onClick={() => setTab(t.id)}
          >
            {t.label}
            {t.count != null ? (
              <span className="ca-tab-count">{t.count}</span>
            ) : null}
          </button>
        ))}
      </div>

      {tab === "overview" && (
        <div className="ca-overview">
          <div className="ca-sides">
            <SideBlock
              title="Sale side (buyer)"
              emptyLabel={`No sale orders or dispatches for this ${copy.partyNoun}.`}
              metrics={saleSide}
            />
            <SideBlock
              title="Purchase side (vendor)"
              emptyLabel={`No purchase orders or dispatches for this ${copy.partyNoun}.`}
              metrics={purchaseSide}
            />
          </div>
        </div>
      )}

      {tab === "sale-orders" && (
        <section className="analysis-section">
          <h2 className="analysis-section-title">Sale orders</h2>
          <SaleOrdersTable rows={saleOrders} partyNoun={copy.partyNoun} />
        </section>
      )}

      {tab === "purchase-orders" && (
        <section className="analysis-section">
          <h2 className="analysis-section-title">Purchase orders</h2>
          <PurchaseOrdersTable
            rows={purchaseOrders}
            partyNoun={copy.partyNoun}
          />
        </section>
      )}

      {tab === "dispatches" && (
        <section className="analysis-section">
          <h2 className="analysis-section-title">Dispatches in range</h2>
          {dispatches.length === 0 ? (
            <div className="table-wrap">
              <div className="table-h-scroll"><p className="empty-state">No dispatches in this date range.</p></div>
            </div>
          ) : (
            <div className="table-wrap table-wrap-scroll">
              <div className="table-h-scroll"><table className="data">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Side</th>
                    <th>Vessel</th>
                    <th>Quality class</th>
                    <th className="cell-num">Loaded Quantity</th>
                    <th className="cell-num">Unloaded Quantity</th>
                    <th className="cell-num">Basic Purchase Price</th>
                    <th className="cell-num">Basic Sale Price</th>
                    <th>Transporter Name</th>
                    <th className="cell-num">Freight PMT</th>
                    <th className="cell-num">Profit PMT</th>
                    <th className="cell-num">Profit Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {dispatches.map((d) => (
                    <tr key={`${d.side}-${d.id}`}>
                      <td className="cell-date">
                        {formatDateDdMmYyyy(d.dispatchDate)}
                      </td>
                      <td>{d.side === "sale" ? "Sale" : "Purchase"}</td>
                      <td>{d.vesselName}</td>
                      <td>{d.qualityClass}</td>
                      <td className="cell-num">
                        {formatDispatchMt(d.loadedQuantity)}
                      </td>
                      <td className="cell-num">
                        {formatDispatchMt(d.unloadedQuantity)}
                      </td>
                      <td className="cell-num">{formatRs(d.basicPurchasePrice)}</td>
                      <td className="cell-num">{formatRs(d.basicSalePrice)}</td>
                      <td>
                        {d.transporterName
                          ? (capitalizeName(d.transporterName) ??
                            d.transporterName)
                          : "—"}
                      </td>
                      <td className="cell-num">{formatRs(d.freightPmt)}</td>
                      <td className="cell-num">{formatRs(d.profitPmt)}</td>
                      <td className="cell-num">{formatAmount(d.profitAmount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
