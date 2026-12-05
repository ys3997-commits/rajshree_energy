import { describe, expect, it } from "vitest";
import {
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
