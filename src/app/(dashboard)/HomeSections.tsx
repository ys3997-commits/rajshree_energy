import Link from "next/link";
import {
  getHomeDispatchCharts,
  getHomeFundCharts,
  getHomeOverdueCharts,
  getHomeQualityStockLists,
  getHomeVesselStockLists,
  getHomeLatestActivity,
  getHomePendingBillsByOwner,
  getHomeTodayKpis,
  getHomeDebtorDueByCoal,
  getHomeVendorBalances,
  getTopCustomersByCoalOrigin,
} from "@/lib/actions/dashboard";
import { getHomeDoInHandLists } from "@/lib/actions/doInHand";
import { listOrdersWithBalance } from "@/lib/actions/orders";
import {
  listPurchaseOrdersWithBalance,
  suggestNextPurchasePoNumber,
} from "@/lib/actions/purchaseOrders";
import { listCustomersForSelect } from "@/lib/actions/customers";
import { listTransporters } from "@/lib/actions/transporters";
import { listVessels } from "@/lib/actions/vessels";
import { listPortOptions } from "@/lib/actions/ports";
import { listQualityClasses } from "@/lib/actions/qualities";
import {
  suggestNextDispatchNumber,
  suggestNextPoNumber,
} from "@/lib/actions/dispatch";
import { formatDispatchMt } from "@/lib/domain/format";
import { getCurrentAccess } from "@/lib/auth/access";
import { canAccessPath } from "@/lib/auth/pages";
import { HomeQuickActions } from "@/components/HomeQuickActions";
import { HomeDispatchSplitChart } from "@/components/HomeDispatchSplitChart";
import { HomeKpiStrip } from "@/components/HomeKpiStrip";
import { HomeLatestActivityStrip } from "@/components/HomeLatestActivityStrip";
import { HomePendingBillsStrip } from "@/components/HomePendingBillsStrip";
import { HomeDebtorDuePanel } from "@/components/HomeDebtorDuePanel";
import { HomeVendorBalancesPanel } from "@/components/HomeVendorBalancesPanel";

function formatQty(value: string): string {
  return formatDispatchMt(value);
}

function bucketTotalForDay(
  buckets: { key: string; isCurrent: boolean; total: string }[],
  date: string,
): string {
  return (
    buckets.find((b) => b.key === date)?.total ??
    buckets.find((b) => b.isCurrent)?.total ??
    "0"
  );
}

function sumQtyField(
  rows: { unsoldQty: string; stockInHand: string }[],
  field: "unsoldQty" | "stockInHand",
): string {
  let total = 0;
  for (const row of rows) {
    total += Number(row[field]) || 0;
  }
  return total.toString();
}

export function HomeSectionFallback({ label }: { label: string }) {
  return (
    <div className="home-section-fallback" aria-busy="true" aria-label={label}>
      <div className="page-loading-line" />
      <div className="page-loading-grid">
        <div className="page-loading-card" />
        <div className="page-loading-card" />
      </div>
    </div>
  );
}

/** Activity + KPIs + pending bills + debtor due — first paint. */
export async function HomeAboveFold() {
  const [
    access,
    latestActivity,
    overdueCharts,
    qualityStockLists,
    debtorDueByCoal,
    todayKpis,
    pendingBillsByOwner,
  ] = await Promise.all([
    getCurrentAccess(),
    getHomeLatestActivity(),
    getHomeOverdueCharts(),
    getHomeQualityStockLists(),
    getHomeDebtorDueByCoal(),
    getHomeTodayKpis(),
    getHomePendingBillsByOwner(),
  ]);

  const canOpenBills = canAccessPath(
    access.kind === "none" ? [] : access.pageKeys,
    "/bills",
  );
  const domesticQualityStock = qualityStockLists.domestic;
  const importedQualityStock = qualityStockLists.imported;

  return (
    <>
      <HomeLatestActivityStrip
        purchaseSalesDate={latestActivity.purchaseSalesDate}
        paymentDate={latestActivity.paymentDate}
        discountDate={latestActivity.discountDate}
      />

      <HomeKpiStrip
        date={todayKpis.date}
        dispatchedQuantity={todayKpis.dispatchedQuantity}
        profit={todayKpis.profit}
        fundReceived={todayKpis.fundReceived}
        overdue={bucketTotalForDay(overdueCharts.days, todayKpis.todayDate)}
        stockInHand={sumQtyField(
          [...domesticQualityStock, ...importedQualityStock],
          "stockInHand",
        )}
        unsoldQuantity={sumQtyField(
          [...domesticQualityStock, ...importedQualityStock],
          "unsoldQty",
        )}
      />

      {canOpenBills ? (
        <HomePendingBillsStrip owners={pendingBillsByOwner} />
      ) : null}

      <HomeDebtorDuePanel due={debtorDueByCoal} />
    </>
  );
}

