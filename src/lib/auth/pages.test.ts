import { describe, expect, it } from "vitest";
import {
  canAccessPath,
  firstAllowedPath,
  hasAnyReportAccess,
  pageForPath,
} from "./pages";

describe("pageForPath", () => {
  it("matches home exactly", () => {
    expect(pageForPath("/books")?.key).toBe("home");
    expect(pageForPath("/orders")?.key).toBe("orders");
    expect(pageForPath("/dispatches")?.key).toBe("dispatches-complete");
    expect(pageForPath("/dispatches/reconciliation")?.key).toBe(
      "dispatches-reconciliation",
    );
  });

  it("uses the longest report prefix", () => {
    expect(pageForPath("/reports/collection")?.key).toBe("reports-collection");
    expect(pageForPath("/reports/collection/vendor")?.key).toBe(
      "reports-collection-vendor",
    );
    expect(pageForPath("/reports/vessel/supplied/abc")?.key).toBe(
      "reports-vessel-supplied",
    );
    expect(pageForPath("/reports/vessel/xyz")?.key).toBe("reports-vessel");
    expect(pageForPath("/reports/veg")?.key).toBe("reports-veg-payment");
    expect(pageForPath("/reports/veg/discount")?.key).toBe(
      "reports-veg-discount",
    );
    expect(pageForPath("/reports/veg/ledger")?.key).toBe("reports-veg-ledger");
    expect(pageForPath("/reports/sales")?.key).toBe("reports-sales-engine");
    expect(pageForPath("/reports/sales/commission")?.key).toBe(
      "reports-sales-commission",
    );
    expect(pageForPath("/reports/investments")?.key).toBe(
      "reports-investments",
    );
    expect(pageForPath("/reports/investments/ledger")?.key).toBe(
      "reports-invest-ledger",
    );
    expect(pageForPath("/reports/bank-statement")?.key).toBe(
      "reports-bank-statement",
    );
    expect(pageForPath("/reports/bank-statement/abc")?.key).toBe(
      "reports-bank-statement",
    );
    expect(pageForPath("/reports/bank-balances")?.key).toBe(
      "reports-bank-balances",
    );
    expect(pageForPath("/reports/expenses-analysis")?.key).toBe(
      "reports-expenses-analysis",
    );
    expect(pageForPath("/reports/expenses-analysis/abc")?.key).toBe(
      "reports-expenses-analysis",
    );
  });

  it("maps old report URLs to current pages", () => {
    expect(pageForPath("/reports/quality-report")?.key).toBe("reports-quality");
    expect(pageForPath("/staff")?.key).toBe("options");
  });
});

