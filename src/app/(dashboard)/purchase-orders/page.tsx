import {
  listPurchaseOrders,
  suggestNextPurchasePoNumber,
} from "@/lib/actions/purchaseOrders";
import { listCustomersForSelect } from "@/lib/actions/customers";
import { listPortOptions } from "@/lib/actions/ports";
import { listQualityClasses } from "@/lib/actions/qualities";
import { listVessels } from "@/lib/actions/vessels";
import {
  daysSinceOrder,
  displayOrderBalance,
  displayOrderQuantity,
  formatBankAmount,
  formatCreditPeriod,
  formatDateDdMmYyyy,
  formatOrderStatusForDisplay,
  formatOrderType,
  formatQualityClass,
  formatSaleOrderMt,
  orderBalanceRowClass,
} from "@/lib/domain/format";
import {
  resolveOrderListStatusFilter,
  resolveOrderListTypeFilter,
} from "@/lib/domain/orderListFilters";
import { QualityBalanceExtra } from "@/components/QualityBalanceExtra";
import { qualityBalances } from "@/lib/domain/qualityBalance";
import { CreatePurchaseOrderButton } from "@/components/CreatePurchaseOrderButton";
import { CloseQuantityButton } from "@/components/CloseQuantityButton";
import { TableDownloadButtons } from "@/components/TableDownloadButtons";
import Link from "next/link";

type SearchParams = Promise<{
  status?: string;
  orderType?: string;
  importerId?: string;
  vesselId?: string;
  qualityClassId?: string;
  portId?: string;
}>;

