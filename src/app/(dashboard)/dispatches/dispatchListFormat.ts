/**
 * Browser-safe dispatch list formatters / export helpers.
 * Do not import server actions, computations, or @prisma/client/runtime here.
 */
import {
  formatDateDdMmYyyy,
  formatDispatchMt,
  formatLorryNumber,
  formatQualityClass,
  formatAmount,
} from "@/lib/domain/format";
import {
  parsePurchaseOrderSequence,
  parseSaleOrderSequence,
} from "@/lib/domain/orderNumbers";
import {
  normalizeTcsCalculationBasis,
  PURCHASE_GST_RATE,
  PURCHASE_TCS_RATE,
} from "@/lib/domain/purchaseRate";
import { SALE_TCS_RATE, saleTcsApplies } from "@/lib/domain/saleRate";
import { displayDispatchNumber } from "@/lib/domain/dispatchNumbers";

export type AmountLike =
  | { toString(): string }
  | number
  | string
  | null
  | undefined;

/** Loose props for list views that also import Client Components. */
export type DispatchListViewData = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  filters: Record<string, any>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  dispatches: any[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  customers: any[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  vessels: any[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  balanceOrders: any[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  balancePurchases: any[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  transporters: any[];
  suggestedPo: string;
  suggestedPurchasePo: string;
  suggestedDispatchNumber: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  customerOpts: any[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  activeVessels: any[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  ports?: any[];
};

function toNumber(value: AmountLike): number | null {
  if (value == null || value === "") return null;
  const n = typeof value === "number" ? value : Number(value.toString());
  return Number.isFinite(n) ? n : null;
}

function purchaseTcsBaseAmount(
  basicAmount: number,
  gst: number,
  tcsBasis?: string | null,
): number {
  const basis = normalizeTcsCalculationBasis(tcsBasis);
  if (basis === "NOT_APPLICABLE") return 0;
  if (basis === "BASIC_PRICE") return basicAmount;
  return basicAmount + gst;
}

function gstAmount(weight: AmountLike, basicRate: AmountLike): number | null {
  const w = toNumber(weight);
  const r = toNumber(basicRate);
  if (w == null || r == null) return null;
  return w * r * PURCHASE_GST_RATE;
}

export function displayOrderDigits(
  poNumber: string,
  kind: "sale" | "purchase",
): string {
  const seq =
    kind === "sale"
      ? parseSaleOrderSequence(poNumber)
      : parsePurchaseOrderSequence(poNumber);
  if (seq != null) return String(seq).padStart(4, "0");
  return poNumber.replace(/^(SO|PO)\s+/i, "").trim() || poNumber;
}

export function formatPurchaseBasicAmount(
  weight: AmountLike,
  basicRate: AmountLike,
): string {
  const w = toNumber(weight);
  const r = toNumber(basicRate);
  if (w == null || r == null) return "—";
  return formatAmount(w * r);
}

export function formatPurchaseGstAmount(
  weight: AmountLike,
  basicRate: AmountLike,
): string {
  const gst = gstAmount(weight, basicRate);
  if (gst == null) return "—";
  return formatAmount(gst);
}

export function formatPurchaseTcsAmount(
  weight: AmountLike,
  basicRate: AmountLike,
  tcsBasis?: string | null,
): string {
  const w = toNumber(weight);
  const r = toNumber(basicRate);
  const gst = gstAmount(weight, basicRate);
  if (w == null || r == null || gst == null) return "—";
  const basicAmount = w * r;
  const tcsBase = purchaseTcsBaseAmount(basicAmount, gst, tcsBasis);
  return formatAmount(tcsBase * PURCHASE_TCS_RATE);
}

export function formatPurchaseTotalAmount(
  weight: AmountLike,
  basicRate: AmountLike,
  tcsBasis?: string | null,
): string {
  const w = toNumber(weight);
  const r = toNumber(basicRate);
  const gst = gstAmount(weight, basicRate);
  if (w == null || r == null || gst == null) return "—";
  const basicAmount = w * r;
  const tcsBase = purchaseTcsBaseAmount(basicAmount, gst, tcsBasis);
  return formatAmount(basicAmount + gst + tcsBase * PURCHASE_TCS_RATE);
}

export function formatSaleGstAmount(
  weight: AmountLike,
  basicRate: AmountLike,
): string {
  return formatPurchaseGstAmount(weight, basicRate);
}

export function formatSaleTcsAmount(
  weight: AmountLike,
  basicRate: AmountLike,
  category: string | null | undefined,
): string {
  if (!saleTcsApplies(category)) return "—";
  const w = toNumber(weight);
  const r = toNumber(basicRate);
  const gst = gstAmount(weight, basicRate);
  if (w == null || r == null || gst == null) return "—";
  return formatAmount((w * r + gst) * SALE_TCS_RATE);
}

export function formatSaleTotalAmount(
  weight: AmountLike,
  basicRate: AmountLike,
  category: string | null | undefined,
): string {
  const w = toNumber(weight);
  const r = toNumber(basicRate);
  const gst = gstAmount(weight, basicRate);
  if (w == null || r == null || gst == null) return "—";
  const basicAmount = w * r;
  if (saleTcsApplies(category)) {
    return formatAmount(
      basicAmount + gst + (basicAmount + gst) * SALE_TCS_RATE,
    );
  }
  return formatAmount(basicAmount + gst);
}

export const dispatchExportColumns = [
  { key: "dispatchNumber", header: "Dispatch\nno" },
  { key: "date", header: "Date" },
  { key: "lorryNumber", header: "Lorry\nno" },
  { key: "weight", header: "Weight", align: "right" as const },
  { key: "vesselName", header: "Vessel\nname" },
  { key: "quality", header: "Quality" },
  { key: "gstState", header: "GST\nstate" },
  { key: "purchasePo", header: "PO\nno" },
  { key: "purchaseInvoice", header: "Purchase\ninvoice" },
  { key: "vendor", header: "Vendor" },
  {
    key: "purchaseBasic",
    header: "Purchase basic\nprice",
    align: "right" as const,
  },
  { key: "purchaseGstAmount", header: "GST", align: "right" as const },
  { key: "purchaseTcsAmount", header: "TCS", align: "right" as const },
  {
    key: "purchaseTotalAmount",
    header: "Invoice\nAmount",
    align: "right" as const,
  },
  { key: "salePo", header: "SO\nno" },
  { key: "saleInvoice", header: "Sale\ninvoice" },
  { key: "customer", header: "Customer\nname" },
  {
    key: "saleBasic",
    header: "Sale basic\nprice",
    align: "right" as const,
  },
  { key: "saleGstAmount", header: "GST", align: "right" as const },
  { key: "saleTcsAmount", header: "TCS", align: "right" as const },
  {
    key: "saleTotalAmount",
    header: "Invoice\nAmount",
    align: "right" as const,
  },
  { key: "deliveryTerms", header: "Delivery\nterms" },
  { key: "transporter", header: "Transporter\nname" },
  { key: "freightPmt", header: "Freight\nPMT", align: "right" as const },
  {
    key: "freightAmount",
    header: "Freight\namount",
    align: "right" as const,
  },
  { key: "received", header: "Unloaded Qty", align: "right" as const },
  { key: "diff", header: "Diff", align: "right" as const },
  { key: "purchaseInTally", header: "Purchase\nin tally" },
];

export const dispatchExportColumnsReconciliation = [
  { key: "dispatchNumber", header: "Dispatch\nno" },
  { key: "date", header: "Date" },
  { key: "lorryNumber", header: "Lorry\nno" },
  { key: "weight", header: "Weight", align: "right" as const },
  { key: "purchasePo", header: "PO\nno" },
  { key: "purchaseInvoice", header: "Purchase\ninvoice" },
  { key: "vendor", header: "Vendor" },
  {
    key: "purchaseBasic",
    header: "Purchase basic\nprice",
    align: "right" as const,
  },
  { key: "purchaseGstAmount", header: "GST", align: "right" as const },
  { key: "purchaseTcsAmount", header: "TCS", align: "right" as const },
  {
    key: "purchaseTotalAmount",
    header: "Total\nAmount",
    align: "right" as const,
  },
  { key: "salePo", header: "SO\nno" },
  { key: "saleInvoice", header: "Sale\ninvoice" },
  { key: "customer", header: "Customer\nname" },
  {
    key: "saleBasic",
    header: "Sale basic\nprice",
    align: "right" as const,
  },
  { key: "saleGstAmount", header: "GST", align: "right" as const },
  { key: "saleTcsAmount", header: "TCS", align: "right" as const },
  {
    key: "saleTotalAmount",
    header: "Total\nAmount",
    align: "right" as const,
  },
  { key: "deliveryTerms", header: "Delivery\nterms" },
  { key: "reconciled", header: "Reconciled" },
];

export const dispatchExportColumnsPurchaseInvoiceAfterDate = (() => {
  const columns = [...dispatchExportColumns];
  const moveColumn = (key: string, afterKey: string) => {
    const columnIndex = columns.findIndex((column) => column.key === key);
    const [column] = columns.splice(columnIndex, 1);
    const afterIndex = columns.findIndex((column) => column.key === afterKey);
    columns.splice(afterIndex + 1, 0, column);
  };
  moveColumn("purchaseBasic", "weight");
  const purchaseBasicIndex = columns.findIndex(
    (column) => column.key === "purchaseBasic",
  );
  columns.splice(purchaseBasicIndex + 1, 0, {
    key: "purchaseBasicAmount",
    header: "Basic Amount",
    align: "right" as const,
  });
  moveColumn("purchaseGstAmount", "purchaseBasicAmount");
  moveColumn("purchaseTcsAmount", "purchaseGstAmount");
  moveColumn("purchaseTotalAmount", "purchaseTcsAmount");
  moveColumn("vendor", "purchaseTotalAmount");
  moveColumn("gstState", "vendor");
  moveColumn("purchaseInvoice", "date");
  const hiddenKeys = new Set([
    "salePo",
    "saleInvoice",
    "customer",
    "saleBasic",
    "saleGstAmount",
    "saleTcsAmount",
    "saleTotalAmount",
    "deliveryTerms",
    "transporter",
    "freightPmt",
    "freightAmount",
    "profit",
    "received",
    "diff",
    "vesselName",
    "quality",
    "purchasePo",
  ]);
  return columns
    .filter((column) => !hiddenKeys.has(column.key))
    .map((column) => {
      let header = column.header
        .replace(/\s*\(MT\)/gi, "")
        .replace(/\s*\(Rs\)/gi, "")
        .trim();
      if (column.key === "purchaseBasic") header = "Basic price";
      if (column.key === "purchaseTotalAmount") header = "Total amount";
      return { ...column, header };
    });
})();

export const dispatchExportColumnsUpdateSale = [
  { key: "dispatchNumber", header: "Dispatch no" },
  { key: "date", header: "Date" },
  { key: "saleInvoice", header: "Sale invoice" },
  { key: "lorryNumber", header: "Lorry no" },
  { key: "weight", header: "Loading Qty", align: "right" as const },
  { key: "saleBasic", header: "Basic price", align: "right" as const },
  { key: "saleGstAmount", header: "GST", align: "right" as const },
  { key: "saleTcsAmount", header: "TCS", align: "right" as const },
  { key: "saleTotalAmount", header: "Total Amount", align: "right" as const },
  { key: "customer", header: "Customer" },
  { key: "deliveryTerms", header: "Delivery terms" },
  { key: "transporter", header: "Transporter name" },
  { key: "received", header: "Unloaded Qty", align: "right" as const },
  { key: "diff", header: "Diff Qty", align: "right" as const },
];

export type DispatchExportSource = {
  dispatchNumber: string | null;
  dispatchDate: Date | string;
  dispatchTerms: string;
  dispatchedQuantity: AmountLike;
  receivingQuantity: AmountLike;
  diffInQuantity: AmountLike;
  lorryNumber: string | null;
  vesselName: string | null;
  qualityClass: unknown;
  gstState: string | null;
  purchasePoNumber: string | null;
  purchaseInvoiceNumber: string | null;
  vendorName: string | null;
  purchaseBasicRate: AmountLike;
  purchaseTcsBasis?: string | null;
  purchaseTotalRate?: AmountLike;
  salePoNumber: string | null;
  saleInvoiceNumber: string | null;
  customerName: string | null;
  customerCategory: string | null;
  saleBasicRate: AmountLike;
  saleTotalRate?: AmountLike;
  transporterName: string | null;
  freight: AmountLike;
  freightAmount: AmountLike;
  entryInTally: boolean;
  reconciled?: boolean;
};

export function buildDispatchExportRows(dispatches: DispatchExportSource[]) {
  return dispatches.map((row) => {
    const isExPort = row.dispatchTerms === "EX_PORT";
    const receivedQty = isExPort
      ? row.dispatchedQuantity
      : row.receivingQuantity;
    const diffQty = isExPort ? 0 : row.diffInQuantity;
    return {
      dispatchNumber: displayDispatchNumber(row.dispatchNumber ?? ""),
      date: formatDateDdMmYyyy(
        new Date(row.dispatchDate).toISOString().slice(0, 10),
      ),
      lorryNumber: formatLorryNumber(row.lorryNumber) ?? "—",
      weight: formatDispatchMt(row.dispatchedQuantity),
      vesselName: row.vesselName ?? "—",
      quality: formatQualityClass(row.qualityClass as never),
      gstState: row.gstState ?? "—",
      purchasePo: displayOrderDigits(row.purchasePoNumber ?? "", "purchase"),
      purchaseInvoice: row.purchaseInvoiceNumber ?? "—",
      vendor: row.vendorName ?? "—",
      purchaseBasic: formatAmount(row.purchaseBasicRate),
      purchaseBasicAmount: formatPurchaseBasicAmount(
        row.dispatchedQuantity,
        row.purchaseBasicRate,
      ),
      purchaseGstAmount: formatPurchaseGstAmount(
        row.dispatchedQuantity,
        row.purchaseBasicRate,
      ),
      purchaseTcsAmount: formatPurchaseTcsAmount(
        row.dispatchedQuantity,
        row.purchaseBasicRate,
        row.purchaseTcsBasis,
      ),
      purchaseTotalAmount: formatPurchaseTotalAmount(
        row.dispatchedQuantity,
        row.purchaseBasicRate,
        row.purchaseTcsBasis,
      ),
      purchaseTotal: formatAmount(row.purchaseTotalRate ?? null),
      salePo: displayOrderDigits(row.salePoNumber ?? "", "sale"),
      saleInvoice: row.saleInvoiceNumber ?? "—",
      customer: row.customerName ?? "—",
      saleBasic: formatAmount(row.saleBasicRate),
      saleGstAmount: formatSaleGstAmount(
        row.dispatchedQuantity,
        row.saleBasicRate,
      ),
      saleTcsAmount: formatSaleTcsAmount(
        row.dispatchedQuantity,
        row.saleBasicRate,
        row.customerCategory,
      ),
      saleTotalAmount: formatSaleTotalAmount(
        row.dispatchedQuantity,
        row.saleBasicRate,
        row.customerCategory,
      ),
      saleTotal: formatAmount(row.saleTotalRate ?? null),
      deliveryTerms:
        row.dispatchTerms === "FOR"
          ? "FOR"
          : row.dispatchTerms === "EX_PORT"
            ? "Ex-Port"
            : "—",
      transporter: row.transporterName ?? "—",
      freightPmt: formatAmount(row.freight),
      freightAmount: formatAmount(row.freightAmount),
      received: formatDispatchMt(receivedQty),
      diff: formatDispatchMt(diffQty),
      purchaseInTally: row.entryInTally ? "Yes" : "—",
      reconciled: row.reconciled ? "Yes" : "—",
    };
  });
}

export function buildUpdatePurchaseExportRows(
  dispatches: DispatchExportSource[],
) {
  return buildDispatchExportRows(dispatches).map((row, index) => ({
    ...row,
    purchaseBasic: formatAmount(dispatches[index].purchaseBasicRate),
  }));
}

export function buildUpdateSaleExportRows(dispatches: DispatchExportSource[]) {
  return buildDispatchExportRows(dispatches).map((row, index) => ({
    dispatchNumber: row.dispatchNumber,
    date: row.date,
    saleInvoice: row.saleInvoice,
    lorryNumber: row.lorryNumber,
    weight: row.weight,
    saleBasic: formatAmount(dispatches[index].saleBasicRate),
    saleGstAmount: formatSaleGstAmount(
      dispatches[index].dispatchedQuantity,
      dispatches[index].saleBasicRate,
    ),
    saleTcsAmount: formatSaleTcsAmount(
      dispatches[index].dispatchedQuantity,
      dispatches[index].saleBasicRate,
      dispatches[index].customerCategory,
    ),
    saleTotalAmount: formatSaleTotalAmount(
      dispatches[index].dispatchedQuantity,
      dispatches[index].saleBasicRate,
      dispatches[index].customerCategory,
    ),
    customer: row.customer,
    deliveryTerms: row.deliveryTerms,
    transporter: row.transporter,
    received: row.received,
    diff: row.diff,
  }));
}
