import { describe, expect, it } from "vitest";
import { qualityBalances } from "./qualityBalance";

const imported = {
  domestic: false,
  origin: { name: "Indonesia" },
  qualityOption: { name: "6000 GCV" },
};

describe("qualityBalances", () => {
  it("sums the displayed balance for each quality class", () => {
    expect(
      qualityBalances([
        {
          orderType: "REGULAR",
          quantity: "100",
          balanceOrder: "40.5",
          qualityClass: imported,
        },
        {
          orderType: "REGULAR",
          quantity: "20",
          balanceOrder: "10",
          qualityClass: imported,
        },
        {
          orderType: "REGULAR",
          quantity: "8",
          balanceOrder: "8",
          qualityClass: {
            domestic: true,
            origin: { name: "India" },
            qualityOption: { name: "5000 GCV" },
          },
        },
        {
          orderType: "REGULAR",
          quantity: "5",
          balanceOrder: "0",
          qualityClass: {
            domestic: true,
            origin: { name: "India" },
            qualityOption: { name: "4500 GCV" },
          },
        },
      ]),
    ).toEqual([
      { label: "Domestic · India · 5000 GCV", balance: "8.00 MT" },
      { label: "Imported · Indonesia · 6000 GCV", balance: "50.50 MT" },
    ]);
  });

  it("treats an open order without quantity as zero", () => {
    expect(
      qualityBalances([
        {
          orderType: "OPEN",
          quantity: null,
          balanceOrder: null,
          qualityClass: imported,
        },
      ]),
    ).toEqual([]);
  });
});