export default async function PurchaseOrdersPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const sp = await searchParams;
  const statusFilter = resolveOrderListStatusFilter(sp.status);
  const typeFilter = resolveOrderListTypeFilter(sp.orderType);

  const [orders, customers, vessels, ports, qualityClasses, suggestedPo] =
    await Promise.all([
    listPurchaseOrders({
      status: statusFilter,
      orderType: typeFilter,
      importerId: sp.importerId || "",
      vesselId: sp.vesselId || "",
      qualityClassId: sp.qualityClassId || "",
      portId: sp.portId || "",
    }),
    listCustomersForSelect({ activeOnly: true }),
    listVessels({ activeOnly: true }),
    listPortOptions(),
    listQualityClasses(),
    suggestNextPurchasePoNumber(),
  ]);

  const importers = customers.map((c) => ({
    id: c.id,
    name: c.name,
    tcsCalculationBasis: c.tcsCalculationBasis,
    tcsBasisHistory: c.tcsBasisHistory,
  }));
  const activeVessels = vessels;

  const exportColumns = [
    { key: "poNumber", header: "Purchase PO" },
    { key: "date", header: "Date" },
    { key: "vendor", header: "Vendor" },
    { key: "vessel", header: "Vessel" },
    { key: "type", header: "Type" },
    { key: "quality", header: "Quality class" },
    { key: "daysSince", header: "Days since order", align: "right" as const },
    { key: "quantity", header: "Quantity", align: "right" as const },
    { key: "dispatched", header: "Dispatched", align: "right" as const },
    { key: "closing", header: "Closing", align: "right" as const },
    { key: "balance", header: "Balance", align: "right" as const },
    { key: "rate", header: "Basic rate", align: "right" as const },
    { key: "finalRate", header: "Final rate", align: "right" as const },
    { key: "status", header: "Status" },
  ];

  const exportRows = orders.map((row) => ({
    poNumber: row.poNumber,
    date: formatDateDdMmYyyy(row.orderDate?.toISOString() ?? null),
    vendor: row.importer.name,
    vessel: row.vessel.vesselName,
    type: formatOrderType(row.orderType),
    quality: formatQualityClass(row.qualityClass),
    daysSince: formatCreditPeriod(
      daysSinceOrder(row.orderDate, row.createdAt),
    ),
    quantity: formatSaleOrderMt(displayOrderQuantity(row)),
    dispatched: formatSaleOrderMt(row.dispatchedOrder),
    closing: formatSaleOrderMt(row.closingQuantity),
    balance: formatSaleOrderMt(displayOrderBalance(row)),
    rate: formatBankAmount(row.rate),
    finalRate: formatBankAmount(row.finalRate),
    status: formatOrderStatusForDisplay(row),
  }));

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Purchase orders</h1>
        </div>
        <CreatePurchaseOrderButton
          importers={importers}
          vessels={activeVessels.map((v) => ({
            id: v.id,
            vesselName: v.vesselName,
            qualityClassId: v.qualityClassId,
            qualityClass: v.qualityClass,
            port: v.port,
          }))}
          suggestedPo={suggestedPo}
        />
      </div>

      <form className="filters" method="get">
        <label>
          Status
          <select name="status" defaultValue={statusFilter}>
            <option value="">All</option>
            <option value="RUNNING">Running</option>
            <option value="COMPLETED">Completed</option>
          </select>
        </label>
        <label>
          Type
          <select name="orderType" defaultValue={typeFilter}>
            <option value="">All</option>
            <option value="REGULAR">Committed</option>
            <option value="OPEN">Open</option>
          </select>
        </label>
        <label>
          Vendor
          <select name="importerId" defaultValue={sp.importerId ?? ""}>
            <option value="">All</option>
            {importers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Vessel
          <select name="vesselId" defaultValue={sp.vesselId ?? ""}>
            <option value="">All</option>
            {vessels.map((v) => (
              <option key={v.id} value={v.id}>
                {v.vesselName}
              </option>
            ))}
          </select>
        </label>
        <label>
          Quality Class
          <select
            name="qualityClassId"
            defaultValue={sp.qualityClassId ?? ""}
          >
            <option value="">All</option>
            {qualityClasses.map((qc) => (
              <option key={qc.id} value={qc.id}>
                {formatQualityClass(qc)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Port
          <select name="portId" defaultValue={sp.portId ?? ""}>
            <option value="">All</option>
            {ports.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="btn btn-secondary">
          Filter
        </button>
        <TableDownloadButtons
          title="Purchase orders"
          filenameBase="purchase-orders"
          columns={exportColumns}
          rows={exportRows}
        />
      </form>

      <QualityBalanceExtra rows={qualityBalances(orders)} />

      <div className="table-wrap table-wrap-scroll purchase-orders-table-wrap">
        <div className="table-h-scroll"><table className="data purchase-orders-table">
          <thead>
            <tr>
              <th>Purchase PO</th>
              <th>Date</th>
              <th className="col-vendor">Vendor</th>
              <th className="col-vessel">Vessel</th>
              <th>Type</th>
              <th>Quality class</th>
              <th className="num col-days-since-order">
                Days since
                <br />
                order
              </th>
              <th className="num">Quantity</th>
              <th className="num">Dispatched</th>
              <th className="num">Closing</th>
              <th className="num">Balance</th>
              <th className="num">Basic rate</th>
              <th className="num">Final rate</th>
              <th>Status</th>
              <th className="col-actions">Actions</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((row) => {
              const canClose =
                formatOrderStatusForDisplay(row) === "Running";
              const balanceClass = orderBalanceRowClass(
                displayOrderBalance(row),
              );
              return (
                <tr
                  key={row.id}
                  className={balanceClass || undefined}
                >
                  <td>
                    <Link
                      href={`/purchase-orders/${row.id}`}
                      prefetch={false}
                      className="font-medium"
                    >
                      {row.poNumber}
                    </Link>
                  </td>
                  <td className="cell-date">
                    {formatDateDdMmYyyy(row.orderDate?.toISOString() ?? null)}
                  </td>
                  <td className="col-vendor">{row.importer.name}</td>
                  <td className="col-vessel">{row.vessel.vesselName}</td>
                  <td>{formatOrderType(row.orderType)}</td>
                  <td>{formatQualityClass(row.qualityClass)}</td>
                  <td className="num col-days-since-order">
                    {formatCreditPeriod(
                      daysSinceOrder(row.orderDate, row.createdAt),
                    )}
                  </td>
                  <td className="num">{formatSaleOrderMt(displayOrderQuantity(row))}</td>
                  <td className="num">{formatSaleOrderMt(row.dispatchedOrder)}</td>
                  <td className="num">{formatSaleOrderMt(row.closingQuantity)}</td>
                  <td className="num">{formatSaleOrderMt(displayOrderBalance(row))}</td>
                  <td className="num">{formatBankAmount(row.rate)}</td>
                  <td className="num">{formatBankAmount(row.finalRate)}</td>
                  <td>{formatOrderStatusForDisplay(row)}</td>
                  <td className="col-actions">
                    {canClose ? (
                      <CloseQuantityButton
                        orderId={row.id}
                        kind="purchase"
                        balanceMt={String(
                          displayOrderBalance(row) ?? row.balanceOrder ?? "0",
                        )}
                      />
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              );
            })}
            {orders.length === 0 && (
              <tr>
                <td colSpan={15}>No purchase orders match filters.</td>
              </tr>
            )}
          </tbody>
        </table></div>
      </div>
    </div>
  );
}
