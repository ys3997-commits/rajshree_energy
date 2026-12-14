import { describe, expect, it } from "vitest";
import {
  computePurchaseRateBreakdown,
  resolveTcsBasisAsOf,
} from "@/lib/domain/purchaseRate";

describe("resolveTcsBasisAsOf", () => {
  const periods = [
    { basis: "BASIC_PLUS_GST" as const, effectiveFrom: "2026-01-01" },
    { basis: "BASIC_PRICE" as const, effectiveFrom: "2026-06-01" },
  ];

  it("uses the period in force on the given day", () => {
    expect(resolveTcsBasisAsOf(periods, "2026-05-31")).toBe("BASIC_PLUS_GST");
    expect(resolveTcsBasisAsOf(periods, "2026-06-01")).toBe("BASIC_PRICE");
    expect(resolveTcsBasisAsOf(periods, "2026-12-01")).toBe("BASIC_PRICE");
  });

  it("falls back to earliest period for dates before any change", () => {
    expect(resolveTcsBasisAsOf(periods, "2025-12-31")).toBe("BASIC_PLUS_GST");
  });

  it("uses latest period when as-of date is missing", () => {
    expect(resolveTcsBasisAsOf(periods, null)).toBe("BASIC_PRICE");
  });

  it("uses fallback when history is empty", () => {
    expect(resolveTcsBasisAsOf([], "2026-01-01", "BASIC_PRICE")).toBe(
      "BASIC_PRICE",
    );
  });
});

describe("computePurchaseRateBreakdown with TCS basis", () => {
  it("labels TCS on Basic Price as 2% of basic", () => {
    // 1000 + 180 + 20 = 1200
    expect(computePurchaseRateBreakdown(1000, "BASIC_PRICE")).toEqual({
      base: "1000.00",
      gst: "180.00",
      tcs: "20.00",
      final: "1200.00",
    });
  });

  it("adds no TCS when TCS is not applicable", () => {
    // 1000 + 180 + 0 = 1180
    expect(computePurchaseRateBreakdown(1000, "NOT_APPLICABLE")).toEqual({
      base: "1000.00",
      gst: "180.00",
      tcs: "0.00",
      final: "1180.00",
    });
  });
});
