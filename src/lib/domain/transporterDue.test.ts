import { describe, expect, it } from "vitest";
import {
  computeTransporterDue,
  computeTransporterPayableDue,
  freightBilledAmount,
  signedTransporterBalance,
  transportLedgerHeaderBalances,
} from "./transporterDue";

describe("transporter freight billed", () => {
  it("uses freight PMT × dispatched quantity", () => {
    expect(freightBilledAmount(800, 10).toString()).toBe("8000");
  });
});

describe("computeTransporterDue", () => {
  it("is −opening due + total freight − fund paid + fund received", () => {
    expect(computeTransporterDue(1000, 10000, 3000, 200).toString()).toBe(
      "6200",
    );
    expect(computeTransporterDue(-453145, 692172.5, 1203145, 0).toString()).toBe(
      "-57827.5",
    );
  });
});

describe("computeTransporterPayableDue", () => {
  it("is −opening due + freight × 0.99 − paid + received", () => {
    expect(
      computeTransporterPayableDue(1000, 10000, 3000, 200).toString(),
    ).toBe("6100");
  });
});

describe("signedTransporterBalance", () => {
  it("shows payable as negative and advance paid as positive", () => {
    const payable = computeTransporterDue(1000, 10000, 3000, 200);
    expect(signedTransporterBalance(payable).toString()).toBe("-6200");

    const advance = computeTransporterDue(-453145, 692172.5, 1203145, 0);
    expect(signedTransporterBalance(advance).toString()).toBe("57827.5");
  });
});

describe("transportLedgerHeaderBalances", () => {
  it("is opening − freight − GST + paid − received, and due after TDS adds TDS back", () => {
    const balances = transportLedgerHeaderBalances({
      openingDue: -370638,
      hasStartDate: false,
      freight: "2606296",
      gst: "469133.28",
      tds: "26062.96",
      paid: "2000000",
      received: 0,
    });
    expect(balances.currentDue.toString()).toBe("-1446067.28");
    expect(balances.dueAfterTds.toString()).toBe("-1420004.32");
  });

  it("includes GST and TDS from before the start date in the balance", () => {
    const balances = transportLedgerHeaderBalances({
      openingDue: 1000,
      hasStartDate: true,
      freightBefore: 4000,
      gstBefore: 720,
      tdsBefore: 40,
      paidBefore: 0,
      receivedBefore: 0,
      freight: 6000,
      gst: 1080,
      tds: 60,
      paid: 3000,
      received: 200,
    });
    expect(balances.openingDue.toString()).toBe("-3720");
    expect(balances.currentDue.toString()).toBe("-8000");
    expect(balances.dueAfterTds.toString()).toBe("-7900");
  });
});
