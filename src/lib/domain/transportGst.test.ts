import { describe, expect, it } from "vitest";
import { transportFreightFigures } from "./transportGst";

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
