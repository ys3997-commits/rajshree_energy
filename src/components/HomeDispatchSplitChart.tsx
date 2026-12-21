import type {
  DispatchSplitBucket,
  ProfitDiscountSplit,
} from "@/lib/actions/dashboard";

export type HomeSplitValueKind = "mt" | "rupees";

type SeriesLabels = {
  left: string;
  right?: string;
  /** Header total label. Defaults to "Total". */
  total?: string;
};

export type HomeBarTone = "default" | "fund" | "overdue";

type Props = {
  eyebrow: string;
  title: string;
  buckets: DispatchSplitBucket[];
  ariaLabel: string;
  /** Defaults to MT (dispatch charts). Use "rupees" for profit/funds. */
  valueKind?: HomeSplitValueKind;
  /** Defaults to Domestic / Imported. Pass only `left` for a single-series chart. */
  seriesLabels?: SeriesLabels;
  /**
   * How to compute the header total from left/right series.
   * - sum: left + right (dispatch / profit)
   * - net: left − right (funds received − paid)
   * - left: left series only (fund received)
   */
  totalMode?: "sum" | "net" | "left";
  /** Hide the header stats row (totals). */
  hideTotals?: boolean;
  /**
   * When set, profit headers show dispatch profit, net discount (+/−),
   * then net profit — instead of folding discount into the bars.
   */
  discountSplit?: ProfitDiscountSplit;
  /** Header totals from these buckets; chart still uses `buckets`. */
  statsBuckets?: DispatchSplitBucket[];
  /** Header discount split when `statsBuckets` is set (profit charts). */
  statsDiscountSplit?: ProfitDiscountSplit;
  /**
   * Single-series bar colour. Defaults to domestic teal.
   * Use "fund" / "overdue" for the dedicated money charts.
   */
  barTone?: HomeBarTone;
};

const DEFAULT_SERIES: SeriesLabels = {
  left: "Domestic",
  right: "Imported",
  total: "Total",
};

function sumField(
  buckets: DispatchSplitBucket[],
  field: "domestic" | "imported" | "total",
): number {
  return buckets.reduce((sum, b) => sum + (Number(b[field]) || 0), 0);
}

function barHeight(value: number, max: number): number {
  const abs = Math.abs(value);
  if (max <= 0 || abs <= 0) return 0;
  return Math.max((abs / max) * 100, 8);
}

/** MT for dispatch chart labels. */
function formatChartQty(value: number): string {
  if (!Number.isFinite(value)) return "—";
  return value.toFixed(2);
}

/** Rupee chart labels always in lakhs: 0.75L, 3.55L, 0.03L */
function formatChartRs(value: number): string {
  if (!Number.isFinite(value)) return "—";
  const sign = value < 0 ? "-" : "";
  const lakhs = Math.abs(value) / 100000;
  return `${sign}${lakhs.toFixed(2)}L`;
}

function formatValue(value: number, kind: HomeSplitValueKind): string {
  return kind === "rupees" ? formatChartRs(value) : formatChartQty(value);
}

function formatStat(value: number, kind: HomeSplitValueKind): string {
  if (kind === "rupees") {
    return formatChartRs(value);
  }
  return `${formatChartQty(value)} MT`;
}

function hasBarValue(value: number, kind: HomeSplitValueKind): boolean {
  return kind === "rupees" ? value !== 0 : value > 0;
}

function formatSignedRs(value: number): string {
  if (!Number.isFinite(value) || value === 0) return formatChartRs(0);
  if (value > 0) return `+ ${formatChartRs(value)}`;
  return `− ${formatChartRs(Math.abs(value))}`;
}

function discountTone(value: number): string {
  if (value > 0) return " is-plus";
  if (value < 0) return " is-minus";
  return "";
}

