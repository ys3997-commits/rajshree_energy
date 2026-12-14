import { TableDownloadButtons } from "@/components/TableDownloadButtons";
import { TableRefreshButton } from "@/components/TableRefreshButton";
import {
  formatAmount,
  formatCreditPeriod,
  formatDateDdMmYyyy,
  formatDispatchMt,
  formatDispatchTerms,
  formatIndianNumber,
  formatLorryNumber,
} from "@/lib/domain/format";
import {
  formatPurchaseTotalAmount,
  type DispatchListViewData,
} from "../../dispatches/dispatchListFormat";

const COLUMNS = [
  { key: "date", header: "Date" },
  { key: "lorryNumber", header: "Lorry\nNo" },
  { key: "quantity", header: "Quantity", align: "right" as const },
  { key: "quality", header: "Quality" },
  { key: "vesselName", header: "Vessel\nName" },
  { key: "vendor", header: "Vendor" },
  { key: "purchasePrice", header: "Purchase\nPrice", align: "right" as const },
  {
    key: "purchaseAmount",
    header: "Purchase\nAmount",
    align: "right" as const,
  },
  { key: "customer", header: "Customer" },
  { key: "creditDays", header: "Credit\nDays", align: "right" as const },
  { key: "salePrice", header: "Sale\nPrice", align: "right" as const },
  { key: "saleAmount", header: "Sale\nAmount", align: "right" as const },
  { key: "deliveryTerms", header: "Delivery\nTerms" },
  { key: "transporter", header: "Transporter\nName" },
  { key: "freightPmt", header: "Freight\nPMT", align: "right" as const },
  { key: "freightAmount", header: "Freight\nAmount", align: "right" as const },
];

const QUALITY_COLUMNS = [
  { key: "quality", header: "Quality" },
  { key: "lorries", header: "Total Lorries", align: "right" as const },
  { key: "quantity", header: "Total Quantities", align: "right" as const },
];

function tallyCellClass(column: { key: string; align?: "right" }) {
  const classes: string[] = [];
  if (column.align === "right") classes.push("cell-num");
  if (column.key === "customer") classes.push("update-tally-customer");
  return classes.length > 0 ? classes.join(" ") : undefined;
}

const TOTAL_KEYS = new Set([
  "quantity",
  "purchaseAmount",
  "saleAmount",
  "freightAmount",
]);

function toNum(value: unknown): number | null {
  if (value == null || value === "") return null;
  const n = typeof value === "number" ? value : Number(String(value));
  return Number.isFinite(n) ? n : null;
}

function roundedAmount(value: number | null): number {
  if (value == null) return 0;
  return Math.round(value);
}

function qualitySummaries(dispatches: DispatchListViewData["dispatches"]) {
  const groups = new Map<string, { count: number; quantity: number }>();
  let lorryTotal = 0;
  let quantityTotal = 0;
  for (const row of dispatches) {
    const quality = row.qualityClass?.qualityOption?.name ?? "—";
    const qty = toNum(row.dispatchedQuantity) ?? 0;
    const current = groups.get(quality) ?? { count: 0, quantity: 0 };
    current.count += 1;
    current.quantity += qty;
    groups.set(quality, current);
    lorryTotal += 1;
    quantityTotal += qty;
  }

  const rows = [...groups.entries()].map(([quality, group]) => ({
    quality,
    lorries: `${group.count} Lorry`,
    quantity: formatDispatchMt(group.quantity),
  }));

  return {
    rows,
    total: {
      quality: "Total",
      lorries: `${lorryTotal} Lorry`,
      quantity: formatDispatchMt(quantityTotal),
    },
  };
}

