import { describe, expect, it } from "vitest";
import {
  canMarkCorrectionCorrected,
  correctionStatusDisplayLabel,
  parseCorrectionStatus,
  parseCorrectionTransactionType,
  validateCorrectionMessage,
} from "./corrections";

describe("validateCorrectionMessage", () => {
  it("trims and requires a message", () => {
    expect(validateCorrectionMessage("  wrong rate  ")).toBe("wrong rate");
    expect(() => validateCorrectionMessage("   ")).toThrow(
      /Correction message is required/,
    );
  });
});

describe("parseCorrectionStatus", () => {
  it("accepts known statuses only", () => {
    expect(parseCorrectionStatus("PENDING")).toBe("PENDING");
    expect(parseCorrectionStatus("DONE")).toBe("DONE");
    expect(parseCorrectionStatus("other")).toBeNull();
  });
});

describe("parseCorrectionTransactionType", () => {
  it("accepts known transaction types only", () => {
    expect(parseCorrectionTransactionType("PURCHASE_ORDER")).toBe(
      "PURCHASE_ORDER",
    );
    expect(parseCorrectionTransactionType("SALE_ORDER")).toBe("SALE_ORDER");
    expect(parseCorrectionTransactionType("DISPATCH")).toBe("DISPATCH");
    expect(parseCorrectionTransactionType("other")).toBeNull();
  });
});

describe("canMarkCorrectionCorrected", () => {
  it("allows an admin or owner, and the tagged team member", () => {
    expect(
      canMarkCorrectionCorrected({
        isAdminOrOwner: true,
        staffId: null,
        taggedStaffId: "other",
      }),
    ).toBe(true);
    expect(
      canMarkCorrectionCorrected({
        isAdminOrOwner: false,
        staffId: "member-1",
        taggedStaffId: "member-1",
      }),
    ).toBe(true);
    expect(
      canMarkCorrectionCorrected({
        isAdminOrOwner: false,
        staffId: "member-1",
        taggedStaffId: "member-2",
      }),
    ).toBe(false);
  });
});

describe("correctionStatusDisplayLabel", () => {
  it("keeps Pending and formats Done with the update date", () => {
    expect(correctionStatusDisplayLabel("PENDING", null)).toBe("Pending");
    expect(
      correctionStatusDisplayLabel("DONE", "2026-03-06T10:15:00.000Z"),
    ).toBe("Corrected on 06/03/2026");
  });
});
