import { describe, expect, it } from "vitest";
import {
  resolveGstMethodAsOf,
  transportFreightFigures,
} from "./transportGst";

describe("resolveGstMethodAsOf", () => {
  const periods = [
    { gstMethod: "RCM" as const, effectiveFrom: "2026-01-01" },
    { gstMethod: "FCM" as const, effectiveFrom: "2026-06-01" },
  ];

  it("uses the period in force on the given day", () => {
    expect(resolveGstMethodAsOf(periods, "2026-05-31")).toBe("RCM");
    expect(resolveGstMethodAsOf(periods, "2026-06-01")).toBe("FCM");
    expect(resolveGstMethodAsOf(periods, "2026-12-01")).toBe("FCM");
  });

  it("falls back to earliest period for dates before any change", () => {
    expect(resolveGstMethodAsOf(periods, "2025-12-31")).toBe("RCM");
  });

  it("uses latest period when as-of date is missing", () => {
    expect(resolveGstMethodAsOf(periods, null)).toBe("FCM");
  });

  it("uses fallback when history is empty", () => {
    expect(resolveGstMethodAsOf([], "2026-01-01", "FCM")).toBe("FCM");
  });
});

describe("transportFreightFigures", () => {
  it("charges no GST under RCM and bills receiving weight × freight", () => {
    const figures = transportFreightFigures({
      gstMethod: "RCM",
      receivingWeight: "32.5",
      freightPerTon: "1500.5",
    });
    expect(figures.rcmDash).toBe(true);
    expect(figures.transportGst).toBeNull();
    expect(figures.freightAmount?.toFixed(2)).toBe("48766.25");
  });

  it("adds 18% GST under FCM, rounded to two decimals", () => {
    const figures = transportFreightFigures({
      gstMethod: "FCM",
      receivingWeight: "32.5",
      freightPerTon: "1500.5",
    });
    expect(figures.rcmDash).toBe(false);
    expect(figures.transportGst?.toFixed(2)).toBe("8777.93");
    expect(figures.freightAmount?.toFixed(2)).toBe("57544.18");
  });

  it("defaults a missing method to RCM", () => {
    const figures = transportFreightFigures({
      gstMethod: null,
      receivingWeight: 10,
      freightPerTon: 100,
    });
    expect(figures.rcmDash).toBe(true);
    expect(figures.freightAmount?.toFixed(2)).toBe("1000.00");
  });

  it("leaves both amounts empty until receiving weight and freight exist", () => {
    expect(
      transportFreightFigures({
        gstMethod: "FCM",
        receivingWeight: null,
        freightPerTon: "100",
      }),
    ).toEqual({
      baseAmount: null,
      transportGst: null,
      freightAmount: null,
      rcmDash: false,
    });
  });
});