/** Create-order / dispatch forms — deferred so they never block first paint. */
export async function HomeQuickActionsSection() {
  const [
    access,
    customers,
    ports,
    vessels,
    qualityClasses,
    suggestedPo,
    suggestedPurchasePo,
    balanceOrders,
    balancePurchases,
    transporters,
    suggestedDispatchNumber,
  ] = await Promise.all([
    getCurrentAccess(),
    listCustomersForSelect({ activeOnly: true }),
    listPortOptions(),
    listVessels({ activeOnly: true }),
    listQualityClasses(),
    suggestNextPoNumber(),
    suggestNextPurchasePoNumber(),
    listOrdersWithBalance(),
    listPurchaseOrdersWithBalance(),
    listTransporters(),
    suggestNextDispatchNumber(),
  ]);

  const canOpen = (href: string) =>
    canAccessPath(access.kind === "none" ? [] : access.pageKeys, href);

  return (
    <section className="home-section">
      <div className="home-section-head">
        <h2 className="home-section-title">Quick links</h2>
      </div>
      <HomeQuickActions
        allowed={{
          orders: canOpen("/orders"),
          purchaseOrders: canOpen("/purchase-orders"),
          dispatches: canOpen("/dispatches"),
          customers: canOpen("/customers"),
          vessels: canOpen("/vessels"),
          qualities: canOpen("/qualities"),
          transporters: canOpen("/transporters"),
          doInHand: canOpen("/reports/do-in-hand"),
        }}
        customers={customers.map((c) => ({
          id: c.id,
          name: c.name,
          category: c.category,
          creditDays: c.creditDays,
          tcsCalculationBasis: c.tcsCalculationBasis,
          tcsBasisHistory: c.tcsBasisHistory,
        }))}
        importers={customers.map((c) => ({
          id: c.id,
          name: c.name,
          tcsCalculationBasis: c.tcsCalculationBasis,
          tcsBasisHistory: c.tcsBasisHistory,
        }))}
        ports={ports.map((p) => ({ id: p.id, name: p.name }))}
        orders={balanceOrders.map((o) => ({
          poNumber: o.poNumber,
          balanceOrder: o.balanceOrder?.toString() ?? null,
          rate: o.rate?.toString() ?? null,
          customer: o.customer,
        }))}
        purchaseOrders={balancePurchases.map((p) => ({
          poNumber: p.poNumber,
          balanceOrder: p.balanceOrder?.toString() ?? null,
          rate: p.rate?.toString() ?? null,
          tcsCalculationBasis: p.tcsCalculationBasis,
          importer: p.importer,
          vessel: p.vessel,
          qualityClass: p.qualityClass,
        }))}
        vessels={vessels.map((v) => ({
          id: v.id,
          vesselName: v.vesselName,
          qualityClassId: v.qualityClassId,
          qualityClass: v.qualityClass,
          port: v.port,
        }))}
        transporters={transporters.map((t) => ({ id: t.id, name: t.name }))}
        qualityClasses={qualityClasses.map((qc) => ({
          id: qc.id,
          domestic: qc.domestic,
          origin: qc.origin,
          qualityOption: qc.qualityOption,
        }))}
        suggestedPo={suggestedPo}
        suggestedPurchasePo={suggestedPurchasePo}
        suggestedDispatchNumber={suggestedDispatchNumber}
      />
    </section>
  );
}

