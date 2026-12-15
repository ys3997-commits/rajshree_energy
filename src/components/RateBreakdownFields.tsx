import { formatRateBreakdownLine } from "@/lib/domain/format";

/** Form-grid row: basic + GST + TCS = final. */
export function RateBreakdownFields({
  breakdown,
  decimals = false,
}: {
  breakdown: {
    base: string;
    gst: string;
    tcs: string | null;
    final: string;
  };
  /** Keep paise. Purchase orders show two decimal places. */
  decimals?: boolean;
}) {
  return (
    <>
      <label>Rate Breakdown</label>
      <div className="text-sm font-medium">
        {formatRateBreakdownLine(breakdown, { decimals })}
      </div>
    </>
  );
}
