import { describe, expect, it } from "vitest";
import {
  commissionAmount,
  commissionRateDisplayPeriods,
  dayBeforeIso,
  displayExecutiveName,
  normalizeExecutiveKey,
  resolveCommissionRate,
  resolveCommissionRateEffectiveFrom,
} from "./salesCommission";

describe("commissionAmount", () => {
  it("multiplies MT by Rs/MT rate", () => {
    expect(commissionAmount(10, 25).toString()).toBe("250");
  });

  it("rounds to 2 decimal places", () => {
    expect(commissionAmount("3.333", "12.5").toString()).toBe("41.66");
  });

  it("returns 0 for missing or non-positive inputs", () => {
    expect(commissionAmount(null, 25).toString()).toBe("0");
    expect(commissionAmount(10, null).toString()).toBe("0");
    expect(commissionAmount(0, 25).toString()).toBe("0");
    expect(commissionAmount(10, 0).toString()).toBe("0");
  });
});

describe("executive name helpers", () => {
  it("normalizes keys case-insensitively", () => {
    expect(normalizeExecutiveKey("  Ram  ")).toBe("ram");
    expect(normalizeExecutiveKey(null)).toBe("");
  });

  it("labels blank executives as Unassigned", () => {
    expect(displayExecutiveName(null)).toBe("Unassigned");
    expect(displayExecutiveName("  ")).toBe("Unassigned");
    expect(displayExecutiveName("Asha")).toBe("Asha");
  });
});

describe("resolveCommissionRate", () => {
  const periods = [
    { effectiveFrom: "2025-04-01", commissionPerMt: 20 },
    { effectiveFrom: "2025-10-15", commissionPerMt: 25 },
    { effectiveFrom: "2025-12-01", commissionPerMt: 30 },
  ];

  it("picks the latest period on or before the date", () => {
    expect(resolveCommissionRate(periods, "2025-10-10").toString()).toBe("20");
    expect(resolveCommissionRate(periods, "2025-10-15").toString()).toBe("25");
    expect(resolveCommissionRate(periods, "2025-12-05").toString()).toBe("30");
  });

  it("returns 0 before any period starts", () => {
    expect(resolveCommissionRate(periods, "2025-03-31").toString()).toBe("0");
    expect(resolveCommissionRate([], "2025-10-15").toString()).toBe("0");
  });

  it("exposes the effective-from of the resolved period", () => {
    expect(resolveCommissionRateEffectiveFrom(periods, "2025-10-10")).toBe(
      "2025-04-01",
    );
    expect(resolveCommissionRateEffectiveFrom(periods, "2025-12-01")).toBe(
      "2025-12-01",
    );
    expect(resolveCommissionRateEffectiveFrom(periods, "2025-03-01")).toBeNull();
  });
});

describe("commissionRateDisplayPeriods", () => {
  it("builds inclusive from-to ranges newest first", () => {
    expect(dayBeforeIso("2025-12-01")).toBe("2025-11-30");
    const rows = commissionRateDisplayPeriods(
      [
        { effectiveFrom: "2025-04-01", commissionPerMt: 20 },
        { effectiveFrom: "2025-10-15", commissionPerMt: 25 },
        { effectiveFrom: "2025-12-01", commissionPerMt: 30 },
      ],
      "2025-12-05",
    );
    expect(rows).toEqual([
      {
        id: null,
        effectiveFrom: "2025-12-01",
        effectiveTo: null,
        commissionPerMt: 30,
        isCurrent: true,
      },
      {
        id: null,
        effectiveFrom: "2025-10-15",
        effectiveTo: "2025-11-30",
        commissionPerMt: 25,
        isCurrent: false,
      },
      {
        id: null,
        effectiveFrom: "2025-04-01",
        effectiveTo: "2025-10-14",
        commissionPerMt: 20,
        isCurrent: false,
      },
    ]);
  });
});
