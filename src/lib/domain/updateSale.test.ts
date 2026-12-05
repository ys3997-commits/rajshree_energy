import { describe, expect, it } from "vitest";
import { DispatchTerms } from "@/generated/prisma";
import { isUpdateSaleMissingUnloadedQty } from "./updateSale";

describe("isUpdateSaleMissingUnloadedQty", () => {
  it("is false when receiving quantity is present", () => {
    expect(
      isUpdateSaleMissingUnloadedQty({
        receivingQuantity: 10,
        dispatchTerms: DispatchTerms.FOR,
      }),
    ).toBe(false);
  });

  it("is false for Ex-Port even when receiving is blank", () => {
    expect(
      isUpdateSaleMissingUnloadedQty({
        receivingQuantity: null,
        dispatchTerms: DispatchTerms.EX_PORT,
      }),
    ).toBe(false);
  });

  it("is true when FOR receiving quantity is blank", () => {
    expect(
      isUpdateSaleMissingUnloadedQty({
        receivingQuantity: null,
        dispatchTerms: DispatchTerms.FOR,
      }),
    ).toBe(true);
  });

  it("is true when received is an empty string", () => {
    expect(
      isUpdateSaleMissingUnloadedQty({
        receivingQuantity: "  ",
        dispatchTerms: DispatchTerms.FOR,
      }),
    ).toBe(true);
  });
});
