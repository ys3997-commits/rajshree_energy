import "server-only";

import { DispatchTerms, ReceiptStatus } from "@/generated/prisma";
import { listDispatches, type DispatchFilters } from "@/lib/actions/receipts";
import { listCustomersForSelect } from "@/lib/actions/customers";
import {
  daysAgoIsoDayIst,
  todayIsoDayIst,
} from "@/lib/domain/dateRange";
import { listOrdersWithBalance } from "@/lib/actions/orders";
import {
  listPurchaseOrdersWithBalance,
  suggestNextPurchasePoNumber,
} from "@/lib/actions/purchaseOrders";
import { listTransporters } from "@/lib/actions/transporters";
import { listVessels } from "@/lib/actions/vessels";
import {
  suggestNextDispatchNumber,
  suggestNextPoNumber,
} from "@/lib/actions/dispatch";
import { listPortOptions } from "@/lib/actions/ports";

export type DispatchSearchParams = {
  receiptStatus?: string;
  purchaseUpdateStatus?: string;
  saleUpdateStatus?: string;
  receivedQtyStatus?: string;
  reconciliationStatus?: string;
  dispatchNumber?: string;
  poNumber?: string;
  purchasePoNumber?: string;
  vesselId?: string;
  vendorId?: string;
  customerId?: string;
  transporterId?: string;
  dispatchTerms?: string;
  dispatchDate?: string;
  dispatchDateStart?: string;
  dispatchDateEnd?: string;
  coalOrigin?: string;
  portId?: string;
};

export type DispatchRow = Awaited<ReturnType<typeof listDispatches>>[number];

const DEFAULT_DISPATCH_LOOKBACK_DAYS = 7;

function withDefaultDispatchDates(
  sp: DispatchSearchParams,
): DispatchSearchParams {
  if (sp.dispatchDate) return sp;
  if (sp.dispatchDateStart !== undefined || sp.dispatchDateEnd !== undefined) {
    return sp;
  }
  if (sp.dispatchNumber || sp.poNumber || sp.purchasePoNumber) return sp;
  return {
    ...sp,
    dispatchDateStart: daysAgoIsoDayIst(DEFAULT_DISPATCH_LOOKBACK_DAYS),
    dispatchDateEnd: todayIsoDayIst(),
  };
}