describe("canAccessPath", () => {
  it("allows owner everything", () => {
    expect(canAccessPath("all", "/options")).toBe(true);
    expect(canAccessPath("all", "/reports/ledger")).toBe(true);
  });

  it("blocks options and unknown routes for staff", () => {
    expect(canAccessPath(["payments"], "/options")).toBe(false);
    expect(canAccessPath("all", "/options/origins")).toBe(true);
    expect(canAccessPath(["payments"], "/receipts/pending")).toBe(false);
    expect(canAccessPath(["payments"], "/payments")).toBe(true);
    expect(canAccessPath(["payments"], "/payments/discount")).toBe(true);
    expect(canAccessPath(["bills"], "/bills")).toBe(true);
    expect(canAccessPath(["payments"], "/bills")).toBe(false);
    expect(canAccessPath(["corrections"], "/corrections")).toBe(true);
    expect(canAccessPath(["payments"], "/corrections")).toBe(false);
    expect(canAccessPath(["payments"], "/books")).toBe(false);
  });

  it("allows the reports index when any report is granted", () => {
    expect(canAccessPath(["reports-ledger"], "/reports")).toBe(true);
    expect(canAccessPath(["payments"], "/reports")).toBe(false);
    expect(hasAnyReportAccess(["reports-ledger"])).toBe(true);
  });

  it("scopes update sub-pages separately", () => {
    expect(canAccessPath(["update-purchase"], "/update/purchase")).toBe(true);
    expect(canAccessPath(["update-purchase"], "/update/sale")).toBe(false);
    expect(canAccessPath(["update"], "/update/purchase")).toBe(true);
    expect(canAccessPath(["update"], "/update/tally")).toBe(true);
    expect(canAccessPath(["update-tally"], "/update/tally")).toBe(true);
    expect(canAccessPath(["update-purchase"], "/update/tally")).toBe(false);
    expect(canAccessPath(["update"], "/update/tally-date")).toBe(true);
    expect(canAccessPath(["update-tally-date"], "/update/tally-date")).toBe(true);
    expect(canAccessPath(["update-tally"], "/update/tally-date")).toBe(false);
    expect(canAccessPath(["update-tally-date"], "/update/tally")).toBe(false);
    expect(canAccessPath(["update-sale"], "/update/transport")).toBe(false);
    expect(
      canAccessPath(["reports-transport-engine"], "/update/transport"),
    ).toBe(true);
    expect(
      canAccessPath(["reports-transport-engine"], "/reports/transport"),
    ).toBe(true);
    expect(
      canAccessPath(["reports-transport-debit-note"], "/reports/transport"),
    ).toBe(true);
  });

  it("scopes dispatch sub-pages separately", () => {
    expect(canAccessPath(["dispatches-complete"], "/dispatches")).toBe(true);
    expect(
      canAccessPath(["dispatches-complete"], "/dispatches/reconciliation"),
    ).toBe(false);
    expect(
      canAccessPath(["dispatches-reconciliation"], "/dispatches/reconciliation"),
    ).toBe(true);
    expect(canAccessPath(["dispatches-reconciliation"], "/dispatches")).toBe(
      false,
    );
    expect(canAccessPath(["dispatches"], "/dispatches")).toBe(true);
    expect(canAccessPath(["dispatches"], "/dispatches/reconciliation")).toBe(
      true,
    );
  });

  it("scopes bank sub-pages separately", () => {
    expect(canAccessPath(["payments-transactions"], "/payments")).toBe(true);
    expect(canAccessPath(["payments-transactions"], "/payments/discount")).toBe(
      false,
    );
    expect(canAccessPath(["payments-discount"], "/payments/discount")).toBe(true);
    expect(canAccessPath(["payments-discount"], "/reports/bank/discount")).toBe(
      true,
    );
    expect(canAccessPath(["payments-discount"], "/payments")).toBe(false);
    expect(
      canAccessPath(["payments-transactions"], "/reports/bank/discount"),
    ).toBe(false);
    expect(canAccessPath(["payments-transactions"], "/payments/transaction")).toBe(
      false,
    );
    expect(canAccessPath(["bank-transfer"], "/payments/transaction")).toBe(true);
    expect(canAccessPath(["bank-transfer"], "/payments")).toBe(false);
    expect(canAccessPath(["book-expenses"], "/payments/book-expenses")).toBe(true);
    expect(canAccessPath(["book-expenses"], "/payments")).toBe(false);
    expect(canAccessPath(["taxes"], "/payments/taxes")).toBe(true);
    expect(canAccessPath(["taxes"], "/payments")).toBe(false);
    expect(canAccessPath(["txn-saving-account"], "/payments/txn-saving")).toBe(
      true,
    );
    expect(canAccessPath(["txn-saving-account"], "/payments")).toBe(false);
    expect(
      canAccessPath(["unallocated-receipt"], "/payments/unallocated-receipt"),
    ).toBe(true);
    expect(canAccessPath(["unallocated-receipt"], "/payments")).toBe(false);
    expect(
      canAccessPath(["payments-transactions"], "/payments/book-expenses"),
    ).toBe(false);
    expect(canAccessPath(["payments"], "/payments")).toBe(true);
    expect(canAccessPath(["payments"], "/payments/discount")).toBe(true);
    expect(canAccessPath(["payments"], "/reports/bank/discount")).toBe(true);
    expect(canAccessPath(["payments"], "/payments/transaction")).toBe(true);
    expect(canAccessPath(["payments"], "/payments/book-expenses")).toBe(true);
    expect(canAccessPath(["payments"], "/payments/taxes")).toBe(true);
    expect(canAccessPath(["payments"], "/payments/txn-saving")).toBe(true);
    expect(canAccessPath(["payments"], "/payments/unallocated-receipt")).toBe(
      true,
    );
  });

  it("scopes master options sub-pages separately", () => {
    expect(canAccessPath(["options-origins"], "/options/origins")).toBe(true);
    expect(canAccessPath(["options-origins"], "/options/ports")).toBe(false);
    expect(canAccessPath(["options-ports"], "/options/ports")).toBe(true);
    expect(canAccessPath(["options-origins"], "/options/team")).toBe(false);
    expect(canAccessPath("all", "/options/team")).toBe(true);
    expect(canAccessPath(["documents"], "/documents")).toBe(true);
    expect(canAccessPath(["customers"], "/documents")).toBe(false);
    expect(canAccessPath(["options-documents"], "/documents")).toBe(true);
    expect(canAccessPath(["documents"], "/documents/individuals/prakash-surana")).toBe(
      true,
    );
    expect(
      canAccessPath(
        ["documents-individuals-prakash-surana"],
        "/documents/individuals/prakash-surana",
      ),
    ).toBe(true);
    expect(
      canAccessPath(
        ["documents-individuals-prakash-surana"],
        "/documents/companies/rajshree-energy",
      ),
    ).toBe(false);
    expect(
      canAccessPath(
        ["documents-group-companies"],
        "/documents/companies/rajshree-energy",
      ),
    ).toBe(true);
    expect(
      canAccessPath(
        ["documents-individuals-prakash-surana"],
        "/documents",
      ),
    ).toBe(false);
  });

  it("expands legacy options key to all master option sub-pages", () => {
    expect(canAccessPath(["options"], "/options/ports")).toBe(true);
    expect(canAccessPath(["options"], "/options/origins")).toBe(true);
    expect(canAccessPath(["options"], "/options/indirect-expenses")).toBe(true);
    expect(canAccessPath(["options"], "/options/team")).toBe(false);
  });

  it("treats indirect expenses as a master bank page", () => {
    expect(pageForPath("/options/indirect-expenses")?.key).toBe(
      "options-indirect-expenses",
    );
    expect(
      canAccessPath(["options-indirect-expenses"], "/options/indirect-expenses"),
    ).toBe(true);
    expect(canAccessPath(["options-origins"], "/options/indirect-expenses")).toBe(
      false,
    );
    expect(canAccessPath(["options-indirect-expenses"], "/options/origins")).toBe(
      false,
    );
    expect(canAccessPath(["bank-accounts"], "/options/indirect-expenses")).toBe(
      false,
    );
  });

  it("allows master entity pages when the key is granted", () => {
    expect(canAccessPath(["customers"], "/customers")).toBe(true);
    expect(canAccessPath(["bank-accounts"], "/bank-accounts")).toBe(true);
    expect(canAccessPath(["bank-accounts"], "/bank-accounts/types")).toBe(false);
    expect(canAccessPath(["bank-account-types"], "/bank-accounts/types")).toBe(
      true,
    );
    expect(canAccessPath(["bank-account-types"], "/bank-accounts")).toBe(false);
    expect(canAccessPath(["vessels"], "/vessels")).toBe(true);
    expect(canAccessPath(["customers"], "/bank-accounts")).toBe(false);
    expect(canAccessPath(["veg"], "/veg")).toBe(true);
    expect(canAccessPath(["options-ports"], "/customers")).toBe(false);
    expect(canAccessPath(["customers"], "/veg")).toBe(false);
  });

  it("scopes veg report sub-pages separately", () => {
    expect(canAccessPath(["reports-veg-payment"], "/reports/veg")).toBe(true);
    expect(
      canAccessPath(["reports-veg-payment"], "/reports/veg/discount"),
    ).toBe(false);
    expect(
      canAccessPath(["reports-veg-discount"], "/reports/veg/discount"),
    ).toBe(true);
    expect(canAccessPath(["reports-veg-ledger"], "/reports/veg/ledger")).toBe(
      true,
    );
    expect(canAccessPath(["reports-veg-ledger"], "/reports/veg")).toBe(false);
  });

  it("scopes investment report sub-pages separately", () => {
    expect(
      canAccessPath(["reports-investments"], "/reports/investments"),
    ).toBe(true);
    expect(
      canAccessPath(["reports-investments"], "/reports/investments/ledger"),
    ).toBe(false);
    expect(
      canAccessPath(["reports-invest-ledger"], "/reports/investments/ledger"),
    ).toBe(true);
    expect(
      canAccessPath(["reports-invest-ledger"], "/reports/investments"),
    ).toBe(false);
  });
});

describe("firstAllowedPath", () => {
  it("returns the first granted page, without requiring Home", () => {
    expect(firstAllowedPath(["payments"])).toBe("/payments");
    expect(firstAllowedPath(["home", "payments"])).toBe("/books");
    expect(firstAllowedPath([])).toBe("/login");
  });

  it("does not land on Approvals when another page is granted", () => {
    expect(
      firstAllowedPath([
        "bills",
        "reports-collection",
        "reports-collection-vendor",
      ]),
    ).toBe("/reports/collection");
    expect(firstAllowedPath(["bills", "payments"])).toBe("/payments");
    expect(firstAllowedPath(["bills"])).toBe("/bills");
    expect(firstAllowedPath(["documents-individuals-prakash-surana"])).toBe(
      "/documents/individuals/prakash-surana",
    );
  });
});