function ProfitStatTable({
  domesticProfit,
  importedProfit,
  totalProfit,
  domesticDiscount,
  importedDiscount,
}: {
  domesticProfit: number;
  importedProfit: number;
  totalProfit: number;
  domesticDiscount: number;
  importedDiscount: number;
}) {
  const totalDiscount = domesticDiscount + importedDiscount;
  return (
    <div className="home-profit-table-wrap">
      <table className="home-profit-table">
      <thead>
        <tr>
          <th scope="col" className="home-profit-table-stub">
            <span className="sr-only">Metric</span>
          </th>
          <th scope="col" className="home-stat-domestic">
            Domestic
          </th>
          <th scope="col" className="home-stat-imported">
            Imported
          </th>
          <th scope="col">Total</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <th scope="row">Profit</th>
          <td className="home-stat-domestic">
            {formatStat(domesticProfit, "rupees")}
          </td>
          <td className="home-stat-imported">
            {formatStat(importedProfit, "rupees")}
          </td>
          <td>{formatStat(totalProfit, "rupees")}</td>
        </tr>
        <tr>
          <th scope="row">Discount</th>
          <td className={`home-profit-discount${discountTone(domesticDiscount)}`}>
            {formatSignedRs(domesticDiscount)}
          </td>
          <td className={`home-profit-discount${discountTone(importedDiscount)}`}>
            {formatSignedRs(importedDiscount)}
          </td>
          <td className={`home-profit-discount${discountTone(totalDiscount)}`}>
            {formatSignedRs(totalDiscount)}
          </td>
        </tr>
        <tr className="is-net">
          <th scope="row">Net profit</th>
          <td className="home-stat-domestic">
            {formatStat(domesticProfit + domesticDiscount, "rupees")}
          </td>
          <td className="home-stat-imported">
            {formatStat(importedProfit + importedDiscount, "rupees")}
          </td>
          <td>{formatStat(totalProfit + totalDiscount, "rupees")}</td>
        </tr>
      </tbody>
    </table>
    </div>
  );
}

function fillToneClass(barTone: HomeBarTone): string {
  if (barTone === "fund") return "is-fund";
  if (barTone === "overdue") return "is-overdue";
  return "is-domestic";
}