export async function HomeChartsSection() {
  const [dispatchCharts, fundCharts, overdueCharts] = await Promise.all([
    getHomeDispatchCharts(),
    getHomeFundCharts(),
    getHomeOverdueCharts(),
  ]);

  const monthlyDispatches = dispatchCharts.months;
  const currentMonthDispatch = monthlyDispatches.filter((b) => b.isCurrent);
  const dailyDispatches = dispatchCharts.days;
  const monthlyProfit = dispatchCharts.profitMonths;
  const monthlyNetProfit = dispatchCharts.profitMonthsNet;
  const currentMonthProfit = monthlyProfit.filter((b) => b.isCurrent);
  const dailyProfit = dispatchCharts.profitDays;
  const monthlyProfitDiscount = dispatchCharts.profitMonthDiscount;
  const currentMonthProfitDiscount = dispatchCharts.profitCurrentMonthDiscount;
  const dailyProfitDiscount = dispatchCharts.profitDayDiscount;
  const dailyFundsReceived = fundCharts.days;
  const dailyOverdue = overdueCharts.days;

  return (
    <>
      <div className="home-dispatch-grid">
        <HomeDispatchSplitChart
          eyebrow="Last 6 months · totals this month"
          title="Monthly Dispatch"
          buckets={monthlyDispatches}
          statsBuckets={currentMonthDispatch}
          ariaLabel="Month-wise domestic and imported dispatch totals for the last six months"
        />
        <HomeDispatchSplitChart
          eyebrow="Last 7 days"
          title="Daily Dispatch"
          buckets={dailyDispatches}
          ariaLabel="Day-wise domestic and imported dispatch totals"
        />
      </div>

      <div className="home-dispatch-grid">
        <HomeDispatchSplitChart
          eyebrow="Last 6 months · totals this month · net of discount"
          title="Monthly Profit"
          buckets={monthlyNetProfit}
          statsBuckets={currentMonthProfit}
          valueKind="rupees"
          discountSplit={monthlyProfitDiscount}
          statsDiscountSplit={currentMonthProfitDiscount}
          ariaLabel="Month-wise domestic and imported net profit totals for the last six months"
        />
        <HomeDispatchSplitChart
          eyebrow="Last 7 days · basic-rate margin"
          title="Daily Profit"
          buckets={dailyProfit}
          valueKind="rupees"
          discountSplit={dailyProfitDiscount}
          ariaLabel="Day-wise domestic and imported profit totals"
        />
      </div>

      <div className="home-dispatch-grid home-dispatch-grid-single">
        <HomeDispatchSplitChart
          eyebrow="Last 15 days"
          title="Fund Received"
          buckets={dailyFundsReceived}
          valueKind="rupees"
          totalMode="left"
          hideTotals
          barTone="fund"
          seriesLabels={{ left: "Received", total: "Total" }}
          ariaLabel="Day-wise fund received totals for the last 15 days"
        />
      </div>

      <div className="home-dispatch-grid home-dispatch-grid-single">
        <HomeDispatchSplitChart
          eyebrow="Last 15 days"
          title="Overdue"
          buckets={dailyOverdue}
          valueKind="rupees"
          totalMode="left"
          hideTotals
          barTone="overdue"
          seriesLabels={{ left: "Overdue", total: "Total" }}
          ariaLabel="Day-wise overdue totals for the last 15 days"
        />
      </div>
    </>
  );
}

