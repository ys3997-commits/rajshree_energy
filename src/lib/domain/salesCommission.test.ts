import { describe, expect, it } from "vitest";
import {
  commissionAmount,
  displayExecutiveName,
  normalizeExecutiveKey,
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