export function HomeDispatchSplitChart({
  eyebrow,
  title,
  buckets,
  ariaLabel,
  valueKind = "mt",
  seriesLabels,
  totalMode = "sum",
  hideTotals = false,
  discountSplit,
  statsBuckets,
  statsDiscountSplit,
  barTone = "default",
}: Props) {
  const labels: SeriesLabels = {
    ...DEFAULT_SERIES,
    ...seriesLabels,
  };
  const singleSeries =
    seriesLabels != null &&
    (seriesLabels.right == null || seriesLabels.right === "");
  const leftFillClass = singleSeries
    ? fillToneClass(barTone)
    : "is-domestic";

  const totalsBuckets = statsBuckets ?? buckets;
  const leftTotal = sumField(totalsBuckets, "domestic");
  const rightTotal = sumField(totalsBuckets, "imported");
  const headerTotal =
    totalMode === "net"
      ? leftTotal - rightTotal
      : totalMode === "left"
        ? leftTotal
        : leftTotal + rightTotal;
  const maxValue = Math.max(
    ...buckets.flatMap((b) =>
      singleSeries
        ? [Math.abs(Number(b.domestic) || 0)]
        : [
            Math.abs(Number(b.domestic) || 0),
            Math.abs(Number(b.imported) || 0),
          ],
    ),
    0,
  );

  const activeDiscount = statsDiscountSplit ?? discountSplit;
  const domesticDiscount = Number(activeDiscount?.domestic) || 0;
  const importedDiscount = Number(activeDiscount?.imported) || 0;

  return (
    <section
      className={`home-panel home-panel-dispatch${
        valueKind === "mt" ? " is-qty" : ""
      }`}
    >
      <div
        className={`home-panel-head home-dispatch-head${
          discountSplit && !hideTotals ? " is-profit-table" : ""
        }`}
      >
        <div>
          <p className="home-eyebrow">{eyebrow}</p>
          <h2 className="home-panel-title">{title}</h2>
        </div>
        {!hideTotals ? (
          discountSplit ? (
            <ProfitStatTable
              domesticProfit={leftTotal}
              importedProfit={rightTotal}
              totalProfit={headerTotal}
              domesticDiscount={domesticDiscount}
              importedDiscount={importedDiscount}
            />
          ) : (
            <div className="home-dispatch-stats">
              <div className="home-stat">
                <span className="home-stat-label">{labels.total ?? "Total"}</span>
                <span className="home-stat-value">
                  {formatStat(headerTotal, valueKind)}
                </span>
              </div>
              {!singleSeries ? (
                <>
                  <div className="home-stat home-stat-split">
                    <span className="home-stat-label">{labels.left}</span>
                    <span className="home-stat-value home-stat-domestic">
                      {formatValue(leftTotal, valueKind)}
                    </span>
                  </div>
                  <div className="home-stat home-stat-split">
                    <span className="home-stat-label">{labels.right}</span>
                    <span className="home-stat-value home-stat-imported">
                      {formatValue(rightTotal, valueKind)}
                    </span>
                  </div>
                </>
              ) : null}
            </div>
          )
        ) : null}
      </div>

      {!singleSeries ? (
        <div className="home-dispatch-legend" aria-hidden="true">
          <span className="home-legend-item">
            <span className="home-legend-swatch is-domestic" />
            {labels.left}
          </span>
          <span className="home-legend-item">
            <span className="home-legend-swatch is-imported" />
            {labels.right}
          </span>
        </div>
      ) : null}

      <div
        className={`home-split-bars${singleSeries ? " is-single" : ""}${
          barTone !== "default" ? ` tone-${barTone}` : ""
        }`}
        style={{ ["--bar-count" as string]: buckets.length }}
        role="img"
        aria-label={ariaLabel}
      >
        {buckets.map((bucket) => {
          const left = Number(bucket.domestic) || 0;
          const right = Number(bucket.imported) || 0;
          const periodTotal =
            totalMode === "net"
              ? left - right
              : totalMode === "left"
                ? left
                : left + right;
          return (
            <div
              key={bucket.key}
              className={`home-split-col${bucket.isCurrent ? " is-current" : ""}`}
            >
              <div className="home-split-total">
                {hasBarValue(periodTotal, valueKind)
                  ? formatValue(periodTotal, valueKind)
                  : "—"}
              </div>
              <div className="home-split-pair">
                {!singleSeries ? (
                  <div className="home-split-values">
                    <div
                      className="home-split-value is-domestic"
                      title={`${labels.left}: ${formatStat(left, valueKind)}`}
                    >
                      {hasBarValue(left, valueKind)
                        ? formatValue(left, valueKind)
                        : "\u00a0"}
                    </div>
                    <div
                      className="home-split-value is-imported"
                      title={`${labels.right}: ${formatStat(right, valueKind)}`}
                    >
                      {hasBarValue(right, valueKind)
                        ? formatValue(right, valueKind)
                        : "\u00a0"}
                    </div>
                  </div>
                ) : null}
                <div className="home-split-tracks">
                  <div className="home-split-bar">
                    <div className="home-split-track">
                      <div
                        className={`home-split-fill ${leftFillClass}${valueKind === "rupees" && left < 0 ? " is-negative" : ""}`}
                        style={{ height: `${barHeight(left, maxValue)}%` }}
                        title={`${labels.left}: ${formatStat(left, valueKind)}`}
                      />
                    </div>
                  </div>
                  {!singleSeries ? (
                    <div className="home-split-bar">
                      <div className="home-split-track">
                        <div
                          className={`home-split-fill is-imported${valueKind === "rupees" && right < 0 ? " is-negative" : ""}`}
                          style={{ height: `${barHeight(right, maxValue)}%` }}
                          title={`${labels.right}: ${formatStat(right, valueKind)}`}
                        />
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
              <div className="home-split-label">{bucket.label}</div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