export async function loadDispatchListData(
  rawSp: DispatchSearchParams,
  options?: { includeCreateForm?: boolean },
) {
  const sp = withDefaultDispatchDates(rawSp);
  const includeCreateForm = options?.includeCreateForm !== false;
  const purchaseUpdateStatus: DispatchFilters["purchaseUpdateStatus"] =
    sp.purchaseUpdateStatus === "INVOICE" || sp.purchaseUpdateStatus === "TALLY"
      ? sp.purchaseUpdateStatus
      : "";
  const saleUpdateStatus: DispatchFilters["saleUpdateStatus"] =
    sp.saleUpdateStatus === "PENDING" || sp.saleUpdateStatus === "RECEIVED"
      ? sp.saleUpdateStatus
      : "";
  const receivedQtyStatus: DispatchFilters["receivedQtyStatus"] =
    sp.receivedQtyStatus === "INVOICE" || sp.receivedQtyStatus === "WEIGHT"
      ? sp.receivedQtyStatus
      : "";
  const reconciliationStatus: DispatchFilters["reconciliationStatus"] =
    sp.reconciliationStatus === "PENDING" ||
    sp.reconciliationStatus === "RECONCILED"
      ? sp.reconciliationStatus
      : "";
  const dispatchTerms: DispatchFilters["dispatchTerms"] =
    sp.dispatchTerms === DispatchTerms.FOR ||
    sp.dispatchTerms === DispatchTerms.EX_PORT
      ? sp.dispatchTerms
      : "";
  const coalOrigin: DispatchFilters["coalOrigin"] =
    sp.coalOrigin === "domestic" || sp.coalOrigin === "imported"
      ? sp.coalOrigin
      : "";

  const filters: DispatchFilters = {
    receiptStatus: (sp.receiptStatus as ReceiptStatus) || "",
    purchaseUpdateStatus,
    saleUpdateStatus,
    receivedQtyStatus,
    reconciliationStatus,
    dispatchNumber: sp.dispatchNumber || "",
    poNumber: sp.poNumber || "",
    purchasePoNumber: sp.purchasePoNumber || "",
    vesselId: sp.vesselId || "",
    vendorId: sp.vendorId || "",
    customerId: sp.customerId || "",
    transporterId: sp.transporterId || "",
    dispatchTerms,
    dispatchDate: sp.dispatchDate || "",
    dispatchDateStart: sp.dispatchDateStart || "",
    dispatchDateEnd: sp.dispatchDateEnd || "",
    coalOrigin,
    portId: sp.portId || "",
  };

  const [
    dispatches,
    customers,
    vessels,
    balanceOrders,
    balancePurchases,
    ports,
    transporters,
    suggestedPo,
    suggestedPurchasePo,
    suggestedDispatchNumber,
  ] = await Promise.all([
    listDispatches(filters),
    listCustomersForSelect({ activeOnly: true }),
    listVessels(),
    includeCreateForm ? listOrdersWithBalance() : Promise.resolve([]),
    includeCreateForm ? listPurchaseOrdersWithBalance() : Promise.resolve([]),
    listPortOptions(),
    includeCreateForm ? listTransporters() : Promise.resolve([]),
    includeCreateForm ? suggestNextPoNumber() : Promise.resolve(""),
    includeCreateForm ? suggestNextPurchasePoNumber() : Promise.resolve(""),
    includeCreateForm ? suggestNextDispatchNumber() : Promise.resolve(""),
  ]);

  const customerOpts = customers.map((c) => ({
    id: c.id,
    name: c.name,
    category: c.category,
    tcsCalculationBasis: c.tcsCalculationBasis,
    tcsBasisHistory: c.tcsBasisHistory,
  }));
  const activeVessels = vessels
    .filter((v) => v.active)
    .map((v) => ({ id: v.id, vesselName: v.vesselName }));

  return {
    filters,
    dispatches,
    customers: customers.map((c) => ({ id: c.id, name: c.name })),
    vessels: vessels.map((v) => ({ id: v.id, vesselName: v.vesselName })),
    ports: ports.map((p) => ({ id: p.id, name: p.name })),
    balanceOrders: balanceOrders.map((o) => ({
      poNumber: o.poNumber,
      balanceOrder: o.balanceOrder?.toString() ?? null,
      rate: o.rate?.toString() ?? null,
      customer: o.customer,
    })),
    balancePurchases: balancePurchases.map((p) => ({
      poNumber: p.poNumber,
      balanceOrder: p.balanceOrder?.toString() ?? null,
      rate: p.rate?.toString() ?? null,
      tcsCalculationBasis: p.tcsCalculationBasis,
      importer: p.importer,
      vessel: p.vessel,
      qualityClass: p.qualityClass,
    })),
    transporters: transporters.map((t) => ({ id: t.id, name: t.name })),
    suggestedPo,
    suggestedPurchasePo,
    suggestedDispatchNumber,
    customerOpts,
    activeVessels,
  };
}

export type DispatchListData = Awaited<ReturnType<typeof loadDispatchListData>>;

export {
  buildDispatchExportRows,
  buildUpdatePurchaseExportRows,
  buildUpdateSaleExportRows,
  dispatchExportColumns,
  dispatchExportColumnsPurchaseInvoiceAfterDate,
  dispatchExportColumnsReconciliation,
  dispatchExportColumnsUpdateSale,
  displayOrderDigits,
  formatPurchaseBasicAmount,
  formatPurchaseGstAmount,
  formatPurchaseTcsAmount,
  formatPurchaseTotalAmount,
  formatSaleGstAmount,
  formatSaleTcsAmount,
  formatSaleTotalAmount,
} from "./dispatchListFormat";