export function TallyEntryListView({ data }: { data: DispatchListViewData }) {
  const { filters, dispatches } = data;
  const { rows: qualityRows, total: qualityTotal } = qualitySummaries(dispatches);
  let quantityTotal = 0;
  let purchaseTotal = 0;
  let saleTotal = 0;
  let freightTotal = 0;

  const exportRows = dispatches.map((row) => {
    const quantity = row.dispatchedQuantity;
    const salePrice = row.saleTotalRate;
    const qtyNum = toNum(quantity);
    const salePriceNum = toNum(salePrice);
    const saleAmount =
      qtyNum == null || salePriceNum == null ? null : qtyNum * salePriceNum;
    const purchaseAmountLabel = formatPurchaseTotalAmount(
      quantity,
      row.purchaseBasicRate,
      row.purchaseTcsBasis,
    );
    const purchaseAmount =
      purchaseAmountLabel === "—"
        ? null
        : toNum(purchaseAmountLabel.replace(/,/g, ""));
    const freightAmount = toNum(row.freightAmount);

    quantityTotal += qtyNum ?? 0;
    purchaseTotal += roundedAmount(purchaseAmount);
    saleTotal += roundedAmount(saleAmount);
    freightTotal += roundedAmount(freightAmount);

    return {
      date: formatDateDdMmYyyy(
        new Date(row.dispatchDate).toISOString().slice(0, 10),
      ),
      lorryNumber: formatLorryNumber(row.lorryNumber) ?? "—",
      quantity: formatDispatchMt(quantity),
      quality: row.qualityClass?.qualityOption.name ?? "—",
      vesselName: row.vesselName,
      vendor: row.vendorName ?? "—",
      purchasePrice: formatIndianNumber(row.purchaseTotalRate, 2),
      purchaseAmount: purchaseAmountLabel,
      customer: row.customerName ?? "—",
      creditDays: formatCreditPeriod(row.creditDays),
      salePrice: formatIndianNumber(salePrice, 2),
      saleAmount: formatAmount(saleAmount),
      deliveryTerms: formatDispatchTerms(row.dispatchTerms),
      transporter: row.transporterName ?? "—",
      freightPmt: formatAmount(row.freight),
      freightAmount: formatAmount(freightAmount),
    };
  });

  const totalRow = {
    date: "Total",
    lorryNumber: "",
    quantity: formatDispatchMt(quantityTotal),
    quality: "",
    vesselName: "",
    vendor: "",
    purchasePrice: "",
    purchaseAmount: formatAmount(purchaseTotal),
    customer: "",
    creditDays: "",
    salePrice: "",
    saleAmount: formatAmount(saleTotal),
    deliveryTerms: "",
    transporter: "",
    freightPmt: "",
    freightAmount: formatAmount(freightTotal),
  };

  return (
    <>
      <form className="filters" method="get" action="/update/tally">
        <label>
          Date
          <input
            type="date"
            lang="en-GB"
            className="field-input"
            name="dispatchDate"
            defaultValue={filters.dispatchDate}
            required
          />
        </label>
        <button type="submit" className="btn btn-secondary">
          Filter
        </button>
        <TableRefreshButton />
        <TableDownloadButtons
          title="Tally Entry"
          filenameBase={`tally-entry-${filters.dispatchDate}`}
          columns={COLUMNS}
          rows={exportRows.length === 0 ? exportRows : [...exportRows, totalRow]}
          extraTables={
            qualityRows.length === 0
              ? undefined
              : [{ columns: QUALITY_COLUMNS, rows: [...qualityRows, qualityTotal] }]
          }
        />
      </form>

      <div className="table-wrap table-wrap-scroll update-tally-table-wrap">
        <div className="table-h-scroll">
          <table className="data update-tally-table">
            <thead>
              <tr>
                {COLUMNS.map((column) => (
                  <th key={column.key} className={tallyCellClass(column)}>
                    {column.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {exportRows.length === 0 ? (
                <tr>
                  <td colSpan={COLUMNS.length}>No dispatches on this date.</td>
                </tr>
              ) : (
                exportRows.map((row, index) => (
                  <tr key={dispatches[index].id}>
                    {COLUMNS.map((column) => (
                      <td
                        key={column.key}
                        className={tallyCellClass(column)}
                      >
                        {column.key === "customer" ? (
                          <span className="update-tally-customer-text">
                            {row.customer}
                          </span>
                        ) : (
                          row[column.key as keyof typeof row]
                        )}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
            {exportRows.length > 0 && (
              <tfoot>
                <tr>
                  {COLUMNS.map((column) => (
                    <td
                      key={column.key}
                      className={tallyCellClass(column)}
                    >
                      {TOTAL_KEYS.has(column.key) ? (
                        <strong>
                          {totalRow[column.key as keyof typeof totalRow]}
                        </strong>
                      ) : (
                        totalRow[column.key as keyof typeof totalRow]
                      )}
                    </td>
                  ))}
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {qualityRows.length > 0 && (
        <div className="table-wrap update-tally-quality-summary">
          <table className="data">
            <thead>
              <tr>
                {QUALITY_COLUMNS.map((column) => (
                  <th
                    key={column.key}
                    className={column.align === "right" ? "cell-num" : undefined}
                  >
                    {column.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {qualityRows.map((row) => (
                <tr key={row.quality}>
                  {QUALITY_COLUMNS.map((column) => (
                    <td
                      key={column.key}
                      className={column.align === "right" ? "cell-num" : undefined}
                    >
                      {row[column.key as keyof typeof row]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                {QUALITY_COLUMNS.map((column) => (
                  <td
                    key={column.key}
                    className={column.align === "right" ? "cell-num" : undefined}
                  >
                    {column.key === "quality" ? (
                      qualityTotal.quality
                    ) : (
                      <strong>
                        {qualityTotal[column.key as keyof typeof qualityTotal]}
                      </strong>
                    )}
                  </td>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </>
  );
}