export async function HomeStockListsSection() {
  const [
    qualityStockLists,
    vesselStockLists,
    doInHandLists,
    topCustomersByCoal,
    vendorBalances,
  ] = await Promise.all([
    getHomeQualityStockLists(),
    getHomeVesselStockLists(),
    getHomeDoInHandLists(),
    getTopCustomersByCoalOrigin(7),
    getHomeVendorBalances(),
  ]);

  const domesticQualityStock = qualityStockLists.domestic;
  const importedQualityStock = qualityStockLists.imported;
  const domesticVesselStock = vesselStockLists.domestic;
  const importedVesselStock = vesselStockLists.imported;
  const domesticDoInHand = doInHandLists.domestic;
  const importedDoInHand = doInHandLists.imported;
  const topDomesticCustomers = topCustomersByCoal.last30.domestic;
  const topImportedCustomers = topCustomersByCoal.last30.imported;
  const maxDomestic = Math.max(
    ...topDomesticCustomers.map((c) => Number(c.volume) || 0),
    0,
  );
  const maxImported = Math.max(
    ...topImportedCustomers.map((c) => Number(c.volume) || 0),
    0,
  );

  return (
    <>
      <div className="home-grid">
        <section className="home-panel">
          <div className="home-panel-head">
            <div>
              <h2 className="home-panel-title">Domestic Coal Stock</h2>
            </div>
            <Link href="/reports/product" className="home-panel-link">
              Quality report
            </Link>
          </div>

          {domesticQualityStock.length === 0 ? (
            <p className="home-empty">No domestic quality stock to show.</p>
          ) : (
            <ul className="home-quality-list">
              {domesticQualityStock.map((row) => (
                <li key={row.id}>
                  <Link
                    href={`/reports/product/${row.id}`}
                    className="home-quality-row"
                  >
                    <div className="home-quality-name">
                      <span className="home-quality-origin">
                        {row.origin} - {row.quality}
                      </span>
                    </div>
                    <div className="home-quality-metrics">
                      <div className="home-quality-metric">
                        <span className="home-quality-metric-value">
                          {formatQty(row.stockInHand)}
                        </span>
                        <span className="home-quality-metric-label">
                          Stock in hand
                        </span>
                      </div>
                      <div className="home-quality-metric">
                        <span className="home-quality-metric-value">
                          {formatQty(row.orderInHand)}
                        </span>
                        <span className="home-quality-metric-label">
                          Order in hand
                        </span>
                      </div>
                      <div className="home-quality-metric">
                        <span className="home-quality-metric-value">
                          {formatQty(row.unsoldQty)}
                        </span>
                        <span className="home-quality-metric-label">
                          Unsold qty
                        </span>
                      </div>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="home-panel">
          <div className="home-panel-head">
            <div>
              <h2 className="home-panel-title">Imported Coal Stock</h2>
            </div>
            <Link href="/reports/product" className="home-panel-link">
              Quality report
            </Link>
          </div>

          {importedQualityStock.length === 0 ? (
            <p className="home-empty">No imported quality stock to show.</p>
          ) : (
            <ul className="home-quality-list">
              {importedQualityStock.map((row) => (
                <li key={row.id}>
                  <Link
                    href={`/reports/product/${row.id}`}
                    className="home-quality-row"
                  >
                    <div className="home-quality-name">
                      <span className="home-quality-origin">
                        {row.origin} - {row.quality}
                      </span>
                    </div>
                    <div className="home-quality-metrics">
                      <div className="home-quality-metric">
                        <span className="home-quality-metric-value">
                          {formatQty(row.stockInHand)}
                        </span>
                        <span className="home-quality-metric-label">
                          Stock in hand
                        </span>
                      </div>
                      <div className="home-quality-metric">
                        <span className="home-quality-metric-value">
                          {formatQty(row.orderInHand)}
                        </span>
                        <span className="home-quality-metric-label">
                          Order in hand
                        </span>
                      </div>
                      <div className="home-quality-metric">
                        <span className="home-quality-metric-value">
                          {formatQty(row.unsoldQty)}
                        </span>
                        <span className="home-quality-metric-label">
                          Unsold qty
                        </span>
                      </div>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="home-grid" style={{ marginTop: "1.25rem" }}>
        <section className="home-panel">
          <div className="home-panel-head">
            <div>
              <h2 className="home-panel-title">Domestic Coal</h2>
            </div>
            <Link href="/reports/vessel/supplied" className="home-panel-link">
              Vessel supplied
            </Link>
          </div>

          {domesticVesselStock.length === 0 ? (
            <p className="home-empty">No domestic vessel stock to show.</p>
          ) : (
            <ul className="home-vessel-list">
              {domesticVesselStock.map((row) => (
                <li key={row.id}>
                  <Link
                    href={`/reports/vessel/supplied/${row.id}`}
                    className="home-vessel-row"
                  >
                    <div className="home-vessel-main">
                      <span className="home-vessel-name">{row.vesselName}</span>
                      <span className="home-vessel-quality">
                        {row.origin} · {row.quality}
                      </span>
                    </div>
                    <div className="home-vessel-metric">
                      <span className="home-vessel-metric-value">
                        {formatQty(row.stockInHand)}
                      </span>
                      <span className="home-vessel-metric-label">
                        Stock in hand
                      </span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="home-panel">
          <div className="home-panel-head">
            <div>
              <h2 className="home-panel-title">Imported Coal</h2>
            </div>
            <Link href="/reports/vessel/supplied" className="home-panel-link">
              Vessel supplied
            </Link>
          </div>

          {importedVesselStock.length === 0 ? (
            <p className="home-empty">No imported vessel stock to show.</p>
          ) : (
            <ul className="home-vessel-list">
              {importedVesselStock.map((row) => (
                <li key={row.id}>
                  <Link
                    href={`/reports/vessel/supplied/${row.id}`}
                    className="home-vessel-row"
                  >
                    <div className="home-vessel-main">
                      <span className="home-vessel-name">{row.vesselName}</span>
                      <span className="home-vessel-quality">
                        {row.origin} · {row.quality}
                      </span>
                    </div>
                    <div className="home-vessel-metric">
                      <span className="home-vessel-metric-value">
                        {formatQty(row.stockInHand)}
                      </span>
                      <span className="home-vessel-metric-label">
                        Stock in hand
                      </span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="home-grid" style={{ marginTop: "1.25rem" }}>
        <section className="home-panel">
          <div className="home-panel-head">
            <div>
              <h2 className="home-panel-title">DO in Hand — Domestic Coal</h2>
            </div>
            <Link href="/reports/do-in-hand" className="home-panel-link">
              DO in Hand
            </Link>
          </div>

          {domesticDoInHand.length === 0 ? (
            <p className="home-empty">No domestic DO in hand to show.</p>
          ) : (
            <ul className="home-vessel-list">
              {domesticDoInHand.map((row) => (
                <li key={row.id}>
                  <Link href="/reports/do-in-hand" className="home-vessel-row">
                    <div className="home-vessel-main">
                      <span className="home-vessel-name">{row.vesselName}</span>
                      <span className="home-vessel-quality">{row.vendorName}</span>
                      <span className="home-vessel-quality">
                        {row.origin} · {row.quality}
                      </span>
                    </div>
                    <div className="home-vessel-metric">
                      <span className="home-vessel-metric-value">
                        {formatQty(row.doInHand)}
                      </span>
                      <span className="home-vessel-metric-label">
                        DO in hand
                      </span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="home-panel">
          <div className="home-panel-head">
            <div>
              <h2 className="home-panel-title">DO in Hand — Imported Coal</h2>
            </div>
            <Link href="/reports/do-in-hand" className="home-panel-link">
              DO in Hand
            </Link>
          </div>

          {importedDoInHand.length === 0 ? (
            <p className="home-empty">No imported DO in hand to show.</p>
          ) : (
            <ul className="home-vessel-list">
              {importedDoInHand.map((row) => (
                <li key={row.id}>
                  <Link href="/reports/do-in-hand" className="home-vessel-row">
                    <div className="home-vessel-main">
                      <span className="home-vessel-name">{row.vesselName}</span>
                      <span className="home-vessel-quality">{row.vendorName}</span>
                      <span className="home-vessel-quality">
                        {row.origin} · {row.quality}
                      </span>
                    </div>
                    <div className="home-vessel-metric">
                      <span className="home-vessel-metric-value">
                        {formatQty(row.doInHand)}
                      </span>
                      <span className="home-vessel-metric-label">
                        DO in hand
                      </span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <HomeVendorBalancesPanel balances={vendorBalances} />

      <div className="home-grid" style={{ marginTop: "1.25rem" }}>
        <section className="home-panel">
          <div className="home-panel-head">
            <div>
              <p className="home-eyebrow">Last 30 days · volume</p>
              <h2 className="home-panel-title">Top Domestic Coal Buyer</h2>
            </div>
            <Link href="/customers" className="home-panel-link">
              Customers
            </Link>
          </div>

          {topDomesticCustomers.length === 0 ? (
            <p className="home-empty">No domestic dispatches in the last month.</p>
          ) : (
            <ul className="home-rank-list">
              {topDomesticCustomers.map((customer, index) => {
                const volume = Number(customer.volume) || 0;
                const width =
                  maxDomestic > 0 ? (volume / maxDomestic) * 100 : 0;
                return (
                  <li key={customer.id}>
                    <div className="home-rank-row home-rank-row-static">
                      <span className="home-rank-index">{index + 1}</span>
                      <span className="home-rank-main">
                        <span className="home-rank-title">{customer.name}</span>
                        <span className="home-inline-bar" aria-hidden="true">
                          <span style={{ width: `${width}%` }} />
                        </span>
                      </span>
                      <span className="home-rank-metric">
                        <span className="home-rank-metric-value">
                          {formatQty(customer.volume)}
                        </span>
                        <span className="home-rank-metric-label">volume</span>
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="home-panel">
          <div className="home-panel-head">
            <div>
              <p className="home-eyebrow">Last 30 days · volume</p>
              <h2 className="home-panel-title">Top Imported Coal Buyer</h2>
            </div>
            <Link href="/customers" className="home-panel-link">
              Customers
            </Link>
          </div>

          {topImportedCustomers.length === 0 ? (
            <p className="home-empty">No imported dispatches in the last month.</p>
          ) : (
            <ul className="home-rank-list">
              {topImportedCustomers.map((customer, index) => {
                const volume = Number(customer.volume) || 0;
                const width =
                  maxImported > 0 ? (volume / maxImported) * 100 : 0;
                return (
                  <li key={customer.id}>
                    <div className="home-rank-row home-rank-row-static">
                      <span className="home-rank-index">{index + 1}</span>
                      <span className="home-rank-main">
                        <span className="home-rank-title">{customer.name}</span>
                        <span className="home-inline-bar" aria-hidden="true">
                          <span style={{ width: `${width}%` }} />
                        </span>
                      </span>
                      <span className="home-rank-metric">
                        <span className="home-rank-metric-value">
                          {formatQty(customer.volume)}
                        </span>
                        <span className="home-rank-metric-label">volume</span>
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
